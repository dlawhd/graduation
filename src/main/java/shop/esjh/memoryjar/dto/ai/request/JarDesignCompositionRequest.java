// 외형과 사진을 조합한 디자인 설정을 받고 조합이 유효한지 확인한다.
package shop.esjh.memoryjar.dto.ai.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.AssertTrue;
import shop.esjh.memoryjar.dto.ai.JarPhotoFrameValue;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;

/** 본체와 사진 배치를 원자적으로 저장한다. bodyStyle=null은 기본 테마가 아닌 '이미지만 사용'이다. */
public record JarDesignCompositionRequest(JarBodyStyle bodyStyle, @Valid JarPhotoFrameValue photoFrame,
        @NotNull JarDraftDesignType expectedDesignType, Long expectedGenerationId,
        JarBodyStyle expectedBodyStyle, @Valid JarPhotoFrameValue expectedPhotoFrame) {
    // 함께 전달된 디자인 설정이 서로 모순되지 않는지 검사한다.
    @AssertTrue(message="저금통 모양과 사진 배치를 함께 지정하거나 모두 비워주세요.")
    public boolean isCompositionConsistent() { return (bodyStyle == null) == (photoFrame == null); }
}
