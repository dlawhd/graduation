// 파일 업로드 요청과 저장 상태 정보를 관리한다.
package shop.esjh.memoryjar.entity.file;

import shop.esjh.memoryjar.entity.BaseEntity;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.enums.file.FilePurpose;
import shop.esjh.memoryjar.enums.file.FileUploadStatus;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;
import java.time.ZoneId;

// 파일 업로드 진행 상태를 저장
// 실제 파일은 S3에 있고, DB에는 "누가", "무슨 용도로", "어떤 s3Key로", "완료됐는지"만 기록
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "file_uploads")
@SQLDelete(sql = "UPDATE file_uploads SET deleted_at = NOW(6) WHERE upload_id = ?")
@SQLRestriction("deleted_at IS NULL")
public class FileUpload extends BaseEntity {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "upload_id")
    private Long id;

    // 이 파일을 발급받은 사용자
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    // NOTE / PROFILE / JAR 같은 파일 목적
    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false, length = 30)
    private FilePurpose purpose;

    // PRESIGNED / COMPLETED / CONSUMED
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private FileUploadStatus status;

    // S3 안의 실제 경로
    @Column(name = "s3_key", nullable = false, unique = true, length = 500)
    private String s3Key;

    // 기존 컬럼 이름은 유지하지만, 새 예약에는 공개 저장소 주소 대신 보호된 API 경로를 저장한다.
    @Column(name = "public_url", nullable = false, length = 1000)
    private String publicUrl;

    /** DB 번호가 발급된 뒤 보호 주소를 확정한다. IDENTITY 방식이므로 같은 짧은 예약 트랜잭션에서 한 번 갱신한다. */
    public void useProtectedReadPath() {
        if (id == null) throw new IllegalStateException("저장된 업로드만 읽기 주소를 확정할 수 있습니다.");
        this.publicUrl = "/api/v1/files/uploads/" + id + "/content";
    }

    // 이미지/png, 영상/mp4 같은 타입
    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    // 파일 크기
    @Column(name = "size", nullable = false)
    private Long size;

    // complete 성공 시각
    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    // note에 연결해서 "이미 사용 완료" 처리한 시각
    @Column(name = "consumed_at")
    private LocalDateTime consumedAt;

    @Column(name = "unused_cleanup_after")
    private LocalDateTime unusedCleanupAfter;

    @Column(name = "unused_cleaned_at", updatable = false)
    private LocalDateTime unusedCleanedAt;

    @Column(name = "staging_cleanup_after", updatable = false)
    private LocalDateTime stagingCleanupAfter;

    @Column(name = "staging_cleaned_at", updatable = false)
    private LocalDateTime stagingCleanedAt;

    /** 서명 만료 뒤에도 진행 중인 완료 요청을 위해 10분을 더 기다린다. */
    public void scheduleStagingCleanup(java.time.OffsetDateTime expiresAt) {
        this.stagingCleanupAfter = expiresAt.atZoneSameInstant(KST).toLocalDateTime().plusMinutes(10);
    }

    @Builder
    public FileUpload(
            User user,
            FilePurpose purpose,
            FileUploadStatus status,
            String s3Key,
            String publicUrl,
            String contentType,
            Long size
    ) {
        this.user = user;
        this.purpose = purpose;
        this.status = status;
        this.s3Key = s3Key;
        this.publicUrl = publicUrl;
        this.contentType = contentType;
        this.size = size;
    }

    // 업로드 완료로 바꿀 때 쓰는 메서드
    public void markCompleted() {
        this.status = FileUploadStatus.COMPLETED;
        this.completedAt = LocalDateTime.now(KST);
        this.unusedCleanupAfter = completedAt.plusDays(7);
    }

    // note 등에 연결해서 다시 못 쓰게 막을 때 쓰는 메서드
    public void markConsumed() {
        this.status = FileUploadStatus.CONSUMED;
        this.consumedAt = LocalDateTime.now(KST);
    }
}
