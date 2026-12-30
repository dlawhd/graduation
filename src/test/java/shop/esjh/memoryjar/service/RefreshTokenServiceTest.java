// 로그인 갱신 토큰을 발급하고 사용한 토큰을 교체하거나 폐기하는 과정을 검증한다.
package shop.esjh.memoryjar.service;

import shop.esjh.memoryjar.auth.TokenCrypto;
import shop.esjh.memoryjar.config.properties.JwtProperties;
import shop.esjh.memoryjar.config.properties.SupportProperties;
import shop.esjh.memoryjar.entity.RefreshToken;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.repository.RefreshTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/*
 * RefreshTokenServiceTest 역할
 *
 * 실제 DB를 사용하지 않고 가짜 Repository를 사용해서
 * RefreshTokenService의 발급, 회전, 폐기 규칙을 검사해.
 */
@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private shop.esjh.memoryjar.repository.UserRepository userRepository;

    private RefreshTokenService refreshTokenService;
    private final SupportProperties support = new SupportProperties();

    // 각 시험을 독립적으로 실행하도록 공통 준비 상태를 만든다.
    @BeforeEach
    void setUp() {
        JwtProperties jwtProperties = new JwtProperties();

        // refresh 토큰 유효 기간을 14일로 설정해.
        jwtProperties.setRefreshExpSeconds(1_209_600);

        refreshTokenService = new RefreshTokenService(
                refreshTokenRepository,
                jwtProperties,
                userRepository, support
        );
        // 잠금 순서는 모든 토큰 시험에서 동일하다. 실패 케이스에서도 쓰이지 않는 설정은 허용한다.
        lenient().when(userRepository.findByIdForUpdate(anyLong())).thenAnswer(call -> {
            User user = createUser();
            org.springframework.test.util.ReflectionTestUtils.setField(user, "id", call.getArgument(0));
            return Optional.of(user);
        });
        lenient().when(userRepository.findSessionVersionByIdForUpdate(anyLong())).thenReturn(Optional.of(0L));
        lenient().when(refreshTokenRepository.findOwnerIdByTokenHash(anyString())).thenReturn(Optional.of(createUser().getId()));
    }

    // 운영자의 신규 세션과 기존 세션 모두 패스키 인증이 필요하다.
    @Test
    void operatorNeedsPasskeyForFreshAndLegacySessions() {
        User user = createUser();
        support.getOperatorUserIds().add(user.getId());
        assertThatThrownBy(() -> refreshTokenService.issue(user))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        String raw = "legacy-operator-refresh";
        String hash = TokenCrypto.sha256Hex(raw);
        var old = RefreshToken.builder().user(user).tokenHash(hash).expiresAt(LocalDateTime.now().plusDays(1)).build();
        when(refreshTokenRepository.findByTokenHashForUpdate(hash)).thenReturn(Optional.of(old));
        assertThatThrownBy(() -> refreshTokenService.rotate(raw)).isInstanceOf(IllegalArgumentException.class);
        verify(refreshTokenRepository, never()).save(any());
    }

    // issued.getValue() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void operatorPasskeyVerificationSurvivesTokenRotation() {
        User user = createUser();
        support.getOperatorUserIds().add(user.getId());
        String raw = refreshTokenService.issueAfterOperatorPasskey(user);
        var issued = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(issued.capture());
        assertThat(issued.getValue().isOperatorPasskeyVerified()).isTrue();
        when(refreshTokenRepository.findByTokenHashForUpdate(TokenCrypto.sha256Hex(raw)))
                .thenReturn(Optional.of(issued.getValue()));
        assertThat(refreshTokenService.rotate(raw).operatorPasskeyVerified()).isTrue();
        verify(refreshTokenRepository, times(2)).save(issued.capture());
        assertThat(issued.getValue().isOperatorPasskeyVerified()).isTrue();
    }

    @Test
    void issue는_raw를_반환하고_DB에는_hash를_저장한다() {
        // given
        User user = createUser();

        ArgumentCaptor<RefreshToken> captor =
                ArgumentCaptor.forClass(RefreshToken.class);

        // when
        String raw = refreshTokenService.issue(user);

        // then
        verify(refreshTokenRepository).save(captor.capture());

        RefreshToken savedToken = captor.getValue();

        assertThat(raw).isNotBlank();
        assertThat(savedToken.getUser().getId()).isEqualTo(user.getId());
        assertThat(savedToken.getTokenHash())
                .isEqualTo(TokenCrypto.sha256Hex(raw));
        assertThat(savedToken.getRevokedAt()).isNull();
    }

    @Test
    void rotate는_잠금으로_조회한_기존토큰을_폐기하고_새토큰을_발급한다() {
        // given
        User user = createUser();

        String oldRaw = "old-refresh-token";
        String oldHash = TokenCrypto.sha256Hex(oldRaw);

        RefreshToken oldToken = RefreshToken.builder()
                .user(user)
                .tokenHash(oldHash)
                .expiresAt(LocalDateTime.now().plusDays(1))
                .build();

        when(refreshTokenRepository.findByTokenHashForUpdate(oldHash))
                .thenReturn(Optional.of(oldToken));

        ArgumentCaptor<RefreshToken> captor =
                ArgumentCaptor.forClass(RefreshToken.class);

        // when
        RefreshTokenService.Rotation result =
                refreshTokenService.rotate(oldRaw);

        // then
        verify(refreshTokenRepository)
                .findByTokenHashForUpdate(oldHash);

        verify(refreshTokenRepository)
                .save(captor.capture());

        RefreshToken newToken = captor.getValue();

        assertThat(oldToken.getRevokedAt()).isNotNull();
        assertThat(result.userId()).isEqualTo(user.getId());
        assertThat(result.email()).isEqualTo(user.getEmail());
        assertThat(result.name()).isEqualTo(user.getName());
        assertThat(result.birthyear()).isEqualTo(user.getBirthyear());
        assertThat(result.newRefreshRaw()).isNotBlank();
        assertThat(newToken.getTokenHash())
                .isEqualTo(
                        TokenCrypto.sha256Hex(
                                result.newRefreshRaw()
                        )
                );
    }

    @Test
    void rotate는_DB에_토큰이_없으면_예외가_난다() {
        // given
        when(refreshTokenRepository.findByTokenHashForUpdate(anyString()))
                .thenReturn(Optional.empty());

        // when & then
        assertThatThrownBy(
                () -> refreshTokenService.rotate("wrong-token")
        )
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("유효하지 않음");
    }

    @Test
    void rotate는_이미_폐기된_토큰이면_예외가_난다() {
        // given
        String raw = "revoked-refresh-token";
        String hash = TokenCrypto.sha256Hex(raw);

        RefreshToken revokedToken = RefreshToken.builder()
                .user(createUser())
                .tokenHash(hash)
                .expiresAt(LocalDateTime.now().plusDays(1))
                .revokedAt(LocalDateTime.now())
                .build();

        when(refreshTokenRepository.findByTokenHashForUpdate(hash))
                .thenReturn(Optional.of(revokedToken));

        // when & then
        assertThatThrownBy(() -> refreshTokenService.rotate(raw))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("유효하지 않음");

        // 유효하지 않으므로 새 토큰을 저장하면 안 돼.
        verify(refreshTokenRepository, never())
                .save(any(RefreshToken.class));
    }

    @Test
    void rotate는_만료된_토큰이면_예외가_난다() {
        // given
        String raw = "expired-refresh-token";
        String hash = TokenCrypto.sha256Hex(raw);

        RefreshToken expiredToken = RefreshToken.builder()
                .user(createUser())
                .tokenHash(hash)
                .expiresAt(LocalDateTime.now().minusMinutes(1))
                .build();

        when(refreshTokenRepository.findByTokenHashForUpdate(hash))
                .thenReturn(Optional.of(expiredToken));

        // when & then
        assertThatThrownBy(() -> refreshTokenService.rotate(raw))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("유효하지 않음");

        verify(refreshTokenRepository, never())
                .save(any(RefreshToken.class));
    }

    @Test
    void revokeIfPresent는_빈문자열이면_Repository를_호출하지_않는다() {
        // when
        refreshTokenService.revokeIfPresent(" ");

        // then
        verifyNoInteractions(refreshTokenRepository);
    }

    /*
     * =========================================================
     * 비밀번호 재설정 후 전체 Refresh Token 폐기 테스트
     * =========================================================
     *
     * 사용자 ID를 전달하면 Repository의
     * 전체 Token 폐기 UPDATE가 정확히 한 번 호출되는지 확인한다.
     */
    @Test
    void revokeAllForUser는_사용자의_활성_RefreshToken을_모두_폐기한다() {

        // given

        /*
         * User #7의 활성 Refresh Token이
         * 3개 있다고 가정한다.
         */
        when(
                refreshTokenRepository
                        .revokeAllActiveByUserId(
                                eq(7L),
                                any(LocalDateTime.class)
                        )
        ).thenReturn(
                3
        );


        // when

        int revokedCount =
                refreshTokenService
                        .revokeAllForUser(
                                7L
                        );


        // then

        /*
         * DB에서 실제로 폐기됐다고 반환한 개수
         */
        assertThat(
                revokedCount
        ).isEqualTo(
                3
        );


        /*
         * Repository의 일괄 UPDATE가
         * 정확히 한 번 실행됐는지 확인한다.
         */
        verify(
                refreshTokenRepository,
                times(1)
        ).revokeAllActiveByUserId(
                eq(7L),
                any(LocalDateTime.class)
        );
    }

    /*
     * User ID 없이 전체 Token을 폐기하려는 요청은
     * 잘못된 Service 호출이므로 즉시 막는다.
     */
    @Test
    void revokeAllForUser는_userId가_null이면_예외가_난다() {

        // when & then
        assertThatThrownBy(
                () ->
                        refreshTokenService
                                .revokeAllForUser(
                                        null
                                )
        )
                .isInstanceOf(
                        IllegalArgumentException.class
                )
                .hasMessage(
                        "사용자 ID가 필요합니다."
                );


        /*
         * 입력 단계에서 이미 실패했으므로
         * Repository에 DB 요청을 보내면 안 된다.
         */
        verifyNoInteractions(
                refreshTokenRepository
        );
    }

    @Test
    void revokeIfPresent는_유효한_토큰을_잠금조회하고_폐기한다() {
        // given
        String raw = "logout-refresh-token";
        String hash = TokenCrypto.sha256Hex(raw);

        RefreshToken token = RefreshToken.builder()
                .user(createUser())
                .tokenHash(hash)
                .expiresAt(LocalDateTime.now().plusDays(1))
                .build();

        when(refreshTokenRepository.findByTokenHashForUpdate(hash))
                .thenReturn(Optional.of(token));

        // when
        refreshTokenService.revokeIfPresent(raw);

        // then
        verify(refreshTokenRepository).revokeSession(eq(1L), eq(token.getSessionId()), any());

        verify(refreshTokenRepository)
                .findByTokenHashForUpdate(hash);
    }

    /*
     * 여러 테스트에서 사용하는 사용자 객체를 만들어.
     */
    private User createUser() {
        return User.builder()
                .id(1L)
                .provider("NAVER")
                .providerId("naver-123")
                .email("test@test.com")
                .name("은서")
                .birthyear("2000")
                .build();
    }
}
