// 소셜 로그인 성공 후 회원 식별과 로그인 처리 처리를 담당한다.
package shop.esjh.memoryjar.auth;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.jwt.JwtTokenProvider;
import shop.esjh.memoryjar.service.AuthCookieService;
import shop.esjh.memoryjar.service.RefreshTokenService;
import shop.esjh.memoryjar.service.UserService;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/*
 * OAuth2SuccessHandler 역할
 *
 * NAVER / GOOGLE / KAKAO 로그인이 성공한 뒤
 * Memory Jar의 실제 로그인 처리를 마무리하는 클래스야.
 *
 * 각 소셜 로그인 회사는 사용자 정보를 서로 다른 모양으로 내려준다.
 *
 * 예:
 *
 * NAVER
 * → response.id / response.email / response.name
 *
 * GOOGLE
 * → sub / email / email_verified / name
 *
 * KAKAO
 * → id / kakao_account.email / kakao_account.profile.nickname
 *
 * 이 클래스는 이렇게 서로 다른 응답을
 * Memory Jar에서 사용하는 하나의 OAuthProfile 형태로 바꿔준다.
 *
 * 전체 흐름:
 *
 * 1. 어떤 OAuth Provider로 로그인했는지 확인
 * 2. NAVER / GOOGLE / KAKAO 사용자 정보를 각 형식에 맞게 읽기
 * 3. 공통 OAuthProfile로 변환
 * 4. OAuth 계정을 Memory Jar User와 연결
 * 5. RefreshToken 발급
 * 6. AccessToken(JWT) 발급
 * 7. 토큰을 HttpOnly Cookie에 저장
 * 8. 프론트 로그인 성공 페이지로 이동
 *
 * 중요한 점:
 *
 * 소셜 로그인 회사가 달라도
 * 최종적으로는 모두 UserService.findOrCreateOAuthUser()로 보내므로
 * 같은 Memory Jar 회원 체계를 사용한다.
 */
@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler {

    // AccessToken(JWT)을 만드는 도구
    private final JwtTokenProvider jwtTokenProvider;

    // OAuth 계정을 Memory Jar User와 연결하는 서비스
    private final UserService userService;

    // RefreshToken을 발급하고 DB에 저장하는 서비스
    private final RefreshTokenService refreshTokenService;

    // AccessToken / RefreshToken을 쿠키에 저장하는 서비스
    private final AuthCookieService authCookieService;
    private final shop.esjh.memoryjar.service.OperatorPasskeyService operatorPasskeys;

    /*
     * 로그인 성공 후 이동할 프론트 주소
     *
     * 로컬:
     * http://localhost:3000
     *
     * 배포:
     * https://www.esjh.shop
     */
    @Value("${app.frontend-url}")
    private String frontendUrl;

    /*
     * OAuth 로그인 완료 처리에 필요한 객체들을
     * Spring이 생성자에 자동으로 넣어준다.
     */
    public OAuth2SuccessHandler(
            JwtTokenProvider jwtTokenProvider,
            UserService userService,
            RefreshTokenService refreshTokenService,
            AuthCookieService authCookieService,
            shop.esjh.memoryjar.service.OperatorPasskeyService operatorPasskeys
    ) {
        this.jwtTokenProvider = jwtTokenProvider;
        this.userService = userService;
        this.refreshTokenService = refreshTokenService;
        this.authCookieService = authCookieService;
        this.operatorPasskeys = operatorPasskeys;
    }

    /*
     * NAVER / GOOGLE / KAKAO 로그인이 성공하면
     * Spring Security가 자동으로 호출하는 메서드야.
     */
    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException, ServletException {

        /*
         * 이 SuccessHandler는 OAuth 로그인 성공 처리용이므로
         * OAuth2AuthenticationToken인지 먼저 확인한다.
         */
        if (!(authentication instanceof OAuth2AuthenticationToken token)) {
            throw new IllegalArgumentException(
                    "OAuth2 로그인 인증 정보를 가져오지 못했습니다."
            );
        }

        /*
         * registrationId는 어떤 로그인 Provider를 사용했는지 알려준다.
         *
         * 예:
         *
         * /oauth2/authorization/naver
         * → registrationId = "naver"
         *
         * /oauth2/authorization/google
         * → registrationId = "google"
         */
        String registrationId =
                token.getAuthorizedClientRegistrationId();

        // OAuth Provider가 내려준 원본 사용자 정보
        Map<String, Object> attributes =
                token.getPrincipal().getAttributes();

        /*
         * NAVER / GOOGLE / KAKAO는 사용자 정보 구조가 서로 다르므로
         * Provider별 전용 메서드로 읽은 뒤
         * 공통 OAuthProfile 형태로 바꾼다.
         */
        String state = request.getParameter("state");
        OAuthProfileExtractor.OAuthProfile profile;
        try {
            profile = OAuthProfileExtractor.extract(registrationId, attributes);
        } catch (IllegalArgumentException invalidProfile) {
            if (!SocialAccountLink.isLink(state)) {
                throw invalidProfile;
            }
            SocialAccountLink.consume(request, registrationId, state);
            response.sendRedirect(frontendUrl + "/account/connections?result=failed");
            return;
        }
        if (SocialAccountLink.isLink(state)) {
            finishLink(request, response, registrationId, state, profile);
            return;
        }

        User user;
        try {
            // 소셜 공급자에서 출생연도를 새로 받지 않는다.
            user = userService.findOrCreateOAuthUser(profile.provider(), profile.providerId(), profile.email(), profile.name(), null);
        } catch (UserService.OAuthLinkRequiredException refused) {
            response.sendRedirect(frontendUrl + "/?loginError=link-required");
            return;
        } catch (org.springframework.dao.DataIntegrityViolationException conflict) {
            response.sendRedirect(frontendUrl + "/?loginError=retry");
            return;
        }

        if (operatorPasskeys.isRequired(user.getId())) {
            // OAuth 콜백의 인증 상태만으로 API를 쓰거나 이전 쿠키로 새 로그인 확인을 건너뛸 수 없게 한다.
            var session = request.getSession(false);
            if (session != null) session.invalidate();
            org.springframework.security.core.context.SecurityContextHolder.clearContext();
            authCookieService.clearAccessCookie(response);
            authCookieService.clearRefreshCookie(response);
            if (!"google".equals(registrationId)) {
                response.sendRedirect(frontendUrl + "/?loginError=operator-google");
                return;
            }
            operatorPasskeys.begin(request, user);
            response.sendRedirect(frontendUrl + "/login/operator-passkey");
            return;
        }

        /*
         * RefreshToken을 발급한다.
         *
         * 브라우저에는 원본 RefreshToken을 저장하고
         * DB에는 RefreshTokenService 정책에 따라 안전하게 관리한다.
         */
        String refreshRaw =
                refreshTokenService.issue(user);

        /*
         * JWT subject는 Memory Jar의 User ID다.
         *
         * NAVER / GOOGLE / KAKAO 중 어떤 방식으로 로그인하더라도
         * 같은 User라면 동일한 userId를 사용한다.
         */
        String subject =
                String.valueOf(user.getId());

        /*
         * JWT에 넣을 추가 사용자 정보를 만든다.
         *
         * 여기서는 OAuth Provider가 방금 내려준 값을 그대로 사용하지 않고
         * UserService 처리가 끝난 뒤의 User 정보를 사용한다.
         *
         * 이유:
         *
         * 기존 NAVER 회원이 GOOGLE로 로그인하면
         * Google에는 birthyear가 없지만
         * DB에는 기존 NAVER birthyear가 남아 있을 수 있기 때문이다.
         */
        Map<String, Object> claims =
                new HashMap<>();

        // DB에 최종 저장된 이메일을 JWT에 넣는다.
        if (StringUtils.hasText(user.getEmail())) {
            claims.put(
                    "email",
                    user.getEmail()
            );
        }

        /*
         * 이름이 없으면 화면에서 null 대신
         * "사용자"라는 기본 이름을 사용한다.
         */
        String safeName =
                StringUtils.hasText(user.getName())
                        ? user.getName()
                        : "사용자";

        claims.put(
                "name",
                safeName
        );

        /*
         * birthyear는 선택값이다.
         *
         * Google 기본 로그인에서는 birthyear를 받지 않기 때문에
         * 값이 존재할 때만 JWT에 넣는다.
         */
        if (StringUtils.hasText(user.getBirthyear())) {
            claims.put(
                    "birthyear",
                    user.getBirthyear()
            );
        }

        /*
         * AccessToken을 발급한다.
         *
         * 이 토큰이 이후 Memory Jar API 요청에서
         * "현재 로그인한 사용자가 누구인지" 증명하는 역할을 한다.
         */
        claims.put("sessionVersion", user.getSessionVersion());
        claims.put("loginSessionId", TokenCrypto.sha256Hex(refreshRaw));

        String jwt =
                jwtTokenProvider.createAccessToken(
                        subject,
                        claims
                );

        // RefreshToken 쿠키 저장
        authCookieService.setRefreshCookie(
                response,
                refreshRaw
        );

        // AccessToken 쿠키 저장
        authCookieService.setAccessCookie(
                response,
                jwt
        );

        /*
         * OAuth 로그인부터 Memory Jar 토큰 발급까지 모두 끝났으므로
         * 프론트의 기존 로그인 성공 페이지로 이동한다.
         */
        response.sendRedirect(
                frontendUrl + "/login/success"
        );
    }

    /*
     * 어떤 OAuth Provider인지 확인한 뒤
     * Provider별 사용자 정보 추출 메서드로 보내준다.
     */
    /** 연결 콜백은 기존 JWT가 증명한 계정·세션에만 연결하고 로그인 쿠키는 발급하지 않는다. */
    private void finishLink(HttpServletRequest request, HttpServletResponse response, String registrationId,
            String state, OAuthProfileExtractor.OAuthProfile profile) throws IOException {
        var identity = SocialAccountLink.consume(request, registrationId, state);
        boolean linked = false;
        if (identity != null && hasSameSession(request, identity)) {
            try {
                userService.linkOAuthAccount(identity.userId(), identity.version(), identity.sessionId(),
                        profile.provider(), profile.providerId(), profile.email());
                linked = true;
            } catch (org.springframework.dao.DataIntegrityViolationException | org.springframework.web.server.ResponseStatusException conflict) {
                // 공급자 ID의 DB 유일성 제약도 여러 계정에서 동시에 연결하는 경우를 막는다.
            }
        }
        response.sendRedirect(frontendUrl + "/account/connections?result=" + (linked ? "linked" : "failed"));
    }

    // 로그인 시작 때와 같은 세션인지 확인한다.
    private boolean hasSameSession(HttpServletRequest request, SocialAccountLink.Identity identity) {
        if (request.getCookies() == null) return false;
        for (var cookie : request.getCookies()) {
            if (!"accessToken".equals(cookie.getName())) continue;
            return jwtTokenProvider.parseValidatedClaims(cookie.getValue()).filter(claims -> {
                Number version = claims.get("sessionVersion", Number.class);
                return Long.toString(identity.userId()).equals(claims.getSubject()) && version != null
                        && identity.version() == version.longValue()
                        && identity.sessionId().equals(claims.get("loginSessionId", String.class));
            }).isPresent();
        }
        return false;
    }
}
