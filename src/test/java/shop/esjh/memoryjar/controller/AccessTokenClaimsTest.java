// 토큰 갱신에서 선택 정보와 운영자 인증 표시의 포함 조건을 확인한다.
package shop.esjh.memoryjar.controller;

import org.junit.jupiter.api.Test;
import shop.esjh.memoryjar.service.RefreshTokenService;

import static org.assertj.core.api.Assertions.assertThat;

class AccessTokenClaimsTest {
    @Test
    void omitsBlankYearAndUnverifiedOperatorFlag() {
        var rotation = new RefreshTokenService.Rotation(1L, "a@example.org", "A", " ", null, 7L, "s", false);
        assertThat(AccessTokenClaims.forRefresh(rotation))
                .containsOnlyKeys("email", "name", "sessionVersion", "loginSessionId")
                .containsEntry("sessionVersion", 7L)
                .containsEntry("loginSessionId", "s");
    }

    @Test
    void retainsVerifiedSessionAndBirthyear() {
        var rotation = new RefreshTokenService.Rotation(1L, null, "A", "2001", null, 7L, "s", true);
        assertThat(AccessTokenClaims.forRefresh(rotation))
                .containsEntry("birthyear", "2001")
                .containsEntry("operatorPasskeyVerified", true);
    }
}
