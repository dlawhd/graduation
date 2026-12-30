// 편집을 다시 시작할 수 있도록 초안의 현재 설정과 후보 내역을 전달한다.
package shop.esjh.memoryjar.dto.ai.response;

import shop.esjh.memoryjar.enums.ai.*;
import shop.esjh.memoryjar.dto.ai.JarDesignCutoutPoint;
import shop.esjh.memoryjar.dto.ai.JarPhotoFrameValue;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Draft 화면에 필요한 상태·선택·후보 메타데이터만 반환하며 비공개 S3 Key는 포함하지 않는다. */
public record JarDesignDraftDetailResponse(Long draftId, JarDraftStatus status, JarDraftDesignType selectedDesignType,
        Long selectedGenerationId, BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio,
        List<JarDesignCutoutPoint> cutoutPoints, List<List<JarDesignCutoutPoint>> cutoutRegions,
        LocalDateTime expiresAt, Long finalizedJarId, List<GenerationItem> generations, JarSlotStyle slotStyle,
        JarBodyStyle bodyStyle, JarPhotoFrameValue photoFrame, JarPhotoFrameValue originalContentFrame,
        JarPhotoFrameValue aiInputPhotoFrame, shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody, boolean bodyArtworkAvailable) {
    // 초안에 속한 이미지 후보 한 건을 나타낸다.
    public record GenerationItem(Long generationId, JarAiStyle style, JarAiGenerationStatus status,
                                 JarAiGenerationErrorCode errorCode, LocalDateTime completedAt) { }
}
