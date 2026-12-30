// 작업 중인 저금통 디자인 초안 정보를 관리한다.
package shop.esjh.memoryjar.entity.ai;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.AttributeOverrides;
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
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;
import shop.esjh.memoryjar.enums.ai.JarDraftStatus;
import shop.esjh.memoryjar.enums.ai.JarSlotStyle;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Jar를 만들기 전 사용자가 원본 이미지와 최종 후보를 고르는 작업 초안이다.
 * Draft는 AI 생성과 후보 선택의 공통 잠금 대상이므로, 서비스에서 잠금 조회 후 상태를 바꾼다.
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(name = "jar_design_drafts")
public class JarDesignDraft {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "draft_id")
    private Long draftId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(name = "original_s3_key", length = 512)
    private String originalS3Key;

    /** 원본/AI 입력과 분리한 테두리 PNG다. 종료 시 원본과 함께 삭제가 완료되어야 정리 완료로 기록한다. */
    @Column(name="body_artwork_s3_key",length=512)
    private String bodyArtworkS3Key;

    /** 생성 전에는 본체/이미지 단독 모드를 바꿀 수 있다. 완성한 Jar에는 적용하지 않는다. */
    @Enumerated(EnumType.STRING)
    @Column(name = "body_style", length = 30)
    private JarBodyStyle bodyStyle;

    @jakarta.persistence.Convert(converter = CustomJarBodyConverter.class)
    @Column(name = "custom_body_json", columnDefinition = "TEXT")
    private shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody;

    @Embedded
    private JarPhotoFrame photoFrame;

    /** 흰색 정규화 여백을 제외한 실제 원본 영역. AI 입력 원본은 그대로 보존한다. */
    @Embedded
    @AttributeOverrides({
        @AttributeOverride(name="x", column=@Column(name="original_x", precision=7, scale=6)),
        @AttributeOverride(name="y", column=@Column(name="original_y", precision=7, scale=6)),
        @AttributeOverride(name="width", column=@Column(name="original_width", precision=7, scale=6)),
        @AttributeOverride(name="height", column=@Column(name="original_height", precision=7, scale=6)),
        @AttributeOverride(name="fit", column=@Column(name="original_fit", length=10))
    })
    private JarPhotoFrame originalContentFrame;

    /** AI 후보를 바꿔도 원본에서 사용자가 고른 장면은 잃지 않는다. AI 출력의 배치와 구분해서 저장한다. */
    @Embedded
    @AttributeOverrides({
        @AttributeOverride(name="x", column=@Column(name="ai_input_x", precision=7, scale=6)),
        @AttributeOverride(name="y", column=@Column(name="ai_input_y", precision=7, scale=6)),
        @AttributeOverride(name="width", column=@Column(name="ai_input_width", precision=7, scale=6)),
        @AttributeOverride(name="height", column=@Column(name="ai_input_height", precision=7, scale=6)),
        @AttributeOverride(name="fit", column=@Column(name="ai_input_fit", length=10))
    })
    private JarPhotoFrame aiInputPhotoFrame;

    @Column(name = "original_s3_deleted_at")
    private LocalDateTime originalS3DeletedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "selected_design_type", length = 20)
    private JarDraftDesignType selectedDesignType;

    /* 복합 FK의 같은 Draft 보장은 DB가, 성공 후보 여부는 서비스가 확인한다. */
    @Column(name = "selected_generation_id")
    private Long selectedGenerationId;

    /** 선택 이미지 위에서 사용자가 그린 배경 제거 외곽선의 JSON이다. */
    @Column(name = "cutout_path_json", columnDefinition = "MEDIUMTEXT")
    private String cutoutPathJson;

    @Column(name = "slot_center_x", precision = 6, scale = 5)
    private BigDecimal slotCenterX;

    @Column(name = "slot_center_y", precision = 6, scale = 5)
    private BigDecimal slotCenterY;

    @Column(name = "slot_size_ratio", precision = 6, scale = 5)
    private BigDecimal slotSizeRatio;

    @Enumerated(EnumType.STRING)
    @Column(name = "slot_style", nullable = false, length = 20)
    private JarSlotStyle slotStyle = JarSlotStyle.CAPSULE;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private JarDraftStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "finalized_jar_id")
    private Jar finalizedJar;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Builder
    private JarDesignDraft(User owner, String originalS3Key, LocalDateTime expiresAt, JarBodyStyle bodyStyle) {
        this.owner = owner;
        this.originalS3Key = originalS3Key;
        this.bodyStyle = bodyStyle;
        this.expiresAt = expiresAt;
        this.status = JarDraftStatus.ACTIVE;
    }

    /** 새 초안에서 선택한 본체 자체를 디자인으로 사용한다. */
    public void selectBodyOnly() {
        if (bodyStyle == null || originalS3Key != null || selectedDesignType != null) {
            throw new IllegalStateException("본체만 사용하는 새 초안에만 적용할 수 있습니다.");
        }
        selectedDesignType = JarDraftDesignType.BODY_ONLY;
    }

    /**
     * AI 후보를 현재 선택으로 기록하고, 이전 후보의 좌표가 새 이미지에 남지 않도록 Slot을 비운다.
     */
    public void selectAiGeneration(Long generationId) {
        this.selectedDesignType = JarDraftDesignType.AI;
        this.selectedGenerationId = generationId;
        clearSlot();
        clearCutout();
        this.photoFrame = null;
    }

    /** 원본 이미지를 현재 선택으로 기록하고, 기존 Slot을 비운다. */
    public void selectOriginal() {
        this.selectedDesignType = JarDraftDesignType.ORIGINAL;
        this.selectedGenerationId = null;
        clearSlot();
        clearCutout();
        this.photoFrame = bodyStyle == null ? null : aiInputPhotoFrame;
    }

    /**
     * 기존 기본 Jar 흐름으로 돌아갈 때 선택 후보와 Slot을 모두 제거한다.
     * DEFAULT는 커스텀 이미지가 아니므로 Slot을 남기면 안 된다.
     */
    public void selectDefault() {
        this.selectedDesignType = JarDraftDesignType.DEFAULT;
        this.selectedGenerationId = null;
        clearSlot();
        clearCutout();
        this.photoFrame = null;
    }

    /** ORIGINAL 또는 AI 이미지 위에 표시할 Slot의 정규화된 위치와 크기를 저장한다. */
    public void updateSlot(BigDecimal centerX, BigDecimal centerY, BigDecimal sizeRatio) {
        this.slotCenterX = centerX;
        this.slotCenterY = centerY;
        this.slotSizeRatio = sizeRatio;
    }

    /** 좌표 저장과 같은 잠금·트랜잭션 안에서 투입구 모양을 저장한다. */
    public void updateSlotStyle(JarSlotStyle style) {
        this.slotStyle = JarSlotStyle.orDefault(style);
    }

    /** 현재 선택 이미지에 적용할 배경 제거 외곽선을 저장하거나 비운다. */
    public void updateCutoutPathJson(String cutoutPathJson) {
        this.cutoutPathJson = cutoutPathJson;
    }

    /** 본체/사진 배치는 한 잠금 안에서 교체하고 옛 좌표와 투명 외곽선은 새 배치에 재사용하지 않는다. */
    public void updateComposition(JarBodyStyle bodyStyle, JarPhotoFrame frame) {
        this.bodyStyle = bodyStyle;
        this.photoFrame = frame;
        if (bodyStyle == null) this.aiInputPhotoFrame = null;
        else if (selectedDesignType == JarDraftDesignType.ORIGINAL) this.aiInputPhotoFrame = frame;
        clearSlot();
        clearCutout();
    }

    // 원본 이미지에서 실제 내용이 차지하는 범위를 기록한다.
    public void setOriginalContentFrame(JarPhotoFrame frame) { this.originalContentFrame = frame; }

    /** 원본/AI 후보 선택과 무관하게 직접 만든 틀을 유지한다. */
    public void setCustomBody(shop.esjh.memoryjar.dto.ai.CustomJarBodyValue value) { this.customBody = value; }
    // 저금통 외형 그림의 저장소 키를 기록한다.
    public void setBodyArtworkS3Key(String key) { this.bodyArtworkS3Key=key; }

    /** 의미 있는 사용자 편집이 끝났을 때만 Draft의 유효 기간을 새로 계산한다. */
    public void extendExpiration(LocalDateTime expiresAt) {
        this.expiresAt = expiresAt;
    }

    // 이전 투입구 설정을 초기화한다.
    private void clearSlot() {
        this.slotCenterX = null;
        this.slotCenterY = null;
        this.slotSizeRatio = null;
        this.slotStyle = JarSlotStyle.CAPSULE;
    }

    // 기존 배경 제거 설정을 비운다.
    private void clearCutout() {
        this.cutoutPathJson = null;
    }

    // 초안을 만든 회원인지 확인한다.
    public boolean isOwner(Long userId) {
        return owner != null && owner.getId().equals(userId);
    }

    // 작업을 계속할 수 있는 상태와 만료 시각을 함께 확인한다.
    public boolean isActiveAndNotExpired(LocalDateTime now) {
        return status == JarDraftStatus.ACTIVE && expiresAt.isAfter(now);
    }

    // 사용자 지정 디자인 선택 여부를 확인한다.
    public boolean hasCustomDesignSelection() {
        return selectedDesignType == JarDraftDesignType.ORIGINAL
                || selectedDesignType == JarDraftDesignType.AI;
    }

    /** 소유자가 삭제한 미완성 작업을 종료한다. 실제 파일 삭제는 정리 작업에서 재확인한다. */
    public void markAbandoned() {
        if (status != JarDraftStatus.ACTIVE) throw new IllegalStateException("활성 초안만 삭제할 수 있습니다.");
        this.status = JarDraftStatus.ABANDONED;
    }

    /** 만료 시각이 지난 ACTIVE Draft를 종료한다. PROCESSING 존재 여부 검사는 Service가 먼저 한다. */
    public void markExpired() {
        if (status != JarDraftStatus.ACTIVE) {
            throw new IllegalStateException("ACTIVE 상태의 Draft만 만료 처리할 수 있습니다.");
        }
        this.status = JarDraftStatus.EXPIRED;
    }

    /** 종료 Draft 원본을 실제로 삭제한 뒤에만 DB에 삭제 시각을 남긴다. */
    public void markOriginalS3Deleted(LocalDateTime deletedAt) {
        if (!isTerminal()) {
            throw new IllegalStateException("종료된 Draft 원본만 S3 삭제 완료 처리할 수 있습니다.");
        }
        if (originalS3DeletedAt != null) {
            throw new IllegalStateException("이미 원본 S3 삭제 완료 처리된 Draft입니다.");
        }
        this.originalS3DeletedAt = deletedAt;
    }

    /** Jar와 필요한 JarDesign을 같은 트랜잭션으로 만든 뒤 Draft를 더 이상 수정하지 못하게 종료한다. */
    public void markFinalized(Jar jar) {
        if (status != JarDraftStatus.ACTIVE || selectedDesignType == null || jar == null) {
            throw new IllegalStateException("활성 상태이며 최종 디자인이 선택된 Draft만 최종화할 수 있습니다.");
        }
        this.status = JarDraftStatus.FINALIZED;
        this.finalizedJar = jar;
    }

    // 추가 작업 없이 끝난 초안인지 판별한다.
    public boolean isTerminal() {
        return status == JarDraftStatus.FINALIZED
                || status == JarDraftStatus.ABANDONED
                || status == JarDraftStatus.EXPIRED;
    }
}
