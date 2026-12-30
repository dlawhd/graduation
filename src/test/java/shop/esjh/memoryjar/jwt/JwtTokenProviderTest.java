// JwtTokenProvider의 동작을 확인한다.
package shop.esjh.memoryjar.jwt;

import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// access token을 잘 만드는지, 만든 토큰이 유효한지, subject를 잘 꺼내는지
// claims를 잘 꺼내는지, 깨졌거나 만료된 토큰은 유효하지 않은지
class JwtTokenProviderTest {

    // ✅ 테스트용 시크릿 키
    private static final String SECRET = "01234567890123456789012345678901";

    // claims.getSubject() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void validatesOnceAndRejectsExpiredWrongKeyAndMalformedTokens() {
        var provider = new JwtTokenProvider(SECRET, 1800);
        String valid = provider.createAccessToken("1", Map.of("sessionVersion", 2));
        assertThat(provider.parseValidatedClaims(valid)).hasValueSatisfying(claims -> {
            assertThat(claims.getSubject()).isEqualTo("1");
            assertThat(claims.get("sessionVersion", Number.class).longValue()).isEqualTo(2);
        });
        String expired = new JwtTokenProvider(SECRET, -1).createAccessToken("1", Map.of());
        String wrongKey = new JwtTokenProvider("different-test-key-012345678901234567890", 1800)
                .createAccessToken("1", Map.of());
        for (String token : new String[]{null, "", "not-a-jwt", valid + "broken", expired, wrongKey})
            assertThat(provider.parseValidatedClaims(token)).isEmpty();
        assertThat(provider.parseValidatedClaims(valid)).isPresent();
    }

    // 토큰 파서를 공유해도 동시 요청마다 사용자와 인증 정보가 분리된다.
    @Test
    void sharedParserKeepsDifferentConcurrentUsersAndClaimObjectsSeparate() throws Exception {
        var provider = new JwtTokenProvider(SECRET, 1800);
        var tokens = java.util.stream.IntStream.range(0, 32).mapToObj(i ->
                provider.createAccessToken(String.valueOf(i + 1), Map.of("sessionVersion", i))).toList();
        var executor = java.util.concurrent.Executors.newFixedThreadPool(8);
        try {
            var calls = java.util.stream.IntStream.range(0, 512).<java.util.concurrent.Callable<Boolean>>mapToObj(i -> () -> {
                int user = i % tokens.size();
                Claims claims = provider.parseValidatedClaims(tokens.get(user)).orElseThrow();
                assertThat(claims.getSubject()).isEqualTo(String.valueOf(user + 1));
                assertThat(claims.get("sessionVersion", Number.class).intValue()).isEqualTo(user);
                assertThatThrownBy(() -> claims.put("testMutation", i)).isInstanceOf(UnsupportedOperationException.class);
                assertThat(provider.parseValidatedClaims(tokens.get(user)).orElseThrow())
                        .isNotSameAs(claims).doesNotContainKey("testMutation");
                return true;
            }).toList();
            for (var result : executor.invokeAll(calls)) assertThat(result.get()).isTrue();
        } finally { executor.shutdownNow(); }
    }

    @Test
    void createAccessToken_생성한_토큰은_validate가_true를_반환한다() {
        // given
        JwtTokenProvider jwtTokenProvider = new JwtTokenProvider(SECRET, 1800);
        String subject = "user@example.com";
        Map<String, Object> claims = Map.of(
                "userId", 1L,
                "role", "USER"
        );

        // when
        String token = jwtTokenProvider.createAccessToken(subject, claims);

        // then
        assertThat(token).isNotBlank();
        assertThat(jwtTokenProvider.validate(token)).isTrue();
    }

    @Test
    void getSubject_토큰에서_subject를_정상적으로_꺼낸다() {
        // given
        JwtTokenProvider jwtTokenProvider = new JwtTokenProvider(SECRET, 1800);
        String subject = "user@example.com";

        String token = jwtTokenProvider.createAccessToken(
                subject,
                Map.of("role", "USER")
        );

        // when
        String result = jwtTokenProvider.getSubject(token);

        // then
        assertThat(result).isEqualTo(subject);
    }

    @Test
    void getClaimsFromToken_토큰에서_claim를_정상적으로_꺼낸다() {
        // given
        JwtTokenProvider jwtTokenProvider = new JwtTokenProvider(SECRET, 1800);

        String token = jwtTokenProvider.createAccessToken(
                "user@example.com",
                Map.of(
                        "userId", 10L,
                        "role", "USER",
                        "nickname", "eunseo"
                )
        );

        // when
        Claims claims = jwtTokenProvider.getClaimsFromToken(token);

        // then
        assertThat(claims.getSubject()).isEqualTo("user@example.com");
        assertThat(claims.get("userId", Integer.class)).isEqualTo(10);
        assertThat(claims.get("role", String.class)).isEqualTo("USER");
        assertThat(claims.get("nickname", String.class)).isEqualTo("eunseo");
    }

    @Test
    void validate_토큰이_변조되면_false를_반환한다() {
        // given
        JwtTokenProvider jwtTokenProvider = new JwtTokenProvider(SECRET, 1800);

        String token = jwtTokenProvider.createAccessToken(
                "user@example.com",
                Map.of("role", "USER")
        );

        // ✅ 뒤에 글자를 붙여서 일부러 망가뜨린 토큰 만들기
        String tamperedToken = token + "broken";

        // when
        boolean result = jwtTokenProvider.validate(tamperedToken);

        // then
        assertThat(result).isFalse();
    }

    @Test
    void validate_만료된_토큰이면_false를_반환한다() {
        // given
        // ✅ 만료 시간을 과거로 만들어서 이미 만료된 토큰을 생성
        JwtTokenProvider expiredJwtTokenProvider = new JwtTokenProvider(SECRET, -1);

        String expiredToken = expiredJwtTokenProvider.createAccessToken(
                "user@example.com",
                Map.of("role", "USER")
        );

        // when
        boolean result = expiredJwtTokenProvider.validate(expiredToken);

        // then
        assertThat(result).isFalse();
    }

    @Test
    void getSubject_유효하지_않은_토큰이면_예외가_발생한다() {
        // given
        JwtTokenProvider jwtTokenProvider = new JwtTokenProvider(SECRET, 1800);
        String invalidToken = "this.is.not.a.valid.token";

        // when & then
        assertThatThrownBy(() -> jwtTokenProvider.getSubject(invalidToken))
                .isInstanceOf(Exception.class);
    }
}
