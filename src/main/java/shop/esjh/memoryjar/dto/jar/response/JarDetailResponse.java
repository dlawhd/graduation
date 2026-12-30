// 저금통 상세 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.jar.response;

import shop.esjh.memoryjar.enums.jar.JarLockLevel;
import shop.esjh.memoryjar.enums.jar.JarOpenMode;
import shop.esjh.memoryjar.enums.jar.JarRole;
import shop.esjh.memoryjar.enums.jar.JarScenery;
import shop.esjh.memoryjar.enums.jar.JarTheme;

import java.time.OffsetDateTime;

// 저금통 하나를 눌렀을 때 나오는 자세한 설명 카드
public record JarDetailResponse(
        Long jarId,
        String name,
        String description,
        JarTheme theme,
        Long ownerId,
        int memberCount,
        int maxMembers,
        OffsetDateTime openAt,
        JarOpenMode openMode,
        JarLockLevel lockLevel,
        boolean isOpen,
        JarRole myRole,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        JarDesignResponse design,
        JarScenery scenery,
        boolean favorite
) {
}
