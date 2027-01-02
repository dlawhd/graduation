# 테이블과 데이터 관계

저금통에 참여하는 사람과 쪽지를 작성한 사람은 서로 다른 관계로 저장합니다. 아래 그림은 참여부터 작성과 답글까지의 흐름을 보여 줍니다.

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

**MariaDB 10.11**　V1~V75 적용 기준　**32개 테이블**　**345개 컬럼**　**45개 외래 키 컬럼**

[![사용자와 저금통의 참여 관계 및 쪽지에 연결되는 첨부와 댓글](images/core-erd.svg)](images/core-erd.svg)

## 한 사람이 여러 저금통에 참여하면

같은 사람이 두 저금통에 가입하면 `users`에는 한 명으로 남고 `jar_members`에는 저금통별로 참여 기록이 생깁니다. 쪽지를 넣으면 `notes`에 저금통과 작성자가 함께 기록됩니다. 이렇게 나누면 누가 썼는지 보존하면서 지금 읽을 수 있는 사람은 현재 참여 상태에 따라 판단할 수 있습니다.

| 지켜야 할 규칙 | DB에서 중복을 막는 값 |
| --- | --- |
| 같은 저금통에서 한 사람의 참여 기록은 하나입니다. | `jar_members (jar_id, user_id)` |
| 개봉 처리 경로가 겹쳐도 한 번만 기록합니다. | `jar_open_events (jar_id)` |
| 요청 번호가 있는 쪽지는 같은 사람이 같은 저금통에 중복 저장할 수 없습니다. | `notes (jar_id, author_id, client_request_id)` |
| 같은 쪽지에 한 사람의 리액션은 하나입니다. | `note_reactions (note_id, user_id)` |
| 하루 한 장을 뽑고 이전에 나온 쪽지는 다시 뽑지 않습니다. | `jar_daily_draws (jar_id, draw_date)`와 `(jar_id, note_id)` |

유일 제약만으로는 서로 다른 두 사람이 마지막 한 자리에 동시에 들어오는 일을 막을 수 없습니다. 서버는 같은 저금통을 잠근 뒤 정원을 다시 확인합니다. [처리 순서](architecture/decisions.md#1-남은-한-자리를-누가-가져갈까)와 [동시 요청 테스트](../src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java)에서 이 차이를 확인할 수 있습니다.

## 찾아보기

[계정과 로그인](#계정과-로그인)　[저금통과 참여](#저금통과-참여)　[쪽지와 첨부](#쪽지와-첨부)　[저금통 디자인](#저금통-디자인)　[대화와 알림](#대화와-알림)　[고객 문의](#고객-문의)　[이전 인증 구조](#이전-인증-구조)

표를 펼치면 컬럼 타입과 NULL 허용 여부 및 참조 대상을 볼 수 있습니다. PK는 기본 키이고 FK는 다른 테이블이나 같은 테이블의 행을 가리키는 외래 키입니다. 인덱스의 열은 실제 정렬 순서대로 표시했습니다.

## 계정과 로그인

<details>
<summary><strong>사용자 / users</strong></summary>

엔티티　[`User`](../src/main/java/shop/esjh/memoryjar/entity/User.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `id` | `bigint(20)` | 아니요 | PK |
| `email` | `varchar(255)` | 예 | — |
| `name` | `varchar(50)` | 예 | — |
| `birthyear` | `varchar(10)` | 예 | — |
| `provider` | `varchar(20)` | 예 | — |
| `provider_id` | `varchar(100)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `session_version` | `bigint(20)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_users_provider_provider_id` | 유일 | provider, provider_id |
| `uk_users_email` | 유일 | email |

</details>

<details>
<summary><strong>자체 로그인 정보 / user_local_credentials</strong></summary>

엔티티　[`UserLocalCredential`](../src/main/java/shop/esjh/memoryjar/entity/UserLocalCredential.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `local_credential_id` | `bigint(20)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `login_id` | `varchar(20)` | 아니요 | — |
| `password_hash` | `varchar(255)` | 아니요 | — |
| `password_changed_at` | `datetime(6)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_user_local_credentials_user` | 유일 | user_id |
| `uk_user_local_credentials_login_id` | 유일 | login_id |

</details>

<details>
<summary><strong>소셜 계정 연결 / user_oauth_accounts</strong></summary>

엔티티　[`UserOAuthAccount`](../src/main/java/shop/esjh/memoryjar/entity/UserOAuthAccount.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `oauth_account_id` | `bigint(20)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `provider` | `varchar(20)` | 아니요 | — |
| `provider_id` | `varchar(100)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_user_oauth_accounts_provider_provider_id` | 유일 | provider, provider_id |
| `uk_user_oauth_accounts_user_provider` | 유일 | user_id, provider |

</details>

<details>
<summary><strong>로그인 세션 갱신 / refresh_tokens</strong></summary>

엔티티　[`RefreshToken`](../src/main/java/shop/esjh/memoryjar/entity/RefreshToken.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `token_id` | `bigint(20)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `token_hash` | `char(64)` | 아니요 | — |
| `expires_at` | `datetime(6)` | 아니요 | — |
| `revoked_at` | `datetime(6)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `session_id` | `varchar(64)` | 아니요 | — |
| `operator_passkey_verified` | `tinyint(1)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_refresh_tokens_token_hash` | 유일 | token_hash |
| `idx_refresh_tokens_expires_at` | 일반 | expires_at |
| `idx_refresh_tokens_user_id` | 일반 | user_id |
| `idx_refresh_tokens_session` | 일반 | user_id, session_id, revoked_at, expires_at |

</details>

<details>
<summary><strong>이메일 인증 / email_verifications</strong></summary>

엔티티　[`EmailVerification`](../src/main/java/shop/esjh/memoryjar/entity/EmailVerification.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `verification_id` | `bigint(20)` | 아니요 | PK |
| `email` | `varchar(255)` | 아니요 | — |
| `purpose` | `varchar(30)` | 아니요 | — |
| `code_hash` | `char(64)` | 아니요 | — |
| `code_expires_at` | `datetime(6)` | 아니요 | — |
| `verified_at` | `datetime(6)` | 예 | — |
| `verification_token_hash` | `char(64)` | 예 | — |
| `verification_expires_at` | `datetime(6)` | 예 | — |
| `consumed_at` | `datetime(6)` | 예 | — |
| `attempt_count` | `int(11)` | 아니요 | — |
| `last_sent_at` | `datetime(6)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_email_verifications_email_purpose` | 유일 | email, purpose |
| `idx_email_verifications_code_expires_at` | 일반 | code_expires_at |
| `idx_email_verifications_verification_expires_at` | 일반 | verification_expires_at |

</details>

<details>
<summary><strong>운영자 패스키 / operator_passkeys</strong></summary>

JDBC　[`OperatorPasskeyRepository`](../src/main/java/shop/esjh/memoryjar/repository/OperatorPasskeyRepository.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `user_id` | `bigint(20)` | 아니요 | PK FK → `users.id` |
| `credential_id` | `varchar(1400)` | 아니요 | — |
| `user_handle` | `varbinary(64)` | 아니요 | — |
| `public_key_cose` | `varbinary(4096)` | 아니요 | — |
| `signature_count` | `bigint(20)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uq_operator_passkey_credential` | 유일 | credential_id |
| `uq_operator_passkey_handle` | 유일 | user_handle |

</details>

<details>
<summary><strong>보안 요청 제한 / security_request_limits</strong></summary>

엔티티　[`SecurityRequestLimit`](../src/main/java/shop/esjh/memoryjar/entity/SecurityRequestLimit.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `budget_key` | `char(64)` | 아니요 | PK |
| `window_start` | `datetime(6)` | 아니요 | — |
| `used_count` | `int(11)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `idx_security_budget_cleanup` | 일반 | updated_at |

</details>

## 저금통과 참여

<details>
<summary><strong>저금통 설정 / jars</strong></summary>

엔티티　[`Jar`](../src/main/java/shop/esjh/memoryjar/entity/jar/Jar.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `jar_id` | `bigint(20)` | 아니요 | PK |
| `owner_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `name` | `varchar(100)` | 아니요 | — |
| `description` | `varchar(255)` | 예 | — |
| `theme` | `varchar(30)` | 아니요 | — |
| `max_members` | `int(11)` | 아니요 | — |
| `open_at` | `datetime(6)` | 아니요 | — |
| `open_mode` | `varchar(30)` | 아니요 | — |
| `lock_level` | `varchar(30)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `scenery` | `varchar(30)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `idx_jars_owner_id` | 일반 | owner_id |
| `idx_jars_open_at` | 일반 | open_at |

</details>

<details>
<summary><strong>참여자와 역할 / jar_members</strong></summary>

엔티티　[`JarMember`](../src/main/java/shop/esjh/memoryjar/entity/jar/JarMember.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `jar_member_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `role` | `varchar(20)` | 아니요 | — |
| `joined_at` | `datetime(6)` | 아니요 | — |
| `left_at` | `datetime(6)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `favorite` | `tinyint(1)` | 아니요 | — |
| `favorited_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_jar_members_jar_id_user_id` | 유일 | jar_id, user_id |
| `idx_jar_members_user_id` | 일반 | user_id |
| `idx_jar_members_jar_id_deleted_at` | 일반 | jar_id, deleted_at |
| `idx_member_personal_shelf` | 일반 | user_id, deleted_at, favorite, jar_id |

</details>

<details>
<summary><strong>초대코드와 사용 한도 / jar_invites</strong></summary>

엔티티　[`JarInvite`](../src/main/java/shop/esjh/memoryjar/entity/jar/JarInvite.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `invite_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `created_by` | `bigint(20)` | 아니요 | FK → `users.id` |
| `code` | `varchar(50)` | 아니요 | — |
| `expires_at` | `datetime(6)` | 아니요 | — |
| `revoked_at` | `datetime(6)` | 예 | — |
| `max_uses` | `int(11)` | 아니요 | — |
| `used_count` | `int(11)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_jar_invites_code` | 유일 | code |
| `idx_jar_invites_jar_id` | 일반 | jar_id |
| `idx_jar_invites_created_by` | 일반 | created_by |
| `idx_jar_invites_expires_at` | 일반 | expires_at |

</details>

<details>
<summary><strong>개봉 기록 / jar_open_events</strong></summary>

엔티티　[`JarOpenEvent`](../src/main/java/shop/esjh/memoryjar/entity/jar/JarOpenEvent.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `event_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `opened_at` | `datetime(6)` | 아니요 | — |
| `reason` | `varchar(30)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_jar_open_events_jar_id` | 유일 | jar_id |
| `idx_jar_open_events_opened_at` | 일반 | opened_at |

</details>

<details>
<summary><strong>날짜별 추억 뽑기 / jar_daily_draws</strong></summary>

엔티티　[`JarDailyDraw`](../src/main/java/shop/esjh/memoryjar/entity/jar/JarDailyDraw.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `draw_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `note_id` | `bigint(20)` | 아니요 | FK → `notes.note_id` |
| `draw_date` | `date` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uq_jar_daily_draws_jar_date` | 유일 | jar_id, draw_date |
| `uq_jar_daily_draws_jar_note` | 유일 | jar_id, note_id |
| `idx_jar_daily_draws_jar_deleted_date` | 일반 | jar_id, deleted_at, draw_date |
| `idx_jar_daily_draws_note_id` | 일반 | note_id |

</details>

## 쪽지와 첨부

<details>
<summary><strong>작성한 쪽지 / notes</strong></summary>

엔티티　[`Note`](../src/main/java/shop/esjh/memoryjar/entity/note/Note.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `note_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `author_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `title` | `varchar(100)` | 아니요 | — |
| `content` | `longtext` | 아니요 | — |
| `is_encrypted` | `tinyint(1)` | 아니요 | — |
| `note_date` | `date` | 예 | — |
| `location` | `varchar(100)` | 예 | — |
| `tags_json` | `text` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `client_request_id` | `varchar(64)` | 예 | — |
| `request_fingerprint` | `varchar(64)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_notes_create_request` | 유일 | jar_id, author_id, client_request_id |
| `idx_notes_jar_id` | 일반 | jar_id |
| `idx_notes_author_id` | 일반 | author_id |
| `idx_notes_jar_id_deleted_at_created_at` | 일반 | jar_id, deleted_at, created_at |
| `idx_notes_note_date` | 일반 | note_date |
| `idx_notes_jar_author_deleted_created` | 일반 | jar_id, author_id, deleted_at, created_at, note_id |

</details>

<details>
<summary><strong>파일 전송과 검증 상태 / file_uploads</strong></summary>

엔티티　[`FileUpload`](../src/main/java/shop/esjh/memoryjar/entity/file/FileUpload.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `upload_id` | `bigint(20)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `purpose` | `varchar(30)` | 아니요 | — |
| `status` | `varchar(30)` | 아니요 | — |
| `s3_key` | `varchar(500)` | 아니요 | — |
| `public_url` | `varchar(1000)` | 아니요 | — |
| `content_type` | `varchar(100)` | 아니요 | — |
| `size` | `bigint(20)` | 아니요 | — |
| `completed_at` | `datetime(6)` | 예 | — |
| `consumed_at` | `datetime(6)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `staging_cleanup_after` | `datetime(6)` | 예 | — |
| `staging_cleaned_at` | `datetime(6)` | 예 | — |
| `unused_cleanup_after` | `datetime(6)` | 예 | — |
| `unused_cleaned_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_file_uploads_s3_key` | 유일 | s3_key |
| `idx_file_uploads_user_id` | 일반 | user_id |
| `idx_file_uploads_status` | 일반 | status |
| `idx_file_uploads_purpose_status` | 일반 | purpose, status |
| `idx_file_uploads_staging_cleanup` | 일반 | staging_cleaned_at, staging_cleanup_after |
| `idx_uploads_unused_cleanup` | 일반 | status, unused_cleanup_after |
| `idx_file_upload_account_usage` | 일반 | user_id, status, created_at |

</details>

<details>
<summary><strong>쪽지에 연결된 파일 / note_attachments</strong></summary>

엔티티　[`NoteAttachment`](../src/main/java/shop/esjh/memoryjar/entity/note/NoteAttachment.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `attachment_id` | `bigint(20)` | 아니요 | PK |
| `note_id` | `bigint(20)` | 아니요 | FK → `notes.note_id` |
| `sort_order` | `int(11)` | 아니요 | — |
| `s3_key` | `varchar(500)` | 아니요 | — |
| `url` | `varchar(1000)` | 아니요 | — |
| `thumbnail_url` | `varchar(1000)` | 예 | — |
| `content_type` | `varchar(100)` | 아니요 | — |
| `size` | `bigint(20)` | 아니요 | — |
| `caption` | `varchar(200)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_note_attachments_s3_key` | 유일 | s3_key |
| `uk_note_attachments_note_sort_order` | 유일 | note_id, sort_order |
| `idx_note_attachments_note_id` | 일반 | note_id |
| `idx_note_attachments_note_id_deleted_at_sort_order` | 일반 | note_id, deleted_at, sort_order |
| `idx_note_attachments_content_type` | 일반 | content_type |

</details>

<details>
<summary><strong>댓글과 답글 / note_comments</strong></summary>

엔티티　[`NoteComment`](../src/main/java/shop/esjh/memoryjar/entity/note/NoteComment.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `comment_id` | `bigint(20)` | 아니요 | PK |
| `note_id` | `bigint(20)` | 아니요 | FK → `notes.note_id` |
| `parent_comment_id` | `bigint(20)` | 예 | FK → `note_comments.comment_id` |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `content` | `text` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `idx_note_comments_note_id` | 일반 | note_id |
| `idx_note_comments_note_id_deleted_at_created_at_comment_id` | 일반 | note_id, deleted_at, created_at, comment_id |
| `idx_note_comments_user_id` | 일반 | user_id |
| `fk_note_comments_parent_comment` | 일반 | parent_comment_id |
| `idx_note_comments_note_parent_created` | 일반 | note_id, parent_comment_id, deleted_at, created_at, comment_id |

</details>

<details>
<summary><strong>참여자별 리액션 / note_reactions</strong></summary>

엔티티　[`NoteReaction`](../src/main/java/shop/esjh/memoryjar/entity/note/NoteReaction.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `reaction_id` | `bigint(20)` | 아니요 | PK |
| `note_id` | `bigint(20)` | 아니요 | FK → `notes.note_id` |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `emoji` | `varchar(30)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_note_reactions_note_user` | 유일 | note_id, user_id |
| `idx_note_reactions_note_id` | 일반 | note_id |
| `idx_note_reactions_note_id_emoji` | 일반 | note_id, emoji |
| `idx_note_reactions_user_id` | 일반 | user_id |

</details>

## 저금통 디자인

사진 위치와 크기는 [`JarPhotoFrame`](../src/main/java/shop/esjh/memoryjar/entity/ai/JarPhotoFrame.java)으로 묶습니다. 같은 Java 타입을 초안의 원본과 AI 입력에 다시 사용할 때는 컬럼 이름을 구분합니다.

<details>
<summary><strong>제작 중인 초안 / jar_design_drafts</strong></summary>

엔티티　[`JarDesignDraft`](../src/main/java/shop/esjh/memoryjar/entity/ai/JarDesignDraft.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `draft_id` | `bigint(20)` | 아니요 | PK FK → `jar_ai_generations.draft_id` |
| `owner_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `original_s3_key` | `varchar(512)` | 예 | — |
| `original_s3_deleted_at` | `datetime(6)` | 예 | — |
| `selected_design_type` | `varchar(20)` | 예 | — |
| `selected_generation_id` | `bigint(20)` | 예 | FK → `jar_ai_generations.generation_id` |
| `cutout_path_json` | `mediumtext` | 예 | — |
| `slot_center_x` | `decimal(6,5)` | 예 | — |
| `slot_center_y` | `decimal(6,5)` | 예 | — |
| `slot_size_ratio` | `decimal(6,5)` | 예 | — |
| `status` | `varchar(20)` | 아니요 | — |
| `finalized_jar_id` | `bigint(20)` | 예 | FK → `jars.jar_id` |
| `expires_at` | `datetime(6)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `slot_style` | `varchar(20)` | 아니요 | — |
| `body_style` | `varchar(30)` | 예 | — |
| `photo_x` | `decimal(7,6)` | 예 | — |
| `photo_y` | `decimal(7,6)` | 예 | — |
| `photo_width` | `decimal(7,6)` | 예 | — |
| `photo_height` | `decimal(7,6)` | 예 | — |
| `original_x` | `decimal(7,6)` | 예 | — |
| `original_y` | `decimal(7,6)` | 예 | — |
| `original_width` | `decimal(7,6)` | 예 | — |
| `original_height` | `decimal(7,6)` | 예 | — |
| `photo_fit` | `varchar(10)` | 예 | — |
| `original_fit` | `varchar(10)` | 예 | — |
| `ai_input_x` | `decimal(7,6)` | 예 | — |
| `ai_input_y` | `decimal(7,6)` | 예 | — |
| `ai_input_width` | `decimal(7,6)` | 예 | — |
| `ai_input_height` | `decimal(7,6)` | 예 | — |
| `ai_input_fit` | `varchar(10)` | 예 | — |
| `custom_body_json` | `text` | 예 | — |
| `body_artwork_s3_key` | `varchar(512)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_jar_design_drafts_finalized_jar` | 유일 | finalized_jar_id |
| `idx_jar_design_drafts_owner_status` | 일반 | owner_id, status |
| `idx_jar_design_drafts_status_expires` | 일반 | status, expires_at |
| `idx_jar_design_drafts_selected_generation_draft` | 일반 | selected_generation_id, draft_id |
| `idx_jar_design_drafts_original_cleanup` | 일반 | status, original_s3_deleted_at, updated_at |
| `idx_draft_original_read` | 일반 | original_s3_key |
| `idx_draft_artwork_read` | 일반 | body_artwork_s3_key |
| `idx_draft_owner_resume` | 일반 | owner_id, status, updated_at, draft_id |

</details>

<details>
<summary><strong>AI 생성 작업 / jar_ai_generations</strong></summary>

엔티티　[`JarAiGeneration`](../src/main/java/shop/esjh/memoryjar/entity/ai/JarAiGeneration.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `generation_id` | `bigint(20)` | 아니요 | PK |
| `draft_id` | `bigint(20)` | 아니요 | FK → `jar_design_drafts.draft_id` |
| `ai_style` | `varchar(30)` | 아니요 | — |
| `status` | `varchar(20)` | 아니요 | — |
| `ai_provider` | `varchar(40)` | 아니요 | — |
| `ai_model` | `varchar(150)` | 아니요 | — |
| `prompt_version` | `varchar(100)` | 아니요 | — |
| `seed` | `bigint(20)` | 예 | — |
| `reference_image_version` | `varchar(50)` | 예 | — |
| `postprocess_version` | `varchar(50)` | 예 | — |
| `generated_s3_key` | `varchar(512)` | 예 | — |
| `s3_deleted_at` | `datetime(6)` | 예 | — |
| `error_code` | `varchar(50)` | 예 | — |
| `error_message` | `varchar(1000)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `completed_at` | `datetime(6)` | 예 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `candidate_upload_s3_key` | `varchar(512)` | 예 | — |
| `candidate_cleanup_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_jar_ai_generations_id_draft` | 유일 | generation_id, draft_id |
| `idx_jar_ai_generations_draft_status_created` | 일반 | draft_id, status, created_at |
| `idx_jar_ai_generations_status_created` | 일반 | status, created_at |
| `idx_ai_failed_candidate_cleanup` | 일반 | status, candidate_cleanup_at, completed_at, generation_id |
| `idx_generation_image_read` | 일반 | generated_s3_key |
| `idx_generation_candidate_read` | 일반 | candidate_upload_s3_key |

</details>

<details>
<summary><strong>확정한 디자인 / jar_designs</strong></summary>

엔티티　[`JarDesign`](../src/main/java/shop/esjh/memoryjar/entity/ai/JarDesign.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `jar_design_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `design_type` | `varchar(20)` | 아니요 | — |
| `final_s3_key` | `varchar(512)` | 예 | — |
| `selected_generation_id` | `bigint(20)` | 예 | FK → `jar_ai_generations.generation_id` |
| `slot_center_x` | `decimal(6,5)` | 아니요 | — |
| `slot_center_y` | `decimal(6,5)` | 아니요 | — |
| `slot_size_ratio` | `decimal(6,5)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `slot_style` | `varchar(20)` | 아니요 | — |
| `body_style` | `varchar(30)` | 예 | — |
| `photo_x` | `decimal(7,6)` | 예 | — |
| `photo_y` | `decimal(7,6)` | 예 | — |
| `photo_width` | `decimal(7,6)` | 예 | — |
| `photo_height` | `decimal(7,6)` | 예 | — |
| `photo_fit` | `varchar(10)` | 예 | — |
| `custom_body_json` | `text` | 예 | — |
| `body_artwork_s3_key` | `varchar(512)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_jar_designs_jar` | 유일 | jar_id |
| `uk_jar_designs_selected_generation` | 유일 | selected_generation_id |
| `idx_design_final_read` | 일반 | final_s3_key |
| `idx_design_artwork_read` | 일반 | body_artwork_s3_key |

</details>

## 대화와 알림

<details>
<summary><strong>대화와 시스템 메시지 / chat_messages</strong></summary>

엔티티　[`ChatMessage`](../src/main/java/shop/esjh/memoryjar/entity/chat/ChatMessage.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `message_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `sender_id` | `bigint(20)` | 예 | FK → `users.id` |
| `type` | `varchar(30)` | 아니요 | — |
| `content` | `text` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |
| `client_request_id` | `varchar(64)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_chat_request` | 유일 | jar_id, sender_id, client_request_id |
| `idx_chat_messages_jar_deleted_message` | 일반 | jar_id, deleted_at, message_id |
| `idx_chat_messages_sender_id` | 일반 | sender_id |

</details>

<details>
<summary><strong>마지막으로 읽은 위치 / chat_read_state</strong></summary>

엔티티　[`ChatReadState`](../src/main/java/shop/esjh/memoryjar/entity/chat/ChatReadState.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `chat_read_state_id` | `bigint(20)` | 아니요 | PK |
| `jar_id` | `bigint(20)` | 아니요 | FK → `jars.jar_id` |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `last_read_message_id` | `bigint(20)` | 예 | FK → `chat_messages.message_id` |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uq_chat_read_state_jar_user` | 유일 | jar_id, user_id |
| `fk_chat_read_state_last_read_message` | 일반 | last_read_message_id |
| `idx_chat_read_state_user_deleted` | 일반 | user_id, deleted_at |
| `idx_chat_read_state_jar_deleted` | 일반 | jar_id, deleted_at |

</details>

<details>
<summary><strong>개인 알림 / notifications</strong></summary>

엔티티　[`Notification`](../src/main/java/shop/esjh/memoryjar/entity/notification/Notification.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `notification_id` | `bigint(20)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `jar_id` | `bigint(20)` | 예 | FK → `jars.jar_id` |
| `type` | `varchar(50)` | 아니요 | — |
| `payload_json` | `longtext` | 아니요 | — |
| `is_read` | `tinyint(1)` | 아니요 | — |
| `read_at` | `datetime(6)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `idx_notifications_user_deleted_created_notification` | 일반 | user_id, deleted_at, created_at, notification_id |
| `idx_notifications_user_deleted_is_read_created` | 일반 | user_id, deleted_at, is_read, created_at, notification_id |
| `idx_notifications_jar_id` | 일반 | jar_id |
| `idx_notifications_removed` | 일반 | deleted_at, notification_id |

</details>

<details>
<summary><strong>첫 이용 안내 진행 상태 / user_onboarding_progress</strong></summary>

엔티티　[`UserOnboardingProgress`](../src/main/java/shop/esjh/memoryjar/entity/onboarding/UserOnboardingProgress.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `onboarding_progress_id` | `bigint(20)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `tutorial_key` | `varchar(30)` | 아니요 | — |
| `tutorial_version` | `int(11)` | 아니요 | — |
| `status` | `varchar(20)` | 아니요 | — |
| `finished_at` | `datetime(6)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uq_user_onboarding_progress_user_key_version` | 유일 | user_id, tutorial_key, tutorial_version |
| `idx_user_onboarding_progress_user_version_deleted` | 일반 | user_id, tutorial_version, deleted_at |

</details>

## 고객 문의

<details>
<summary><strong>문의와 처리 상태 / support_inquiries</strong></summary>

엔티티　[`SupportInquiry`](../src/main/java/shop/esjh/memoryjar/entity/support/SupportInquiry.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `inquiry_id` | `bigint(20)` | 아니요 | PK |
| `owner_id` | `bigint(20)` | 예 | FK → `users.id` |
| `generation_id` | `bigint(20)` | 예 | FK → `jar_ai_generations.generation_id` |
| `draft_id` | `bigint(20)` | 예 | FK → `jar_design_drafts.draft_id` |
| `style` | `varchar(30)` | 예 | — |
| `error_code` | `varchar(50)` | 예 | — |
| `model` | `varchar(150)` | 예 | — |
| `prompt_version` | `varchar(100)` | 예 | — |
| `failed_at` | `datetime(6)` | 예 | — |
| `description` | `varchar(1000)` | 아니요 | — |
| `reply` | `varchar(3000)` | 예 | — |
| `status` | `varchar(20)` | 아니요 | — |
| `source_s3_key` | `varchar(512)` | 예 | — |
| `image_s3_key` | `varchar(512)` | 예 | — |
| `image_deleted_at` | `datetime(6)` | 예 | — |
| `image_expires_at` | `datetime(6)` | 예 | — |
| `content_expires_at` | `datetime(6)` | 아니요 | — |
| `content_deleted_at` | `datetime(6)` | 예 | — |
| `sharing_agreed_at` | `datetime(6)` | 예 | — |
| `replied_at` | `datetime(6)` | 예 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |
| `guest_session_id` | `bigint(20)` | 예 | FK → `support_guest_sessions.guest_session_id` |
| `category` | `varchar(30)` | 아니요 | — |
| `title` | `varchar(100)` | 예 | — |
| `client_request_id` | `char(36)` | 예 | — |
| `request_fingerprint` | `char(64)` | 예 | — |
| `context_jar_id` | `bigint(20)` | 예 | — |
| `context_path` | `varchar(120)` | 예 | — |
| `client_error_code` | `varchar(80)` | 예 | — |
| `occurred_at` | `datetime(6)` | 예 | — |
| `resolved_at` | `datetime(6)` | 예 | — |
| `last_submitted_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_support_generation` | 유일 | generation_id |
| `uk_support_image` | 유일 | image_s3_key |
| `uk_support_owner_request` | 유일 | owner_id, client_request_id |
| `uk_support_guest_request` | 유일 | guest_session_id, client_request_id |
| `fk_support_draft` | 일반 | draft_id |
| `idx_support_owner_id` | 일반 | owner_id, inquiry_id |
| `idx_support_status_id` | 일반 | status, inquiry_id |
| `idx_support_image_cleanup` | 일반 | image_deleted_at, image_expires_at |
| `idx_support_content_cleanup` | 일반 | content_deleted_at, content_expires_at |
| `idx_support_guest_list` | 일반 | guest_session_id, inquiry_id |
| `idx_support_owner_recent` | 일반 | owner_id, created_at |
| `idx_support_owner_submitted` | 일반 | owner_id, last_submitted_at |
| `idx_support_guest_recent` | 일반 | guest_session_id, created_at |

</details>

<details>
<summary><strong>추가 대화 / support_messages</strong></summary>

엔티티　[`SupportMessage`](../src/main/java/shop/esjh/memoryjar/entity/support/SupportMessage.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `message_id` | `bigint(20)` | 아니요 | PK |
| `inquiry_id` | `bigint(20)` | 아니요 | FK → `support_inquiries.inquiry_id` |
| `author_id` | `bigint(20)` | 예 | — |
| `author_role` | `varchar(12)` | 아니요 | — |
| `content` | `varchar(3000)` | 아니요 | — |
| `client_request_id` | `char(36)` | 예 | — |
| `waiting_for_user` | `tinyint(1)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `uk_support_message_request` | 유일 | inquiry_id, client_request_id |
| `idx_support_message_page` | 일반 | inquiry_id, message_id |

</details>

<details>
<summary><strong>문의 첨부 / support_attachments</strong></summary>

엔티티　[`SupportAttachment`](../src/main/java/shop/esjh/memoryjar/entity/support/SupportAttachment.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `attachment_id` | `bigint(20)` | 아니요 | PK |
| `inquiry_id` | `bigint(20)` | 아니요 | FK → `support_inquiries.inquiry_id` |
| `client_request_id` | `char(36)` | 아니요 | — |
| `author_id` | `bigint(20)` | 예 | — |
| `guest_session_id` | `bigint(20)` | 예 | — |
| `storage_key` | `varchar(512)` | 아니요 | — |
| `status` | `varchar(12)` | 아니요 | — |
| `byte_size` | `bigint(20)` | 예 | — |
| `expires_at` | `datetime(6)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |
| `deleted_at` | `datetime(6)` | 예 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `storage_key` | 유일 | storage_key |
| `uk_support_attachment_request` | 유일 | inquiry_id, client_request_id |
| `idx_support_attachment_page` | 일반 | inquiry_id, attachment_id |
| `idx_support_attachment_visible` | 일반 | inquiry_id, status, deleted_at, expires_at |
| `idx_support_attachment_cleanup` | 일반 | deleted_at, expires_at |

</details>

<details>
<summary><strong>비회원 문의 세션 / support_guest_sessions</strong></summary>

엔티티　[`SupportGuestSession`](../src/main/java/shop/esjh/memoryjar/entity/support/SupportGuestSession.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `guest_session_id` | `bigint(20)` | 아니요 | PK |
| `token_hash` | `char(64)` | 예 | — |
| `expires_at` | `datetime(6)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `token_hash` | 유일 | token_hash |
| `idx_support_guest_expiry` | 일반 | expires_at |

</details>

<details>
<summary><strong>처리 이력 / support_inquiry_audits</strong></summary>

엔티티　[`SupportInquiryAudit`](../src/main/java/shop/esjh/memoryjar/entity/support/SupportInquiryAudit.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `audit_id` | `bigint(20)` | 아니요 | PK |
| `inquiry_id` | `bigint(20)` | 아니요 | FK → `support_inquiries.inquiry_id` |
| `actor_id` | `bigint(20)` | 아니요 | — |
| `action` | `varchar(30)` | 아니요 | — |
| `created_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `fk_support_audit_inquiry` | 일반 | inquiry_id |
| `idx_support_audit_created` | 일반 | created_at |

</details>

<details>
<summary><strong>문의 요청 제한 / support_rate_limits</strong></summary>

엔티티　[`SupportRateLimit`](../src/main/java/shop/esjh/memoryjar/entity/support/SupportRateLimit.java)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `rate_key` | `char(64)` | 아니요 | PK |
| `window_start` | `datetime(6)` | 아니요 | — |
| `used_count` | `int(11)` | 아니요 | — |
| `updated_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `idx_support_rate_cleanup` | 일반 | updated_at |

</details>

## 이전 인증 구조

V61에서 만든 두 테이블은 스키마에 남아 있지만 현재 운영자 인증은 V64의 `operator_passkeys`를 사용합니다. 아래 두 테이블은 현재 JPA 엔티티로 매핑하지 않습니다.

<details>
<summary><strong>이전 운영자 인증 정보 / operator_mfa_credentials</strong></summary>

[V61 생성 이력](../src/main/resources/db/migration/V61__operator_additional_authentication.sql)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `user_id` | `bigint(20)` | 아니요 | PK FK → `users.id` |
| `encrypted_secret` | `varchar(512)` | 예 | — |
| `pending_secret` | `varchar(512)` | 예 | — |
| `pending_session_key` | `char(64)` | 예 | — |
| `pending_expires_at` | `datetime(6)` | 예 | — |
| `enabled_at` | `datetime(6)` | 예 | — |
| `last_used_step` | `bigint(20)` | 아니요 | — |
| `recovery_hashes` | `text` | 아니요 | — |

</details>

<details>
<summary><strong>이전 추가 인증 기록 / operator_mfa_proofs</strong></summary>

[V61 생성 이력](../src/main/resources/db/migration/V61__operator_additional_authentication.sql)

| 컬럼 | SQL 타입 | NULL 허용 | 키와 참조 |
| --- | --- | --- | --- |
| `session_key` | `char(64)` | 아니요 | PK |
| `user_id` | `bigint(20)` | 아니요 | FK → `users.id` |
| `session_version` | `bigint(20)` | 아니요 | — |
| `expires_at` | `datetime(6)` | 아니요 | — |

| 인덱스 | 종류 | 컬럼 순서 |
| --- | --- | --- |
| `fk_operator_mfa_proof_user` | 일반 | user_id |
| `idx_operator_mfa_expiry` | 일반 | expires_at |

</details>

## 대조 기준

빈 로컬 MariaDB에 [마이그레이션 SQL](../src/main/resources/db/migration)을 버전 순서로 실행하고 생성된 테이블의 컬럼과 외래 키 및 인덱스를 조회했습니다. 애플리케이션 테이블만 집계했습니다. 운영 DB의 실시간 상태나 Flyway 이력 테이블은 포함하지 않습니다.

JPA 엔티티 29개의 컬럼 이름을 상속 필드와 내장 객체까지 펼쳐 비교했습니다. 나머지 세 테이블은 JDBC로 접근하는 패스키 테이블과 이전 인증 테이블 두 개입니다. 컬럼의 기본값과 CHECK 제약 및 삭제 동작은 위 SQL이 기준입니다.

## 관련 자료

[이용 흐름](PROJECT_OVERVIEW.md)　[API](API.md)　[DTO](DTO.md)　[ERD](ERD.md)　[설계와 검증](architecture/decisions.md)

<details>
<summary><strong>변경 이력과 이전 문서</strong></summary>

V56에서 문의 대화와 첨부를 추가했습니다. V64에서 운영자 패스키를 도입했고 V75에서는 알림 조회 인덱스를 변경했습니다.

[이전 문서와 당시 변경 기록](https://github.com/dlawhd/memory_jar/blob/2e771e40ccdb00df5bb9c9a8b8ee53dba3092df5/docs/ERD.md)에는 과거 형식과 당시 제약이 포함됩니다. 현재 연동에는 위의 소스와 검증 기준을 사용합니다.

</details>
