// 초대코드 발급 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.jar.response;

import java.time.OffsetDateTime;

// 초대장 만들기 완료! 이 코드와 링크를 써!
public record JarInviteCreateResponse(
        Long inviteId,
        Long jarId,
        String code,
        String inviteLink,
        OffsetDateTime expiresAt,
        Integer maxUses,
        Integer usedCount,
        boolean isActive,
        OffsetDateTime createdAt
) {
}