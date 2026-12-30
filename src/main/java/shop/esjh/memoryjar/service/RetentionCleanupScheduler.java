// 운영자가 활성화한 경우에만 보존 기간이 지난 인증 이력과 삭제된 알림을 조금씩 정리한다.
package shop.esjh.memoryjar.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.function.IntSupplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import shop.esjh.memoryjar.repository.EmailVerificationRepository;
import shop.esjh.memoryjar.repository.RefreshTokenRepository;
import shop.esjh.memoryjar.repository.notification.NotificationRepository;

/** 운영자가 활성화한 경우에만 보존 기간이 지난 인증 이력과 삭제된 알림을 조금씩 정리한다. */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.retention", name = "enabled", havingValue = "true")
public class RetentionCleanupScheduler {
    private final RefreshTokenRepository tokens;
    private final EmailVerificationRepository emails;
    private final NotificationRepository notifications;

    /** 한 테이블의 잠금 대기나 실패가 다른 정리까지 롤백하지 않도록 저장소별로 트랜잭션을 끝낸다. */
    @Scheduled(scheduler = "securityCleanupTaskScheduler", initialDelay = 120000, fixedDelay = 300000)
    public void cleanup() {
        var now = LocalDateTime.now(ZoneId.of("Asia/Seoul"));
        runBatch("refresh_tokens", () -> tokens.deleteExpiredBatch(now.minusDays(90), now));
        runBatch("email_verifications", () -> emails.deleteExpiredBatch(now.minusDays(30)));
        runBatch("notifications", () -> notifications.deleteRemovedBatch(now.minusDays(90)));
    }

    /** 정리 대상의 주소나 토큰이 로그에 기록되지 않도록 건수와 오류 유형만 남긴다. */
    private void runBatch(String table, IntSupplier action) {
        try {
            int deleted = action.getAsInt();
            if (deleted > 0) {
                log.info("[RETENTION] table={} deleted={}", table, deleted);
            }
        } catch (RuntimeException error) {
            log.error("[RETENTION_FAILED] table={} error={}", table, error.getClass().getSimpleName());
        }
    }
}
