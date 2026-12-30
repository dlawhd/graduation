// 고객 문의와 처리 내역 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.support;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import shop.esjh.memoryjar.entity.support.SupportInquiry;
import shop.esjh.memoryjar.enums.support.SupportInquiryStatus;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/** 문의 목록은 제한된 페이지로 읽고, 접수/답변/정리의 상태 전이는 같은 행 잠금을 사용한다. */
public interface SupportInquiryRepository extends JpaRepository<SupportInquiry, Long> {
    // 운영자별 미확인 알림을 문의별로 먼저 묶어 추가 메시지가 여러 개여도 한 행만 반환한다.
    String OPERATOR_ROWS = """
             from support_inquiries i
             left join (
                 select cast(json_value(payload_json, '$.inquiryId') as unsigned) as ticket_id,
                        max(case when type = 'SUPPORT_FOLLOWED_UP' then 1 else 0 end) as followup
                 from notifications
                 where user_id = :userId and is_read = false and deleted_at is null
                   and type in ('SUPPORT_INQUIRY_RECEIVED','SUPPORT_FOLLOWED_UP')
                 group by ticket_id
             ) u on u.ticket_id = i.inquiry_id
             where i.status in (:statuses)
            """;

    // 운영 목록에서 읽음 상태를 표시할 문의 한 건을 나타낸다.
    interface InboxRow {
        // 운영 목록에 표시할 문의 번호를 반환한다.
        Long getTicketId();
        // 읽음 상태에 맞게 표시할 문의 배지를 반환한다.
        String getBadge();
    }

    // 운영자별 읽음 상태와 문의 처리 상태를 반영해 이전 페이지에 이어 목록을 조회한다.
    @Query(value = """
            select i.inquiry_id as ticketId,
                   case when u.followup = 1 then 'MESSAGE' when u.followup = 0 then 'NEW' end as badge
            """ + OPERATOR_ROWS + """
             and i.inquiry_id < :before and (:onlyUnread = false or u.ticket_id is not null)
             order by i.inquiry_id desc limit 13
            """, nativeQuery = true)
    List<InboxRow> operatorRows(Long userId, List<String> statuses, long before, boolean onlyUnread);

    // 문의 상태별 전체 건수와 미확인 건수를 나타낸다.
    interface InboxGroup {
        // 집계 기준이 된 문의 처리 상태를 반환한다.
        String getState();
        // 해당 상태의 전체 문의 수를 반환한다.
        long getTotal();
        // 운영자가 아직 읽지 않은 문의 수를 반환한다.
        long getUnread();
    }

    // 처리 상태별 전체 건수와 현재 운영자의 미확인 건수를 함께 집계한다.
    @Query(value = "select i.status as state, count(*) as total, count(u.ticket_id) as unread "
            + OPERATOR_ROWS + " group by i.status", nativeQuery = true)
    List<InboxGroup> operatorGroups(Long userId, List<String> statuses);

    // 이미지 생성 작업에 연결된 문의를 찾는다.
    Optional<SupportInquiry> findByGenerationId(Long generationId);
    // 회원이 동일한 요청으로 이미 접수한 문의를 찾는다.
    Optional<SupportInquiry> findByOwnerIdAndClientRequestId(Long ownerId, String requestId);
    // 비회원 세션에서 같은 요청으로 등록된 문의를 찾는다.
    Optional<SupportInquiry> findByGuestSessionIdAndClientRequestId(Long guestId, String requestId);
    // 비회원이 작성한 문의 중 기준 번호보다 이전 항목을 최신순으로 읽는다.
    List<SupportInquiry> findByGuestSessionIdAndInquiryIdLessThanOrderByInquiryIdDesc(Long guestId, Long before, Pageable page);
    // 지정 시각 이후 비회원 세션의 접수 횟수를 센다.
    long countByGuestSessionIdAndCreatedAtAfter(Long guestId, LocalDateTime since);
    // 회원의 특정 초안 관련 문의를 최신순으로 조회한다.
    List<SupportInquiry> findByOwnerIdAndDraftIdOrderByInquiryIdDesc(Long ownerId, Long draftId, Pageable page);
    // 본인 문의 중 기준 번호보다 이전 항목을 최신순으로 읽는다.
    List<SupportInquiry> findByOwnerIdAndInquiryIdLessThanOrderByInquiryIdDesc(Long ownerId, Long before, Pageable page);
    // 작성자 번호로 본인의 문의를 조회한다.
    Page<SupportInquiry> findByOwnerId(Long ownerId, Pageable page);
    // 삭제되거나 보관 기한이 지난 본문을 제외하고 본인 문의를 검색한다.
    @Query("""
            select i from SupportInquiry i
            where i.ownerId = :owner and i.contentDeletedAt is null and i.contentExpiresAt > :now
              and (locate(lower(:query), lower(i.title)) > 0 or locate(lower(:query), lower(i.description)) > 0)
            """)
    Page<SupportInquiry> searchOwnedContent(@Param("owner") Long ownerId, @Param("query") String query,
                                           @Param("now") LocalDateTime now, Pageable page);
    // 기준 번호 이전의 문의를 처리 상태로 걸러 최신순으로 조회한다.
    List<SupportInquiry> findByInquiryIdLessThanAndStatusInOrderByInquiryIdDesc(Long before, List<SupportInquiryStatus> statuses, Pageable page);
    // 기준 시각 이후 회원의 문의 접수 건수를 확인한다.
    @Query("select count(i) from SupportInquiry i where i.ownerId=:owner and i.lastSubmittedAt>:since")
    long countByOwnerIdAndSharingAgreedAtAfter(@Param("owner") Long ownerId, @Param("since") LocalDateTime since);

    // 동시에 처리 상태를 바꾸지 못하도록 문의 행을 잠근다.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from SupportInquiry i where i.inquiryId = :id")
    Optional<SupportInquiry> findForUpdate(@Param("id") Long id);

    // 저장소에서 공유 이미지를 정리할 문의 번호를 조회한다.
    @Query("select i.inquiryId from SupportInquiry i where i.imageS3Key is not null and i.imageDeletedAt is null and "
            + "(i.imageExpiresAt <= :now or (i.status in (shop.esjh.memoryjar.enums.support.SupportInquiryStatus.COPY_FAILED, "
            + "shop.esjh.memoryjar.enums.support.SupportInquiryStatus.COPYING) and i.updatedAt <= :cutoff)) order by i.inquiryId")
    List<Long> findImageCleanupIds(@Param("now") LocalDateTime now, @Param("cutoff") LocalDateTime cutoff, Pageable page);
    // 본문 보관 기한을 넘긴 문의 번호를 조회한다.
    @Query("select i.inquiryId from SupportInquiry i where i.contentDeletedAt is null and i.contentExpiresAt <= :now order by i.inquiryId")
    List<Long> findContentCleanupIds(@Param("now") LocalDateTime now, Pageable page);
}
