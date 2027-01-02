# Memory Jar 코드 읽기

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

## 화면에서 데이터까지

- **쪽지 목록**은 `frontend/src/pages/NoteSection.jsx`에서 시작한다. `frontend/src/api/noteApi.js`의 요청을 따라 서버의 `NoteController`, `NoteService`, `NoteRepository`를 읽으면 화면에 표시할 쪽지의 범위가 어디서 결정되는지 확인할 수 있다.
- **디자인 이어하기**는 `DesignDraftShelf.jsx`에서 시작한다. 서버의 `JarDesignDraftRepository.findResumable`에서 소유자, 상태, 만료 시각을 확인한다. 목록 조회와 변경하기 전의 잠금 조회를 구분한다.
- **채팅**은 `JarChatPanel.jsx`에서 지난 기록과 새 메시지를 함께 다룬다. 실시간 연결을 확인할 때는 `StompClientProvider.jsx`와 서버의 `WebSocketConfig`를 함께 읽는다.
- **접근 권한**은 서버의 `SecurityConfig`에서 요청 인증을 확인한 뒤 각 서비스의 저금통 참여 여부와 역할 검사를 따라간다.

서버의 자바 소스는 [기본 패키지](../src/main/java/shop/esjh/memoryjar)에 있다. 같은 이름 뒤에 Test가 붙은 파일은 [서버 테스트](../src/test/java)에서 찾는다.

## 주석을 직접 넣지 않는 파일

JSON에 주석을 넣으면 표준 파서가 읽지 못한다. 생성된 잠금 파일과 실행 도구는 재생성 과정에서 덮어쓸 수 있다.

| 파일 | 읽을 때 확인할 내용 |
| --- | --- |
| [frontend/package.json](../frontend/package.json) | 화면 개발, 빌드, 단위 검사와 브라우저 검사의 실행 명령 및 라이브러리 |
| [frontend/vercel.json](../frontend/vercel.json) | 프론트엔드 배포 환경의 요청 처리 규칙 |
| [frontend/public/manifest.json](../frontend/public/manifest.json) | 앱 이름, 아이콘 등 브라우저 설치 정보 |
| `frontend/tests/fixtures/*.json` | 3D 외형 변경 전후를 비교할 기준 좌표와 결과 |
| `tools/deploy/support-attachments-policy.template.json` | 문의 첨부 파일용 저장소 권한 예시 |
| `tools/security/private-attachment-policy.template.json` | 비공개 첨부 저장소 권한 예시 |
| `package-lock.json`, `frontend/package-lock.json` | 설치 도구가 기록한 의존성 버전 |
| `gradlew`, `gradlew.bat`, `gradle/wrapper/` | 운영체제에 맞게 프로젝트가 정한 Gradle 버전을 실행하는 도구 |
| `src/main/resources/ai/prompts/*.txt` | 이미지 생성에 직접 전달하는 지시문. 설명을 덧붙이면 입력이 바뀐다. |

## 데이터베이스 변경 이력

이미 적용한 SQL 파일은 주석도 Flyway 검증값에 영향을 줄 수 있다. 변경이 필요하면 기존 이력을 유지하고 새 버전 파일을 추가한다.

| 버전 | 변경 목적 | SQL에서 다루는 주요 테이블 |
| --- | --- | --- |
| [V1](../src/main/resources/db/migration/V1__init.sql) | 초기 회원 테이블 | `members` |
| [V2](../src/main/resources/db/migration/V2__create_refresh_tokens.sql) | 로그인 갱신 토큰 | `refresh_tokens` |
| [V3](../src/main/resources/db/migration/V3__add_base_entity_columns.sql) | 공통 생성, 수정, 삭제 시각 | `members`, `refresh_tokens` |
| [V4](../src/main/resources/db/migration/V4__rename_members_to_users.sql) | 회원 테이블 이름 변경 | `refresh_tokens`, `members`, `users` |
| [V5](../src/main/resources/db/migration/V5__create_jars.sql) | 저금통 기본 정보 | `jars` |
| [V6](../src/main/resources/db/migration/V6__create_jar_members.sql) | 저금통별 참여자와 역할 | `jar_members` |
| [V7](../src/main/resources/db/migration/V7__create_jar_invites.sql) | 초대코드 | `jar_invites` |
| [V8](../src/main/resources/db/migration/V8__migrate_jar_theme_values.sql) | 기존 테마 값 변환 | `jars` |
| [V9](../src/main/resources/db/migration/V9__create_notes.sql) | 저금통에 보관할 쪽지 | `notes` |
| [V10](../src/main/resources/db/migration/V10__create_jar_open_events.sql) | 개봉 기록 | `jar_open_events` |
| [V11](../src/main/resources/db/migration/V11__create_note_attachments.sql) | 쪽지와 첨부 파일 연결 | `note_attachments` |
| [V12](../src/main/resources/db/migration/V12__alter_note_attachments.sql) | 첨부 파일 구조 변경 | `note_attachments` |
| [V13](../src/main/resources/db/migration/V13__alter_notes_add_tags_json.sql) | 쪽지 태그 목록 | `notes` |
| [V14](../src/main/resources/db/migration/V14__create_file_uploads.sql) | 업로드 파일 기록 | `file_uploads` |
| [V15](../src/main/resources/db/migration/V15__create_note_reactions.sql) | 이모지 반응 | `note_reactions` |
| [V16](../src/main/resources/db/migration/V16__create_note_comments.sql) | 쪽지 댓글 | `note_comments` |
| [V17](../src/main/resources/db/migration/V17__alter_note_comments_add_parent_comment_id.sql) | 부모 댓글과 답글 연결 | `note_comments` |
| [V18](../src/main/resources/db/migration/V18__create_notifications.sql) | 회원 알림 | `notifications` |
| [V19](../src/main/resources/db/migration/V19__alter_notifications_payload_constraints.sql) | 알림 부가 정보 제약 | `notifications` |
| [V20](../src/main/resources/db/migration/V20__create_chat_messages_and_read_state.sql) | 채팅 메시지와 읽음 위치 | `chat_messages`, `chat_read_state` |
| [V21](../src/main/resources/db/migration/V21__create_jar_daily_draws.sql) | 오늘의 추억 뽑기 이력 | `jar_daily_draws` |
| [V22](../src/main/resources/db/migration/V22__migrate_jar_themes_to_nature_themes.sql) | 빈 이력 파일. 실제 테마 변경은 V23에서 확인 | — |
| [V23](../src/main/resources/db/migration/V23__migrate_jar_themes_to_nature_themes.sql) | 기존 테마를 자연 테마로 변환 | `jars` |
| [V24](../src/main/resources/db/migration/V24__create_user_onboarding_progress.sql) | 회원별 이용 안내 진행 기록 | `user_onboarding_progress` |
| [V25](../src/main/resources/db/migration/V25__add_jar_create_onboarding_key.sql) | 저금통 제작 안내 항목 | `user_onboarding_progress` |
| [V26](../src/main/resources/db/migration/V26__add_jar_invite_onboarding_key.sql) | 초대 안내 항목 | `user_onboarding_progress` |
| [V27](../src/main/resources/db/migration/V27__create_user_oauth_accounts.sql) | 소셜 로그인 계정 연결 | `user_oauth_accounts` |
| [V28](../src/main/resources/db/migration/V28__add_caption_to_note_attachments.sql) | 쪽지 첨부 설명 | `note_attachments` |
| [V29](../src/main/resources/db/migration/V29__allow_kakao_oauth_provider.sql) | 카카오 로그인 허용 | `user_oauth_accounts` |
| [V30](../src/main/resources/db/migration/V30__create_local_auth_and_email_verifications.sql) | 자체 로그인과 이메일 인증 | `users`, `user_local_credentials`, `email_verifications` |
| [V31](../src/main/resources/db/migration/V31__allow_login_id_recovery_email_verification.sql) | 아이디 찾기 인증 목적 | `email_verifications` |
| [V32](../src/main/resources/db/migration/V32__create_ai_jar_design_tables.sql) | AI 디자인 초안과 후보 | `jar_design_drafts`, `jar_ai_generations`, `jar_designs` |
| [V33](../src/main/resources/db/migration/V33__track_ai_draft_original_cleanup.sql) | 초안 원본 정리 이력 | `jar_design_drafts` |
| [V34](../src/main/resources/db/migration/V34__add_ai_draft_cutout_path.sql) | 배경 제거 경로 | `jar_design_drafts` |
| [V35](../src/main/resources/db/migration/V35__add_jar_slot_style.sql) | 투입구 스타일 | `jar_design_drafts`, `jar_designs` |
| [V36](../src/main/resources/db/migration/V36__allow_pixel_without_style_reference.sql) | 참고 이미지 없는 픽셀 변환 | `jar_ai_generations` |
| [V37](../src/main/resources/db/migration/V37__extend_ai_generation_failure_codes.sql) | 생성 실패 코드 확장 | `jar_ai_generations` |
| [V38](../src/main/resources/db/migration/V38__add_jar_body_style.sql) | 저금통 외형 | `jar_design_drafts`, `jar_designs` |
| [V39](../src/main/resources/db/migration/V39__add_jar_photo_framing.sql) | 사진의 위치와 크기 | `jar_design_drafts`, `jar_designs` |
| [V40](../src/main/resources/db/migration/V40__add_jar_photo_fit.sql) | 사진 맞춤 방식 | `jar_design_drafts`, `jar_designs` |
| [V41](../src/main/resources/db/migration/V41__add_animal_jar_bodies.sql) | 동물 저금통 외형 | `jar_design_drafts`, `jar_designs` |
| [V42](../src/main/resources/db/migration/V42__expand_jar_slot_styles.sql) | 투입구 종류 확장 | `jar_design_drafts`, `jar_designs` |
| [V43](../src/main/resources/db/migration/V43__add_freeform_jar_slots.sql) | 자유형 투입구 | `jar_design_drafts`, `jar_designs` |
| [V44](../src/main/resources/db/migration/V44__expand_slots_and_preserve_ai_input_frame.sql) | 투입구 추가와 AI 입력 구도 보존 | `jar_design_drafts`, `jar_designs` |
| [V45](../src/main/resources/db/migration/V45__add_cute_jar_slots.sql) | 장식형 투입구 | `jar_design_drafts`, `jar_designs` |
| [V46](../src/main/resources/db/migration/V46__add_user_session_version.sql) | 회원 세션 버전 | `users` |
| [V47](../src/main/resources/db/migration/V47__add_chat_request_id.sql) | 채팅 재전송 구별 번호 | `chat_messages` |
| [V48](../src/main/resources/db/migration/V48__track_failed_ai_candidate_cleanup.sql) | 실패한 이미지 후보 정리 상태 | `jar_ai_generations` |
| [V49](../src/main/resources/db/migration/V49__create_ai_support_inquiries.sql) | AI 생성 문의 | `support_inquiries`, `support_inquiry_audits`, `notifications` |
| [V50](../src/main/resources/db/migration/V50__allow_support_inquiry_received_notification.sql) | 문의 접수 알림 | `notifications` |
| [V51](../src/main/resources/db/migration/V51__add_custom_jar_body_outline.sql) | 직접 그린 외형의 윤곽 | `jar_design_drafts`, `jar_designs` |
| [V52](../src/main/resources/db/migration/V52__preserve_custom_body_artwork.sql) | 직접 그린 그림의 보존 | `jar_design_drafts`, `jar_designs` |
| [V53](../src/main/resources/db/migration/V53__add_distinct_ai_styles.sql) | AI 스타일 구분 | `jar_ai_generations` |
| [V54](../src/main/resources/db/migration/V54__track_refresh_login_sessions.sql) | 갱신 토큰의 로그인 세션 추적 | `refresh_tokens` |
| [V55](../src/main/resources/db/migration/V55__track_upload_staging_cleanup.sql) | 임시 업로드 정리 이력 | `file_uploads` |
| [V56](../src/main/resources/db/migration/V56__expand_support_conversations.sql) | 문의 대화와 첨부 확장 | `support_guest_sessions`, `support_rate_limits`, `support_inquiries`, `support_messages`, `support_attachments`, `notifications` |
| [V57](../src/main/resources/db/migration/V57__index_own_notes.sql) | 내 쪽지 조회 인덱스 | `notes` |
| [V58](../src/main/resources/db/migration/V58__protect_note_retries_and_unused_uploads.sql) | 쪽지 재요청과 미사용 업로드 보호 | `notes`, `file_uploads` |
| [V59](../src/main/resources/db/migration/V59__security_request_budgets.sql) | 보안 요청 횟수 제한 | `security_request_limits` |
| [V60](../src/main/resources/db/migration/V60__upload_quota_and_unused_cleanup.sql) | 업로드 한도와 미사용 파일 정리 | `file_uploads`, `jar_designs`, `jar_design_drafts`, `jar_ai_generations` |
| [V61](../src/main/resources/db/migration/V61__operator_additional_authentication.sql) | 운영자 추가 인증 | `operator_mfa_credentials`, `operator_mfa_proofs` |
| [V62](../src/main/resources/db/migration/V62__personal_shelf_and_design_resume.sql) | 개인 보관함과 디자인 이어하기 | `jar_members`, `jar_design_drafts` |
| [V63](../src/main/resources/db/migration/V63__allow_body_only_jar_designs.sql) | 외형만 사용하는 디자인 허용 | `jar_design_drafts`, `jar_designs` |
| [V64](../src/main/resources/db/migration/V64__operator_passkeys.sql) | 운영자 패스키 | `operator_passkeys`, `refresh_tokens` |
| [V65](../src/main/resources/db/migration/V65__add_jar_scenery.sql) | 저금통 풍경 배경 | `jars` |
| [V66](../src/main/resources/db/migration/V66__expand_jar_scenery.sql) | 풍경 종류 확장 | `jars` |
| [V67](../src/main/resources/db/migration/V67__track_jar_favorite_time.sql) | 즐겨찾기 지정 시각 | `jar_members` |
| [V68](../src/main/resources/db/migration/V68__add_felt_jar_slots.sql) | 펠트 투입구 | `jar_design_drafts`, `jar_designs` |
| [V69](../src/main/resources/db/migration/V69__add_doraemon_ai_style.sql) | AI 스타일 추가 | `jar_ai_generations` |
| [V70](../src/main/resources/db/migration/V70__add_anime_styles.sql) | 애니메이션 스타일 추가 | `jar_ai_generations` |
| [V71](../src/main/resources/db/migration/V71__add_memory_badges.sql) | 추억 배지 | `jar_design_drafts`, `jar_designs` |
| [V72](../src/main/resources/db/migration/V72__add_crocodile_badge.sql) | 악어 배지 | `jar_design_drafts`, `jar_designs` |
| [V73](../src/main/resources/db/migration/V73__add_sea_animal_badges.sql) | 바다 동물 배지 | `jar_design_drafts`, `jar_designs` |
| [V74](../src/main/resources/db/migration/V74__add_plush_friends.sql) | 인형 외형 추가 | `jar_design_drafts`, `jar_designs` |
| [V75](../src/main/resources/db/migration/V75__index_removed_notifications.sql) | 삭제된 알림 조회 인덱스 | `notifications` |
