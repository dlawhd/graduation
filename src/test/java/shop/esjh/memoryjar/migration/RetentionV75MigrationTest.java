// RetentionV75 스키마 변경 후 데이터와 제약 조건을 검증한다.
package shop.esjh.memoryjar.migration;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Pattern;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MariaDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

/** 직전 릴리스가 가진 SQL만으로 새 DB의 검증, 재시작과 알림 읽기, 쓰기가 가능한지 확인한다. */
@Testcontainers
class RetentionV75MigrationTest {
    @Container
    static final MariaDBContainer<?> database = new MariaDBContainer<>("mariadb:10.11");

    // old.info() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void previousReleaseCanRestartAfterUpgradeAndNewReleaseCanReturn(@TempDir Path previous) throws IOException {
        // target(74)만 지정하면 V75 파일도 볼 수 있으므로 실제 구버전처럼 파일 자체를 분리한다.
        var version = Pattern.compile("V(\\d+)__.*\\.sql");
        try (var migrations = Files.list(Path.of("src/main/resources/db/migration"))) {
            for (Path sql : migrations.toList()) {
                var match = version.matcher(sql.getFileName().toString());
                if (match.matches() && Integer.parseInt(match.group(1)) <= 74) {
                    Files.copy(sql, previous.resolve(sql.getFileName()));
                }
            }
        }
        var old = configuration("filesystem:" + previous.toAbsolutePath()).load();
        var current = configuration("classpath:db/migration").target("75").load();
        old.migrate();
        assertThat(old.info().current().getVersion().getVersion()).isEqualTo("74");
        var db = new JdbcTemplate(new DriverManagerDataSource(database.getJdbcUrl(),
                database.getUsername(), database.getPassword()));
        db.update("INSERT INTO users(id,name,email) VALUES (1,'사용자','test@example.invalid')");
        String insert = "INSERT INTO notifications(user_id,type,payload_json) VALUES (1,'NOTE_COMMENTED','{}')";
        db.update(insert);
        db.update("UPDATE notifications SET deleted_at = NOW() WHERE user_id = 1");
        assertThat(current.migrate().migrationsExecuted).isOne();
        assertThat(db.queryForList("""
                SELECT column_name FROM information_schema.statistics
                WHERE table_schema=DATABASE() AND table_name='notifications'
                  AND index_name='idx_notifications_removed' ORDER BY seq_in_index
                """, String.class)).containsExactly("deleted_at", "notification_id");

        // 배포 롤백은 스키마를 내리지 않고 직전 API만 재시작한다.
        old.validate();
        assertThat(old.migrate().migrationsExecuted).isZero();
        db.update(insert);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notifications WHERE deleted_at IS NULL", Integer.class)).isOne();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notifications WHERE deleted_at IS NOT NULL", Integer.class)).isOne();
        current.validate();
        assertThat(current.migrate().migrationsExecuted).isZero();
    }

    private org.flywaydb.core.api.configuration.FluentConfiguration configuration(String location) {
        return Flyway.configure().dataSource(database.getJdbcUrl(), database.getUsername(), database.getPassword())
                .locations(location);
    }
}
