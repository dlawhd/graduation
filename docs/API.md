# HTTP API와 실시간 메시지

브라우저가 쪽지 한 장을 저장하고 참여자가 다시 읽기까지의 요청을 따라갑니다. 아래 경로는 Spring 컨트롤러에 선언된 HTTP 처리 메서드 129개와 STOMP 발행 메서드 1개를 기준으로 정리했습니다.

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

**기본 주소**　`https://api.esjh.shop`　　[요청과 응답 형식](DTO.md)　[프론트 요청 처리](../frontend/src/api/apiClient.js)

## 사진을 담은 쪽지 한 장 보내기

[![파일 전송과 검증 절차](images/note-upload.svg)](images/note-upload.svg)

로그인한 참여자가 사진 한 장을 올린다고 가정합니다. 사진 파일과 쪽지 본문은 다른 경로로 보냅니다.

| 순서 | 요청 | 다음 단계에 필요한 값 |
| --- | --- | --- |
| 1. 업로드 예약 | `POST /api/v1/files/presign` | 파일 목적과 이름, 형식, 크기를 보내 임시 업로드 주소와 파일 키를 받습니다. |
| 2. 파일 전송 | `PUT` 발급받은 주소 | 사진을 S3로 직접 전송합니다. 주소를 파일 키로 조립하지 않습니다. |
| 3. 전송 확인 | `POST /api/v1/files/complete` | 서버가 검증한 파일의 `s3Key`를 사용합니다. |
| 4. 쪽지 작성 | `POST /api/v1/jars/{jarId}/notes` | `attachments`에 파일 키와 설명을 담습니다. 성공하면 `201 Created`와 함께 `data.noteId`를 받습니다. |
| 5. 내 기록 확인 | `GET /api/v1/jars/{jarId}/notes/mine` | 개봉 전에도 내가 작성한 쪽지를 찾을 수 있습니다. |

사진이 없다면 4단계부터 시작합니다. [본문 예시와 입력 조건](DTO.md#쪽지-한-장을-저장할-때)에서 실제 JSON을 확인할 수 있습니다.

## 요청을 읽는 방법

- **인증**　브라우저는 로그인 쿠키를 함께 보냅니다. 상태를 변경하는 요청에는 `GET /api/v1/csrf`에서 받은 `data.headerName`과 `data.token`을 헤더 이름과 값으로 사용합니다.
- **경로**　각 표의 기준 경로 뒤에 하위 경로를 붙입니다. `{jarId}`처럼 중괄호로 표시한 값은 실제 번호로 바꿉니다. 기준 경로 자체를 호출할 때는 뒤에 문자를 붙이지 않습니다.
- **입력**　타입 이름을 누르면 Java 선언이 열립니다. 쿼리와 폼 필드에서 `?`는 선택 항목이고 `=` 뒤의 값은 기본값입니다. 로그인 정보와 경로 변수는 추가 입력에서 생략합니다.
- **응답**　표에는 일반 성공 응답의 `data` 타입을 표시합니다. 리다이렉트와 파일 본문은 별도로 구분합니다. 오류가 발생하면 `error.code`와 `error.traceId`를 함께 확인합니다.

## 찾아보기

[인증과 계정](#인증과-계정)　[저금통과 초대](#저금통과-초대)　[디자인과 AI](#디자인과-ai)　[쪽지와 파일](#쪽지와-파일)　[채팅과 알림](#채팅과-알림)　[문의 관리](#문의-관리)　[실시간 메시지](#실시간-메시지)

## 인증과 계정

먼저 CSRF 토큰을 받고 로그인한 뒤 내 정보를 조회합니다. 계정에 소셜 로그인을 추가하는 요청과 운영자 패스키 확인은 별도 경로로 처리합니다.

<details>
<summary><strong>CsrfController / 1개</strong></summary>

전체 경로 표시　[`CsrfController`](../src/main/java/shop/esjh/memoryjar/controller/CsrfController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/CsrfControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/api/v1/csrf` | 추가 입력 없음 | [`CsrfResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/CsrfResponse.java) |

</details>

<details>
<summary><strong>AuthController / 13개</strong></summary>

기준 경로　`/api/v1/auth`　[`AuthController`](../src/main/java/shop/esjh/memoryjar/controller/AuthController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/AuthControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/login-id/availability` | `loginId` | [`LoginIdAvailabilityResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LoginIdAvailabilityResponse.java) |
| `POST` `/email-verifications` | [`EmailVerificationSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/EmailVerificationSendRequest.java) | [`EmailVerificationSendResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/EmailVerificationSendResponse.java) |
| `POST` `/email-verifications/confirm` | [`EmailVerificationConfirmRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/EmailVerificationConfirmRequest.java) | [`EmailVerificationConfirmResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/EmailVerificationConfirmResponse.java) |
| `POST` `/login-id-recovery/email-verifications` | [`EmailVerificationSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/EmailVerificationSendRequest.java) | [`EmailVerificationSendResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/EmailVerificationSendResponse.java) |
| `POST` `/login-id-recovery/confirm` | [`EmailVerificationConfirmRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/EmailVerificationConfirmRequest.java) | [`LoginIdRecoveryResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LoginIdRecoveryResponse.java) |
| `POST` `/signup` | [`LocalSignupRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/LocalSignupRequest.java) | [`LocalAuthResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LocalAuthResponse.java) |
| `POST` `/password-reset/login-id/check` | [`PasswordResetLoginIdCheckRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetLoginIdCheckRequest.java) | [`PasswordResetLoginIdCheckResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/PasswordResetLoginIdCheckResponse.java) |
| `POST` `/password-reset/email-verifications` | [`PasswordResetEmailVerificationSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetEmailVerificationSendRequest.java) | [`EmailVerificationSendResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/EmailVerificationSendResponse.java) |
| `POST` `/password-reset/email-verifications/confirm` | [`PasswordResetEmailVerificationConfirmRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetEmailVerificationConfirmRequest.java) | [`PasswordResetEmailVerificationConfirmResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/PasswordResetEmailVerificationConfirmResponse.java) |
| `POST` `/password-reset` | [`PasswordResetRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetRequest.java) | [`PasswordResetResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/PasswordResetResponse.java) |
| `POST` `/login` | [`LocalLoginRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/LocalLoginRequest.java) | [`LocalAuthResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LocalAuthResponse.java) |
| `POST` `/refresh` | 갱신 쿠키 | `Map<String, Object>` |
| `POST` `/logout` | 갱신 쿠키 | `Map<String, Object>` |

</details>

<details>
<summary><strong>MeController / 2개</strong></summary>

기준 경로　`/api/v1/me`　[`MeController`](../src/main/java/shop/esjh/memoryjar/controller/MeController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/MeControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` 기준 경로 | 추가 입력 없음 | [`MeResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/MeResponse.java) |
| `PATCH` 기준 경로 | [`MeUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/request/MeUpdateRequest.java) | [`MeResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/MeResponse.java) |

</details>

<details>
<summary><strong>SocialAccountLinkController / 2개</strong></summary>

기준 경로　`/api/v1/me/social-connections`　[`SocialAccountLinkController`](../src/main/java/shop/esjh/memoryjar/controller/SocialAccountLinkController.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` 기준 경로 | 추가 입력 없음 | `List<String>` |
| `POST` `/{provider}` | 추가 입력 없음 | [`SocialAccountLinkController.Start`](../src/main/java/shop/esjh/memoryjar/controller/SocialAccountLinkController.java) |

</details>

<details>
<summary><strong>OperatorPasskeyController / 3개</strong></summary>

기준 경로　`/api/v1/auth/operator-passkey`　[`OperatorPasskeyController`](../src/main/java/shop/esjh/memoryjar/controller/OperatorPasskeyController.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/status` | 추가 입력 없음 | `Map<String, Boolean>` |
| `POST` `/options` | [`OperatorPasskeyController.Options`](../src/main/java/shop/esjh/memoryjar/controller/OperatorPasskeyController.java) | `Map<String, String>` |
| `POST` `/finish` | [`OperatorPasskeyController.Finish`](../src/main/java/shop/esjh/memoryjar/controller/OperatorPasskeyController.java) | `Map<String, Boolean>` |

</details>

## 저금통과 초대

내 저금통 목록에서 ID를 얻은 뒤 상세 정보와 참여자를 조회합니다. 삭제 전에는 미리보기로 영향을 확인할 수 있습니다. 오늘의 추억은 저금통별로 같은 날 한 장을 공유합니다.

<details>
<summary><strong>JarController / 16개</strong></summary>

기준 경로　`/api/v1/jars`　[`JarController`](../src/main/java/shop/esjh/memoryjar/controller/jar/JarController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/jar/JarControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` 기준 경로 | [`JarCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarCreateRequest.java) | [`JarCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarCreateResponse.java) |
| `GET` 기준 경로 | `page=0`<br>`size=20`<br>`q=""`<br>`state=ALL`<br>`favoritesOnly=false` | [`JarListResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarListResponse.java) |
| `PATCH` `/{jarId}/favorite` | [`JarFavoriteRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarFavoriteRequest.java) | 본문 없음 |
| `GET` `/{jarId}` | 추가 입력 없음 | [`JarDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarDetailResponse.java) |
| `GET` `/{jarId}/deletion-preview` | 추가 입력 없음 | [`JarDeletionPreview`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarDeletionPreview.java) |
| `GET` `/{jarId}/members` | 추가 입력 없음 | [`JarMemberListResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarMemberListResponse.java) |
| `POST` `/{jarId}/invites` | [`JarInviteCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarInviteCreateRequest.java) | [`JarInviteCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteCreateResponse.java) |
| `POST` `/invites/join` | [`JarInviteJoinRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarInviteJoinRequest.java) | [`JarInviteJoinResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteJoinResponse.java) |
| `POST` `/{jarId}/leave` | 추가 입력 없음 | [`JarLeaveResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarLeaveResponse.java) |
| `GET` `/{jarId}/invites` | 추가 입력 없음 | [`JarInviteListResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteListResponse.java) |
| `POST` `/{jarId}/invites/{inviteId}/revoke` | 추가 입력 없음 | [`JarInviteRevokeResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteRevokeResponse.java) |
| `DELETE` `/{jarId}/invites/{inviteId}` | 추가 입력 없음 | 본문 없음 |
| `PATCH` `/{jarId}/members/{userId}/role` | [`JarMemberRoleUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarMemberRoleUpdateRequest.java) | [`JarMemberRoleUpdateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarMemberRoleUpdateResponse.java) |
| `POST` `/{jarId}/members/{userId}/kick` | 추가 입력 없음 | [`JarKickResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarKickResponse.java) |
| `PATCH` `/{jarId}` | [`JarUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarUpdateRequest.java) | [`JarUpdateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarUpdateResponse.java) |
| `DELETE` `/{jarId}` | 추가 입력 없음 | 본문 없음 |

</details>

<details>
<summary><strong>JarDailyDrawController / 3개</strong></summary>

기준 경로　`/api/v1/jars/{jarId}/daily-draw`　[`JarDailyDrawController`](../src/main/java/shop/esjh/memoryjar/controller/jar/JarDailyDrawController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/jar/JarDailyDrawControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` 기준 경로 | 추가 입력 없음 | [`DailyDrawResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawResponse.java) |
| `GET` `/today` | 추가 입력 없음 | [`DailyDrawTodayResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawTodayResponse.java) |
| `GET` `/history` | `page=0`<br>`size=20` | [`DailyDrawHistoryResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawHistoryResponse.java) |

</details>

## 디자인과 AI

초안에 그림을 올리고 변환 결과를 선택한 뒤 배치와 투입구를 확정합니다. 초안 이미지와 완성한 저금통의 3D 사진은 읽는 경로가 다릅니다.

<details>
<summary><strong>JarDesignDraftController / 14개</strong></summary>

기준 경로　`/api/v1/design-drafts`　[`JarDesignDraftController`](../src/main/java/shop/esjh/memoryjar/controller/ai/JarDesignDraftController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/ai/JarDesignDraftControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` 기준 경로 | `page=0` | [`JarDesignDraftListResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftListResponse.java) |
| `DELETE` `/{draftId}` | 추가 입력 없음 | 본문 없음 |
| `GET` `/{draftId}` | 추가 입력 없음 | [`JarDesignDraftDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftDetailResponse.java) |
| `POST` `/{draftId}/generations` | [`JarAiGenerationCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarAiGenerationCreateRequest.java) | `Map<String, Long>` |
| `GET` `/{draftId}/generations/{generationId}/preview` | 추가 입력 없음 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |
| `GET` `/{draftId}/original/preview` | 추가 입력 없음 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |
| `GET` `/{draftId}/original/content` | `part=ORIGINAL` | `byte[]` |
| `GET` `/{draftId}/generations/{generationId}/content` | 추가 입력 없음 | `byte[]` |
| `PATCH` `/{draftId}/selection` | [`JarDesignSelectionRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignSelectionRequest.java) | 본문 없음 |
| `PATCH` `/{draftId}/slot` | [`JarDesignSlotRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignSlotRequest.java) | 본문 없음 |
| `PATCH` `/{draftId}/cutout` | [`JarDesignCutoutRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignCutoutRequest.java) | 본문 없음 |
| `PATCH` `/{draftId}/composition` | [`JarDesignCompositionRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignCompositionRequest.java) | 본문 없음 |
| `POST` `/{draftId}/finalize` | [`JarCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarCreateRequest.java) | [`JarDesignFinalizeResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignFinalizeResponse.java) |
| `POST` 기준 경로 | 멀티파트<br>`image?`<br>`bodyStyle?`<br>`customBody?`<br>`bodyArtwork?`<br>`bodyOnly=false`<br>`wholeDrawing=false` | [`JarDesignDraftCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftCreateResponse.java) |

</details>

<details>
<summary><strong>JarDesignTextureController / 1개</strong></summary>

기준 경로　`/api/v1/jars`　[`JarDesignTextureController`](../src/main/java/shop/esjh/memoryjar/controller/jar/JarDesignTextureController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/jar/JarDesignTextureControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/{jarId}/design/texture` | `part=IMAGE` | `byte[]` |

</details>

## 쪽지와 파일

사진은 먼저 업로드하고 검증이 끝난 파일 키를 쪽지에 담습니다. 개봉 전에는 내 쪽지 목록을 사용합니다. 댓글과 리액션은 쪽지 ID로 구분합니다.

<details>
<summary><strong>NoteController / 5개</strong></summary>

기준 경로　`/api/v1/jars/{jarId}/notes`　[`NoteController`](../src/main/java/shop/esjh/memoryjar/controller/note/NoteController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/note/NoteControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` 기준 경로 | [`NoteCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCreateRequest.java) | [`NoteCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCreateResponse.java) |
| `GET` `/count` | 추가 입력 없음 | `Long` |
| `GET` 기준 경로 | `page=0`<br>`size=20`<br>`q=""`<br>`tag=""` | [`NoteListResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteListResponse.java) |
| `GET` `/mine` | `page=0`<br>`size=10`<br>`q=""`<br>`tag=""` | [`NoteListResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteListResponse.java) |
| `GET` `/{noteId}` | 추가 입력 없음 | [`NoteDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteDetailResponse.java) |

</details>

<details>
<summary><strong>NoteCommentController / 5개</strong></summary>

기준 경로　`/api/v1/jars/{jarId}/notes/{noteId}/comments`　[`NoteCommentController`](../src/main/java/shop/esjh/memoryjar/controller/note/NoteCommentController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/note/NoteCommentControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` 기준 경로 | [`NoteCommentCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCommentCreateRequest.java) | [`NoteCommentItem`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentItem.java) |
| `GET` `/page` | `cursor=0`<br>`size=30`<br>`focusId?` | [`NoteCommentPageResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentPageResponse.java) |
| `GET` 기준 경로 | 추가 입력 없음 | [`NoteCommentListResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentListResponse.java) |
| `PATCH` `/{commentId}` | [`NoteCommentUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCommentUpdateRequest.java) | [`NoteCommentItem`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentItem.java) |
| `DELETE` `/{commentId}` | 추가 입력 없음 | 본문 없음 |

</details>

<details>
<summary><strong>NoteReactionController / 3개</strong></summary>

기준 경로　`/api/v1/jars/{jarId}/notes/{noteId}/reactions`　[`NoteReactionController`](../src/main/java/shop/esjh/memoryjar/controller/note/NoteReactionController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/note/NoteReactionControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` 기준 경로 | [`NoteReactionCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteReactionCreateRequest.java) | [`NoteReactionSummaryResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteReactionSummaryResponse.java) |
| `DELETE` 기준 경로 | 추가 입력 없음 | [`NoteReactionSummaryResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteReactionSummaryResponse.java) |
| `GET` 기준 경로 | 추가 입력 없음 | [`NoteReactionSummaryResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteReactionSummaryResponse.java) |

</details>

<details>
<summary><strong>FileController / 2개</strong></summary>

기준 경로　`/api/v1/files`　[`FileController`](../src/main/java/shop/esjh/memoryjar/controller/file/FileController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/file/FileControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` `/presign` | [`FilePresignRequest`](../src/main/java/shop/esjh/memoryjar/dto/file/request/FilePresignRequest.java) | [`FilePresignResponse`](../src/main/java/shop/esjh/memoryjar/dto/file/response/FilePresignResponse.java) |
| `POST` `/complete` | [`FileCompleteRequest`](../src/main/java/shop/esjh/memoryjar/dto/file/request/FileCompleteRequest.java) | [`FileCompleteResponse`](../src/main/java/shop/esjh/memoryjar/dto/file/response/FileCompleteResponse.java) |

</details>

<details>
<summary><strong>FileContentController / 2개</strong></summary>

기준 경로　`/api/v1/files`　[`FileContentController`](../src/main/java/shop/esjh/memoryjar/controller/file/FileContentController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/file/FileContentControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/attachments/{id}/content` | 추가 입력 없음 | 302 이동 |
| `GET` `/uploads/{id}/content` | 추가 입력 없음 | 302 이동 |

</details>

<details>
<summary><strong>PlaceSearchController / 1개</strong></summary>

기준 경로　`/api/v1/places`　[`PlaceSearchController`](../src/main/java/shop/esjh/memoryjar/controller/note/PlaceSearchController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/note/PlaceSearchControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/search` | 쿼리 [`PlaceSearchRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/PlaceSearchRequest.java) | `List<PlaceSearchItem>` |

</details>

## 채팅과 알림

과거 채팅과 읽은 위치는 HTTP로 조회합니다. 실시간 수신은 아래 STOMP 채널을 사용합니다. 알림을 읽음으로 표시하는 범위는 한 건부터 저금통이나 문의 단위까지 다릅니다.

<details>
<summary><strong>ChatController / 5개</strong></summary>

기준 경로　`/api/v1/jars/{jarId}/chat`　[`ChatController`](../src/main/java/shop/esjh/memoryjar/controller/chat/ChatController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/chat/ChatControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `POST` `/messages` | [`ChatMessageSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/chat/request/ChatMessageSendRequest.java) | [`ChatMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatMessageResponse.java) |
| `GET` `/messages` | `beforeMessageId?`<br>`limit?` | [`ChatMessageListResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatMessageListResponse.java) |
| `GET` `/messages/new` | `afterMessageId?`<br>`limit?` | [`ChatMessageListResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatMessageListResponse.java) |
| `POST` `/read` | [`ChatReadRequest`](../src/main/java/shop/esjh/memoryjar/dto/chat/request/ChatReadRequest.java) | `Map<String, Boolean>` |
| `GET` `/unread` | 추가 입력 없음 | [`ChatUnreadResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatUnreadResponse.java) |

</details>

<details>
<summary><strong>NotificationController / 6개</strong></summary>

기준 경로　`/api/v1/notifications`　[`NotificationController`](../src/main/java/shop/esjh/memoryjar/controller/notification/NotificationController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/notification/NotificationControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` 기준 경로 | `page=0`<br>`size=10` | [`NotificationListResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationListResponse.java) |
| `GET` `/unread-count` | 추가 입력 없음 | [`NotificationUnreadCountResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationUnreadCountResponse.java) |
| `POST` `/{notificationId}/read` | 추가 입력 없음 | [`NotificationReadResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationReadResponse.java) |
| `POST` `/support/{inquiryId}/read` | `operator=false`<br>`throughId?` | [`NotificationReadAllResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationReadAllResponse.java) |
| `POST` `/jars/{jarId}/read` | `noteId=0`<br>`commentIds?` | [`NotificationReadAllResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationReadAllResponse.java) |
| `POST` `/read-all` | 추가 입력 없음 | [`NotificationReadAllResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationReadAllResponse.java) |

</details>

<details>
<summary><strong>OnboardingController / 2개</strong></summary>

기준 경로　`/api/v1/me/onboarding`　[`OnboardingController`](../src/main/java/shop/esjh/memoryjar/controller/onboarding/OnboardingController.java)　[테스트](../src/test/java/shop/esjh/memoryjar/controller/onboarding/OnboardingControllerTest.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` 기준 경로 | 추가 입력 없음 | [`OnboardingProgressResponse`](../src/main/java/shop/esjh/memoryjar/dto/onboarding/response/OnboardingProgressResponse.java) |
| `PUT` `/{tutorialKey}` | [`OnboardingProgressUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/onboarding/request/OnboardingProgressUpdateRequest.java) | [`OnboardingProgressItemResponse`](../src/main/java/shop/esjh/memoryjar/dto/onboarding/response/OnboardingProgressItemResponse.java) |

</details>

## 문의 관리

회원은 로그인 계정을 사용하고 비회원은 문의 전용 세션을 사용합니다. 운영자 경로는 문의를 검토하고 답변하는 용도입니다. 회원 목록의 같은 GET 경로는 page 파라미터 유무로 구분합니다.

<details>
<summary><strong>SupportInquiryController / 16개</strong></summary>

기준 경로　`/api/v1/support`　[`SupportInquiryController`](../src/main/java/shop/esjh/memoryjar/controller/support/SupportInquiryController.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/permissions` | 추가 입력 없음 | `Map<String, Boolean>` |
| `POST` `/inquiries` | [`SupportCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportCreateRequest.java) | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries` | **page 없음**<br>`before?` | [`SupportInquiryResponse.InquiryPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries` | **page 있음**<br>`page`<br>`q?`<br>`sort=DESC` | [`SupportInquiryResponse.NumberedPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/for-draft/{draftId}` | 추가 입력 없음 | `List<SupportInquiryResponse>` |
| `GET` `/inquiries/{id}` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/{id}/image` | 추가 입력 없음 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |
| `POST` `/inquiries/general` | [`SupportGeneralCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportGeneralCreateRequest.java) | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/{id}/view` | 추가 입력 없음 | [`SupportDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportDetailResponse.java) |
| `GET` `/inquiries/{id}/messages` | `before?` | [`SupportMessageResponse.MessagePage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java) |
| `POST` `/inquiries/{id}/messages` | [`SupportMessageRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageRequest.java) | [`SupportMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java) |
| `POST` `/inquiries/{id}/resolve` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `POST` `/inquiries/{id}/reopen` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/{id}/attachments` | 추가 입력 없음 | `List<SupportAttachmentResponse>` |
| `POST` `/inquiries/{id}/attachments` | 멀티파트<br>`requestId`<br>`shareScreenshot`<br>`image` | [`SupportAttachmentResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportAttachmentResponse.java) |
| `GET` `/inquiries/{id}/attachments/{attachmentId}/image` | 추가 입력 없음 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |

</details>

<details>
<summary><strong>SupportPublicController / 14개</strong></summary>

기준 경로　`/api/v1/public/support`　[`SupportPublicController`](../src/main/java/shop/esjh/memoryjar/controller/support/SupportPublicController.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/faq` | 추가 입력 없음 | `List<SupportFaqService.Faq>` |
| `GET` `/session` | 문의 쿠키 | [`SupportGuestService.GuestStatus`](../src/main/java/shop/esjh/memoryjar/service/support/SupportGuestService.java) |
| `POST` `/session` | 문의 쿠키 | [`SupportGuestService.GuestStatus`](../src/main/java/shop/esjh/memoryjar/service/support/SupportGuestService.java) |
| `POST` `/inquiries` | 문의 쿠키<br>[`SupportGeneralCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportGeneralCreateRequest.java) | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries` | 문의 쿠키<br>`before?` | [`SupportInquiryResponse.InquiryPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/{id}` | 문의 쿠키 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/{id}/view` | 문의 쿠키 | [`SupportDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportDetailResponse.java) |
| `GET` `/inquiries/{id}/messages` | 문의 쿠키<br>`before?` | [`SupportMessageResponse.MessagePage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java) |
| `POST` `/inquiries/{id}/messages` | 문의 쿠키<br>[`SupportMessageRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageRequest.java) | [`SupportMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java) |
| `POST` `/inquiries/{id}/resolve` | 문의 쿠키 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `POST` `/inquiries/{id}/reopen` | 문의 쿠키 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/inquiries/{id}/attachments` | 문의 쿠키 | `List<SupportAttachmentResponse>` |
| `POST` `/inquiries/{id}/attachments` | 멀티파트<br>문의 쿠키<br>`requestId`<br>`shareScreenshot`<br>`image` | [`SupportAttachmentResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportAttachmentResponse.java) |
| `GET` `/inquiries/{id}/attachments/{attachmentId}/image` | 문의 쿠키 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |

</details>

<details>
<summary><strong>SupportAdminController / 13개</strong></summary>

기준 경로　`/api/v1/admin/support/inquiries`　[`SupportAdminController`](../src/main/java/shop/esjh/memoryjar/controller/support/SupportAdminController.java)

| 메서드와 하위 경로 | 입력 | 반환값 |
| --- | --- | --- |
| `GET` `/{id}/view` | 추가 입력 없음 | [`SupportDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportDetailResponse.java) |
| `GET` 기준 경로 | `before?`<br>`status?`<br>`filter=ALL` | [`SupportInquiryResponse.OperatorPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/{id}` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/{id}/image` | 추가 입력 없음 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |
| `POST` `/{id}/review` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `POST` `/{id}/reply` | [`SupportReplyRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportReplyRequest.java) | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/{id}/messages` | `before?` | [`SupportMessageResponse.MessagePage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java) |
| `POST` `/{id}/messages` | [`SupportMessageRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageRequest.java) | [`SupportMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java) |
| `POST` `/{id}/resolve` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `POST` `/{id}/reopen` | 추가 입력 없음 | [`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java) |
| `GET` `/{id}/attachments` | 추가 입력 없음 | `List<SupportAttachmentResponse>` |
| `POST` `/{id}/attachments` | 멀티파트<br>`requestId`<br>`shareScreenshot`<br>`image` | [`SupportAttachmentResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportAttachmentResponse.java) |
| `GET` `/{id}/attachments/{attachmentId}/image` | 추가 입력 없음 | [`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java) |

</details>

[문의 처리 통합 테스트](../src/test/java/shop/esjh/memoryjar/service/support/SupportExpansionIntegrationTest.java)

## 실시간 메시지

브라우저는 `/ws`로 연결한 뒤 STOMP로 채널을 구독합니다. 채팅은 `/app/jars/{jarId}/chat.send`로 [ChatMessageSendRequest](../src/main/java/shop/esjh/memoryjar/dto/chat/request/ChatMessageSendRequest.java)를 보냅니다. HTTP 응답을 기다리는 대신 구독한 채널에서 메시지를 받습니다.

| 구독 경로 | 용도 |
| --- | --- |
| `/topic/jars/{jarId}/chat` | 채팅과 시스템 메시지 |
| `/topic/jars/{jarId}/members` | 참여자 변경 |
| `/topic/jars/{jarId}/open` | 개봉 안내 |
| `/topic/jars/{jarId}/notes` | 쪽지 목록 갱신 |
| `/topic/jars/{jarId}/notes/{noteId}` | 댓글과 리액션 갱신 |
| `/topic/jars/{jarId}/daily-draw` | 오늘의 추억 공개 |
| `/topic/users/{userId}/notifications` | 개인 알림 |
| `/topic/users/{userId}/state` | 사용자 상태 변경 |
| `/topic/design-drafts/{draftId}/generations` | AI 작업 상태 변경 |

구독한 뒤 저금통에서 나갈 수도 있습니다. 서버는 실제 전달 직전에 권한을 다시 확인합니다. AI 완료 신호를 받으면 초안을 다시 조회해 선택 가능한 결과를 확인합니다.

[`ChatSocketController`](../src/main/java/shop/esjh/memoryjar/controller/chat/ChatSocketController.java)　[`WebSocketConfig`](../src/main/java/shop/esjh/memoryjar/config/WebSocketConfig.java)　[전달 권한 테스트](../src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java)

## 관련 자료

[이용 흐름](PROJECT_OVERVIEW.md)　[API](API.md)　[DTO](DTO.md)　[ERD](ERD.md)　[설계와 검증](architecture/decisions.md)

<details>
<summary><strong>변경 이력과 이전 문서</strong></summary>

계정 연결과 운영자 패스키 및 문의 대화 경로를 기능별 표에 통합했습니다. OAuth 로그인 리다이렉트와 보안 필터가 직접 처리하는 요청은 컨트롤러 수에 포함하지 않았습니다.

[이전 문서와 당시 변경 기록](https://github.com/dlawhd/memory_jar/blob/2e771e40ccdb00df5bb9c9a8b8ee53dba3092df5/docs/API.md)에는 과거 형식과 당시 제약이 포함됩니다. 현재 연동에는 위의 소스와 검증 기준을 사용합니다.

</details>
