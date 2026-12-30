// RetentionCleanupScheduler의 동작을 확인한다.
package shop.esjh.memoryjar.service;

import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.dao.QueryTimeoutException;
import shop.esjh.memoryjar.repository.EmailVerificationRepository;
import shop.esjh.memoryjar.repository.RefreshTokenRepository;
import shop.esjh.memoryjar.repository.notification.NotificationRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/** 운영자가 켠 경우에만 정리하며 한 저장소의 실패를 다음 저장소로 전파하지 않는다. */
class RetentionCleanupSchedulerTest {
    @Test
    void disabledWithoutExplicitOptIn() {
        new ApplicationContextRunner().withUserConfiguration(RetentionCleanupScheduler.class)
                .run(context -> assertThat(context).doesNotHaveBean(RetentionCleanupScheduler.class));
    }

    // cutoff.getValue() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void keepsIndependentWindowsAndContinuesAfterTimeout() {
        var tokens = mock(RefreshTokenRepository.class);
        var emails = mock(EmailVerificationRepository.class);
        var alerts = mock(NotificationRepository.class);
        when(tokens.deleteExpiredBatch(any(), any())).thenThrow(new QueryTimeoutException("timeout"));
        new ApplicationContextRunner().withUserConfiguration(RetentionCleanupScheduler.class)
                .withBean(RefreshTokenRepository.class, () -> tokens)
                .withBean(EmailVerificationRepository.class, () -> emails)
                .withBean(NotificationRepository.class, () -> alerts)
                .withPropertyValues("app.retention.enabled=true")
                .run(context -> context.getBean(RetentionCleanupScheduler.class).cleanup());
        var now = org.mockito.ArgumentCaptor.forClass(LocalDateTime.class);
        var cutoff = org.mockito.ArgumentCaptor.forClass(LocalDateTime.class);
        verify(tokens).deleteExpiredBatch(cutoff.capture(), now.capture());
        assertThat(cutoff.getValue()).isEqualTo(now.getValue().minusDays(90));
        verify(emails).deleteExpiredBatch(now.getValue().minusDays(30));
        verify(alerts).deleteRemovedBatch(cutoff.getValue());
    }
}
