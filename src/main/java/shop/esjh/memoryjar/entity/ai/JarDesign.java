// 확정한 저금통 디자인 정보를 관리한다.
package shop.esjh.memoryjar.entity.ai;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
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
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.enums.ai.JarDesignType;
import shop.esjh.memoryjar.enums.ai.JarSlotStyle;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 최종 생성된 Jar에 연결된 영구 커스텀 디자인이다. DEFAULT Jar는 이 Entity를 만들지 않는다.
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(name = "jar_designs")
public class JarDesign {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "jar_design_id")
    private Long jarDesignId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "jar_id", nullable = false, unique = true)
    private Jar jar;

    @Enumerated(EnumType.STRING)
    @Column(name = "design_type", nullable = false, length = 20)
    private JarDesignType designType;

    @Column(name = "final_s3_key", length = 512)
    private String finalS3Key;

    /** 임시 Draft 정리와 무관하게 보존하는 영구 테두리 PNG다. */
    @Column(name="body_artwork_s3_key",length=512,updatable=false)
    private String bodyArtworkS3Key;

    /** 확정한 본체는 이미지와 별도 보관해 모든 Jar 화면이 같은 모양을 사용한다. */
    @Enumerated(EnumType.STRING)
    @Column(name = "body_style", length = 30, updatable = false)
    private JarBodyStyle bodyStyle;

    @jakarta.persistence.Convert(converter = CustomJarBodyConverter.class)
    @Column(name = "custom_body_json", columnDefinition = "TEXT", updatable = false)
    private shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody;

    @Embedded
    private JarPhotoFrame photoFrame;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "selected_generation_id", unique = true)
    private JarAiGeneration selectedGeneration;

    @Column(name = "slot_center_x", nullable = false, precision = 6, scale = 5)
    private BigDecimal slotCenterX;

    @Column(name = "slot_center_y", nullable = false, precision = 6, scale = 5)
    private BigDecimal slotCenterY;

    @Column(name = "slot_size_ratio", nullable = false, precision = 6, scale = 5)
    private BigDecimal slotSizeRatio;

    @Enumerated(EnumType.STRING)
    @Column(name = "slot_style", nullable = false, length = 20)
    private JarSlotStyle slotStyle;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Builder
    private JarDesign(Jar jar, JarDesignType designType, String finalS3Key,
                      JarAiGeneration selectedGeneration, BigDecimal slotCenterX,
                      BigDecimal slotCenterY, BigDecimal slotSizeRatio, JarSlotStyle slotStyle, JarBodyStyle bodyStyle,
                      JarPhotoFrame photoFrame, shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody, String bodyArtworkS3Key) {
        this.jar = jar;
        this.designType = designType;
        this.finalS3Key = finalS3Key;
        this.selectedGeneration = selectedGeneration;
        this.slotCenterX = slotCenterX;
        this.slotCenterY = slotCenterY;
        this.slotSizeRatio = slotSizeRatio;
        this.slotStyle = JarSlotStyle.orDefault(slotStyle);
        this.bodyStyle = bodyStyle;
        this.photoFrame = photoFrame;
        this.customBody = customBody;
        this.bodyArtworkS3Key=bodyArtworkS3Key;
    }
}
