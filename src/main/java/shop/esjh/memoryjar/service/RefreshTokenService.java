// 로그인 갱신 토큰을 발급하고 사용한 토큰을 교체하거나 폐기한다.
package shop.esjh.memoryjar.service;

import shop.esjh.memoryjar.auth.TokenCrypto;
import shop.esjh.memoryjar.config.properties.JwtProperties;
import shop.esjh.memoryjar.config.properties.SupportProperties;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.RefreshToken;
import shop.esjh.memoryjar.repository.RefreshTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.time.LocalDateTime;
import java.time.ZoneId;

// refresh 토큰을 발급하고, 검증하고, 예전 refresh는 폐기하고 새 refresh로 바꿔주기(회전), 폐기하는 핵심 서비스
@Service
public class RefreshTokenService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final String INVALID_REFRESH_TOKEN_MESSAGE = "refresh 토큰이 유효하지 않음";

    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtProperties jwtProperties;
    private final SupportProperties supportProperties;
    private final shop.esjh.memoryjar.repository.UserRepository userRepository;

    /*
     * 현재 한국 시간을 반환해.
     *
     * 토큰의 만료 검사와 폐기 시간을 같은 시간대로 맞추기 위해
     * 한 곳에서 시간을 생성해.
     */
    private LocalDateTime nowKst() {
        return LocalDateTime.now(KST);
    }

    public RefreshTokenService(RefreshTokenRepository refreshTokenRepository,
                               JwtProperties jwtProperties,
                               shop.esjh.memoryjar.repository.UserRepository userRepository,
                               SupportProperties supportProperties) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.jwtProperties = jwtProperties;
        this.userRepository = userRepository;
        this.supportProperties = supportProperties;
    }

    // ✅ 로그인 성공 시 refresh 토큰 발급 + DB 저장
    @Transactional
    public String issue(User user) {
        if (supportProperties.getOperatorUserIds().contains(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "운영자 계정은 구글 로그인과 패스키 확인이 필요해요.");
        }
        return issueFor(user, false);
    }

    /** 운영자 패스키 검증에 성공한 서비스만 이 경로에서 새 로그인 세션을 만든다. */
    @Transactional
    String issueAfterOperatorPasskey(User user) {
        if (!supportProperties.getOperatorUserIds().contains(user.getId())) throw invalidRefreshTokenException();
        return issueFor(user, true);
    }

    // 지정 회원에게 새 갱신 토큰을 발급한다.
    private String issueFor(User user, boolean operatorVerified) {
        User currentUser = userRepository.findByIdForUpdate(user.getId())
                .orElseThrow(this::invalidRefreshTokenException);
        // 로그인 검사 직후 비밀번호가 바뀐 요청으로 새 세션을 만들지 않는다.
        if (userRepository.findSessionVersionByIdForUpdate(user.getId()).orElse(-1L) != user.getSessionVersion()) {
            throw invalidRefreshTokenException();
        }

        // 현재 시간을 한국 시간으로 만든다.
        LocalDateTime now = nowKst();

        // ✅ 브라우저에 저장할 refresh 토큰 원본 생성
        String raw = TokenCrypto.generateRefreshRaw();

        // ✅ DB에는 원본 대신 해시값 저장
        String hash = TokenCrypto.sha256Hex(raw);

        // ✅ RefreshToken 엔티티 만들기
        RefreshToken entity = RefreshToken.builder()
                .user(currentUser)
                .tokenHash(hash)
                .sessionId(hash)
                .operatorPasskeyVerified(operatorVerified)
                .expiresAt(now.plusSeconds(jwtProperties.getRefreshExpSeconds())) // 만료 시간(지금으로부터 14일 뒤)
                .build();

        refreshTokenRepository.save(entity);
        return raw; // ✅ 쿠키에 넣어줄 원본 refresh 토큰 반환
    }

    /*
     * 기존 refresh 토큰을 새 refresh 토큰으로 교체해.
     *
     * 처리 순서:
     * 1. 토큰 원본을 해시값으로 변환
     * 2. 해당 DB 행에 쓰기 잠금 적용
     * 3. 잠금을 얻은 뒤 최신 토큰 상태 검사
     * 4. 기존 토큰 폐기
     * 5. 새 토큰 생성 및 저장
     *
     * 같은 토큰으로 요청이 동시에 들어와도
     * 먼저 잠금을 얻은 한 요청만 성공할 수 있어.
     */
    @Transactional
    public Rotation rotate(String refreshRaw) {
        validateRefreshRaw(refreshRaw);

        LocalDateTime now = nowKst();
        String hash = TokenCrypto.sha256Hex(refreshRaw);

        // 회전과 전체 폐기의 잠금 순서를 사용자 → 토큰으로 통일해 교착과 폐기 누락을 막는다.
        Long ownerId = refreshTokenRepository.findOwnerIdByTokenHash(hash)
                .orElseThrow(this::invalidRefreshTokenException);
        User currentUser = userRepository.findByIdForUpdate(ownerId)
                .orElseThrow(this::invalidRefreshTokenException);

        /*
         * 여기에서 DB 행 잠금을 얻어.
         *
         * 요청 A가 먼저 잠금을 얻으면 요청 B는 기다려야 해.
         */
        RefreshToken oldToken = refreshTokenRepository
                .findByTokenHashForUpdate(hash)
                .orElseThrow(this::invalidRefreshTokenException);

        /*
         * 잠금을 얻은 다음 최신 상태를 검사해야 해.
         *
         * 요청 B는 기다리는 동안 요청 A가 토큰을 폐기했을 수 있으므로
         * 반드시 잠금 이후에 검사해야 해.
         */
        if (!oldToken.isActive(now) || (supportProperties.getOperatorUserIds().contains(ownerId)
                && !oldToken.isOperatorPasskeyVerified())) {
            throw invalidRefreshTokenException();
        }

        // 기존 refresh 토큰을 폐기해.
        oldToken.revoke(now);

        // 새 토큰도 동일한 사용자의 토큰으로 만들어야 해.
        User user = currentUser;

        // 새로운 refresh 토큰 원본을 생성해.
        String newRaw = TokenCrypto.generateRefreshRaw();

        // DB 저장을 위해 새로운 토큰도 해시값으로 바꿔.
        String newHash = TokenCrypto.sha256Hex(newRaw);

        RefreshToken nextToken = RefreshToken.builder()
                .user(user)
                .tokenHash(newHash)
                .sessionId(oldToken.getSessionId())
                .operatorPasskeyVerified(oldToken.isOperatorPasskeyVerified())
                .expiresAt(
                        now.plusSeconds(
                                jwtProperties.getRefreshExpSeconds()
                        )
                )
                .build();

        refreshTokenRepository.save(nextToken);

        /*
         * Controller가 트랜잭션 종료 후 LAZY User 프록시에 접근하지 않도록
         * JWT 생성에 필요한 값은 트랜잭션 안에서 미리 읽어 불변 결과로 반환해.
         * RefreshToken 행 잠금과 회전 규칙은 그대로 유지돼.
         */
        return new Rotation(
                user.getId(),
                user.getEmail(),
                user.getName(),
                user.getBirthyear(),
                newRaw,
                userRepository.findSessionVersionByIdForUpdate(ownerId).orElseThrow(this::invalidRefreshTokenException),
                oldToken.getSessionId(), oldToken.isOperatorPasskeyVerified()
        );
    }

    /*
     * 로그아웃할 때 refresh 토큰이 존재하면 폐기해.
     *
     * rotate()와 logout()이 동시에 실행될 수도 있으므로
     * 로그아웃 처리에도 동일한 DB 잠금을 사용해.
     */
    @Transactional
    public void revokeIfPresent(String refreshRaw) {
        if (refreshRaw == null || refreshRaw.isBlank()) {
            return;
        }

        LocalDateTime now = nowKst();
        String hash = TokenCrypto.sha256Hex(refreshRaw);

        // 회전보다 늦게 도착한 로그아웃도 이미 폐기된 원본에서 같은 로그인 묶음을 찾는다.
        // 회전·전체 폐기와 잠금 순서를 맞춰 새 토큰이 폐기를 빠져나가지 못하게 한다.
        refreshTokenRepository.findOwnerIdByTokenHash(hash).ifPresent(ownerId -> {
            userRepository.findByIdForUpdate(ownerId).ifPresent(user ->
                    refreshTokenRepository.findByTokenHashForUpdate(hash).ifPresent(token ->
                            refreshTokenRepository.revokeSession(ownerId, token.getSessionId(), now)));
        });
    }

    /*
     * =========================================================
     * 사용자의 모든 Refresh Token 폐기
     * =========================================================
     *
     * 비밀번호가 재설정되면
     * 이전 로그인 상태를 계속 유지시키지 않는다.
     *
     * 예:
     *
     * 휴대폰 Refresh Token
     * PC Refresh Token
     * 태블릿 Refresh Token
     *
     *          ↓
     *
     * 모두 revoked_at 기록
     *
     *
     * 반환값:
     *
     * 실제로 폐기된 Token 개수
     */
    @Transactional
    public int revokeAllForUser(
            Long userId
    ) {

        if (userId == null) {

            throw new IllegalArgumentException(
                    "사용자 ID가 필요합니다."
            );
        }


        LocalDateTime now =
                nowKst();


        userRepository.findByIdForUpdate(userId)
                .orElseThrow(this::invalidRefreshTokenException);
        userRepository.incrementSessionVersion(userId);

        return refreshTokenRepository
                .revokeAllActiveByUserId(
                        userId,
                        now
                );
    }

    /*
     * refresh 토큰 원본이 비어 있는지 검사해.
     *
     * Controller에서도 검사하지만,
     * 서비스가 다른 곳에서 직접 호출될 가능성까지 방어해.
     */
    private void validateRefreshRaw(String refreshRaw) {
        if (refreshRaw == null || refreshRaw.isBlank()) {
            throw invalidRefreshTokenException();
        }
    }

    /*
     * 유효하지 않은 refresh 토큰 예외를 한 곳에서 만들어.
     *
     * 같은 예외 메시지를 여러 곳에서 반복하지 않도록 정리한 거야.
     */
    private IllegalArgumentException invalidRefreshTokenException() {
        return new IllegalArgumentException(
                INVALID_REFRESH_TOKEN_MESSAGE
        );
    }

    /*
     * rotate()가 JWT 생성에 필요한 사용자 값과 새 refresh 토큰 원본을
     * 함께 반환하기 위한 작은 결과 객체야.
     *
     * User 엔티티를 Controller로 넘기면 트랜잭션 종료 후 LAZY 프록시 접근으로
     * LazyInitializationException이 발생할 수 있어서 값만 복사해 반환해.
     */
    public record Rotation(
            Long userId,
            String email,
            String name,
            String birthyear,
            String newRefreshRaw,
            long sessionVersion,
            String sessionId,
            boolean operatorPasskeyVerified
    ) {
    }
}
