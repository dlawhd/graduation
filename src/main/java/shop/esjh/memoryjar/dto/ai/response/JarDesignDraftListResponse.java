// 이어서 편집할 수 있는 초안의 요약 목록과 페이지 정보를 담는다.
package shop.esjh.memoryjar.dto.ai.response;

import java.time.OffsetDateTime;
import java.util.List;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;

/** 본인이 이어 만들 수 있는 디자인의 최소 정보만 담는다. */
public record JarDesignDraftListResponse(List<Item> items, int page, boolean hasNext, long totalElements) {
    // 목록에 표시할 개별 항목을 나타낸다.
    public record Item(Long draftId, JarBodyStyle bodyStyle, JarDraftDesignType selectedDesignType,
            OffsetDateTime updatedAt, OffsetDateTime expiresAt, OffsetDateTime createdAt,
            JarDesignDraftDetailResponse design) {
        public Item(Long draftId, JarBodyStyle bodyStyle, JarDraftDesignType selectedDesignType,
                OffsetDateTime updatedAt, OffsetDateTime expiresAt) {
            this(draftId, bodyStyle, selectedDesignType, updatedAt, expiresAt, null, null);
        }
    }
}
