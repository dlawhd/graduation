// 문의 대화 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.support;

import shop.esjh.memoryjar.entity.support.SupportMessage;
import java.time.LocalDateTime;
import java.util.List;

/** 대화에는 계정 식별자·쿠키·사진 주소를 포함하지 않고 역할과 내용만 표시한다. */
public record SupportMessageResponse(Long messageId, String role, String content, LocalDateTime createdAt) {
    // 문의 대화 한 건을 응답 형식으로 변환한다.
    public static SupportMessageResponse from(SupportMessage m) {
        return new SupportMessageResponse(m.getMessageId(), m.getAuthorRole(), m.getContent(), m.getCreatedAt());
    }
    // 한 번에 조회한 대화와 이전 메시지 조회 기준을 나타낸다.
    public record MessagePage(List<SupportMessageResponse> items, Long nextBefore) { }
}
