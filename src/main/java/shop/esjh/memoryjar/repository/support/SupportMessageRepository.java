// 문의 대화 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.support;

import org.springframework.data.jpa.repository.*;
import org.springframework.data.domain.Pageable;
import shop.esjh.memoryjar.entity.support.SupportMessage;
import java.util.*;

/** 대화는 문의 번호와 메시지 번호 인덱스로 필요한 페이지만 조회한다. */
public interface SupportMessageRepository extends JpaRepository<SupportMessage, Long> {
    // 같은 문의에 중복 전송된 메시지가 있는지 확인한다.
    Optional<SupportMessage> findByInquiryIdAndClientRequestId(Long inquiryId, String requestId);
    // 기준 메시지보다 앞선 대화를 최신순으로 읽는다.
    List<SupportMessage> findByInquiryIdAndMessageIdLessThanOrderByMessageIdDesc(Long inquiryId, Long before, Pageable page);
    // 선택한 문의의 메시지 수를 센다.
    long countByInquiryId(Long inquiryId);
    // 문의 이력을 남기고 대화 본문만 비운다.
    @Modifying @Query("update SupportMessage m set m.content='' where m.inquiryId=:id")
    int redactByInquiryId(@org.springframework.data.repository.query.Param("id") Long id);
}
