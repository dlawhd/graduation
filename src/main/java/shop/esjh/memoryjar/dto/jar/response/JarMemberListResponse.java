// 저금통 참여자 목록 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.jar.response;

import java.util.List;

// 저금통 멤버 목록 전체를 담는
public record JarMemberListResponse(
        List<JarMemberItem> items
) {
}