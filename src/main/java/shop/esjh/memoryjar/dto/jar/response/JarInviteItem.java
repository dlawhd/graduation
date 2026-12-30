// 목록에 표시할 초대코드 한 건의 사용 조건을 담는다.
package shop.esjh.memoryjar.dto.jar.response;

import java.time.OffsetDateTime;

// 초대코드 목록에서 초대장 1개의 정보
public record JarInviteItem(
        Long inviteId,
        String code,
        OffsetDateTime expiresAt,
        OffsetDateTime revokedAt,
        Integer maxUses,
        Integer usedCount,
        boolean isActive,
        Long createdBy,
        OffsetDateTime createdAt
) {
}