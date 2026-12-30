// 로그인 갱신 토큰과 만료 정보 정보를 관리한다.
package shop.esjh.memoryjar.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;
import java.time.ZoneId;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
@Builder
@Entity
@SQLDelete(sql = "UPDATE refresh_tokens SET deleted_at = NOW(), updated_at = NOW() WHERE token_id = ?")
@SQLRestriction("deleted_at IS NULL")
@Table(
        name = "refresh_tokens",

        // ✅ 같은 refresh 토큰 해시가 2개 생기면 안 되니까 unique 제약 조건을 걸어둠.
        uniqueConstraints = @UniqueConstraint(
                name = "uk_refresh_tokens_token_hash",
                columnNames = "token_hash"
        ),

        // ✅ 조회 성능을 높이기 위한 인덱스
        indexes = {
                @Index(name = "idx_refresh_tokens_user_id", columnList = "user_id"),
                @Index(name = "idx_refresh_tokens_expires_at", columnList = "expires_at")
        }
)
public class RefreshToken extends BaseEntity{

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "token_id")
    private Long id;

    //        ManyToOne:
    //     * - refresh 토큰은 여러 개가 한 회원에게 연결될 수 있음
    //     * - 한 회원(User) : 여러 RefreshToken
    //     * fetch = LAZY:
    //     * - 꼭 필요할 때만 user DB에서 가져오겠다는 뜻
    //     * optional = false:
    //     * - 회원 없는 refresh 토큰은 존재하면 안 됨
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "user_id",
            nullable = false,
            foreignKey = @ForeignKey(name = "fk_refresh_tokens_user")
    )
    private User user;

    // ✅ refresh 토큰의 해시값(SHA-256)
    @Column(name = "token_hash", nullable = false, columnDefinition = "CHAR(64)")
    private String tokenHash;

    // 토큰이 회전해도 같은 브라우저 로그인에 속한다. 로그아웃은 이 묶음 전체를 폐기한다.
    @Builder.Default
    @Column(name = "session_id", nullable = false, updatable = false, length = 64)
    private String sessionId = java.util.UUID.randomUUID().toString();

    @Column(name = "operator_passkey_verified", nullable = false, updatable = false)
    private boolean operatorPasskeyVerified;

    // ✅ refresh 토큰이 만료되는 시간
    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    // ✅ refresh 폐기된 시간을 저장하는 칸
    @Column(name = "revoked_at")
    private LocalDateTime revokedAt;

    // ✅ 이 토큰이 "지금 사용 가능한 토큰인지" 검사
    public boolean isActive(LocalDateTime now) {
        return revokedAt == null && expiresAt.isAfter(now);
    }

    /*
     * refresh 토큰을 더 이상 사용할 수 없도록 폐기해.
     *
     * 서비스가 사용하는 기준 시간을 그대로 받아서
     * 만료 검사 시간과 폐기 시간을 일치시켜.
     */
    public void revoke(LocalDateTime revokedAt) {
        this.revokedAt = revokedAt;
    }
}
