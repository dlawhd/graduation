// JarSceneryV66 스키마 변경 후 데이터와 제약 조건을 검증한다.
package shop.esjh.memoryjar.migration;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.MariaDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import shop.esjh.memoryjar.enums.jar.JarScenery;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 풍경을 추가한 뒤에도 기존 저금통의 배경과 허용값 제약이 유지되는지 확인한다. */
@Testcontainers
class JarSceneryV66MigrationTest {
    @Container
    static final MariaDBContainer<?> database = new MariaDBContainer<>("mariadb:10.11")
            .withDatabaseName("jar_scenery_v66").withUsername("test").withPassword("test");

    // 기존 저금통을 보존하면서 새 배경을 모두 선택할 수 있다.
    @Test
    void keepsExistingJarsAndAcceptsAllSceneryChoices() throws SQLException {
        migrate("65");
        try (var connection = database.createConnection(""); var statement = connection.createStatement()) {
            statement.execute("INSERT INTO users(id,name,email) VALUES(1,'시험','scenery@example.invalid')");
            statement.execute("""
                INSERT INTO jars(jar_id,owner_id,name,theme,max_members,open_at,scenery) VALUES
                (1,1,'갈대 호수','SPRING',2,DATE_ADD(NOW(),INTERVAL 1 DAY),'REED_LAKE'),
                (2,1,'테마 기본','SPRING',2,DATE_ADD(NOW(),INTERVAL 1 DAY),NULL)
                """);
        }

        migrate("66");
        try (var connection = database.createConnection(""); var statement = connection.createStatement()) {
            try (var rows = statement.executeQuery("SELECT scenery FROM jars ORDER BY jar_id")) {
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isEqualTo("REED_LAKE");
                assertThat(rows.next()).isTrue();
                assertThat(rows.getString(1)).isNull();
            }
            try (var update = connection.prepareStatement("UPDATE jars SET scenery=? WHERE jar_id=1")) {
                for (JarScenery scenery : JarScenery.values()) {
                    update.setString(1, scenery.name());
                    assertThat(update.executeUpdate()).isEqualTo(1);
                }
                update.setString(1, "UNKNOWN_SCENE");
                assertThatThrownBy(update::executeUpdate).isInstanceOf(SQLException.class);
            }
        }
    }

    private void migrate(String version) {
        Flyway.configure().dataSource(database.getJdbcUrl(), database.getUsername(), database.getPassword())
                .locations("classpath:db/migration").target(version).load().migrate();
    }
}
