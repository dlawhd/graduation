# 백엔드 데이터 보존과 조회 개선 7~12

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

<details>
<summary><strong>목차 보기</strong></summary>

- [먼저 확인할 운영 사항](#먼저-확인할-운영-사항)
- [7~8. 정리 작업의 동작과 운영 절차](#78-정리-작업의-동작과-운영-절차)
- [9~10. 자동 오픈과 추억 뽑기](#910-자동-오픈과-추억-뽑기)
- [11. 쪽지 검색 SQL과 인덱스](#11-쪽지-검색-sql과-인덱스)
- [12. 배포와 롤백](#12-배포와-롤백)
- [테스트 재현](#테스트-재현)
- [2026년 12월 27일 검증 결과](#2026년-12월-27일-검증-결과)

</details>

작성 및 검증일 **2026년 12월 27일 일요일 (KST, Asia/Seoul)**
대상은 Spring Boot API와 MariaDB 10.11이다. HTTP 요청, 응답과 프론트엔드 계약은 그대로다. 테스트에는 격리된 DB와 합성 데이터만 사용했다.

## 먼저 확인할 운영 사항

**기본 설정은 정리 중지다.** V75를 적용해도 보관 중인 행을 삭제하지 않는다. 보존 기간은 이번에 선택한 운영 기본안이며 법정 보존 기간을 의미하지 않는다. 삭제 정책과 백업 복구 가능 여부를 검토한 뒤 활성화한다. 기존 토큰 발급, 회전, 이메일 인증과 알림 조회는 정리 기능을 꺼도 동작한다.

| 번호 | 기존 문제 | 변경 내용과 확인 기준 |
| --- | --- | --- |
| 7 | 회전, 만료된 리프레시 토큰이 계속 쌓인다. 이전 토큰을 바로 지우면 뒤늦은 로그아웃이 실패할 수 있다. | 만료 후 90일이 지나야 한다. 폐기했다면 폐기 후에도 90일이 지나야 한다. 같은 사용자, 세션에 유효한 토큰이 하나라도 있으면 보존한다. |
| 8 | 이메일 인증 코드 만료와 인증 완료 후 발급한 토큰 만료 시각이 다르다. 알림은 읽음과 삭제가 다르다. | 이메일은 코드, 후속 토큰 만료와 마지막 전송, 갱신, 소비가 모두 30일을 넘긴 경우만 삭제한다. 알림은 삭제 표시 후 90일을 넘긴 경우만 정리한다. |
| 9 | 개방할 저금통을 한꺼번에 엔티티로 읽었다. 성공한 대상이 목록에서 빠지면 페이지 번호 방식은 누락을 만들 수 있다. | 시각과 ID 두 값만 100건씩 읽는다. 마지막으로 시도한 시각과 ID 다음부터 이어 간다. |
| 10 | 뽑기 후보 수를 이미 센 뒤 한 장을 가져오는 요청에 전체 건수 조회가 또 붙을 수 있었다. | 한 장은 `List<Note>`와 크기 1의 `PageRequest`로 가져온다. 작성자 접근까지 포함해 해당 구간 SQL 한 건을 검증했다. |
| 11 | 날짜 정렬과 작성자 필터가 여러 곳에 흩어져 있었다. 부분 문자열, 태그 검색과 정렬에 인덱스가 얼마나 쓰이는지 불명확했다. | 정렬과 내 쪽지 필터를 공통화했다. 실제 MariaDB에서 대표 SQL의 실행 계획을 비교했다. |
| 12 | 배포 실패 시 API 이미지만 되돌아가고 적용된 DB 변경은 남는다. | 새 인덱스만 추가한다. V74 파일만 보는 이전 Flyway의 검증, 재시작과 알림 읽기, 쓰기, V75 재적용을 시험했다. |

## 7~8. 정리 작업의 동작과 운영 절차

- [설정](../src/main/resources/application.yml)의 `app.retention.enabled`는 `APP_RETENTION_ENABLED` 값이 없으면 `false`다. 활성화한 인스턴스마다 [정리 스케줄러](../src/main/java/shop/esjh/memoryjar/service/RetentionCleanupScheduler.java)가 시작 2분 후 한 번, 이후 직전 작업 종료 5분 후마다 실행된다. 한 인스턴스부터 켠다.
- 실행 시점의 한국 시각을 한 번 구한다. 모든 보존 기한은 엄격한 `<` 비교로 계산하므로 정확히 경계에 있는 행은 다음 실행까지 유지한다.
- 기존 보안 정리 실행기를 사용한다. 저장소별로 정렬 후 최대 500건씩 한 번만 삭제한다. 배치 한도가 전체 스캔 행 수나 잠금 대기 시간까지 제한하지는 않는다. 한 테이블 실패는 다음 테이블과 분리하며 다음 주기에 재시도한다.
- [토큰](../src/main/java/shop/esjh/memoryjar/repository/RefreshTokenRepository.java)의 경우 폐기한 지 오래됐어도 원래 만료 시각이 지나지 않았다면 유지한다. [이메일 인증](../src/main/java/shop/esjh/memoryjar/repository/EmailVerificationRepository.java)은 재전송이나 진행 중인 비밀번호 재설정의 유효기간을 보호한다. [알림](../src/main/java/shop/esjh/memoryjar/repository/notification/NotificationRepository.java)은 삭제되지 않은 읽음, 미읽음 알림을 모두 보존한다.
- 운영 도입 전 아래 읽기 전용 쿼리를 복제본이나 비혼잡 시간에 실행해 삭제 예상 규모를 검토한다. 인증 데이터나 본문은 출력하지 않는다. 기준 시각 이후 활동과 동시 요청에 따라 수가 달라질 수 있다.

```sql
SET @kst = UTC_TIMESTAMP(6) + INTERVAL 9 HOUR;
SET @t90 = @kst - INTERVAL 90 DAY;
SET @t30 = @kst - INTERVAL 30 DAY;

SELECT COUNT(*) AS token_candidates FROM refresh_tokens t
WHERE t.expires_at < @t90 AND (t.revoked_at IS NULL OR t.revoked_at < @t90)
  AND NOT EXISTS (
      SELECT 1 FROM refresh_tokens live
      WHERE live.user_id=t.user_id AND live.session_id=t.session_id
        AND live.revoked_at IS NULL AND live.deleted_at IS NULL AND live.expires_at > @kst
  );

SELECT COUNT(*) AS email_candidates FROM email_verifications
WHERE code_expires_at < @t30 AND (verification_expires_at IS NULL OR verification_expires_at < @t30)
  AND updated_at < @t30 AND last_sent_at < @t30
  AND (consumed_at IS NULL OR consumed_at < @t30);

SELECT COUNT(*) AS notification_candidates FROM notifications WHERE deleted_at < @t90;
```

1. 스테이징에서 DB 스냅샷을 만들고 별도 환경에서 복원할 수 있는지 확인한다. V75 적용 전후 인덱스, DB 여유 공간과 장기 트랜잭션을 확인한다.
2. 삭제 대상과 보존 기간을 확인한 후 필요한 API 인스턴스의 환경 변수에만 `APP_RETENTION_ENABLED=true`를 전달하고 재시작한다.
3. `[RETENTION]`에서 테이블과 삭제 건수를, `[RETENTION_FAILED]`에서 오류 유형을 확인한다. 0건은 성공 로그를 생략한다. 로그인과 인증 지연, DB 잠금 대기와 삭제 대상 잔량도 함께 확인한다.
4. 이상 시 `APP_RETENTION_ENABLED=false`로 되돌리고 재시작한다. 이미 커밋된 물리 삭제는 설정 변경이나 API 롤백으로 복구되지 않는다. 필요하면 별도 복원 DB에서 대상과 현재 세션 상태를 대조한다. 폐기된 자격 증명을 다시 활성화하지 않는다.

## 9~10. 자동 오픈과 추억 뽑기

[자동 오픈 서비스](../src/main/java/shop/esjh/memoryjar/service/jar/JarOpenService.java)는 한 번의 실행에서 기준 시각을 고정한다. [저장소](../src/main/java/shop/esjh/memoryjar/repository/jar/JarRepository.java)는 아직 오픈 이벤트가 없는 행만 [DueJar](../src/main/java/shop/esjh/memoryjar/repository/jar/DueJar.java)로 읽는다. 오픈 시각이 같으면 저금통 ID로 순서를 결정한다. 100건은 한 조회의 상한이다. 대상이 더 있으면 같은 실행에서 계속 읽는다. 첫 100건 중 마지막 건이 실패해도 다음 101번째로 넘어가며 실패한 건은 다음 실행에서 다시 시도한다. 기존 건별 잠금과 독립 트랜잭션을 유지해 한 건의 실패가 다른 저금통을 되돌리지 않는다.

[추억 뽑기](../src/main/java/shop/esjh/memoryjar/service/jar/JarDailyDrawService.java)는 이미 뽑힌 쪽지를 제외하고 후보 수를 한 번 센다. 기존 무작위 위치 계산과 쪽지 번호순 정렬을 유지한다. 후보 한 장 조회에는 추가 개수 조회가 없다. 큰 오프셋 자체의 탐색 비용이나 권한 검사, 저장, 첨부 조회 비용은 여전히 존재한다.

## 11. 쪽지 검색 SQL과 인덱스

[NoteRepository](../src/main/java/shop/esjh/memoryjar/repository/note/NoteRepository.java)의 `MEMORY_ORDER`는 날짜가 없는 쪽지를 뒤에 두고 추억 날짜, 작성 시각, 쪽지 ID 순으로 정렬한다. 목록과 개수 쿼리에 같은 `OWN_SEARCH_FILTER`를 적용한다. 다른 저금통, 다른 작성자, 삭제한 쪽지가 내 검색 결과 건수에 섞이지 않아야 한다.

MariaDB 10.11 임시 컨테이너에 V1~V75를 적용했다. 저금통 100개에 쪽지 1만 건을 나누고 저금통마다 10명이 10건씩 작성했다. 태그에 모두 `sea`를 넣고 일부 추억 날짜를 비워 두었다. 통계 갱신 후 목록 첫 20건 조회와 동일한 조건의 대표 SQL을 `ANALYZE SELECT`로 비교했다. 아래 수치는 실행 계획의 **추정 행 수**이며 운영 성능 측정값이 아니다.

| 조회 | 선택된 인덱스 | 예상 대상 행 | 추가 정렬 |
| --- | --- | ---: | --- |
| 저금통 전체 | `idx_notes_jar_id` | 100 | 있음 |
| 작성자 한 명 | `idx_notes_jar_author_deleted_created` | 10 | 있음 |

동일 DB에 실험용 `(jar_id, deleted_at, note_date, created_at, note_id)` 인덱스를 만든 뒤 통계를 갱신해도 두 쿼리 모두 기존 인덱스를 선택했다. 날짜 미지정 값을 뒤로 보내는 `CASE`가 있고 검색어 앞에 와일드카드가 붙으며 태그는 JSON 내부까지 검색한다. 이 조건에서 새 인덱스가 정렬이나 본문 검사를 줄인다는 근거가 없어 배포 대상에서 제외했다. 한 저금통에 쪽지가 집중되면 다시 측정한다. `Using filesort`는 별도 정렬을 뜻하며 디스크 사용 여부를 그 표시만으로 판단할 수 없다.

아래 쿼리는 조회용이다. 검증 DB에서 ID와 검색어를 바꾸고 작성자 조건을 넣고 빼며 `key`, `rows`, `Extra`를 비교한다. 실제 서비스는 검색어를 바인딩하고 `!`, `%`, `_`를 이스케이프한다.

```sql
EXPLAIN SELECT n.note_id,n.title,n.content,n.note_date,n.location,a.id,a.name,
               n.is_encrypted,n.created_at,n.tags_json
FROM notes n JOIN users a ON a.id=n.author_id AND a.deleted_at IS NULL
WHERE n.jar_id=1 AND n.deleted_at IS NULL
  -- AND n.author_id=1
  AND (LOWER(n.title) LIKE '%sea%' ESCAPE '!'
    OR LOWER(n.content) LIKE '%sea%' ESCAPE '!'
    OR LOWER(n.location) LIKE '%sea%' ESCAPE '!'
    OR JSON_SEARCH(LOWER(CAST(n.tags_json AS CHAR)), 'one','%sea%','!') IS NOT NULL)
  AND JSON_SEARCH(LOWER(CAST(n.tags_json AS CHAR)), 'one','%sea%','!') IS NOT NULL
ORDER BY CASE WHEN n.note_date IS NULL THEN 1 ELSE 0 END,
         n.note_date,n.created_at,n.note_id LIMIT 20;
```

별도 1만 건씩의 알림, 토큰 데이터에서 정리 쿼리의 `EXPLAIN DELETE`도 확인했다. 알림은 새 `idx_notifications_removed`, 토큰은 기존 `idx_refresh_tokens_expires_at`, 같은 로그인 세션 조회는 `idx_refresh_tokens_session`을 사용했다.

## 12. 배포와 롤백

[배포 코드](../tools/deploy/deploy-api.py)는 장애 시 이전 API 이미지로 되돌린다. 따라서 구버전이 이미 변경된 DB에서도 동작해야 한다. 기존 마이그레이션 파일은 수정하지 않았다. [V75](../src/main/resources/db/migration/V75__index_removed_notifications.sql)는 알림의 `(deleted_at, notification_id)` 보조 인덱스만 추가한다. 기존 인덱스의 첫 열은 주로 사용자 ID이므로 전체 사용자에 걸친 오래된 삭제 알림 조회에 맞지 않았다.

1. 배포 전 스테이징에서 `SHOW INDEX FROM notifications`와 `SELECT version, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 3`를 확인한다. 같은 이름의 인덱스가 이미 있다면 열과 순서까지 확인한다. `IF NOT EXISTS`는 기존 정의를 수정하지 않는다.
2. 정리를 끈 상태로 배포한다. `ALGORITHM=INPLACE, LOCK=NONE`을 지원하지 않는 환경에서는 배포를 중지하고 원인을 확인한다. 온라인 인덱스 생성도 메타데이터 잠금과 공간이 필요하다.
3. V75 성공, 인덱스 열 순서, API 상태, 알림 조회, 생성, 토큰 갱신, 이메일 인증과 저금통 열기를 확인한다. 그 뒤에 별도로 정리 기능을 켠다.
4. API 회귀가 있으면 정리를 끄고 기존 절차로 이전 API 이미지를 복원한다. V75 인덱스와 이력은 유지한다. Flyway 이력 삭제나 무조건적인 `repair`는 하지 않는다. DDL이 부분 적용됐다면 실제 인덱스와 실패 이력을 대조한 뒤 복구한다.
5. [마이그레이션 테스트](../src/test/java/shop/esjh/memoryjar/migration/RetentionV75MigrationTest.java)는 V74까지만 담은 별도 디렉터리로 DB를 만들고 알림을 저장한다. V75를 적용한 뒤 같은 V74 파일만으로 다시 검증, 마이그레이션하고 기존 삭제 알림과 새 알림을 확인한다. V75로 돌아왔을 때 재실행된 SQL은 0개다. 검증 범위는 Flyway와 DB 읽기, 쓰기다. 실제 이전 운영 이미지의 기동과 트래픽 전환은 스테이징에서 별도 확인한다.

## 테스트 재현

Docker를 실행하고 프로젝트 루트에서 PowerShell로 다음 순서대로 진행한다. Testcontainers가 MariaDB 임시 DB를 직접 생성한다. 운영 접속 정보는 필요 없다.

```powershell
.\gradlew.bat test --tests "*RetentionRepositoryTest" --tests "*RetentionCleanupSchedulerTest" --tests "*RetentionV75MigrationTest"
.\gradlew.bat test --tests "*JarOpenServiceTest" --tests "*JarRepositoryTest" --tests "*JarDailyDrawServiceTest" --tests "*NoteRepositoryTest"
.\gradlew.bat test bootJar
```

| 테스트 | 기대 결과 |
| --- | --- |
| [정리 저장소](../src/test/java/shop/esjh/memoryjar/repository/RetentionRepositoryTest.java) | 경계 시각, 활성 세션, 재전송, 후속 인증을 보호한다. 오래된 삭제 알림 501건은 차례로 500건, 1건, 0건이 삭제된다. |
| [정리 스케줄러](../src/test/java/shop/esjh/memoryjar/service/RetentionCleanupSchedulerTest.java) | 설정이 없으면 등록되지 않는다. 토큰 작업이 시간 초과여도 이메일과 알림 정리를 시도한다. |
| [저금통 저장소](../src/test/java/shop/esjh/memoryjar/repository/jar/JarRepositoryTest.java)와 [오픈 서비스](../src/test/java/shop/esjh/memoryjar/service/jar/JarOpenServiceTest.java) | 같은 시각의 저금통이 다음 묶음에 이어진다. 미래, 오픈 완료 건을 제외하고 100번째 실패 뒤 101번째를 처리한다. |
| [뽑기 서비스](../src/test/java/shop/esjh/memoryjar/service/jar/JarDailyDrawServiceTest.java)와 [쪽지 저장소](../src/test/java/shop/esjh/memoryjar/repository/note/NoteRepositoryTest.java) | 후보 소진과 중복 수령을 차단한다. 두 번째 후보와 작성자 조회에 SQL 한 건만 실행된다. 작성자 범위, 삭제 제외, 페이지 정렬을 유지한다. |

결과는 `build/reports/tests/test/index.html`과 `build/test-results/test`에서 확인한다.

## 2026년 12월 27일 검증 결과

- Windows, Java 17 테스트 워커, Gradle 8.14.4, MariaDB 10.11 Testcontainers 환경에서 `test bootJar`가 8분 33초에 성공했다. JUnit XML 199개에서 총 2,559건 중 통과 2,551건, 실패 0건, 오류 0건, 건너뜀 8건을 확인했다.
- 위에 명시한 변경 관련 테스트 클래스 7개는 44건 모두 통과했다. 별도 실행 조건이 있는 HTTP, WebSocket 6건(`ISOLATED_E2E`), 읽기 시나리오 1건(`ISOLATED_READ_PREFLIGHT`), 300명 문의 부하 시험 1건(`ISOLATED_SUPPORT300`)은 기본 실행에서 제외됐다.
- 실행용 JAR에서 `DueJar.class`, `RetentionCleanupScheduler.class`, V75 SQL을 확인했다. `git diff --check`와 문서 상대 경로 검사도 통과했다.
- 운영 DB 변경, 실제 데이터 정리, 이전 운영 이미지로의 전환, 운영 규모 성능 측정은 수행하지 않았다.

[맨 위로](#백엔드-데이터-보존과-조회-개선-712)
