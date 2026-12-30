// 운영자 패스키 인증 요청을 받아 서비스에 전달하고 결과를 응답한다.
package shop.esjh.memoryjar.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import shop.esjh.memoryjar.auth.TokenCrypto;
import shop.esjh.memoryjar.dto.response.ApiResponse;
import shop.esjh.memoryjar.jwt.JwtTokenProvider;
import shop.esjh.memoryjar.security.AuthRequestLimits;
import shop.esjh.memoryjar.service.AuthCookieService;
import shop.esjh.memoryjar.service.OperatorPasskeyService;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** 운영자 패스키의 브라우저 요청을 받고, 서명이 확인된 로그인에만 HttpOnly 쿠키를 발급한다. */
@RestController
@RequestMapping("/api/v1/auth/operator-passkey")
public class OperatorPasskeyController {
    private final OperatorPasskeyService passkeys;
    private final JwtTokenProvider jwt;
    private final AuthCookieService cookies;
    private final AuthRequestLimits limits;

    public OperatorPasskeyController(OperatorPasskeyService passkeys, JwtTokenProvider jwt, AuthCookieService cookies,
                                     AuthRequestLimits limits) {
        this.passkeys = passkeys;
        this.jwt = jwt;
        this.cookies = cookies;
        this.limits = limits;
    }

    // 운영자 인증과 등록 상태를 알려 준다.
    @GetMapping("/status")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> status(HttpServletRequest request) {
        return noStore(Map.of("enrollment", passkeys.requiresEnrollment(request)));
    }

    // 브라우저가 패스키 인증을 시작하는 데 필요한 값을 발급한다.
    @PostMapping("/options")
    public ResponseEntity<ApiResponse<Map<String, String>>> options(@Valid @RequestBody Options body,
                                                                     HttpServletRequest request) throws IOException {
        limits.accountLookup("operator-passkey", limits.clientAddress(request));
        return noStore(Map.of("options", passkeys.options(request, body.setupCode())));
    }

    // 브라우저가 제출한 패스키 결과를 검증한다.
    @PostMapping("/finish")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> finish(@Valid @RequestBody Finish body,
            HttpServletRequest request, HttpServletResponse response) {
        limits.accountLookup("operator-passkey", limits.clientAddress(request));
        var verified = passkeys.finish(request, body.credential());
        if (verified == null) return noStore(Map.of("authenticated", false));

        var user = verified.user();
        Map<String, Object> claims = new HashMap<>();
        if (user.getEmail() != null) claims.put("email", user.getEmail());
        if (user.getName() != null) claims.put("name", user.getName());
        if (user.getBirthyear() != null) claims.put("birthyear", user.getBirthyear());
        claims.put("sessionVersion", user.getSessionVersion());
        claims.put("loginSessionId", TokenCrypto.sha256Hex(verified.refreshToken()));
        claims.put("operatorPasskeyVerified", true);
        String access = jwt.createAccessToken(Long.toString(user.getId()), claims);
        request.getSession(false).invalidate();
        cookies.clearSessionCookie(response);
        cookies.setAccessCookie(response, access);
        cookies.setRefreshCookie(response, verified.refreshToken());
        return noStore(Map.of("authenticated", true));
    }

    // 인증 응답이 캐시에 남지 않도록 헤더를 설정한다.
    private <T> ResponseEntity<ApiResponse<T>> noStore(T value) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.of(value));
    }

    // 패스키 절차를 시작하기 위한 설정을 나타낸다.
    public record Options(@Size(max = 43) String setupCode) {}
    // 패스키 완료 요청의 입력을 나타낸다.
    public record Finish(@NotBlank @Size(max = 16384) String credential) {}
}
