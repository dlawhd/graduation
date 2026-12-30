// 보관 기한에 따른 자료 정리 동작을 확인한다.
package shop.esjh.memoryjar.repository;

import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import shop.esjh.memoryjar.repository.notification.NotificationRepository;
import shop.esjh.memoryjar.repository.support.AbstractMariaDbRepositoryTest;
import shop.esjh.memoryjar.config.JpaAuditConfig;

import static org.assertj.core.api.Assertions.assertThat;

/** 실제 MariaDB에서 보존 기한 경계, 활성 세션, 재실행과 한 번에 지울 수 있는 수를 검증한다. */
@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=none")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditConfig.class)
class RetentionRepositoryTest extends AbstractMariaDbRepositoryTest {
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 27, 9, 0);
    private static final LocalDateTime CUTOFF = NOW.minusDays(90);
    private static final LocalDateTime OLD = CUTOFF.minusSeconds(1);
    @Autowired JdbcTemplate db;
    @Autowired RefreshTokenRepository tokens;
    @Autowired EmailVerificationRepository emails;
    @Autowired NotificationRepository notifications;

    @Test
    void keepsRotatedAncestorsUntilLogoutCannotAffectALiveSession() {
        long user = saveUser("retention", "retention@example.invalid", "테스트").getId();
        flushAndClear();
        token(user, "expired", OLD, null);
        token(user, "revoked", OLD, OLD);
        token(user, "recent", OLD, CUTOFF);
        token(user, "boundary", CUTOFF, null);
        token(user, "future", NOW.plusDays(1), OLD);
        token(user, "rotation", OLD, OLD);
        token(user, "rotation", NOW.plusDays(1), null);
        assertThat(tokens.deleteExpiredBatch(CUTOFF, NOW)).isEqualTo(2);
        assertThat(db.queryForList("SELECT session_id FROM refresh_tokens WHERE user_id=?", String.class, user))
                .containsExactlyInAnyOrder("recent", "boundary", "future", "rotation", "rotation");
        assertThat(tokens.deleteExpiredBatch(CUTOFF, NOW)).isZero();
        assertThat(tokens.revokeSession(user, "rotation", NOW)).isOne();
        assertThat(tokens.deleteExpiredBatch(CUTOFF, NOW)).isOne();
    }

    private void token(long user, String session, LocalDateTime expiry, LocalDateTime revoked) {
        db.update("""
                INSERT INTO refresh_tokens(user_id,session_id,token_hash,expires_at,revoked_at)
                VALUES(?,?,SHA2(UUID(),256),?,?)
                """, user, session, expiry, revoked);
    }

    @Test
    void protectsResentCodesAndUnexpiredVerificationGrants() {
        db.update("""
                INSERT INTO email_verifications(email,purpose,code_hash,code_expires_at,last_sent_at,updated_at)
                VALUES ('old@example.invalid','SIGNUP',REPEAT('0',64),?,?,?),
                       ('resent@example.invalid','SIGNUP',REPEAT('0',64),?,?,?),
                       ('edge@example.invalid','SIGNUP',REPEAT('0',64),?,?,?)
                """, OLD, OLD, OLD, OLD, OLD, NOW, CUTOFF, OLD, OLD);
        db.update("""
                INSERT INTO email_verifications(email,purpose,code_hash,code_expires_at,last_sent_at,updated_at,
                    verified_at,verification_token_hash,verification_expires_at)
                VALUES ('active@example.invalid','PASSWORD_RESET',REPEAT('0',64),?,?,?,?,REPEAT('1',64),?)
                """, OLD, OLD, OLD, OLD, NOW.plusMinutes(1));
        assertThat(emails.deleteExpiredBatch(CUTOFF)).isOne();
        assertThat(emails.deleteExpiredBatch(CUTOFF)).isZero();
        assertThat(db.queryForList("SELECT email FROM email_verifications", String.class))
                .containsExactlyInAnyOrder("resent@example.invalid", "edge@example.invalid", "active@example.invalid");
    }

    @Test
    void capsBatchAndPreservesVisibleReadAndUnreadNotifications() {
        long user = saveUser("alerts", "alerts@example.invalid", "알림").getId();
        flushAndClear();
        db.update("""
                INSERT INTO notifications(user_id,type,payload_json,deleted_at)
                SELECT ?, 'NOTE_COMMENTED', '{}', ? FROM seq_1_to_501
                """, user, OLD);
        db.update("""
                INSERT INTO notifications(user_id,type,payload_json,created_at,deleted_at,is_read,read_at)
                VALUES (?, 'NOTE_COMMENTED', '{}', ?, NULL, TRUE, ?),
                       (?, 'NOTE_COMMENTED', '{}', ?, NULL, FALSE, NULL),
                       (?, 'NOTE_COMMENTED', '{}', ?, ?, FALSE, NULL)
                """, user, OLD, OLD, user, OLD, user, OLD, CUTOFF);
        assertThat(notifications.deleteRemovedBatch(CUTOFF)).isEqualTo(500);
        assertThat(notifications.deleteRemovedBatch(CUTOFF)).isOne();
        assertThat(notifications.deleteRemovedBatch(CUTOFF)).isZero();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id=?", Long.class, user))
                .isEqualTo(3);
    }
}
