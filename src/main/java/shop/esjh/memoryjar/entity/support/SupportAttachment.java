// 문의 첨부 파일 정보를 관리한다.
package shop.esjh.memoryjar.entity.support;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

/** 첨부 저장 전 목적 키를 먼저 기록한다. 저장 결과를 모르는 실패도 정리 작업이 추적할 수 있다. */
@Entity @Getter @NoArgsConstructor(access = AccessLevel.PROTECTED) @Table(name = "support_attachments")
public class SupportAttachment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long attachmentId;
    @Column(nullable=false) private Long inquiryId;
    @Column(nullable=false,length=36,columnDefinition="CHAR(36)") private String clientRequestId;
    private Long authorId;
    private Long guestSessionId;
    @Column(nullable=false,length=512,unique=true) private String storageKey;
    @Column(nullable=false,length=12) private String status;
    private Long byteSize;
    @Column(nullable=false) private LocalDateTime expiresAt;
    @Column(nullable=false) private LocalDateTime createdAt;
    private LocalDateTime deletedAt;
    public SupportAttachment(Long inquiryId,String requestId,Long authorId,Long guestId,String key,LocalDateTime expiry,LocalDateTime now) {
        this.inquiryId=inquiryId;clientRequestId=requestId;this.authorId=authorId;guestSessionId=guestId;
        storageKey=key;expiresAt=expiry;createdAt=now;status="UPLOADING";
    }
    // 업로드가 끝난 첨부를 열람 가능한 상태로 바꾼다.
    public void ready(long bytes) { status="READY";byteSize=bytes; }
    // 첨부 처리 실패를 기록한다.
    public void fail() { if ("UPLOADING".equals(status)) status="FAILED"; }
    // 첨부 삭제가 끝났음을 표시한다.
    public void deleted(LocalDateTime now) { deletedAt=now; }
}
