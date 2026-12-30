// 저금통 초대코드와 사용 기한 정보를 관리한다.
package shop.esjh.memoryjar.entity.jar;

import shop.esjh.memoryjar.entity.User;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import jakarta.persistence.EntityListeners;

import java.time.LocalDateTime;
import java.time.ZoneId;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "jar_invites")
@EntityListeners(AuditingEntityListener.class)
public class JarInvite {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "invite_id")
    private Long inviteId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "jar_id", nullable = false)
    private Jar jar;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Column(name = "code", nullable = false, unique = true, length = 50)
    private String code;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "revoked_at")
    private LocalDateTime revokedAt;

    @Column(name = "max_uses", nullable = false)
    private int maxUses;

    @Column(name = "used_count", nullable = false)
    private int usedCount;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Builder
    private JarInvite(
            Jar jar,
            User createdBy,
            String code,
            LocalDateTime expiresAt,
            int maxUses
    ) {
        this.jar = jar;
        this.createdBy = createdBy;
        this.code = code;
        this.expiresAt = expiresAt;
        this.maxUses = maxUses;
        this.usedCount = 0;
    }

    // 초대 유효 시간이 지났는지 확인한다.
    public boolean isExpired(LocalDateTime now) {

        // 현재 시간이 만료 시각과 같거나, 만료 시각보다 뒤라면 만료로 본다.
        return now.isEqual(this.expiresAt) || now.isAfter(this.expiresAt);
    }

    // 발급 후 폐기된 코드인지 확인한다.
    public boolean isRevoked() {
        return this.revokedAt != null;
    }

    // 허용된 사용 횟수를 모두 소진했는지 확인한다.
    public boolean isExhausted() {
        return this.usedCount >= this.maxUses;
    }

    // 만료, 폐기, 사용 횟수를 종합해 초대 가능 여부를 판단한다.
    public boolean isAvailable(LocalDateTime now) {
        return !isExpired(now) && !isRevoked() && !isExhausted();
    }

    // 초대가 사용된 횟수를 한 번 늘린다.
    public void increaseUsedCount() {
        if (isExhausted()) {
            throw new IllegalStateException("이미 최대 사용 횟수를 모두 사용한 초대장이야.");
        }
        this.usedCount++;
    }

    // 추가 참여를 막도록 초대코드를 폐기한다.
    public void revoke() {
        this.revokedAt = LocalDateTime.now(KST);
    }
}