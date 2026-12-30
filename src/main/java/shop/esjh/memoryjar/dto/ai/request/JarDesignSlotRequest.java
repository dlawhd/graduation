// 사용자가 조정한 투입구 설정을 전달한다.
package shop.esjh.memoryjar.dto.ai.request;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;
import shop.esjh.memoryjar.enums.ai.JarSlotStyle;

/** 커스텀 이미지 위 Slot의 정규화된 중심 좌표와 크기를 저장한다. */
public record JarDesignSlotRequest(@NotNull BigDecimal centerX, @NotNull BigDecimal centerY,
        @NotNull BigDecimal sizeRatio, JarDraftDesignType expectedDesignType, Long expectedGenerationId,
        JarSlotStyle slotStyle) { }
