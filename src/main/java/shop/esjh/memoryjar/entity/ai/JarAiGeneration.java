// 저금통 디자인용 AI 이미지 생성 정보를 관리한다.
package shop.esjh.memoryjar.entity.ai;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import shop.esjh.memoryjar.enums.ai.JarAiGenerationErrorCode;
import shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus;
import shop.esjh.memoryjar.enums.ai.JarAiProvider;
import shop.esjh.memoryjar.enums.ai.JarAiStyle;

import java.time.LocalDateTime;

/**
 * 하나의 Draft에서 AI에게 요청한 후보 이미지 생성 기록이다.
 * 외부 AI 호출 자체는 트랜잭션 밖에서 수행하고, 이 Entity에는 요청의 재현 정보와 결과만 저장한다.
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(name = "jar_ai_generations")
public class JarAiGeneration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "generation_id")
    private Long generationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "draft_id", nullable = false)
    private JarDesignDraft draft;

    @Enumerated(EnumType.STRING)
    @Column(name = "ai_style", nullable = false, length = 30)
    private JarAiStyle aiStyle;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private JarAiGenerationStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "ai_provider", nullable = false, length = 40)
    private JarAiProvider aiProvider;

    @Column(name = "ai_model", nullable = false, length = 150)
    private String aiModel;

    @Column(name = "prompt_version", nullable = false, length = 100)
    private String promptVersion;

    @Column(name = "seed")
    private Long seed;

    @Column(name = "reference_image_version", length = 50)
    private String referenceImageVersion;

    @Column(name = "postprocess_version", length = 50)
    private String postprocessVersion;

    @Column(name = "generated_s3_key", length = 512)
    private String generatedS3Key;

    @Column(name = "s3_deleted_at")
    private LocalDateTime s3DeletedAt;

    // 업로드 전에 커밋하는 재삭제 기록이다. FAILED의 generatedS3Key=NULL 계약은 유지한다.
    @Column(name = "candidate_upload_s3_key", length = 512)
    private String candidateUploadS3Key;

    @Column(name = "candidate_cleanup_at")
    private LocalDateTime candidateCleanupAt;

    // 업로드할 후보의 저장 위치를 미리 기록한다.
    public void reserveCandidateUpload(String key) {
        if (status != JarAiGenerationStatus.PROCESSING || candidateUploadS3Key != null || key == null || key.isBlank()) {
            throw new IllegalStateException("진행 중인 후보의 업로드는 한 번만 예약할 수 있습니다.");
        }
        candidateUploadS3Key = key;
    }

    /** 실제 삭제 성공 뒤에만 기록하며 성공 후보는 이 실패 정리 경로로 삭제하지 않는다. */
    public void markFailedCandidateCleaned(LocalDateTime now) {
        if (status != JarAiGenerationStatus.FAILED || candidateUploadS3Key == null) {
            throw new IllegalStateException("예약된 실패 후보만 정리 완료 처리할 수 있습니다.");
        }
        candidateCleanupAt = now;
    }

    @Enumerated(EnumType.STRING)
    @Column(name = "error_code", length = 50)
    private JarAiGenerationErrorCode errorCode;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Builder
    private JarAiGeneration(JarDesignDraft draft, JarAiStyle aiStyle, JarAiProvider aiProvider,
                            String aiModel, String promptVersion, Long seed,
                            String referenceImageVersion, String postprocessVersion) {
        this.draft = draft;
        this.aiStyle = aiStyle;
        this.status = JarAiGenerationStatus.PROCESSING;
        this.aiProvider = aiProvider;
        this.aiModel = aiModel;
        this.promptVersion = promptVersion;
        this.seed = seed;
        this.referenceImageVersion = referenceImageVersion;
        this.postprocessVersion = postprocessVersion;
    }

    // 생성에 성공한 후보 중 실제로 선택할 수 있는지 확인한다.
    public boolean isSelectableSucceededCandidate() {
        return status == JarAiGenerationStatus.SUCCEEDED
                && generatedS3Key != null && !generatedS3Key.isBlank()
                && s3DeletedAt == null;
    }

    /** 후보 파일 저장까지 끝난 PROCESSING 시도만 성공 상태로 전환한다. */
    public void markSucceeded(String generatedS3Key, LocalDateTime completedAt) {
        if (status != JarAiGenerationStatus.PROCESSING) {
            throw new IllegalStateException("PROCESSING 상태의 AI 후보만 성공 처리할 수 있습니다.");
        }
        this.status = JarAiGenerationStatus.SUCCEEDED;
        this.generatedS3Key = generatedS3Key;
        this.s3DeletedAt = null;
        this.errorCode = null;
        this.errorMessage = null;
        this.completedAt = completedAt;
    }

    /** 아직 진행 중인 시도만 실패로 종료해 늦은 응답이 종료 상태를 되돌리지 못하게 한다. */
    public void markFailed(JarAiGenerationErrorCode errorCode, String errorMessage, LocalDateTime completedAt) {
        if (status != JarAiGenerationStatus.PROCESSING) {
            throw new IllegalStateException("PROCESSING 상태의 AI 후보만 실패 처리할 수 있습니다.");
        }
        this.status = JarAiGenerationStatus.FAILED;
        this.generatedS3Key = null;
        this.s3DeletedAt = null;
        this.errorCode = errorCode;
        this.errorMessage = errorMessage;
        this.completedAt = completedAt;
    }

    /** 종료된 Draft의 임시 후보 파일을 실제로 삭제한 뒤에만 삭제 완료 시각을 기록한다. */
    public void markS3Deleted(LocalDateTime deletedAt) {
        if (status != JarAiGenerationStatus.SUCCEEDED || generatedS3Key == null || generatedS3Key.isBlank()) {
            throw new IllegalStateException("성공한 AI 후보만 S3 삭제 완료 처리할 수 있습니다.");
        }
        if (s3DeletedAt != null) {
            throw new IllegalStateException("이미 S3 삭제 완료 처리된 AI 후보입니다.");
        }
        this.s3DeletedAt = deletedAt;
    }
}
