// 저금통 설정 변경 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.jar.response;

import java.time.OffsetDateTime;

// 저금통 수정이 끝난 뒤 돌려주는 응답
public record JarUpdateResponse(
        Long jarId,
        OffsetDateTime updatedAt
) {
}
