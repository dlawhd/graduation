// 저금통 나가기 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.jar.response;

import java.time.OffsetDateTime;

// 어느 저금통에서, 언제 나갔는지
public record JarLeaveResponse(
        Long jarId,
        OffsetDateTime leftAt
) {
}