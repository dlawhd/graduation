// 선택한 조건으로 AI 이미지 생성을 시작할 입력값을 받는다.
package shop.esjh.memoryjar.dto.ai.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import shop.esjh.memoryjar.enums.ai.JarAiStyle;

/** 서버 Catalog에 있는 스타일만 지정하며 Prompt와 버전은 클라이언트가 제출하지 않는다. */
public record JarAiGenerationCreateRequest(@NotNull JarAiStyle style, Long seed) {
    /** 이전 네온 후보는 읽을 수 있지만 새 생성 요청은 받지 않는다. */
    @AssertTrue(message = "네온 드로잉은 더 이상 생성할 수 없어요.")
    public boolean isStyleAvailable() {
        return style != JarAiStyle.NEON_DRAWING;
    }
}
