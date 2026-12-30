// 문의 요청 횟수를 집계하고 허용 범위를 관리한다 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.support;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import shop.esjh.memoryjar.entity.support.SupportRateLimit;
import java.time.LocalDateTime;
import java.util.Optional;

/** 없는 카운터도 원자적으로 확보한 뒤 행 잠금을 잡는다. 정리는 한 번에 100건으로 제한한다. */
public interface SupportRateLimitRepository extends JpaRepository<SupportRateLimit, String> {
    // 제한 횟수를 집계할 기준 행이 없으면 만든다.
    @Modifying @Query(value = """
        INSERT INTO support_rate_limits(rate_key,window_start,used_count,updated_at) VALUES(:key,:now,0,:now)
        ON DUPLICATE KEY UPDATE rate_key=rate_key
        """, nativeQuery = true)
    void ensure(@Param("key") String key, @Param("now") LocalDateTime now);
    // 동시 요청이 허용량을 중복 사용하지 않도록 집계 행을 잠근다.
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from SupportRateLimit r where r.rateKey=:key")
    Optional<SupportRateLimit> lock(@Param("key") String key);
    // 오래된 제한 기록을 최대 100건씩 지운다.
    @Modifying @Query(value = "DELETE FROM support_rate_limits WHERE updated_at < :cutoff LIMIT 100", nativeQuery = true)
    int purge(@Param("cutoff") LocalDateTime cutoff);
}
