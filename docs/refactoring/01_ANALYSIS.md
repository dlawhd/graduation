# 변경 영향과 검증 경로

[![프로젝트 홈](../images/ui/home.svg)](../../README.md) [![기술 문서](../images/ui/docs.svg)](../README.md)

## 먼저 확인할 동작

| 시작 파일 | 상태 또는 경계 | 실패를 찾는 방법 |
| --- | --- | --- |
| designWorkflow.mjs | 모양 전용은 1, 4, 5, 이미지 전용은 2, 3, 4, 5를 저장 | 각 단계에서 뒤로 이동하고 초안을 다시 연다 |
| JarDetailPage.jsx | 초대 모달이 열리는 시점과 안내 대상 ref, 요청 중복 방지 | 초대를 만들고 링크 복사 버튼으로 안내가 이동하는지 확인한다 |
| NoteSection.jsx | 작성 중인 파일과 미리보기, 목록과 상세의 같은 쪽지 | 작성과 수정 취소, 전체 및 내 쪽지 전환 후 반응 수를 확인한다 |
| SignupPage.jsx | 인증 요청이 진행되는 동안의 입력 변경과 타이머 | 뒤늦은 응답과 중복 제출을 검사한다 |
| AuthController.java | 응답 헤더와 쿠키, 현재 인증 상태 정리 | 기존 API 계약과 인증 통합 테스트를 돌린다 |
| JarService.java | 멤버 잠금 순서와 개봉 기록, 초대코드 충돌 재시도 | 권한 및 동시 요청 테스트를 돌린다 |
| LocalAuthService.java | 입력 정규화, 비밀번호 검증, 예외 문구 | 유효하지 않은 입력과 로그인 및 가입 회귀 테스트를 실행한다 |

## 기준점에서 500줄을 넘긴 운영 소스

줄 수가 큰 파일도 한 가지 역할을 맡고 있거나 여러 동작이 같은 상태와 생명주기를 공유하면 유지할 수 있다. 특히 개봉 여부를 읽는 JarService.isOpen은 개봉 기록까지 바꿀 수 있어 단순 날짜 비교로 대체하면 안 된다.

| 경로 | 줄 수 |
| --- | ---: |
| frontend/src/pages/JarDetailPage.jsx | 3438 |
| frontend/src/pages/SignupPage.jsx | 2641 |
| frontend/src/pages/NoteSection.jsx | 2216 |
| src/main/java/shop/esjh/memoryjar/service/LocalAuthService.java | 1522 |
| frontend/src/pages/FindLoginIdPage.jsx | 1500 |
| frontend/src/App.jsx | 1401 |
| frontend/src/pages/JarsNewPage.jsx | 1274 |
| frontend/src/pages/FindPasswordPage.jsx | 1224 |
| frontend/src/pages/JarsPage.jsx | 1211 |
| frontend/src/pages/JarChatPanel.jsx | 1174 |
| src/main/java/shop/esjh/memoryjar/service/EmailVerificationService.java | 1041 |
| src/main/java/shop/esjh/memoryjar/service/jar/JarService.java | 1023 |
| frontend/src/features/jarDetail/hooks/useJarRealtimeEvents.js | 995 |
| frontend/src/features/jarDetail/theme/jarDetailTheme.jsx | 906 |
| src/main/java/shop/esjh/memoryjar/controller/AuthController.java | 887 |
| frontend/src/features/note/components/NoteAttachmentPicker.jsx | 840 |
| src/main/java/shop/esjh/memoryjar/auth/OAuth2SuccessHandler.java | 807 |
| frontend/src/api/authApi.js | 779 |
| frontend/src/pages/InvitePage.jsx | 766 |
| src/main/java/shop/esjh/memoryjar/service/note/NoteCommentService.java | 740 |
| frontend/src/components/landing/LoginJarCard.jsx | 734 |
| frontend/src/features/jarDetail/components/JarZoomNoteDetailModal.jsx | 734 |
| frontend/src/features/jarDetail/components/JarZoomModal.jsx | 598 |
| src/main/java/shop/esjh/memoryjar/service/chat/ChatService.java | 591 |
| src/main/java/shop/esjh/memoryjar/service/note/NoteAttachmentService.java | 590 |
| frontend/src/features/onboarding/OnboardingProvider.jsx | 582 |
| frontend/src/features/jarDesign/components/AiCandidateGallery.jsx | 557 |
| src/main/java/shop/esjh/memoryjar/entity/EmailVerification.java | 523 |
