# Memory Jar 프론트엔드 개선 기록

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

<details>
<summary><strong>목차 보기</strong></summary>

- [변경 범위](#변경-범위)
- [제작 상태와 데이터 보호](#제작-상태와-데이터-보호)
- [검증 기록과 한계](#검증-기록과-한계)
- [변경 코드와 테스트 경로](#변경-코드와-테스트-경로)

</details>

2026-12-26 / 비교 기준 `c2f8e22`, [재현 및 회귀 테스트 절차](FRONTEND_QA_2026-12-26.md)

## 변경 범위

| 항목 | 기존 불편과 변경 내용 | 구현 위치 |
| --- | --- | --- |
| 1. 테스트 | 예전 버튼 이름과 여러 단계가 동시에 보인다는 가정을 제거했다. 헤더 최근 목록과 모바일 목록이 모두 3건이라 테스트 응답이 뒤섞이던 문제를 요청 조건으로 구분했다. | tests/*.browser.cjs, account-safety.jsx |
| 2. 제작 단계 | 길게 쌓이던 편집 화면을 현재 작업 하나만 보이도록 분리했다. 새 작업 첫 진입에서 준비 중에 머무는 경로도 수정했다. | JarDesignNewPage, AiCandidateGallery, designWorkflow |
| 3. 모바일 그림판 | 도구를 가로로 넘기고 굵기와 불투명도 설정을 펼칠 수 있다. 진행 표시를 줄여 그림판이 더 일찍 보인다. 미리보기 갱신과 다음 단계 이동을 구별했다. | JarDesignCanvas, jarCreation.css |
| 4. 배경과 투입구 | 자유 이미지의 배경을 먼저 확정해 최종 윤곽을 기준으로 투입구를 놓는다. 단색 배경 자동 제거 안내와 직접 선택을 제공한다. | CutoutEditor, CutoutCanvas, SlotEditor |
| 5. 로그인 | 작은 화면에서 로그인 저금통을 먼저 배치했다. 데스크톱 순서와 로그인 로직은 유지했다. | Home |
| 6. 디자인 | 기본 버튼에 둥근 모서리와 공통 색상, 글자, 포커스 기준을 적용했다. 그림 도구 등 개별 모양이 필요한 요소의 스타일은 유지했다. | interface.css, index.css, interactionFeedback.css, aiStudio.css |
| 7. 확인과 안내 | 여러 화면의 브라우저 기본 팝업을 공통 확인창과 5초 상태 안내로 교체했다. 취소가 먼저 나오며 같은 확인창을 중복으로 열지 않는다. | userFeedback.js, jarDetail/hooks, NoteSection |
| 8. 도움말 | 과거 네 가지 시작 경로를 세 가지로 정리하고 준비된 모양에서 클래식으로 진입하는 방법을 반영했다. | OnboardingHelpDialog |
| 9. 용어 | 단계별로 다르게 부르던 표현을 투입구, 만든 그림, 완성 등 사용자 행동 중심으로 맞췄다. | AiStudio, JarDesignFinalizePanel, JarDesignNewPage |
| 10. 가입 | 비밀번호 규칙을 입력 중 확인할 수 있도록 분리하고 안내 대비를 높였다. | SignupPage, PasswordChecklist |
| 11. 목록 | 저장된 선호가 없으면 640px 미만에서 3개, 그 외 9개로 시작한다. 기존 1, 3, 9개 설정과 카드형만 유지한다. | JarsPage |
| 12. 접근성 | 겹친 모달의 스크롤 잠금과 Esc 처리, 사진을 닫은 뒤 포커스 복귀를 정리했다. 영역 선택에 키보드 조작을 추가했다. | useModalFocus, JarZoomNoteDetailModal, MemoryDrawModal, CutoutCanvas |
| 13. 문의함 | 첫 문의 전에는 작성 안내를 보여주고 검색 결과가 없을 때는 필터를 유지한다. | SupportInquiriesPage |
| 14. 움직임 | 공통 전환 시간 160ms, 320ms와 동작 줄이기 대응을 적용했다. 모바일 수국 배경에서 발로 차기 이동 거리가 짧아 최소 가로 이동 계수를 2.55에서 2.65로 조정했다. | interface.css, MemoryDrawModal, jarKickMotion |
| 15. 중복 정리 | 화면 결정 규칙을 순수 함수로 분리했다. 비밀번호 안내, 사용자 확인, 테스트의 제작 화면 진입을 재사용하고 DOM 순서에 의존하던 이동을 콜백으로 바꿨다. | designWorkflow.mjs, PasswordChecklist, userFeedback.js, creation-shelf.browser.cjs |
| 16. 초기 로딩 | 가입, 계정 찾기, 운영자 패스키, 초대 화면을 필요할 때 불러온다. 같은 선택을 다시 저장하는 요청과 미리보기 URL 계산 중복도 줄였다. | App.jsx, AiCandidateGallery |

## 제작 상태와 데이터 보호

- 자유 이미지는 원본 또는 AI 결과 선택 → 배경 처리 → 투입구와 배경 → 이름 순으로 진행한다. 5단계 진행 표시를 유지한다.
- 사진 창이 있는 저금통은 사진 배치 후 AI 단계로 이동하고 이미 정해진 본체가 있어 오려내기를 건너뛴다. 모양만 쓰는 경로는 AI를 강제하지 않는다. 클래식은 기존 설정 양식을 쓴다.
- 저장된 투입구가 있어야 이름 단계 복귀를 허용한다. 이전 단계 수정 시 저장 전 변경을 버리는지 확인한다. 같은 결과를 다시 사용하는 경우 불필요한 저장 요청을 피한다.
- 확인 메시지는 textContent로 표시하고 뒤로 가거나 주소가 바뀌면 이전 작업을 승인하지 않는다. 서버의 인증과 권한 검사, API, DTO, DB 스키마, 패키지 의존성은 유지했다.
- 별도 변경으로 직접 그린 저금통 전체 변환에서 캐릭터를 만들라는 지시를 없앴다. 추상적인 선과 빈 공간을 유지하고 원본에 없는 얼굴이나 인물을 추가하지 않도록 명시했다. 모델 출력은 실제 생성 결과로도 검토해야 한다.

## 검증 기록과 한계

- 프론트엔드 단위 테스트 378개 통과. Chrome 브라우저 스크립트 21종은 여러 실행과 개별 재검증을 합쳐 각각 통과했다. 병행 실행 중 시간 초과가 발생한 사진 질감과 문의 시나리오는 재실행했다.
- 실행 취소 후 반투명 경계 RGB 일부가 1씩 달라지는 브라우저 특성을 확인했다. 알파와 화면 표시용 알파 곱 색상을 비교해 실제 색상 손실을 검사한다.
- Vite 빌드 성공. 메인 JS는 약 827 kB에서 463.70 kB로 감소했다. 별도 3D 청크 621.92 kB는 500 kB 경고 기준을 넘는다. 실제 네트워크 응답시간 측정값은 아니다.
- 직전 백엔드 AI 관련 테스트 결과 95건 통과 기록을 확인했다. 브라우저 테스트는 모의 응답을 사용했다. 실기기, 실제 로그인과 외부 서비스, 배포 후 동작은 별도 확인 대상이다.

## 변경 코드와 테스트 경로
- `frontend/src/App.jsx`
- `frontend/src/components/PasswordChecklist.jsx`
- `frontend/src/components/userFeedback.js`
- `frontend/src/features/jarDesign/aiStudio.css`
- `frontend/src/features/jarDesign/components/AiCandidateGallery.jsx`
- `frontend/src/features/jarDesign/components/AiStudio.jsx`
- `frontend/src/features/jarDesign/components/CutoutCanvas.jsx`
- `frontend/src/features/jarDesign/components/CutoutEditor.jsx`
- `frontend/src/features/jarDesign/components/DrawingScope.jsx`
- `frontend/src/features/jarDesign/components/JarDesignCanvas.jsx`
- `frontend/src/features/jarDesign/components/JarDesignFinalizePanel.jsx`
- `frontend/src/features/jarDesign/components/SlotEditor.jsx`
- `frontend/src/features/jarDesign/designWorkflow.mjs`
- `frontend/src/features/jarDesign/designWorkflow.test.mjs`
- `frontend/src/features/jarDesign/jarCreation.css`
- `frontend/src/features/jarDetail/components/JarZoomNoteDetailModal.jsx`
- `frontend/src/features/jarDetail/components/MemoryDrawModal.jsx`
- `frontend/src/features/jarDetail/hooks/useJarDailyDraw.js`
- `frontend/src/features/jarDetail/hooks/useJarInvites.js`
- `frontend/src/features/jarDetail/hooks/useJarMembers.js`
- `frontend/src/features/jarDetail/hooks/useJarRealtimeEvents.js`
- `frontend/src/features/jarDetail/hooks/useModalFocus.js`
- `frontend/src/features/jarDetail/scenery/jarKickMotion.mjs`
- `frontend/src/features/onboarding/components/OnboardingHelpDialog.jsx`
- `frontend/src/index.css`
- `frontend/src/interactionFeedback.css`
- `frontend/src/interface.css`
- `frontend/src/pages/Home.jsx`
- `frontend/src/pages/JarDesignNewPage.jsx`
- `frontend/src/pages/JarDetailPage.jsx`
- `frontend/src/pages/JarsPage.jsx`
- `frontend/src/pages/NoteSection.jsx`
- `frontend/src/pages/SignupPage.jsx`
- `frontend/src/pages/SupportInquiriesPage.jsx`
- `frontend/tests/account-safety.jsx`
- `frontend/tests/audit-regressions.browser.cjs`
- `frontend/tests/audit-regressions.jsx`
- `frontend/tests/creation-shelf.browser.cjs`
- `frontend/tests/design-studio.browser.cjs`
- `frontend/tests/jar-opening-page.browser.cjs`
- `frontend/tests/onboarding-flow.browser.cjs`
- `frontend/tests/reliability.browser.cjs`
- `frontend/tests/request-races.browser.cjs`
- `frontend/tests/round4-races.browser.cjs`
- `frontend/tests/support-expansion.browser.cjs`
- `frontend/tests/support-letter.browser.cjs`
- `frontend/tests/ui-readability.browser.cjs`
- `frontend/tests/user-state.browser.cjs`
- `src/main/java/shop/esjh/memoryjar/service/ai/WholeDrawing.java`
- `src/test/java/shop/esjh/memoryjar/service/ai/AiPromptCatalogTest.java`
