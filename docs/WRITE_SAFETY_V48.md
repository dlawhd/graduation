# 동시 요청과 파일 복구 검증

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

저금통에 두 사람이 동시에 참여하거나 AI로 만든 그림을 저장하던 중 서버가 멈추면 어떤 일이 생길까요? 2026년 10월 5일에 검증한 V48의 처리 규칙과 테스트 결과를 정리했습니다.

| 확인할 상황 | 처리 기준 |
| --- | --- |
| 정원을 줄이는 중에 친구가 참여함 | [먼저 처리된 요청의 결과를 확인](#동시-쓰기-잠금) |
| AI 변환에 실패한 뒤 파일만 남음 | [저장해 둔 키로 파일을 찾아 정리](#ai-변환에-실패한-파일-정리) |
| 알림에서 오래된 답글로 이동함 | [상위 댓글을 추가해도 페이지 기준 유지](#댓글과-답글) |
| 긴 쪽지를 작성함 | [화면과 서버에 같은 길이 제한 적용](#쪽지-본문) |

## 동시 쓰기 잠금

정원이 4명인 저금통에 이미 3명이 있습니다. 관리자가 정원을 3명으로 줄이는 순간 친구가 초대를 수락하면 두 요청 중 하나만 성공해야 합니다.

초대 수락과 설정 변경은 같은 저금통 행에 쓰기 잠금을 겁니다. 나중에 잠금을 얻은 요청은 `READ_COMMITTED`에서 최신 인원과 정원을 확인합니다. 정원을 검사하고 참여 인원을 반영할 때까지 잠금을 유지합니다.

[두 가지 처리 순서 비교](architecture/decisions.md#1-남은-한-자리를-누가-가져갈까)　[저금통 처리 코드](../src/main/java/shop/esjh/memoryjar/service/jar/JarService.java)

**첫 리액션도 같은 원리를 적용합니다.** 처음에는 잠글 리액션 행이 없어서 먼저 쪽지를 잠급니다. 그 뒤 최신 리액션을 확인합니다. 같은 사람이 같은 이모지를 연속으로 누르면 첫 요청에서 추가하고 두 번째 요청에서 취소합니다. 직접 삭제할 때도 같은 쪽지를 잠급니다.

<details>
<summary>자동 개봉 시각과 설정 변경이 겹치면 어떻게 하나요?</summary>

개봉 시각이 지났는지 확인하고 상태를 보정하는 작업은 별도 트랜잭션인 `REQUIRES_NEW`로 실행합니다. 설정 변경 요청이 먼저 저금통을 잠그면 보정 작업이 같은 행에서 대기할 수 있습니다. 그래서 보정을 마친 뒤 설정 변경용 잠금을 얻고 개봉 정책과 상태를 다시 확인합니다.

</details>

## AI 변환에 실패한 파일 정리

S3에 그림을 저장한 직후 서버가 멈추면 DB에 생성 결과를 기록하지 못할 수 있습니다. 이때도 파일을 다시 찾을 수 있도록 **업로드 전에 파일 키를 먼저 기록합니다.**

1. 이미지 심사를 마치면 짧은 DB 트랜잭션에서 파일 키를 저장합니다.
2. 트랜잭션이 끝난 뒤 S3에 파일을 전송합니다. 생성에 성공하면 결과를 DB에 기록합니다.
3. 업로드는 끝났지만 생성이 실패한 경우 파일을 삭제합니다. 파일을 지우거나 삭제 시각을 기록하는 데 실패하면 키를 남겨 다시 시도합니다.
4. 업로드 결과를 확인할 수 없으면 삭제를 보류합니다. 정리 작업은 유예 시간이 지난 뒤 실패 상태와 파일 키를 다시 확인합니다.

[설계 배경](architecture/decisions.md#3-ai-결과-파일과-db의-상태가-어긋나면-어떻게-복구할까)　[정리 작업 코드](../src/main/java/shop/esjh/memoryjar/service/ai/AiDraftCleanupService.java)

<details>
<summary>V48에서 추가한 열과 삭제 조건</summary>

`jar_ai_generations`에 값이 비어 있을 수 있는 열 두 개와 조회 인덱스를 추가했습니다.

| 컬럼 | 목적 |
| --- | --- |
| `candidate_upload_s3_key VARCHAR(512)` | PUT 전에 짧은 DB 트랜잭션에서 커밋하는 업로드 예약 키 |
| `candidate_cleanup_at DATETIME(6)` | FAILED 예약 파일의 삭제가 실제 성공한 시각 |

- 삭제 직전에 상태가 `FAILED`인지 확인합니다. 예약 키가 일치하고 아직 정리되지 않은 파일만 삭제합니다. `SUCCEEDED` 상태의 파일은 제외합니다.
- 업로드 결과가 불분명하면 실패 상태가 확정된 시점부터 `max(180초, terminalDraftGraceSeconds)`만큼 기다립니다.
- S3 SDK는 한 번의 시도에 30초를 허용합니다. 재시도를 포함한 제한 시간은 120초입니다. 브라우저의 서명 URL 업로드 방식은 유지했습니다.
- 실패한 행의 `generated_s3_key`는 기존 규칙대로 `NULL`입니다. 성공한 후보의 정리 규칙도 유지했습니다. 예약 키는 REST와 WebSocket 응답에 담지 않습니다.
- 파일 정리는 `aiCleanupTaskScheduler`의 별도 스레드에서 실행합니다. S3 응답이 늦어져도 자동 개봉과 세션 검사에 쓰는 스레드를 점유하지 않습니다.

</details>

## 댓글과 답글

댓글을 30개씩 읽다가 알림으로 특정 답글에 들어가면 상위 댓글도 함께 보여야 합니다. 이때 추가된 댓글까지 페이지 계산에 넣으면 다음 페이지에서 일부 댓글을 건너뛸 수 있습니다. **다음 페이지의 기준은 원래 목록의 마지막 ID로 유지합니다.**

[댓글 처리 코드](../src/main/java/shop/esjh/memoryjar/service/note/NoteCommentService.java)　[화면에서 답글을 연결하는 코드](../frontend/src/features/jarDetail/utils/commentPaging.mjs)

<details>
<summary>댓글 조회 API와 삭제 순서</summary>

`GET /api/v1/jars/{jarId}/notes/{noteId}/comments/page`

| 요청 값 | 용도 |
| --- | --- |
| `cursor` | 첫 조회는 0으로 시작합니다. 다음부터 직전 응답의 `nextCursor`를 사용합니다. 음수는 허용하지 않습니다. |
| `size` | 기본값은 30입니다. 1개부터 100개까지 요청할 수 있습니다. |
| `focusId` | 알림으로 열거나 방금 작성한 댓글의 상위 경로도 함께 읽을 때 지정합니다. |

응답의 `data`에는 `items`, `hasMore`, `nextCursor`, `totalCount`, `flat`이 들어갑니다. `totalCount`는 화면에 펼친 개수와 관계없이 전체 댓글 수를 뜻합니다.

- ID 오름차순으로 `size + 1`개를 조회해 다음 페이지가 있는지 판단합니다. 작성자는 함께 읽고 컬렉션에는 fetch join을 사용하지 않습니다.
- `items`는 `NoteCommentItem`을 한 줄로 나열한 목록입니다. 각 항목의 `replies`는 비워 두고 `flat=true`를 반환합니다.
- `focusId`를 지정하면 먼저 모든 댓글의 ID와 부모 ID를 읽습니다. 상위 댓글 본문은 최대 100개씩 읽어 추가하므로 응답 항목이 `size`보다 많을 수 있습니다.
- 답글 작성과 삭제는 같은 쪽지를 잠급니다. 삭제할 때는 하위 댓글을 반복해서 찾아 ID 500개씩 삭제 표시합니다. 경로를 연결할 때도 반복문을 사용합니다.
- 답글 깊이를 제한하지 않습니다. 상위 경로를 찾거나 깊은 답글을 모두 펼칠 때는 읽고 그리는 비용이 늘어납니다.
- 기존 `GET .../comments`는 이전 클라이언트와의 호환을 위해 유지합니다. 이 방식은 댓글 전체를 읽고 중첩된 JSON을 반환하므로 새 화면에서는 페이지 API를 사용합니다.

</details>

## 쪽지 본문

`POST /api/v1/jars/{jarId}/notes`에서 본문인 `content`는 필수입니다. 작성 화면은 `maxLength=300`으로 입력을 제한하고 현재 글자 수를 표시합니다. 서버에서도 요청 객체와 서비스에서 길이를 확인합니다. 제한을 넘으면 HTTP 400으로 응답합니다.

Java의 `String.length()`와 JavaScript의 `String.length`는 모두 UTF-16 단위로 길이를 계산합니다. 이모지 하나가 두 단위 이상을 차지할 수 있습니다. 기존에 저장된 본문은 그대로 두고 첨부 파일, 제목, 태그의 처리 규칙도 유지했습니다.

## 배포 순서와 검증 결과

새 화면은 `/comments/page`를 호출하므로 V48 DB 변경과 백엔드를 먼저 배포하고 프론트엔드를 배포합니다. 기존 Flyway 스크립트는 유지합니다. V48 이전에 잃어버린 키는 새 열에서 복원할 수 없어 S3와 DB를 읽기 전용으로 대조한 뒤 정리 대상을 정합니다.

| 검증 환경 | 확인한 결과 |
| --- | --- |
| MariaDB 10.11 | 동시 요청과 댓글 조회 테스트 4개 통과. V47에서 V48로 업그레이드하는 테스트 1개 통과 |
| 백엔드 전체 | 테스트 1,683개 통과. 실패와 오류 및 건너뛴 항목은 모두 0개. `bootJar` 성공 |
| 프론트엔드 | 단위 테스트 82개 통과. 프로덕션 빌드 성공. 기존 대형 청크 경고 유지 |
| 브라우저 | PC 1,440px과 모바일 390px에서 쪽지 작성과 댓글 흐름 확인 |

<details>
<summary>테스트별 검증 범위와 실행 명령</summary>

- [WriteSafetyIntegrationTest](../src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java)는 Testcontainers의 MariaDB에서 첫 리액션 동시 요청과 1,100단계 답글 삭제를 확인했습니다. 정원 축소와 초대 참여가 겹치는 상황은 6회 반복했습니다. 댓글 커서와 상위 경로도 확인했습니다.
- `AiCandidateCleanupV48MigrationTest`는 기존 실패 행을 보존하면서 예약 키와 삭제 시각을 기록할 수 있는지 확인했습니다. 새 인덱스와 기존 실패 행의 제약 조건도 검사했습니다.
- [WriteSafetyQuerySmokeTest](../src/test/java/shop/esjh/memoryjar/service/WriteSafetyQuerySmokeTest.java)는 H2에서 JPQL, 깊은 답글, 작성자 조회 수, 정리할 파일 조회를 검사했습니다. 실제 잠금과 마이그레이션은 MariaDB에서 검증했습니다. 단위 테스트는 잠금 호출 순서와 오류 재시도를 확인했습니다.
- [브라우저 테스트](../frontend/tests/write-safety.browser.cjs)는 댓글 이어 보기, 오류 후 재시도, 답글 탐색과 작성, 300자 제한, 입자 타이머 전환을 확인했습니다. REST와 WebSocket에는 로컬 테스트 데이터를 사용했습니다. 실제 S3와 운영 DB 및 유료 AI는 호출하지 않았습니다.

```bash
./gradlew test --tests '*WriteSafetyIntegrationTest' --tests '*AiCandidateCleanupV48MigrationTest' --console=plain
./gradlew test bootJar --console=plain
```

Windows에서는 `./gradlew` 대신 `gradlew.bat`을 사용합니다.

</details>

[맨 위로](#동시-요청과-파일-복구-검증)
