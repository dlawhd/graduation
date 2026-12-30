// 로그인한 회원의 프로필 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.response;

public record MeResponse(
        Object userId,
        String email,
        String name,
        String birthyear
) {}