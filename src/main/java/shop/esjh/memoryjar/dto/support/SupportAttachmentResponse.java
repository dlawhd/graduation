// 문의 첨부 파일 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.support;

import shop.esjh.memoryjar.entity.support.SupportAttachment;
import java.time.LocalDateTime;

/** 첨부 목록에는 비공개 저장 키·파일명·서명 주소를 노출하지 않는다. */
public record SupportAttachmentResponse(Long attachmentId,String status,Long bytes,LocalDateTime expiresAt) {
    // 문의 첨부 정보에서 응답에 필요한 값만 추린다.
    public static SupportAttachmentResponse from(SupportAttachment a) {
        return new SupportAttachmentResponse(a.getAttachmentId(),a.getStatus(),a.getByteSize(),a.getExpiresAt());
    }
}
