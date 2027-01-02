# 요청과 응답 데이터

쪽지 한 장을 작성할 때 브라우저가 보내는 값과 서버가 돌려주는 값은 다릅니다. 이 문서는 두 값이 어떻게 연결되는지 보여 주고 기능별로 Java 선언을 찾을 수 있도록 구성했습니다.

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

**먼저 볼 부분**　[쪽지 작성 예시](#쪽지-한-장을-저장할-때)　[오류 형식](#공통-응답)　[API 경로](API.md)

## 쪽지 한 장을 저장할 때

제목과 본문을 보내면 서버가 로그인한 작성자와 저금통을 확인하고 쪽지 번호를 부여합니다. 작성자 번호는 요청 본문으로 받지 않습니다.

```json
{
  "title": "여행 마지막 날",
  "content": "기차를 기다리며 함께 본 노을을 기억해.",
  "tags": ["여행", "노을"],
  "requestId": "trip_01"
}
```

| 단계 | 데이터 | 확인할 점 |
| --- | --- | --- |
| 작성 | [`NoteCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCreateRequest.java) | 제목은 최대 100자이고 본문은 최대 300자입니다. 둘 다 공백만 보낼 수 없습니다. |
| 첨부 | [`NoteAttachmentCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteAttachmentCreateRequest.java) | 업로드가 끝난 파일의 `s3Key`와 설명을 보냅니다. 한 장에 최대 10개까지 첨부합니다. |
| 저장 결과 | [`NoteCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCreateResponse.java) | 응답의 `data.noteId`로 저장한 쪽지를 구분합니다. |
| 다시 조회 | [`NoteListResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteListResponse.java) | `items`와 페이지 정보를 함께 읽습니다. |

응답을 받기 전에 연결이 끊겼다면 같은 작성 요청에 같은 `requestId`를 사용합니다. 서버는 저금통과 작성자별로 기존 요청을 찾고 내용도 대조합니다. [재시도 검증](../src/test/java/shop/esjh/memoryjar/service/note/NoteCreateRetryIntegrationTest.java)

## 찾아보기

[공통 응답](#공통-응답)　[인증과 내 정보](#인증과-내-정보)　[저금통과 초대](#저금통과-초대)　[디자인과 AI](#디자인과-ai)　[쪽지와 댓글](#쪽지와-댓글)　[파일 첨부](#파일-첨부)　[채팅](#채팅)　[오늘의 추억](#오늘의-추억)　[알림](#알림)　[첫 이용 안내](#첫-이용-안내)　[문의와 답변](#문의와-답변)

DTO는 요청과 응답에 필요한 값을 모아 놓은 Java 타입입니다. 아래에는 DTO 패키지의 **112개 소스 파일**에 선언된 중첩 타입 포함 **122개 클래스와 레코드**를 정리했습니다. 주석으로만 남은 Redis 이벤트는 제외했습니다.

각 항목을 펼치면 선언 순서대로 필드와 타입을 볼 수 있습니다. 코드는 필드 중심으로 발췌해 생성자와 메서드를 생략했습니다. 검증 표에는 필드에 선언된 조건을 표시합니다. 여러 필드를 함께 검사하는 규칙과 권한 검사는 연결된 소스에서 확인합니다.

## 공통 응답

일반적인 성공 응답은 `ApiResponse<T>`의 `data`에 담깁니다. 오류는 `ErrorEnvelope`의 `error` 아래에 담깁니다. `ErrorResponse`는 클래스이며 오류를 추적할 때는 `traceId`를 사용합니다. 파일 본문이나 응답 본문이 없는 요청은 [API 반환 형식](API.md)을 확인합니다.

<details>
<summary><strong>ApiResponse</strong></summary>

[`ApiResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/ApiResponse.java)

```java
public record ApiResponse<T>(
    T data
) {}
```

</details>

<details>
<summary><strong>CsrfResponse</strong></summary>

[`CsrfResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/CsrfResponse.java)

```java
public record CsrfResponse(
    String headerName,
    String parameterName,
    String token
) {}
```

</details>

<details>
<summary><strong>ErrorEnvelope</strong></summary>

[`ErrorEnvelope`](../src/main/java/shop/esjh/memoryjar/dto/response/ErrorEnvelope.java)

```java
public record ErrorEnvelope(
    ErrorResponse error
) {}
```

</details>

<details>
<summary><strong>ErrorResponse</strong></summary>

[`ErrorResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/ErrorResponse.java)

```java
public class ErrorResponse {
    private final String code;
    private final String message;
    private final String path;
    private final String traceId;
    private final LocalDateTime timestamp;
}
```

</details>

## 인증과 내 정보

<details>
<summary><strong>EmailVerificationConfirmRequest</strong></summary>

[`EmailVerificationConfirmRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/EmailVerificationConfirmRequest.java)

```java
public record EmailVerificationConfirmRequest(
    String email,
    String code
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `email` | `@NotBlank @Email @Size(max = 255)` |
| `code` | `@NotBlank @Pattern(regexp = "^\\d{6}$")` |

</details>

<details>
<summary><strong>EmailVerificationSendRequest</strong></summary>

[`EmailVerificationSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/EmailVerificationSendRequest.java)

```java
public record EmailVerificationSendRequest(
    String email
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `email` | `@NotBlank @Email @Size(max = 255)` |

</details>

<details>
<summary><strong>LocalLoginRequest</strong></summary>

[`LocalLoginRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/LocalLoginRequest.java)

```java
public record LocalLoginRequest(
    String loginId,
    String password
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `loginId` | `@NotBlank @Size(max = 20) @Pattern(regexp = "^\\s*$\|^.{4,20}$")` |
| `password` | `@NotBlank @Size(max = 100)` |

</details>

<details>
<summary><strong>LocalSignupRequest</strong></summary>

[`LocalSignupRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/LocalSignupRequest.java)

```java
public record LocalSignupRequest(
    String loginId,
    String password,
    String nickname,
    String email,
    String verificationToken
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `loginId` | `@NotBlank @Size(min = 4, max = 20) @Pattern(regexp = "^[A-Za-z0-9_]+$")` |
| `password` | `@NotBlank @Size(min = 8, max = 100) @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*[0-9])(?=.*[\\x21-\\x2F\\x3A-\\x40\\x5B-\\x60\\x7B-\\x7E]).+$")` |
| `nickname` | `@NotBlank @Size(max = 16) @Pattern(regexp = "^[\uac00-\ud7a3A-Za-z0-9]+$")` |
| `email` | `@NotBlank @Email @Size(max = 255)` |
| `verificationToken` | `@NotBlank @Size(max = 200)` |

</details>

<details>
<summary><strong>MeUpdateRequest</strong></summary>

[`MeUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/request/MeUpdateRequest.java)

```java
public record MeUpdateRequest(
    String nickname
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `nickname` | `@NotBlank @Size(max = 16) @Pattern(regexp = "^[\uac00-\ud7a3A-Za-z0-9]+$")` |

</details>

<details>
<summary><strong>PasswordResetEmailVerificationConfirmRequest</strong></summary>

[`PasswordResetEmailVerificationConfirmRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetEmailVerificationConfirmRequest.java)

```java
public record PasswordResetEmailVerificationConfirmRequest(
    String loginId,
    String email,
    String code
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `loginId` | `@NotBlank @Pattern(regexp = "^\\s*$\|^[A-Za-z0-9_]{4,20}$")` |
| `email` | `@NotBlank @Email @Size(max = 255)` |
| `code` | `@NotBlank @Pattern(regexp = "^\\d{6}$")` |

</details>

<details>
<summary><strong>PasswordResetEmailVerificationSendRequest</strong></summary>

[`PasswordResetEmailVerificationSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetEmailVerificationSendRequest.java)

```java
public record PasswordResetEmailVerificationSendRequest(
    String loginId,
    String email
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `loginId` | `@NotBlank @Pattern(regexp = "^\\s*$\|^[A-Za-z0-9_]{4,20}$")` |
| `email` | `@NotBlank @Email @Size(max = 255)` |

</details>

<details>
<summary><strong>PasswordResetLoginIdCheckRequest</strong></summary>

[`PasswordResetLoginIdCheckRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetLoginIdCheckRequest.java)

```java
public record PasswordResetLoginIdCheckRequest(
    String loginId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `loginId` | `@NotBlank @Pattern(regexp = "^\\s*$\|^[A-Za-z0-9_]{4,20}$")` |

</details>

<details>
<summary><strong>PasswordResetRequest</strong></summary>

[`PasswordResetRequest`](../src/main/java/shop/esjh/memoryjar/dto/auth/request/PasswordResetRequest.java)

```java
public record PasswordResetRequest(
    String loginId,
    String email,
    String passwordResetToken,
    String newPassword,
    String newPasswordConfirm
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `loginId` | `@NotBlank @Pattern(regexp = "^\\s*$\|^[A-Za-z0-9_]{4,20}$")` |
| `email` | `@NotBlank @Email @Size(max = 255)` |
| `passwordResetToken` | `@NotBlank @Size(max = 200)` |
| `newPassword` | `@NotBlank @Size(max = 100)` |
| `newPasswordConfirm` | `@NotBlank @Size(max = 100)` |

</details>

<details>
<summary><strong>EmailVerificationConfirmResponse</strong></summary>

[`EmailVerificationConfirmResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/EmailVerificationConfirmResponse.java)

```java
public record EmailVerificationConfirmResponse(
    String email,
    String verificationToken,
    LocalDateTime verificationExpiresAt,
    boolean existingAccount,
    List<String> loginMethods
) {}
```

</details>

<details>
<summary><strong>EmailVerificationSendResponse</strong></summary>

[`EmailVerificationSendResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/EmailVerificationSendResponse.java)

```java
public record EmailVerificationSendResponse(
    String email,
    LocalDateTime expiresAt
) {}
```

</details>

<details>
<summary><strong>LocalAuthResponse</strong></summary>

[`LocalAuthResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LocalAuthResponse.java)

```java
public record LocalAuthResponse(
    Long userId,
    String loginId,
    String nickname,
    String email
) {}
```

</details>

<details>
<summary><strong>LoginIdAvailabilityResponse</strong></summary>

[`LoginIdAvailabilityResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LoginIdAvailabilityResponse.java)

```java
public record LoginIdAvailabilityResponse(
    String loginId,
    boolean available
) {}
```

</details>

<details>
<summary><strong>LoginIdRecoveryResponse</strong></summary>

[`LoginIdRecoveryResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/LoginIdRecoveryResponse.java)

```java
public record LoginIdRecoveryResponse(
    String email,
    boolean existingAccount,
    String loginId,
    List<String> loginMethods
) {}
```

</details>

<details>
<summary><strong>MeResponse</strong></summary>

[`MeResponse`](../src/main/java/shop/esjh/memoryjar/dto/response/MeResponse.java)

```java
public record MeResponse(
    Object userId,
    String email,
    String name,
    String birthyear
) {}
```

</details>

<details>
<summary><strong>PasswordResetEmailVerificationConfirmResponse</strong></summary>

[`PasswordResetEmailVerificationConfirmResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/PasswordResetEmailVerificationConfirmResponse.java)

```java
public record PasswordResetEmailVerificationConfirmResponse(
    String passwordResetToken,
    LocalDateTime expiresAt
) {}
```

</details>

<details>
<summary><strong>PasswordResetLoginIdCheckResponse</strong></summary>

[`PasswordResetLoginIdCheckResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/PasswordResetLoginIdCheckResponse.java)

```java
public record PasswordResetLoginIdCheckResponse(
    String loginId,
    boolean valid
) {}
```

</details>

<details>
<summary><strong>PasswordResetResponse</strong></summary>

[`PasswordResetResponse`](../src/main/java/shop/esjh/memoryjar/dto/auth/response/PasswordResetResponse.java)

```java
public record PasswordResetResponse(
    boolean ok
) {}
```

</details>

## 저금통과 초대

<details>
<summary><strong>JarCreateRequest</strong></summary>

[`JarCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarCreateRequest.java)

```java
public record JarCreateRequest(
    String name,
    String description,
    JarTheme theme,
    Integer maxMembers,
    LocalDateTime openAt,
    JarOpenMode openMode,
    JarLockLevel lockLevel,
    JarScenery scenery
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `name` | `@NotBlank @Size(max = 40)` |
| `description` | `@Size(max = 200)` |
| `theme` | `@NotNull` |
| `maxMembers` | `@NotNull @Min(2) @Max(50)` |
| `openAt` | `@NotNull` |
| `openMode` | `@NotNull` |
| `lockLevel` | `@NotNull` |

</details>

<details>
<summary><strong>JarFavoriteRequest</strong></summary>

[`JarFavoriteRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarFavoriteRequest.java)

```java
public record JarFavoriteRequest(
    Boolean favorite
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `favorite` | `@NotNull` |

</details>

<details>
<summary><strong>JarInviteCreateRequest</strong></summary>

[`JarInviteCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarInviteCreateRequest.java)

```java
public record JarInviteCreateRequest(
    Integer expiresInHours,
    Integer maxUses
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `expiresInHours` | `@Min(1) @Max(168)` |
| `maxUses` | `@Min(1) @Max(50)` |

</details>

<details>
<summary><strong>JarInviteJoinRequest</strong></summary>

[`JarInviteJoinRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarInviteJoinRequest.java)

```java
public record JarInviteJoinRequest(
    String code
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `code` | `@NotBlank @Size(min = 4, max = 20)` |

</details>

<details>
<summary><strong>JarMemberRoleUpdateRequest</strong></summary>

[`JarMemberRoleUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarMemberRoleUpdateRequest.java)

```java
public record JarMemberRoleUpdateRequest(
    JarRole role
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `role` | `@NotNull` |

</details>

<details>
<summary><strong>JarUpdateRequest</strong></summary>

[`JarUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/jar/request/JarUpdateRequest.java)

```java
public record JarUpdateRequest(
    String name,
    String description,
    JarTheme theme,
    Integer maxMembers,
    LocalDateTime openAt,
    JarOpenMode openMode,
    JarLockLevel lockLevel,
    JarScenery scenery
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `name` | `@Size(max = 40)` |
| `description` | `@Size(max = 200)` |
| `maxMembers` | `@Min(2) @Max(50)` |

</details>

<details>
<summary><strong>JarCreateResponse</strong></summary>

[`JarCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarCreateResponse.java)

```java
public record JarCreateResponse(
    Long jarId,
    String name,
    OffsetDateTime openAt,
    JarOpenMode openMode,
    JarLockLevel lockLevel,
    JarRole myRole,
    OffsetDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>JarDeletionPreview</strong></summary>

[`JarDeletionPreview`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarDeletionPreview.java)

```java
public record JarDeletionPreview(
    long days,
    long memberCount,
    long noteCount,
    boolean opened,
    List<Media> media
) {}
```

</details>

<details>
<summary><strong>JarDeletionPreview.Media</strong></summary>

[`JarDeletionPreview.Media`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarDeletionPreview.java)

```java
public record Media(
    Long attachmentId,
    boolean video
) {}
```

</details>

<details>
<summary><strong>JarDesignResponse</strong></summary>

[`JarDesignResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarDesignResponse.java)

```java
public record JarDesignResponse(
    JarDesignType designType,
    String imageUrl,
    OffsetDateTime imageExpiresAt,
    BigDecimal slotCenterX,
    BigDecimal slotCenterY,
    BigDecimal slotSizeRatio,
    JarAiStyle aiStyle,
    JarSlotStyle slotStyle,
    JarBodyStyle bodyStyle,
    JarPhotoFrameValue photoFrame,
    CustomJarBodyValue customBody,
    String bodyArtworkUrl,
    String imageTextureUrl,
    String bodyArtworkTextureUrl
) {}
```

</details>

<details>
<summary><strong>JarDetailResponse</strong></summary>

[`JarDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarDetailResponse.java)

```java
public record JarDetailResponse(
    Long jarId,
    String name,
    String description,
    JarTheme theme,
    Long ownerId,
    int memberCount,
    int maxMembers,
    OffsetDateTime openAt,
    JarOpenMode openMode,
    JarLockLevel lockLevel,
    boolean isOpen,
    JarRole myRole,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt,
    JarDesignResponse design,
    JarScenery scenery,
    boolean favorite
) {}
```

</details>

<details>
<summary><strong>JarInviteCreateResponse</strong></summary>

[`JarInviteCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteCreateResponse.java)

```java
public record JarInviteCreateResponse(
    Long inviteId,
    Long jarId,
    String code,
    String inviteLink,
    OffsetDateTime expiresAt,
    Integer maxUses,
    Integer usedCount,
    boolean isActive,
    OffsetDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>JarInviteItem</strong></summary>

[`JarInviteItem`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteItem.java)

```java
public record JarInviteItem(
    Long inviteId,
    String code,
    OffsetDateTime expiresAt,
    OffsetDateTime revokedAt,
    Integer maxUses,
    Integer usedCount,
    boolean isActive,
    Long createdBy,
    OffsetDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>JarInviteJoinResponse</strong></summary>

[`JarInviteJoinResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteJoinResponse.java)

```java
public record JarInviteJoinResponse(
    Long jarId,
    String name,
    JarRole myRole,
    OffsetDateTime joinedAt
) {}
```

</details>

<details>
<summary><strong>JarInviteListResponse</strong></summary>

[`JarInviteListResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteListResponse.java)

```java
public record JarInviteListResponse(
    List<JarInviteItem> items
) {}
```

</details>

<details>
<summary><strong>JarInviteRevokeResponse</strong></summary>

[`JarInviteRevokeResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarInviteRevokeResponse.java)

```java
public record JarInviteRevokeResponse(
    Long inviteId,
    OffsetDateTime revokedAt
) {}
```

</details>

<details>
<summary><strong>JarKickResponse</strong></summary>

[`JarKickResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarKickResponse.java)

```java
public record JarKickResponse(
    Long jarId,
    Long kickedUserId,
    OffsetDateTime kickedAt
) {}
```

</details>

<details>
<summary><strong>JarLeaveResponse</strong></summary>

[`JarLeaveResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarLeaveResponse.java)

```java
public record JarLeaveResponse(
    Long jarId,
    OffsetDateTime leftAt
) {}
```

</details>

<details>
<summary><strong>JarListItem</strong></summary>

[`JarListItem`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarListItem.java)

```java
public record JarListItem(
    Long jarId,
    String name,
    JarTheme theme,
    String description,
    int memberCount,
    int maxMembers,
    OffsetDateTime openAt,
    JarOpenMode openMode,
    JarLockLevel lockLevel,
    boolean isOpen,
    JarRole myRole,
    OffsetDateTime updatedAt,
    JarDesignResponse design,
    boolean favorite,
    JarScenery scenery
) {}
```

</details>

<details>
<summary><strong>JarListResponse</strong></summary>

[`JarListResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarListResponse.java)

```java
public record JarListResponse(
    List<JarListItem> items,
    int page,
    int size,
    long totalElements,
    int totalPages
) {}
```

</details>

<details>
<summary><strong>JarMemberItem</strong></summary>

[`JarMemberItem`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarMemberItem.java)

```java
public record JarMemberItem(
    Long userId,
    String name,
    String profileImageUrl,
    JarRole role,
    OffsetDateTime joinedAt
) {}
```

</details>

<details>
<summary><strong>JarMemberListResponse</strong></summary>

[`JarMemberListResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarMemberListResponse.java)

```java
public record JarMemberListResponse(
    List<JarMemberItem> items
) {}
```

</details>

<details>
<summary><strong>JarMemberRoleUpdateResponse</strong></summary>

[`JarMemberRoleUpdateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarMemberRoleUpdateResponse.java)

```java
public record JarMemberRoleUpdateResponse(
    Long jarId,
    Long userId,
    JarRole role,
    OffsetDateTime updatedAt
) {}
```

</details>

<details>
<summary><strong>JarMemberSocketEventResponse</strong></summary>

[`JarMemberSocketEventResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarMemberSocketEventResponse.java)

```java
public record JarMemberSocketEventResponse(
    Long jarId,
    JarMemberEventType type,
    Long actorUserId,
    String actorName,
    Long targetUserId,
    String targetUserName,
    JarRole targetRole,
    OffsetDateTime occurredAt
) {}
```

</details>

<details>
<summary><strong>JarOpenSocketEventResponse</strong></summary>

[`JarOpenSocketEventResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarOpenSocketEventResponse.java)

```java
public record JarOpenSocketEventResponse(
    Long jarId,
    String eventType,
    boolean isOpen,
    OffsetDateTime openedAt,
    String message
) {}
```

</details>

<details>
<summary><strong>JarUpdateResponse</strong></summary>

[`JarUpdateResponse`](../src/main/java/shop/esjh/memoryjar/dto/jar/response/JarUpdateResponse.java)

```java
public record JarUpdateResponse(
    Long jarId,
    OffsetDateTime updatedAt
) {}
```

</details>

## 디자인과 AI

사진 배치와 저금통 모양처럼 함께 전달해야 하는 값은 각 필드의 길이만으로 검증할 수 없습니다. 틀의 윤곽과 선택 영역도 DTO의 추가 검증 메서드에서 확인합니다.

<details>
<summary><strong>JarAiGenerationCreateRequest</strong></summary>

[`JarAiGenerationCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarAiGenerationCreateRequest.java)

```java
public record JarAiGenerationCreateRequest(
    JarAiStyle style,
    Long seed
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `style` | `@NotNull` |

</details>

<details>
<summary><strong>JarDesignCompositionRequest</strong></summary>

[`JarDesignCompositionRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignCompositionRequest.java)

```java
public record JarDesignCompositionRequest(
    JarBodyStyle bodyStyle,
    JarPhotoFrameValue photoFrame,
    JarDraftDesignType expectedDesignType,
    Long expectedGenerationId,
    JarBodyStyle expectedBodyStyle,
    JarPhotoFrameValue expectedPhotoFrame
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `photoFrame` | `@Valid` |
| `expectedDesignType` | `@NotNull` |
| `expectedPhotoFrame` | `@Valid` |

</details>

<details>
<summary><strong>JarDesignCutoutRequest</strong></summary>

[`JarDesignCutoutRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignCutoutRequest.java)

```java
public record JarDesignCutoutRequest(
    List<@Valid JarDesignCutoutPoint> points,
    List<@Size(min = 3, max = 240) List<@Valid JarDesignCutoutPoint>> regions,
    JarDraftDesignType expectedDesignType,
    Long expectedGenerationId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `points` | `@Size(max = 240)` |
| `regions` | `@Size(max = 30)` |

</details>

<details>
<summary><strong>JarDesignSelectionRequest</strong></summary>

[`JarDesignSelectionRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignSelectionRequest.java)

```java
public record JarDesignSelectionRequest(
    JarDraftDesignType designType,
    Long generationId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `designType` | `@NotNull` |

</details>

<details>
<summary><strong>JarDesignSlotRequest</strong></summary>

[`JarDesignSlotRequest`](../src/main/java/shop/esjh/memoryjar/dto/ai/request/JarDesignSlotRequest.java)

```java
public record JarDesignSlotRequest(
    BigDecimal centerX,
    BigDecimal centerY,
    BigDecimal sizeRatio,
    JarDraftDesignType expectedDesignType,
    Long expectedGenerationId,
    JarSlotStyle slotStyle
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `centerX` | `@NotNull` |
| `centerY` | `@NotNull` |
| `sizeRatio` | `@NotNull` |

</details>

<details>
<summary><strong>CustomJarBodyValue</strong></summary>

[`CustomJarBodyValue`](../src/main/java/shop/esjh/memoryjar/dto/ai/CustomJarBodyValue.java)

```java
public record CustomJarBodyValue(
    List<@NotNull @Valid Point> points,
    String color,
    List<@NotNull @Size(min = 3, max = 96) List<@NotNull @Valid Point>> photoContours,
    Fill fill
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `points` | `@NotNull @Size(min = 3, max = 96)` |
| `color` | `@NotNull @Pattern(regexp = "#[0-9a-fA-F]{6}")` |
| `photoContours` | `@JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 8)` |
| `fill` | `@JsonInclude(JsonInclude.Include.NON_NULL) @Valid` |

</details>

<details>
<summary><strong>CustomJarBodyValue.Fill</strong></summary>

[`CustomJarBodyValue.Fill`](../src/main/java/shop/esjh/memoryjar/dto/ai/CustomJarBodyValue.java)

```java
public record Fill(
    FillMode mode,
    String color,
    String endColor
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `mode` | `@NotNull` |
| `color` | `@Pattern(regexp = "#[0-9a-fA-F]{6}")` |
| `endColor` | `@Pattern(regexp = "#[0-9a-fA-F]{6}")` |

</details>

<details>
<summary><strong>CustomJarBodyValue.Point</strong></summary>

[`CustomJarBodyValue.Point`](../src/main/java/shop/esjh/memoryjar/dto/ai/CustomJarBodyValue.java)

```java
public record Point(
    Double x,
    Double y
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `x` | `@NotNull @DecimalMin("0.01") @DecimalMax("0.99")` |
| `y` | `@NotNull @DecimalMin("0.01") @DecimalMax("0.99")` |

</details>

<details>
<summary><strong>JarAiGenerationPreviewResponse</strong></summary>

[`JarAiGenerationPreviewResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationPreviewResponse.java)

```java
public record JarAiGenerationPreviewResponse(
    String previewUrl,
    OffsetDateTime expiresAt,
    String bodyArtworkUrl
) {}
```

</details>

<details>
<summary><strong>JarAiGenerationRealtimeEventResponse</strong></summary>

[`JarAiGenerationRealtimeEventResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarAiGenerationRealtimeEventResponse.java)

```java
public record JarAiGenerationRealtimeEventResponse(
    Long draftId,
    Long generationId,
    JarAiStyle style,
    JarAiGenerationStatus status,
    JarAiGenerationErrorCode errorCode
) {}
```

</details>

<details>
<summary><strong>JarDesignCutoutPoint</strong></summary>

[`JarDesignCutoutPoint`](../src/main/java/shop/esjh/memoryjar/dto/ai/JarDesignCutoutPoint.java)

```java
public record JarDesignCutoutPoint(
    BigDecimal x,
    BigDecimal y
) {}
```

</details>

<details>
<summary><strong>JarDesignDraftCreateResponse</strong></summary>

[`JarDesignDraftCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftCreateResponse.java)

```java
public record JarDesignDraftCreateResponse(
    Long draftId,
    LocalDateTime expiresAt
) {}
```

</details>

<details>
<summary><strong>JarDesignDraftDetailResponse</strong></summary>

[`JarDesignDraftDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftDetailResponse.java)

```java
public record JarDesignDraftDetailResponse(
    Long draftId,
    JarDraftStatus status,
    JarDraftDesignType selectedDesignType,
    Long selectedGenerationId,
    BigDecimal slotCenterX,
    BigDecimal slotCenterY,
    BigDecimal slotSizeRatio,
    List<JarDesignCutoutPoint> cutoutPoints,
    List<List<JarDesignCutoutPoint>> cutoutRegions,
    LocalDateTime expiresAt,
    Long finalizedJarId,
    List<GenerationItem> generations,
    JarSlotStyle slotStyle,
    JarBodyStyle bodyStyle,
    JarPhotoFrameValue photoFrame,
    JarPhotoFrameValue originalContentFrame,
    JarPhotoFrameValue aiInputPhotoFrame,
    CustomJarBodyValue customBody,
    boolean bodyArtworkAvailable
) {}
```

</details>

<details>
<summary><strong>JarDesignDraftDetailResponse.GenerationItem</strong></summary>

[`JarDesignDraftDetailResponse.GenerationItem`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftDetailResponse.java)

```java
public record GenerationItem(
    Long generationId,
    JarAiStyle style,
    JarAiGenerationStatus status,
    JarAiGenerationErrorCode errorCode,
    LocalDateTime completedAt
) {}
```

</details>

<details>
<summary><strong>JarDesignDraftListResponse</strong></summary>

[`JarDesignDraftListResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftListResponse.java)

```java
public record JarDesignDraftListResponse(
    List<Item> items,
    int page,
    boolean hasNext,
    long totalElements
) {}
```

</details>

<details>
<summary><strong>JarDesignDraftListResponse.Item</strong></summary>

[`JarDesignDraftListResponse.Item`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignDraftListResponse.java)

```java
public record Item(
    Long draftId,
    JarBodyStyle bodyStyle,
    JarDraftDesignType selectedDesignType,
    OffsetDateTime updatedAt,
    OffsetDateTime expiresAt,
    OffsetDateTime createdAt,
    JarDesignDraftDetailResponse design
) {}
```

</details>

<details>
<summary><strong>JarDesignFinalizeResponse</strong></summary>

[`JarDesignFinalizeResponse`](../src/main/java/shop/esjh/memoryjar/dto/ai/response/JarDesignFinalizeResponse.java)

```java
public record JarDesignFinalizeResponse(
    Long jarId,
    JarDraftDesignType designType
) {}
```

</details>

<details>
<summary><strong>JarPhotoFrameValue</strong></summary>

[`JarPhotoFrameValue`](../src/main/java/shop/esjh/memoryjar/dto/ai/JarPhotoFrameValue.java)

```java
public record JarPhotoFrameValue(
    BigDecimal x,
    BigDecimal y,
    BigDecimal width,
    BigDecimal height,
    JarPhotoFit fit
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `x` | `@NotNull @DecimalMin("0") @DecimalMax("1") @Digits(integer = 1, fraction = 6)` |
| `y` | `@NotNull @DecimalMin("0") @DecimalMax("1") @Digits(integer = 1, fraction = 6)` |
| `width` | `@NotNull @DecimalMin("0.000001") @DecimalMax("1") @Digits(integer = 1, fraction = 6)` |
| `height` | `@NotNull @DecimalMin("0.000001") @DecimalMax("1") @Digits(integer = 1, fraction = 6)` |

</details>

## 쪽지와 댓글

<details>
<summary><strong>NoteAttachmentCreateRequest</strong></summary>

[`NoteAttachmentCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteAttachmentCreateRequest.java)

```java
public record NoteAttachmentCreateRequest(
    String s3Key,
    String caption
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `s3Key` | `@NotBlank` |
| `caption` | `@Size(max = 200)` |

</details>

<details>
<summary><strong>NoteAttachmentSortUpdateRequest</strong></summary>

[`NoteAttachmentSortUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteAttachmentSortUpdateRequest.java)

```java
public record NoteAttachmentSortUpdateRequest(
    Long attachmentId,
    Integer sortOrder
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `attachmentId` | `@NotNull` |
| `sortOrder` | `@NotNull @PositiveOrZero` |

</details>

<details>
<summary><strong>NoteCommentCreateRequest</strong></summary>

[`NoteCommentCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCommentCreateRequest.java)

```java
public record NoteCommentCreateRequest(
    String content,
    Long parentCommentId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `content` | `@NotBlank @Size(max = 1000)` |

</details>

<details>
<summary><strong>NoteCommentUpdateRequest</strong></summary>

[`NoteCommentUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCommentUpdateRequest.java)

```java
public record NoteCommentUpdateRequest(
    String content
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `content` | `@NotBlank @Size(max = 1000)` |

</details>

<details>
<summary><strong>NoteCreateRequest</strong></summary>

[`NoteCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteCreateRequest.java)

```java
public record NoteCreateRequest(
    String title,
    String content,
    LocalDate noteDate,
    String location,
    List<@NotNull @Valid NoteAttachmentCreateRequest> attachments,
    List<@NotBlank @Size(max = 30) String> tags,
    String requestId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `title` | `@NotBlank @Size(max = 100)` |
| `content` | `@NotBlank @Size(max = 300)` |
| `location` | `@Size(max = 100)` |
| `attachments` | `@Valid @Size(max = 10)` |
| `tags` | `@Size(max = 10)` |
| `requestId` | `@Pattern(regexp = "[A-Za-z0-9_-]{1,64}")` |

</details>

<details>
<summary><strong>NoteReactionCreateRequest</strong></summary>

[`NoteReactionCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/NoteReactionCreateRequest.java)

```java
public record NoteReactionCreateRequest(
    NoteReactionEmoji emoji
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `emoji` | `@NotNull` |

</details>

<details>
<summary><strong>PlaceSearchRequest</strong></summary>

[`PlaceSearchRequest`](../src/main/java/shop/esjh/memoryjar/dto/note/request/PlaceSearchRequest.java)

```java
public record PlaceSearchRequest(
    String q
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `q` | `@NotBlank @Size(max = 100) @Pattern(regexp = "[^\\p{Cntrl}]*")` |

</details>

<details>
<summary><strong>NoteAttachmentResponse</strong></summary>

[`NoteAttachmentResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteAttachmentResponse.java)

```java
public record NoteAttachmentResponse(
    Long attachmentId,
    Integer sortOrder,
    String s3Key,
    String url,
    String thumbnailUrl,
    String contentType,
    Long size,
    String caption
) {}
```

</details>

<details>
<summary><strong>NoteCommentItem</strong></summary>

[`NoteCommentItem`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentItem.java)

```java
public record NoteCommentItem(
    Long commentId,
    Long userId,
    String authorName,
    Long parentCommentId,
    String content,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt,
    List<NoteCommentItem> replies
) {}
```

</details>

<details>
<summary><strong>NoteCommentListResponse</strong></summary>

[`NoteCommentListResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentListResponse.java)

```java
public record NoteCommentListResponse(
    List<NoteCommentItem> items
) {}
```

</details>

<details>
<summary><strong>NoteCommentPageResponse</strong></summary>

[`NoteCommentPageResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCommentPageResponse.java)

```java
public record NoteCommentPageResponse(
    List<NoteCommentItem> items,
    boolean hasMore,
    Long nextCursor,
    long totalCount,
    boolean flat
) {}
```

</details>

<details>
<summary><strong>NoteCreateResponse</strong></summary>

[`NoteCreateResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteCreateResponse.java)

```java
public record NoteCreateResponse(
    Long noteId,
    Long jarId,
    Long authorId,
    String title,
    String content,
    boolean isEncrypted,
    LocalDate noteDate,
    String location,
    List<String> tags,
    OffsetDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>NoteDetailResponse</strong></summary>

[`NoteDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteDetailResponse.java)

```java
public record NoteDetailResponse(
    Long noteId,
    Long jarId,
    Long authorId,
    String authorName,
    String title,
    String content,
    boolean isEncrypted,
    LocalDate noteDate,
    String location,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt,
    List<String> tags,
    List<NoteAttachmentResponse> attachments,
    NoteReactionEmoji myReaction,
    List<NoteReactionCountItem> reactionCounts,
    long commentCount
) {}
```

</details>

<details>
<summary><strong>NoteListItem</strong></summary>

[`NoteListItem`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteListItem.java)

```java
public record NoteListItem(
    Long noteId,
    String title,
    String previewContent,
    LocalDate noteDate,
    String location,
    Long authorId,
    String authorName,
    boolean isEncrypted,
    OffsetDateTime createdAt,
    List<String> tags,
    List<NoteAttachmentResponse> attachments,
    NoteReactionEmoji myReaction,
    List<NoteReactionCountItem> reactionCounts,
    long commentCount
) {}
```

</details>

<details>
<summary><strong>NoteListResponse</strong></summary>

[`NoteListResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteListResponse.java)

```java
public record NoteListResponse(
    List<NoteListItem> items,
    int page,
    int size,
    long totalElements,
    int totalPages
) {}
```

</details>

<details>
<summary><strong>NoteReactionCountItem</strong></summary>

[`NoteReactionCountItem`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteReactionCountItem.java)

```java
public record NoteReactionCountItem(
    NoteReactionEmoji emoji,
    long count
) {}
```

</details>

<details>
<summary><strong>NoteReactionSummaryResponse</strong></summary>

[`NoteReactionSummaryResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteReactionSummaryResponse.java)

```java
public record NoteReactionSummaryResponse(
    Long noteId,
    NoteReactionEmoji myReaction,
    List<NoteReactionCountItem> counts
) {}
```

</details>

<details>
<summary><strong>NoteRealtimeEventResponse</strong></summary>

[`NoteRealtimeEventResponse`](../src/main/java/shop/esjh/memoryjar/dto/note/response/NoteRealtimeEventResponse.java)

```java
public record NoteRealtimeEventResponse(
    Long jarId,
    Long noteId,
    NoteRealtimeEventType type,
    Long actorUserId,
    String actorName,
    Long commentId,
    Long parentCommentId,
    Long commentCount,
    OffsetDateTime occurredAt
) {}
```

</details>

<details>
<summary><strong>PlaceSearchItem</strong></summary>

[`PlaceSearchItem`](../src/main/java/shop/esjh/memoryjar/dto/note/response/PlaceSearchItem.java)

```java
public record PlaceSearchItem(
    String name,
    String address,
    double latitude,
    double longitude
) {}
```

</details>

## 파일 첨부

<details>
<summary><strong>FileCompleteRequest</strong></summary>

[`FileCompleteRequest`](../src/main/java/shop/esjh/memoryjar/dto/file/request/FileCompleteRequest.java)

```java
public record FileCompleteRequest(
    FilePurpose purpose,
    String s3Key
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `purpose` | `@NotNull` |
| `s3Key` | `@NotBlank` |

</details>

<details>
<summary><strong>FilePresignRequest</strong></summary>

[`FilePresignRequest`](../src/main/java/shop/esjh/memoryjar/dto/file/request/FilePresignRequest.java)

```java
public record FilePresignRequest(
    FilePurpose purpose,
    String fileName,
    String contentType,
    Long size
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `purpose` | `@NotNull` |
| `fileName` | `@NotBlank` |
| `contentType` | `@NotBlank` |
| `size` | `@NotNull @Positive` |

</details>

<details>
<summary><strong>FileCompleteResponse</strong></summary>

[`FileCompleteResponse`](../src/main/java/shop/esjh/memoryjar/dto/file/response/FileCompleteResponse.java)

```java
public record FileCompleteResponse(
    String s3Key,
    FilePurpose purpose,
    String publicUrl,
    String contentType,
    Long size,
    OffsetDateTime completedAt
) {}
```

</details>

<details>
<summary><strong>FilePresignResponse</strong></summary>

[`FilePresignResponse`](../src/main/java/shop/esjh/memoryjar/dto/file/response/FilePresignResponse.java)

```java
public record FilePresignResponse(
    String uploadUrl,
    String s3Key,
    String publicUrl,
    OffsetDateTime expiresAt
) {}
```

</details>

## 채팅

<details>
<summary><strong>ChatMessageSendRequest</strong></summary>

[`ChatMessageSendRequest`](../src/main/java/shop/esjh/memoryjar/dto/chat/request/ChatMessageSendRequest.java)

```java
public record ChatMessageSendRequest(
    String content,
    String requestId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `content` | `@NotBlank @Size(max = 1000)` |
| `requestId` | `@Pattern(regexp = "[A-Za-z0-9_-]{1,64}")` |

</details>

<details>
<summary><strong>ChatReadRequest</strong></summary>

[`ChatReadRequest`](../src/main/java/shop/esjh/memoryjar/dto/chat/request/ChatReadRequest.java)

```java
public record ChatReadRequest(
    Long lastReadMessageId
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `lastReadMessageId` | `@NotNull @Positive` |

</details>

<details>
<summary><strong>ChatMessageListResponse</strong></summary>

[`ChatMessageListResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatMessageListResponse.java)

```java
public record ChatMessageListResponse(
    List<ChatMessageResponse> items,
    boolean hasNext,
    Long nextBeforeMessageId,
    Long lastReadMessageId,
    Long firstUnreadMessageId
) {}
```

</details>

<details>
<summary><strong>ChatMessageResponse</strong></summary>

[`ChatMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatMessageResponse.java)

```java
public record ChatMessageResponse(
    Long messageId,
    Long jarId,
    Long senderId,
    String senderName,
    ChatMessageType type,
    String content,
    boolean mine,
    LocalDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>ChatSocketMessageResponse</strong></summary>

[`ChatSocketMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatSocketMessageResponse.java)

```java
public record ChatSocketMessageResponse(
    Long messageId,
    Long jarId,
    Long senderId,
    String senderName,
    ChatMessageType type,
    String content,
    LocalDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>ChatUnreadResponse</strong></summary>

[`ChatUnreadResponse`](../src/main/java/shop/esjh/memoryjar/dto/chat/response/ChatUnreadResponse.java)

```java
public record ChatUnreadResponse(
    Long jarId,
    long unreadCount
) {}
```

</details>

## 오늘의 추억

<details>
<summary><strong>DailyDrawHistoryItem</strong></summary>

[`DailyDrawHistoryItem`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawHistoryItem.java)

```java
public record DailyDrawHistoryItem(
    Long drawId,
    Long jarId,
    LocalDate drawDate,
    Long noteId,
    String title,
    Long authorId,
    String authorName,
    LocalDate noteDate,
    String location,
    String coverUrl
) {}
```

</details>

<details>
<summary><strong>DailyDrawHistoryResponse</strong></summary>

[`DailyDrawHistoryResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawHistoryResponse.java)

```java
public record DailyDrawHistoryResponse(
    List<DailyDrawHistoryItem> items,
    int page,
    int size,
    long totalElements,
    int totalPages
) {}
```

</details>

<details>
<summary><strong>DailyDrawNoteResponse</strong></summary>

[`DailyDrawNoteResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawNoteResponse.java)

```java
public record DailyDrawNoteResponse(
    Long noteId,
    Long jarId,
    Long authorId,
    String authorName,
    String title,
    String content,
    boolean isEncrypted,
    LocalDate noteDate,
    String location,
    List<String> tags,
    List<NoteAttachmentResponse> attachments,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt
) {}
```

</details>

<details>
<summary><strong>DailyDrawResponse</strong></summary>

[`DailyDrawResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawResponse.java)

```java
public record DailyDrawResponse(
    Long drawId,
    Long jarId,
    LocalDate drawDate,
    boolean newlyDrawn,
    DailyDrawNoteResponse note
) {}
```

</details>

<details>
<summary><strong>DailyDrawSocketEventResponse</strong></summary>

[`DailyDrawSocketEventResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawSocketEventResponse.java)

```java
public record DailyDrawSocketEventResponse(
    Long jarId,
    String eventType,
    Long drawId,
    LocalDate drawDate,
    Long noteId,
    String message
) {}
```

</details>

<details>
<summary><strong>DailyDrawTodayResponse</strong></summary>

[`DailyDrawTodayResponse`](../src/main/java/shop/esjh/memoryjar/dto/dailydraw/response/DailyDrawTodayResponse.java)

```java
public record DailyDrawTodayResponse(
    boolean hasTodayDraw,
    DailyDrawResponse dailyDraw,
    boolean hasRemainingNotes,
    long remainingCount,
    long totalDrawableCount,
    long drawnCount,
    String message
) {}
```

</details>

## 알림

<details>
<summary><strong>NotificationItemResponse</strong></summary>

[`NotificationItemResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationItemResponse.java)

```java
public record NotificationItemResponse(
    Long notificationId,
    NotificationType type,
    String message,
    boolean isRead,
    LocalDateTime readAt,
    LocalDateTime createdAt,
    Long jarId,
    Long noteId,
    Long commentId,
    Long actorUserId,
    String actorName,
    String emoji,
    Long inquiryId
) {}
```

</details>

<details>
<summary><strong>NotificationListResponse</strong></summary>

[`NotificationListResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationListResponse.java)

```java
public record NotificationListResponse(
    List<NotificationItemResponse> items,
    int page,
    int size,
    long totalElements,
    int totalPages
) {}
```

</details>

<details>
<summary><strong>NotificationReadAllResponse</strong></summary>

[`NotificationReadAllResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationReadAllResponse.java)

```java
public record NotificationReadAllResponse(
    int updatedCount,
    LocalDateTime readAt
) {}
```

</details>

<details>
<summary><strong>NotificationReadResponse</strong></summary>

[`NotificationReadResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationReadResponse.java)

```java
public record NotificationReadResponse(
    Long notificationId,
    boolean isRead,
    LocalDateTime readAt
) {}
```

</details>

<details>
<summary><strong>NotificationUnreadCountResponse</strong></summary>

[`NotificationUnreadCountResponse`](../src/main/java/shop/esjh/memoryjar/dto/notification/response/NotificationUnreadCountResponse.java)

```java
public record NotificationUnreadCountResponse(
    long unreadCount,
    long supportUnreadCount,
    long operatorSupportUnreadCount
) {}
```

</details>

## 첫 이용 안내

<details>
<summary><strong>OnboardingProgressUpdateRequest</strong></summary>

[`OnboardingProgressUpdateRequest`](../src/main/java/shop/esjh/memoryjar/dto/onboarding/request/OnboardingProgressUpdateRequest.java)

```java
public record OnboardingProgressUpdateRequest(
    String status
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `status` | `@NotBlank` |

</details>

<details>
<summary><strong>OnboardingProgressItemResponse</strong></summary>

[`OnboardingProgressItemResponse`](../src/main/java/shop/esjh/memoryjar/dto/onboarding/response/OnboardingProgressItemResponse.java)

```java
public record OnboardingProgressItemResponse(
    OnboardingTutorialKey tutorialKey,
    boolean handled,
    OnboardingStatus status,
    LocalDateTime finishedAt
) {}
```

</details>

<details>
<summary><strong>OnboardingProgressResponse</strong></summary>

[`OnboardingProgressResponse`](../src/main/java/shop/esjh/memoryjar/dto/onboarding/response/OnboardingProgressResponse.java)

```java
public record OnboardingProgressResponse(
    int version,
    List<OnboardingProgressItemResponse> items
) {}
```

</details>

## 문의와 답변

<details>
<summary><strong>SupportCreateRequest</strong></summary>

[`SupportCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportCreateRequest.java)

```java
public record SupportCreateRequest(
    Long draftId,
    Long generationId,
    String description,
    Boolean shareOriginal
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `draftId` | `@NotNull @Positive` |
| `generationId` | `@NotNull @Positive` |
| `description` | `@NotBlank @Size(max = 1000)` |
| `shareOriginal` | `@NotNull @AssertTrue` |

</details>

<details>
<summary><strong>SupportGeneralCreateRequest</strong></summary>

[`SupportGeneralCreateRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportGeneralCreateRequest.java)

```java
public record SupportGeneralCreateRequest(
    SupportCategory category,
    String title,
    String description,
    String requestId,
    Long jarId,
    Long draftId,
    String contextPath,
    String errorCode,
    OffsetDateTime occurredAt
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `category` | `@NotNull` |
| `title` | `@NotBlank @Size(max = 100)` |
| `description` | `@NotBlank @Size(max = 1000)` |
| `requestId` | `@NotBlank @Pattern(regexp = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")` |
| `jarId` | `@Positive` |
| `draftId` | `@Positive` |
| `contextPath` | `@Size(max = 120)` |
| `errorCode` | `@Pattern(regexp = "[A-Za-z0-9_:.\\-]{0,80}")` |

</details>

<details>
<summary><strong>SupportMessageRequest</strong></summary>

[`SupportMessageRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageRequest.java)

```java
public record SupportMessageRequest(
    String content,
    String requestId,
    boolean waitingForUser
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `content` | `@NotBlank @Size(max = 3000)` |
| `requestId` | `@NotBlank @Pattern(regexp = "[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")` |

</details>

<details>
<summary><strong>SupportReplyRequest</strong></summary>

[`SupportReplyRequest`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportReplyRequest.java)

```java
public record SupportReplyRequest(
    String reply
) {}
```

| 필드 | 선언된 조건 |
| --- | --- |
| `reply` | `@NotBlank @Size(max = 3000)` |

</details>

<details>
<summary><strong>SupportAttachmentResponse</strong></summary>

[`SupportAttachmentResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportAttachmentResponse.java)

```java
public record SupportAttachmentResponse(
    Long attachmentId,
    String status,
    Long bytes,
    LocalDateTime expiresAt
) {}
```

</details>

<details>
<summary><strong>SupportDetailResponse</strong></summary>

[`SupportDetailResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportDetailResponse.java)

```java
public record SupportDetailResponse(
    SupportInquiryResponse inquiry,
    SupportMessageResponse.MessagePage messages,
    List<SupportAttachmentResponse> attachments,
    Long readThroughId
) {}
```

</details>

<details>
<summary><strong>SupportInquiryResponse</strong></summary>

[`SupportInquiryResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java)

```java
public record SupportInquiryResponse(
    Long inquiryId,
    Long generationId,
    Long draftId,
    String style,
    String errorCode,
    LocalDateTime failedAt,
    String description,
    String reply,
    SupportInquiryStatus status,
    LocalDateTime createdAt,
    LocalDateTime repliedAt,
    LocalDateTime imageExpiresAt,
    LocalDateTime contentExpiresAt,
    boolean imageAvailable,
    boolean contentExpired,
    String model,
    String promptVersion,
    SupportCategory category,
    String title,
    Long contextJarId,
    String contextPath,
    String clientErrorCode,
    OffsetDateTime occurredAt,
    LocalDateTime resolvedAt,
    boolean guest
) {}
```

</details>

<details>
<summary><strong>SupportInquiryResponse.InboxCounts</strong></summary>

[`SupportInquiryResponse.InboxCounts`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java)

```java
public record InboxCounts(
    long all,
    long unread,
    long pending,
    long completed
) {}
```

</details>

<details>
<summary><strong>SupportInquiryResponse.InquiryPage</strong></summary>

[`SupportInquiryResponse.InquiryPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java)

```java
public record InquiryPage(
    List<SupportInquiryResponse> items,
    Long nextBefore
) {}
```

</details>

<details>
<summary><strong>SupportInquiryResponse.NumberedPage</strong></summary>

[`SupportInquiryResponse.NumberedPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java)

```java
public record NumberedPage(
    List<SupportInquiryResponse> items,
    int totalPages
) {}
```

</details>

<details>
<summary><strong>SupportInquiryResponse.OperatorPage</strong></summary>

[`SupportInquiryResponse.OperatorPage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportInquiryResponse.java)

```java
public record OperatorPage(
    List<SupportInquiryResponse> items,
    Long nextBefore,
    Map<Long, String> badges,
    InboxCounts counts
) {}
```

</details>

<details>
<summary><strong>SupportMessageResponse</strong></summary>

[`SupportMessageResponse`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java)

```java
public record SupportMessageResponse(
    Long messageId,
    String role,
    String content,
    LocalDateTime createdAt
) {}
```

</details>

<details>
<summary><strong>SupportMessageResponse.MessagePage</strong></summary>

[`SupportMessageResponse.MessagePage`](../src/main/java/shop/esjh/memoryjar/dto/support/SupportMessageResponse.java)

```java
public record MessagePage(
    List<SupportMessageResponse> items,
    Long nextBefore
) {}
```

</details>


## 컨트롤러와 서비스에 선언된 타입

다음 다섯 타입은 DTO 패키지 밖에서 선언하지만 요청이나 응답에 사용합니다.

<details>
<summary><strong>SocialAccountLinkController.Start</strong></summary>

[`SocialAccountLinkController.Start`](../src/main/java/shop/esjh/memoryjar/controller/SocialAccountLinkController.java)

```java
public record Start(
    String path
) {}
```

</details>

<details>
<summary><strong>OperatorPasskeyController.Options</strong></summary>

[`OperatorPasskeyController.Options`](../src/main/java/shop/esjh/memoryjar/controller/OperatorPasskeyController.java)

```java
public record Options(
    String setupCode
) {}
```

</details>

<details>
<summary><strong>OperatorPasskeyController.Finish</strong></summary>

[`OperatorPasskeyController.Finish`](../src/main/java/shop/esjh/memoryjar/controller/OperatorPasskeyController.java)

```java
public record Finish(
    String credential
) {}
```

</details>

<details>
<summary><strong>SupportFaqService.Faq</strong></summary>

[`SupportFaqService.Faq`](../src/main/java/shop/esjh/memoryjar/service/support/SupportFaqService.java)

```java
public record Faq(
    String id,
    String category,
    String question,
    String answer
) {}
```

</details>

<details>
<summary><strong>SupportGuestService.GuestStatus</strong></summary>

[`SupportGuestService.GuestStatus`](../src/main/java/shop/esjh/memoryjar/service/support/SupportGuestService.java)

```java
public record GuestStatus(
    boolean active,
    LocalDateTime expiresAt
) {}
```

</details>

## 관련 자료

[이용 흐름](PROJECT_OVERVIEW.md)　[API](API.md)　[DTO](DTO.md)　[ERD](ERD.md)　[설계와 검증](architecture/decisions.md)

<details>
<summary><strong>변경 이력과 이전 문서</strong></summary>

기존 예시에서 붙어 있던 선언을 실제 필드와 타입으로 다시 구성했습니다. 디자인 초안과 문의 목록에 쓰이는 중첩 응답도 포함했습니다.

[이전 문서와 당시 변경 기록](https://github.com/dlawhd/memory_jar/blob/2e771e40ccdb00df5bb9c9a8b8ee53dba3092df5/docs/DTO.md)에는 과거 형식과 당시 제약이 포함됩니다. 현재 연동에는 위의 소스와 검증 기준을 사용합니다.

</details>
