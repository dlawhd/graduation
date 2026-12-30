// 투입구의 위치와 크기가 디자인 안에서 허용되는지 검사한다.
package shop.esjh.memoryjar.service.ai;

import java.math.BigDecimal;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.enums.ai.JarSlotStyle;

/** 정사각형 이미지의 슬롯 크기 계약을 저장·최종화에서 동일하게 검증한다. */
public final class JarSlotGeometry {
    private static final BigDecimal MIN_WIDTH = new BigDecimal("0.12");
    private static final BigDecimal WIDTH_RANGE = new BigDecimal("0.16");
    private static final BigDecimal TWO = new BigDecimal("2");

    private JarSlotGeometry() { }

    /** 너비 = 이미지 너비 × (0.12 + 0.16 × ratio), 높이 = 너비 / 3.5. */
    public static void validate(BigDecimal centerX, BigDecimal centerY, BigDecimal sizeRatio) {
        validate(centerX, centerY, sizeRatio, JarSlotStyle.CAPSULE);
    }

    /** 저장한 모양의 도면 비율로 높이를 검사한다. 이전 ID의 경계는 바꾸지 않는다. */
    public static void validate(BigDecimal centerX, BigDecimal centerY, BigDecimal sizeRatio, JarSlotStyle style) {
        validateValue(centerX);
        validateValue(centerY);
        if (sizeRatio == null || sizeRatio.scale() > 5 || sizeRatio.compareTo(new BigDecimal("-0.5")) < 0 || sizeRatio.compareTo(BigDecimal.ONE) > 0)
            throw new ApiException(AiDraftErrorCode.DRAFT_SLOT_INVALID);
        BigDecimal width = MIN_WIDTH.add(WIDTH_RANGE.multiply(sizeRatio));
        BigDecimal aspectRatio = JarSlotStyle.orDefault(style).aspectRatio();
        // 나눗셈의 반올림 오차 없이 슬롯 양 끝이 이미지 내부인지 비교한다.
        if (centerX.multiply(TWO).compareTo(width) < 0
                || BigDecimal.ONE.subtract(centerX).multiply(TWO).compareTo(width) < 0
                || centerY.multiply(TWO).multiply(aspectRatio).compareTo(width) < 0
                || BigDecimal.ONE.subtract(centerY).multiply(TWO).multiply(aspectRatio).compareTo(width) < 0) {
            throw new ApiException(AiDraftErrorCode.DRAFT_SLOT_OUT_OF_BOUNDS);
        }
    }

    // 투입구 위치와 크기가 허용 범위 안에 있는지 검사한다.
    private static void validateValue(BigDecimal value) {
        if (value == null || value.scale() > 5
                || value.compareTo(BigDecimal.ZERO) < 0 || value.compareTo(BigDecimal.ONE) > 0) {
            throw new ApiException(AiDraftErrorCode.DRAFT_SLOT_INVALID);
        }
    }
}
