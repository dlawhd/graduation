// 로그인과 갱신 시 토큰에 담을 사용자 정보와 세션 식별자를 구성한다.
package shop.esjh.memoryjar.controller;

import org.springframework.util.StringUtils;
import shop.esjh.memoryjar.auth.TokenCrypto;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.service.RefreshTokenService;

import java.util.HashMap;
import java.util.Map;

final class AccessTokenClaims {
    private AccessTokenClaims() {}

    // 일반 로그인에는 운영자 추가 인증 결과를 포함하지 않는다.
    static Map<String, Object> forLogin(User user, String refreshToken) {
        return userClaims(user.getEmail(), user.getName(), user.getBirthyear(),
                user.getSessionVersion(), TokenCrypto.sha256Hex(refreshToken));
    }

    // 갱신 시에는 서버가 확인한 기존 세션의 인증 결과만 이어받는다.
    static Map<String, Object> forRefresh(RefreshTokenService.Rotation rotation) {
        Map<String, Object> claims = userClaims(rotation.email(), rotation.name(), rotation.birthyear(),
                rotation.sessionVersion(), rotation.sessionId());
        if (rotation.operatorPasskeyVerified()) {
            claims.put("operatorPasskeyVerified", true);
        }
        return claims;
    }

    private static Map<String, Object> userClaims(String email, String name, String birthyear,
                                                  long sessionVersion, String sessionId) {
        Map<String, Object> claims = new HashMap<>();
        // email은 사용자 정보로 넣는다.
        claims.put("email", email);

        // name은 사용자 정보로 넣는다.
        claims.put("name", name);
        claims.put("sessionVersion", sessionVersion);
        claims.put("loginSessionId", sessionId);

        // birthyear는 선택값이므로 값이 있을 때만 JWT claims에 넣는다.
        // String.valueOf(null)을 쓰면 "null" 문자열이 들어갈 수 있어서 사용하지 않는다.
        if (StringUtils.hasText(birthyear)) {
            claims.put("birthyear", birthyear);
        }
        return claims;
    }
}
