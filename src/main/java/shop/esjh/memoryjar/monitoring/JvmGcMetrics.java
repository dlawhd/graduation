// 자바 가상 머신의 메모리 정리 작업을 측정한다.
package shop.esjh.memoryjar.monitoring;

import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.util.List;

/** GC를 실행하지 않고 JVM이 이미 집계한 누적 횟수·시간만 읽는다. 미지원 값은 null이다. */
public final class JvmGcMetrics {
    private JvmGcMetrics() { }

    // 현재 JVM이 제공하는 측정값을 읽는다.
    public static Snapshot read() { return read(ManagementFactory.getGarbageCollectorMXBeans()); }

    // 현재 JVM이 제공하는 측정값을 읽는다.
    static Snapshot read(List<GarbageCollectorMXBean> beans) {
        var collectors = beans.stream().map(bean -> new Collector(bean.getName(),
                supported(bean.getCollectionCount()), supported(bean.getCollectionTime()))).toList();
        boolean known = !collectors.isEmpty() && collectors.stream()
                .allMatch(c -> c.collectionCount() != null && c.collectionTimeMillis() != null);
        return new Snapshot(collectors, known ? collectors.stream().mapToLong(Collector::collectionCount).sum() : null,
                known ? collectors.stream().mapToLong(Collector::collectionTimeMillis).sum() : null);
    }

    // 현재 JVM이 이 지표를 제공하는지 확인한다.
    private static Long supported(long value) { return value >= 0 ? value : null; }

    // 여러 측정 시점의 지표를 수집한다.
    public record Collector(String name, Long collectionCount, Long collectionTimeMillis) { }
    // 측정한 시점의 지표를 하나의 결과로 묶는다.
    public record Snapshot(List<Collector> collectors, Long totalCollectionCount, Long totalCollectionTimeMillis) { }
}
