// 위조 요청을 구별할 CSRF 토큰 요청을 받아 서비스에 전달하고 결과를 응답한다.
package shop.esjh.memoryjar.controller;

import shop.esjh.memoryjar.dto.response.ApiResponse;
import shop.esjh.memoryjar.dto.response.CsrfResponse;
import shop.esjh.memoryjar.monitoring.LoginDiagnostics;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

//  우리는 쿠키 기반 인증(accessToken, refreshToken)을 쓰고 있음. 쿠키 기반 인증은 CSRF 공격을 막기 위해 "CSRF 토큰"도 같이 검사하는 방식이 안전함.
@RestController
public class CsrfController {
    // 프론트가 /api/csrf 를 호출하면 Spring Security가 생성한 CSRF 토큰 정보를 응답으로 내려줌.
    // 응답에는 headerName (예: X-XSRF-TOKEN), parameterName (예: _csrf), token 이런 것들을 포함.
    @GetMapping("/api/v1/csrf")
        public ApiResponse<CsrfResponse> csrf(CsrfToken csrfToken) {
        // 인증 필터·MVC 진입 대기와 토큰/응답 생성을 구분한다. 토큰 값은 계측기에 전달하지 않는다.
        return LoginDiagnostics.measure(LoginDiagnostics.Stage.CSRF_CONTROLLER, () -> ApiResponse.of(
                new CsrfResponse(
                        csrfToken.getHeaderName(),
                        csrfToken.getParameterName(),
                        csrfToken.getToken()
                )
        ));
    }
}
