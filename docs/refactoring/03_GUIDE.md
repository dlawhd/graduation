# 기능별 코드 안내

[![프로젝트 홈](../images/ui/home.svg)](../../README.md) [![기술 문서](../images/ui/docs.svg)](../README.md)

경로는 프론트엔드의 경우 `frontend/src`, 백엔드의 경우 `src/main/java/shop/esjh/memoryjar`에서 시작한다.

## 프론트엔드에서 찾아갈 위치

| 증상 | 첫 파일 | 다음 확인 |
| --- | --- | --- |
| 초안 복원 시 진행 번호가 틀림 | features/jarDesign/designWorkflow.mjs | features/jarDesign/components/DesignProgress.jsx에서 targets가 전달되는지 확인 |
| 사진 변경 때 화면이 위로 이동 | features/jarDesign/designPageView.mjs | pages/JarDesignNewPage.jsx의 stepKey 의존성 확인 |
| 초대 안내와 링크 복사 버튼 위치가 다름 | features/jarDetail/components/JarInviteModal.jsx | pages/JarDetailPage.jsx의 안내 대상 ref, features/jarDetail/hooks/useJarInvites |
| 수정 중 오류 또는 닫기 문제 | features/jarDetail/components/JarSettingsModal.jsx | 페이지의 handleUpdateJar와 editErrors |
| 저금통 삭제 | features/jarDetail/components/JarDeletionDialog.jsx | 페이지의 confirmDeletion, 서버의 JarDeletionPreviewService 및 JarService.deleteJar |
| 댓글이나 답글 작성 오류 | features/jarDetail/hooks/useJarComments.js | 페이지의 loadJarZoomComments와 요청 순서 검사 |
| 실시간 이모지, 댓글 수가 서로 다름 | features/jarDetail/hooks/useJarNoteUpdates.js | features/note/noteUpdates.mjs 및 실시간 이벤트 전달 경로 |
| 쪽지 첨부, 미리보기 오류 | features/note/components/PaperComposeModal.jsx | pages/NoteSection.jsx의 작성, 업로드 상태 |
| 저장한 쪽지의 태그나 날짜가 다름 | features/note/components/NoteDetailModal.jsx | features/note/notePresentation.mjs |
| 가입과 재설정의 비밀번호 표시 차이 | components/auth/passwordRules.mjs | pages/SignupPage.jsx 및 pages/FindPasswordPage.jsx |

## 서버 요청을 따라가는 순서

- 초대코드 생성은 `service/jar/JarService.createInvite`에서 멤버를 잠그고 권한을 확인한다. `JarInviteOperations.create`가 기본값과 코드를 정하고 저장 후 변경 알림과 응답을 처리한다. 충돌 재시도 횟수는 10이고 코드 길이는 12다. 기존 중복 조회만으로 동시 요청 간 유일성을 보장한다고 단정할 수 없다.
- 댓글의 등록, 수정, 조회 권한은 `service/note/NoteCommentService`에서 확인한다. `NoteCommentView`가 계층 순서와 한국 시간 표시를 책임진다. 기존 전체 조회와 페이지 조회의 제한이 다르다.
- 채팅은 `service/chat/ChatService`에서 읽음 위치와 조회 범위를 정한다. `ChatMessageView.from`은 발신자와 현재 계정을 비교한다. 시스템 메시지의 발신자는 비어 있을 수 있다.
- 인증 요청은 `controller/AuthController`가 받고 `service/LocalAuthService`에서 입력을 검사하고 계정을 처리한다. `service/LocalAuthInput`은 DB에 접근하지 않는다. `controller/AccessTokenClaims`는 토큰에 넣을 필드만 정한다. 쿠키 발급과 갱신 순서는 컨트롤러에 남아 있다.
- AI 생성은 `service/ai/JarAiGenerationAsyncWorker`와 `JarAiGenerationPersistenceService`로 분리돼 있다. 파일 업로드는 `service/file/S3PresignService`부터 확인한다. 이 경로의 외부 호출, 저장 정책 및 테스트용 대역은 유지했다.

## 재검증 순서

1. 루트에서 `./gradlew.bat --offline test --rerun-tasks`를 실행한다. Gradle 캐시와 컨테이너 실행 환경이 필요하다. 결과는 `build/test-results/test`의 XML에서 실패와 건너뜀을 구분한다.
2. frontend에서 `node --test tests/api-contract.test.mjs`, `npm run test:unit`, `npm run build`를 차례로 실행한다.
3. 같은 위치에서 `npm run test:browser -- --built`로 빌드 결과의 복구 동작을 확인하고 `npm run test:browser`로 전체 시나리오를 실행한다.
4. 특정 커밋에서 문제가 발생하면 `git log --oneline d82541e..HEAD`로 변경 단위를 확인한다. 후속 의존성을 검토하고 원인이 된 커밋에 대해서만 되돌림 커밋을 만든다.
