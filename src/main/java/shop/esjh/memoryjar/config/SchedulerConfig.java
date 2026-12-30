// 주기적으로 실행하는 일반 작업과 이미지 정리 작업의 실행 자원을 나눈다.
package shop.esjh.memoryjar.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

/** 오래 걸리는 AI 파일 정리를 자동 오픈·세션 검사와 별도 스레드에서 실행한다. */
@Configuration
public class SchedulerConfig {
    // 일반 예약 작업에 사용할 실행기를 등록한다.
    @Bean
    public ThreadPoolTaskScheduler taskScheduler() {
        return scheduler("jar-lifecycle-");
    }

    // AI 파일 정리가 일반 예약 작업을 지연시키지 않도록 실행기를 분리한다.
    @Bean
    public ThreadPoolTaskScheduler aiCleanupTaskScheduler() {
        return scheduler("ai-cleanup-");
    }

    /** 문의 사진 삭제가 느려져도 자동 오픈이나 AI 후보 정리를 지연시키지 않는다. */
    @Bean
    public ThreadPoolTaskScheduler supportCleanupTaskScheduler() {
        return scheduler("support-cleanup-");
    }

    /** 일반 업로드 삭제가 지연돼도 AI 작업의 시간 초과 정리는 계속 실행한다. */
    @Bean
    public ThreadPoolTaskScheduler fileCleanupTaskScheduler() {
        return scheduler("file-cleanup-");
    }

    /** 저장소 장애로 파일 삭제가 오래 걸려도 인증 요청 제한 기록은 정해진 주기로 정리한다. */
    @Bean
    public ThreadPoolTaskScheduler securityCleanupTaskScheduler() {
        return scheduler("security-cleanup-");
    }

    // 스레드 이름과 실행 정책을 설정해 예약 작업용 풀을 만든다.
    private ThreadPoolTaskScheduler scheduler(String prefix) {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(1);
        scheduler.setThreadNamePrefix(prefix);
        scheduler.setRemoveOnCancelPolicy(true);
        scheduler.setAwaitTerminationSeconds(10);
        return scheduler;
    }
}
