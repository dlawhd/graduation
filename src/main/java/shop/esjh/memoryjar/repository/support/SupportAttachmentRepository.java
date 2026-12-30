// 문의 첨부 파일 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.support;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import shop.esjh.memoryjar.entity.support.SupportAttachment;
import java.time.LocalDateTime;
import java.util.*;

/** 첨부 목록/정리 후보는 제한된 건수만 조회하고 상태 변경은 문의 잠금 뒤에 수행한다. */
public interface SupportAttachmentRepository extends JpaRepository<SupportAttachment,Long> {
    // 같은 문의에 이미 등록한 첨부 요청인지 확인한다.
    Optional<SupportAttachment> findByInquiryIdAndClientRequestId(Long inquiryId,String requestId);
    // 삭제되지 않은 첨부 중 지정 상태에 해당하는 파일을 등록 순으로 읽는다.
    List<SupportAttachment> findByInquiryIdAndStatusAndDeletedAtIsNullOrderByAttachmentIdAsc(Long inquiryId,String status,Pageable page);
    // 삭제되지 않은 첨부를 상태별 조건에 맞춰 센다.
    long countByInquiryIdAndStatusInAndDeletedAtIsNull(Long inquiryId,List<String> states);
    // 만료되지 않은 준비 완료 첨부만 등록 순서대로 읽는다.
    @Query("select a from SupportAttachment a where a.inquiryId=:id and a.status='READY' and a.deletedAt is null and a.expiresAt>:now order by a.attachmentId")
    List<SupportAttachment> visible(@Param("id") Long id,@Param("now") LocalDateTime now,Pageable page);
    // 업로드 중인 파일을 포함해 남은 첨부 한도를 계산할 건수를 센다.
    @Query("select count(a) from SupportAttachment a where a.inquiryId=:id and a.status in ('UPLOADING','READY') and a.deletedAt is null and a.expiresAt>:now")
    long activeCount(@Param("id") Long id,@Param("now") LocalDateTime now);
    // 동시에 상태를 변경하지 않도록 첨부 행을 잠근다.
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select a from SupportAttachment a where a.attachmentId=:id")
    Optional<SupportAttachment> lock(@Param("id") Long id);
    // 만료되거나 정리가 필요한 첨부 번호를 한 묶음씩 찾는다.
    @Query("select a.attachmentId from SupportAttachment a where a.deletedAt is null and (a.expiresAt<=:now or (a.status<>'READY' and a.createdAt<=:cutoff)) order by a.attachmentId")
    List<Long> cleanupIds(@Param("now") LocalDateTime now,@Param("cutoff") LocalDateTime cutoff,Pageable page);
}
