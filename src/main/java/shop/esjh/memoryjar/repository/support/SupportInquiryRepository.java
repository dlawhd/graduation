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

    interface InboxRow {
        Long getTicketId();
        String getBadge();
    }

    @Query(value = """
            select i.inquiry_id as ticketId,
                   case when u.followup = 1 then 'MESSAGE' when u.followup = 0 then 'NEW' end as badge
            """ + OPERATOR_ROWS + """
             and i.inquiry_id < :before and (:onlyUnread = false or u.ticket_id is not null)
             order by i.inquiry_id desc limit 13
            """, nativeQuery = true)
    List<InboxRow> operatorRows(Long userId, List<String> statuses, long before, boolean onlyUnread);

    interface InboxGroup {
        String getState();
        long getTotal();
        long getUnread();
    }

    @Query(value = "select i.status as state, count(*) as total, count(u.ticket_id) as unread "
            + OPERATOR_ROWS + " group by i.status", nativeQuery = true)
    List<InboxGroup> operatorGroups(Long userId, List<String> statuses);

    Optional<SupportInquiry> findByGenerationId(Long generationId);
    Optional<SupportInquiry> findByOwnerIdAndClientRequestId(Long ownerId, String requestId);
    Optional<SupportInquiry> findByGuestSessionIdAndClientRequestId(Long guestId, String requestId);
    List<SupportInquiry> findByGuestSessionIdAndInquiryIdLessThanOrderByInquiryIdDesc(Long guestId, Long before, Pageable page);
    long countByGuestSessionIdAndCreatedAtAfter(Long guestId, LocalDateTime since);
    List<SupportInquiry> findByOwnerIdAndDraftIdOrderByInquiryIdDesc(Long ownerId, Long draftId, Pageable page);
    List<SupportInquiry> findByOwnerIdAndInquiryIdLessThanOrderByInquiryIdDesc(Long ownerId, Long before, Pageable page);
    Page<SupportInquiry> findByOwnerId(Long ownerId, Pageable page);
    @Query("""
            select i from SupportInquiry i
            where i.ownerId = :owner and i.contentDeletedAt is null and i.contentExpiresAt > :now
              and (locate(lower(:query), lower(i.title)) > 0 or locate(lower(:query), lower(i.description)) > 0)
            """)
    Page<SupportInquiry> searchOwnedContent(@Param("owner") Long ownerId, @Param("query") String query,
                                           @Param("now") LocalDateTime now, Pageable page);
    List<SupportInquiry> findByInquiryIdLessThanAndStatusInOrderByInquiryIdDesc(Long before, List<SupportInquiryStatus> statuses, Pageable page);
    @Query("select count(i) from SupportInquiry i where i.ownerId=:owner and i.lastSubmittedAt>:since")
    long countByOwnerIdAndSharingAgreedAtAfter(@Param("owner") Long ownerId, @Param("since") LocalDateTime since);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from SupportInquiry i where i.inquiryId = :id")
    Optional<SupportInquiry> findForUpdate(@Param("id") Long id);

    @Query("select i.inquiryId from SupportInquiry i where i.imageS3Key is not null and i.imageDeletedAt is null and "
            + "(i.imageExpiresAt <= :now or (i.status in (shop.esjh.memoryjar.enums.support.SupportInquiryStatus.COPY_FAILED, "
            + "shop.esjh.memoryjar.enums.support.SupportInquiryStatus.COPYING) and i.updatedAt <= :cutoff)) order by i.inquiryId")
    List<Long> findImageCleanupIds(@Param("now") LocalDateTime now, @Param("cutoff") LocalDateTime cutoff, Pageable page);
    @Query("select i.inquiryId from SupportInquiry i where i.contentDeletedAt is null and i.contentExpiresAt <= :now order by i.inquiryId")
    List<Long> findContentCleanupIds(@Param("now") LocalDateTime now, Pageable page);
}
