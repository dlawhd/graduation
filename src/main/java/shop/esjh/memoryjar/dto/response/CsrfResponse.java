// 위조 요청을 구별할 CSRF 토큰 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.response;

public record CsrfResponse(
        String headerName,
        String parameterName,
        String token
) {}