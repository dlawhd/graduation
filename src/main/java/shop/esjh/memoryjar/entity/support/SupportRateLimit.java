// 문의 요청 횟수를 집계하고 허용 범위를 관리한다.
package shop.esjh.memoryjar.entity.support;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;
import java.time.Duration;

/** 같은 접수자만 짧게 직렬화하는 DB 카운터다. 여러 서버에서도 제한과 중복 저장 검사가 일치한다. */
@Entity @Getter @NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "support_rate_limits")
public class SupportRateLimit {
    @Id @Column(length = 64, columnDefinition = "CHAR(64)") private String rateKey;
    @Column(nullable = false) private LocalDateTime windowStart;
    @Column(nullable = false) private int usedCount;
    @Column(nullable = false) private LocalDateTime updatedAt;
    // 요청 제한 기록의 마지막 사용 시각을 갱신한다.
    public void touch(LocalDateTime now) { updatedAt = now; }
    // 허용 횟수를 확인하고 이번 요청을 집계한다.
    public boolean consume(int limit, Duration period, LocalDateTime now) {
        touch(now);
        if (!windowStart.plus(period).isAfter(now)) { windowStart = now; usedCount = 0; }
        if (usedCount >= limit) return false;
        usedCount++; return true;
    }
}
