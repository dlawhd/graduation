# 실시간 상태 갱신과 오픈 전 본인 쪽지 확인

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

<details>
<summary><strong>목차 보기</strong></summary>

- [1. 바뀌는 사용자 경험](#1-바뀌는-사용자-경험)
- [2. 쪽지 공개 규칙](#2-쪽지-공개-규칙)
- [3. 실시간 신호와 보안](#3-실시간-신호와-보안)
- [4. 검증 기록](#4-검증-기록)
- [5. 배포 시 확인할 점](#5-배포-시-확인할-점)
- [6. 변경 파일 목록](#6-변경-파일-목록)
- [7. 배포 버전 불일치 오류와 후속 수정](#7-배포-버전-불일치-오류와-후속-수정)
- [8. 본인 쪽지 사진의 원본 확대 보기 보완](#8-본인-쪽지-사진의-원본-확대-보기-보완)
- [9. 확대 사진의 이전, 다음 이동과 사진 순서 표시 (2026-11-06)](#9-확대-사진의-이전-다음-이동과-사진-순서-표시-2026-11-06)

</details>

작성일: 2026-11-05. 작업 대상: `C:\Users\whdgu\Desktop\graduation`. 운영 배포 결과가 아닌 로컬 구현, 검증 기록이다.

## 1. 바뀌는 사용자 경험

| 화면 | 기존 동작 | 변경한 동작 |
| --- | --- | --- |
| 로그인 문의, 운영 문의함 | 다른 화면의 답변, 해결, 재문의를 수동 새로고침으로 확인 | 목록, 상세, 대화, 완료된 첨부를 자동 재조회. 작성 중인 글과 선택 파일은 보존 |
| 비로그인 문의 | 같은 브라우저의 임시 접수 권한으로 REST 조회 | 기존 수동 확인 유지. 개인 상태 채널을 구독하지 않음 |
| 저금통 상세 | 설정을 바꾼 화면만 재조회 | 다른 멤버의 설정 변경도 반영. 작성 중인 설정 폼은 보존 |
| 강퇴, 탈퇴, 저금통 삭제 | 이미 사라진 참여 권한 때문에 종료 이벤트까지 막힐 수 있음 | 본인 채널로 종료 신호를 받고 목록으로 이동. 없어진 권한을 복원하지 않음 |
| 내 저금통 목록 | 다른 화면의 참여, 역할, 열림, 설정, 삭제 반영이 늦음 | 현재 페이지를 자동 재조회. 마지막 페이지가 비면 남은 마지막 페이지로 이동 |
| 초대 관리 | 다른 관리자가 생성, 폐기한 코드는 수동 확인 | 현재 OWNER, ADMIN에게만 재조회 신호. 초대코드는 신호에 넣지 않음 |
| 연결 복구, 탭 복귀 | 구독만 복구되면 놓친 변경이 남을 수 있음 | 필요한 상세, 멤버, 초대, 열린 쪽지 목록/댓글/리액션, 추억 뽑기를 서버 기준으로 다시 맞춤 |
| 오픈 전 쪽지 | 기존 API가 잠금 수준별 마스킹 행과 전체 개수를 반환 | 본인 기록만 목록, 검색, 상세로 확인. 다른 멤버의 작성 여부, 번호, 장수를 공개하지 않음 |

새 쪽지 작성 완료 이벤트와 도착 알림은 추가하지 않았다. 잠긴 저금통의 공용 목록은 화면에서 자동 조회하지 않는다. ‘내가 넣은 쪽지’ 버튼을 열 때만 본인 목록을 읽는다. 저장 후 다음에 다시 열면 본인의 최신 기록을 확인할 수 있다.

## 2. 쪽지 공개 규칙

오픈 전에는 활성 멤버인 작성자가 자신의 제목, 본문, 날짜, 장소, 태그, 사진/영상을 읽기 전용으로 확인할 수 있다. 다른 사람의 상세 번호는 없는 번호와 같은 404로 응답한다. 탈퇴, 강퇴 후에는 본인 쪽지도 해당 저금통 API로 읽을 수 없다.

- `GET /api/v1/jars/{jarId}/notes/mine`: 본인 전용. 기본 10개씩, 최대 100개, `page`, `size`, 선택 `q`, `tag` 지원.
- 기존 `GET .../notes`: 오픈 전에는 본인 목록만 반환한다. 검색과 전체 개수에도 같은 작성자 조건을 적용한다.
- 기존 `GET .../notes/{noteId}`: 오픈 전 본인 상세, 오픈 후 기존 멤버 상세 조회.
- DTO 구조는 유지한다. 오픈 전 본인 응답의 댓글 개수는 0, 리액션 목록은 빈 배열, 내 리액션은 null이다. 댓글, 리액션 API는 기존 오픈 전 제한을 유지한다.

`HIDDEN`, `META_ONLY`, `TITLE_ONLY` 값은 기존 저장 데이터와 요청 호환을 위해 유지한다. 현재 규칙에서는 셋 모두 타인 비공개다. 만들기의 ‘제목만 공개’ 등 실제 정책과 맞지 않는 선택은 고정 안내로 바꿨다. 기존 클라이언트가 오픈 전 마스킹 행, 전체 장수에 의존했다면 새 정책에 맞춰야 한다. 새 프론트와 백엔드를 함께 배포해야 한다.

작성자 번호는 요청값을 신뢰하지 않고 서버의 로그인 정보에서 가져온다. SQL에서 저금통, 작성자, 삭제 여부를 제한하고 목록과 개수를 함께 조회한다. V57에 같은 조건의 복합 인덱스를 추가했다. 첨부는 페이지의 쪽지 번호를 모아 한 번에 조회한다. 쪽지마다 별도 쿼리를 실행하지 않는다.

## 3. 실시간 신호와 보안

기존 로그인용 STOMP(웹소켓 메시지의 구독, 전송 규칙) 연결 한 개를 재사용한다. 새 연결이나 라이브러리는 추가하지 않았다.

구독 주소: `/topic/users/{userId}/state`. 로그인한 본인의 번호만 구독할 수 있다. 배달 직전에도 로그인 유효성과 주소 권한을 다시 검사한다.

```json
{"type":"SUPPORT_CHANGED","jarId":null,"inquiryId":123}
```

| type | 재조회 대상 | 수신자 |
| --- | --- | --- |
| `SUPPORT_CHANGED` | 해당 문의와 관련 목록 | 로그인한 작성자, 설정된 운영자. 게스트 채널 없음 |
| `JAR_CHANGED` | 설정, 상세, 목록 | 현재 활성 멤버 |
| `JAR_LIST_CHANGED` | 참여, 역할, 열림, 생성 관련 목록 | 현재 활성 멤버 또는 생성자/변경 대상 |
| `JAR_ACCESS_REVOKED` | 상세 종료, 목록 갱신 | 탈퇴, 강퇴 당사자, 삭제 직전 참여자 |
| `INVITES_CHANGED` | 초대 관리 목록 | 현재 활성 OWNER, ADMIN |

신호에는 문의 본문, 쪽지 작성 정보, 사진 주소, 초대코드, 개인정보를 넣지 않는다. 실제 데이터는 기존 REST API를 다시 호출해 권한을 재검사한다. DB 저장이 커밋(최종 확정)된 뒤에만 보낸다. 롤백하면 보내지 않으며 전송 실패가 이미 성공한 저장을 실패 응답으로 바꾸지 않도록 기존 BestEffortDelivery를 사용한다.

로그인 자체가 만료, 무효가 됐으면 연결을 닫는다. 로그인은 유효하고 특정 저금통의 참여 권한만 사라진 경우에는 그 저금통의 메시지만 차단한다. 이렇게 해야 본인 종료 신호와 다른 저금통의 연결까지 끊기지 않는다. 재구독 요청에서도 기존 권한 검사를 유지한다.

짧은 시간에 몰린 신호는 150ms 동안 합친다. 저금통 상세 재조회가 실행 중이면 다음 변경을 합쳐 이후 한 번 더 읽는다. 문의 화면에서 새 조회가 시작되면 이전 조회를 취소하고 최신 응답만 반영한다. 화면 이동, 계정 변경 시 예약과 늦은 응답을 무효화한다. 이미 연결된 상태로 화면을 열 때, 연결이 복구될 때, 탭으로 돌아올 때도 최신 상태를 맞춘다. 주기적 전체 폴링은 추가하지 않았다.

## 4. 검증 기록

아래는 2026-11-05 실제 실행 결과다. 테스트 데이터, 이미지는 합성이며 실제 메일, S3, AI와 운영 DB는 사용하지 않았다.

| 검사 | 범위와 결과 |
| --- | --- |
| 관련 백엔드 단위, MariaDB 통합 검사 | 152건 통과, 실패, 스킵 0. 쪽지 공개 정책, 조회 범위, 권한, 커밋/롤백, 전송 실패 격리, 문의 동시성, 게스트, 첨부 등 |
| 실제 HTTP, STOMP, MariaDB 격리 시험 | 6건 통과. 작성자 읽기, 타인 검색/장수 0, 상세 404, 새 쪽지 무통지, 문의 신호, 강퇴 후 403, 본인 종료 수신, 타인 개인 채널 거부, 실제 설정 수정, 초대 폐기, 저금통 삭제 신호 |
| 프론트 로직 검사 | 기존 `node --test src/**/*.test.mjs` 268건 통과 |
| 새 Chrome PC, 모바일 시험 | 1,280px, 390px에서 12시나리오 통과. 본인 목록/상세/첨부, 검색, 페이지, 빈 상태, 오류 재시도, 늦은 응답, 문의 작성 글/첨부 보존, 해결/재문의, 운영 목록/상세, 게스트 제외, 설정 초안 보존, 초대/목록/강퇴, 연결 복구, 탭 복귀 |
| 기존 Chrome 회귀 검사 | 문의 확장 18시나리오, 편지 디자인 3시나리오 통과. 기존 쪽지 작성의 장소 선택, 취소, 검색, 저장 관련 8항목도 통과 |
| 빌드 | 백엔드 `bootJar`, 프론트 `npm run build` 통과. 프론트의 기존 500kB 초과 청크 경고는 남아 있음 |
| 300계정 문의 시험 | 통계 대상 3,301요청 모두 200, 최대 진행 중 300. 문의 중복 방지, 대화, 해결, 재개, 권한을 검사. 별도 비로그인 보안 요청은 예상 거부 응답도 검사 |
| 300개 신호 집중 시험 | 브라우저 한 화면의 연속 300개 변경을 합쳐 재조회하는지 검사. 300개의 실제 웹소켓 연결 시험과는 다름 |

최종 HTTP, STOMP 시험: `build/isolated-e2e-results/memoryjar-e2e-8c310c987f46/summary.txt`.
300계정 시험: `build/isolated-e2e-results/memoryjar-e2e-ef3bef639229/support-300.json`.
두 실행 모두 외부 기본 경로가 없는 Docker 내부 네트워크와 임시 MariaDB를 사용하고 종료 후 실행 컨테이너, 네트워크를 정리했다.

브라우저 화면 캡처는 `build/realtime-own-notes/own-notes-1280.png`, `own-notes-390.png`에 보관했다. 시험용 합성 이미지이며 제품 이미지가 아니다. 로컬 `build` 결과와 `frontend/dist`, 루트의 기존 미추적 `node_modules`, `package.json`, `package-lock.json`은 제품 소스 변경에 포함하지 않는다.

300계정 결과는 문의 API 기능, 동시성 시험이며 운영 서버의 전체 수용량, 실제 S3 업로드, 로그인, WebGL, 300개 소켓의 처리량을 보장하지 않는다. 개발 PC에서 생성기와 서버가 같은 2 CPU, 1,536MB 컨테이너를 공유했다.

## 5. 배포 시 확인할 점

구현, 로컬 검증을 마친 변경을 커밋, 푸시 대상으로 준비했다. 이 문서는 운영 배포 성공 기록이 아니다. V57과 새 API가 있는 백엔드를 먼저 적용하고 새 프론트를 적용한다. 운영에서는 두 로그인 계정과 운영자 화면으로 문의 갱신, 권한 종료, 본인 기록을 확인해야 한다. 비로그인 문의는 수동 확인을 유지한다.

백엔드의 SimpleBroker(현재 실행 서버 안에서 구독을 관리하는 도구)는 기존 단일 서버 구조를 유지한다. 서버를 여러 대로 늘릴 경우 서버 간 메시지 전달 구조는 별도 검증이 필요하다. 실시간 신호는 전달 보장 저장소가 아니므로 네트워크 중단 중 변경은 재연결, 탭 복귀 시 REST 조회로 복구한다.

## 6. 변경 파일 목록

핵심 처리는 `UserStateRealtimeService`, `NoteService`, `NoteRepository`, `useUserStateRefresh`, `OwnNotesModal`에 있다. 아래 목록은 이번 작업의 소스, 테스트, 문서 경로이며 빌드, 의존성 산출물은 제외했다.

- `docs/API.md`
- `docs/DTO.md`
- `docs/PROJECT_OVERVIEW.md`
- `docs/REALTIME_OWN_NOTES_2026-11-05.md`
- `frontend/src/api/ownNoteApi.js`
- `frontend/src/api/userStateSocketApi.js`
- `frontend/src/features/jarDesign/components/JarDesignFinalizePanel.jsx`
- `frontend/src/features/jarDetail/components/OwnNotesModal.jsx`
- `frontend/src/features/jarDetail/hooks/useJarRealtimeEvents.js`
- `frontend/src/features/support/SupportInquiryDetail.jsx`
- `frontend/src/pages/JarDetailPage.jsx`
- `frontend/src/pages/JarsPage.jsx`
- `frontend/src/pages/NoteSection.jsx`
- `frontend/src/pages/SupportInquiriesPage.jsx`
- `frontend/src/realtime/useUserStateRefresh.js`
- `frontend/tests/support-preview.jsx`
- `frontend/tests/user-state-preview.html`
- `frontend/tests/user-state-preview.jsx`
- `frontend/tests/user-state.browser.cjs`
- `src/main/java/shop/esjh/memoryjar/config/WebSocketAuthChannelInterceptor.java`
- `src/main/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptor.java`
- `src/main/java/shop/esjh/memoryjar/controller/note/NoteController.java`
- `src/main/java/shop/esjh/memoryjar/repository/jar/JarMemberRepository.java`
- `src/main/java/shop/esjh/memoryjar/repository/note/NoteRepository.java`
- `src/main/java/shop/esjh/memoryjar/service/UserStateRealtimeService.java`
- `src/main/java/shop/esjh/memoryjar/service/jar/JarMemberRealtimeService.java`
- `src/main/java/shop/esjh/memoryjar/service/jar/JarOpenRealtimeService.java`
- `src/main/java/shop/esjh/memoryjar/service/jar/JarService.java`
- `src/main/java/shop/esjh/memoryjar/service/note/NoteService.java`
- `src/main/java/shop/esjh/memoryjar/service/support/SupportAttachmentPersistenceService.java`
- `src/main/java/shop/esjh/memoryjar/service/support/SupportConversationService.java`
- `src/main/java/shop/esjh/memoryjar/service/support/SupportInquiryPersistenceService.java`
- `src/main/resources/db/migration/V57__index_own_notes.sql`
- `src/test/java/shop/esjh/memoryjar/config/WebSocketAuthChannelInterceptorTest.java`
- `src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java`
- `src/test/java/shop/esjh/memoryjar/isolated/IsolatedE2eLauncher.java`
- `src/test/java/shop/esjh/memoryjar/isolated/IsolatedHttpWebSocketTest.java`
- `src/test/java/shop/esjh/memoryjar/repository/jar/JarMemberRepositoryTest.java`
- `src/test/java/shop/esjh/memoryjar/repository/note/NoteRepositoryTest.java`
- `src/test/java/shop/esjh/memoryjar/service/RealtimeDeliveryFailureTest.java`
- `src/test/java/shop/esjh/memoryjar/service/UserStateRealtimeServiceTest.java`
- `src/test/java/shop/esjh/memoryjar/service/jar/JarServiceTest.java`
- `src/test/java/shop/esjh/memoryjar/service/note/NoteServiceTest.java`
- `src/test/java/shop/esjh/memoryjar/service/support/SupportExpansionIntegrationTest.java`
- `src/test/java/shop/esjh/memoryjar/service/support/SupportInquiryIntegrationTest.java`
- `src/test/java/shop/esjh/memoryjar/service/support/SupportSafetyTest.java`

## 7. 배포 버전 불일치 오류와 후속 수정

2026-11-05 운영 화면에서 본인 목록 `GET .../notes/mine`이 400으로 실패하고 공용 소켓의 멤버, 오픈, 쪽지 구독에 STOMP `ERROR`가 반복되는 화면이 전달됐다.

GitHub 기록을 대조하니 `273e322`의 [백엔드 이미지 게시 실행](https://github.com/dlawhd/graduation/actions/runs/41964726680)이 전체 테스트 단계에서 실패했고 [후속 배포](https://github.com/dlawhd/graduation/actions/runs/41965161261)는 건너뛰었다. 마지막 성공한 자동 배포는 `883b017`이었다. 프론트는 별도 Vercel 배포이므로 새 화면만 먼저 반영될 수 있다. 당시 EC2의 실행 이미지 SHA를 SSH로 직접 조회한 것은 아니다.

이전 코드에는 `/notes/mine`이 없어 `/notes/{noteId}`의 숫자 변환에서 `mine`을 거절한다. 예외 처리기가 화면과 같은 `BAD_REQUEST`, ‘요청 값이 올바르지 않습니다.’를 반환한다. 또한 이전 소켓 권한 검사는 `/topic/users/{id}/state`를 허용하지 않아, 신규 개인 구독 요청이 공용 연결의 오류로 이어진다. 여러 구독이 같은 연결 오류를 표시하므로 로그가 반복된다.

직접 원인은 `JarService`에 추가한 `UserStateRealtimeService`가 기존 `WriteSafetyIntegrationTest`의 제한된 Spring 시험 구성에 등록되지 않은 것이다. 관련 152건의 검사에서는 이 클래스를 포함하지 못했다. 로컬에서 동일한 25건의 컨텍스트 시작 실패와 `NoSuchBeanDefinitionException`을 재현했다.

수정: `src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java`에 `@MockitoBean UserStateRealtimeService`를 등록했다. 이 시험은 실제 DB의 권한, 잠금, 동시 쓰기 경합을 검증하므로 화면 전송만 대역으로 두며 실제 신호 전달과 본인 전용 권한은 기존 HTTP, STOMP 통합 시험으로 검증한다. 운영 권한 검사를 완화하거나 테스트를 제외하지 않는다.

수정 후 자동 배포와 같은 전체 `gradlew test`, `bootJar`가 성공했다. JUnit XML 합계는 2,104건 중 2,096건 통과, 조건부 실행 8건 제외, 실패/오류 0건이다. 문제가 된 `WriteSafetyIntegrationTest` 25건도 모두 통과했다. 배포 도구 단위 검사 53건과 인증 진단 도구 단위 검사 12건도 통과했다. 결과 로그는 로컬 `build/deployment-recovery-tests.log`, `deployment-recovery-python.log`, `deployment-recovery-auth.log`에 보관한다.

운영 확인은 새 백엔드 배포 완료 후 본인 목록, 검색, 첨부와 소켓 재연결을 확인해야 한다. 이 기록 자체가 운영 배포 성공을 뜻하지 않는다.

## 8. 본인 쪽지 사진의 원본 확대 보기 보완

본인 쪽지 창은 첨부 캐러셀에 사진 클릭 처리를 전달하지 않아, 사진을 눌러도 확대되지 않았다. `OwnNotesModal.jsx`에서 기존 캐러셀의 `onImageClick`을 연결하고 저장된 첨부의 `url`로 원본을 여는 창을 추가했다. 미리보기의 `thumbnailUrl`, `previewUrl`을 원본으로 사용하지 않는다. 사진은 화면에 맞춰 전체 비율을 유지해 표시하고 첨부 설명도 함께 보여 준다.

닫기 버튼, 배경 클릭, Esc로 원본 창만 닫으며 본인 쪽지 내용은 유지한다. 사진 창에서 키보드 포커스가 배경으로 빠지지 않게 하고 닫으면 누른 사진 버튼으로 돌아간다. 사진 로딩 중과 읽기 실패 상태를 구분한다. 영상 재생은 기존 캐러셀 동작을 유지한다.

백엔드, API, 권한, 라이브러리는 변경하지 않았다. 기존에 본인 권한으로 조회한 첨부 주소를 재사용하며 사진을 열기 위한 별도 REST 요청은 추가하지 않는다. 원본 파일 자체의 이미지 요청은 클릭할 때 발생한다.

수정 파일은 `frontend/src/features/jarDetail/components/OwnNotesModal.jsx`, 시험 데이터 `frontend/tests/user-state-preview.jsx`, 검사 `frontend/tests/user-state.browser.cjs`와 이 문서다. 1,280px, 390px Chrome에서 원본/썸네일 주소 구분, 전체 비율 표시, 닫기, Esc, 배경 클릭, 포커스 복귀, 이미지 실패 후 쪽지 보존을 포함해 총 16시나리오가 통과했다. 프론트 빌드도 성공했으며 기존 대형 청크 경고는 유지된다.

결과는 `build/realtime-own-notes/original-photo-browser-result.json`, `original-photo-build.log`, `original-photo-1280.png`, `original-photo-390.png`에 보관한다. 실제 개인 사진과 운영 화면은 이 로컬 합성 데이터 시험에 포함하지 않았다.

## 9. 확대 사진의 이전, 다음 이동과 사진 순서 표시 (2026-11-06)

### 기존 동작과 변경 이유

본인 쪽지는 한 장만 원본으로 확대했다. 공개된 쪽지의 확대창에는 별도 이동 코드가 있었지만,
사진과 영상이 같은 번호에 포함되고 방향키 이동 때 확대 배율, 위치 초기화가 일관되지 않았다.
한 번 확대하면 같은 쪽지의 다른 사진도 확인할 수 있도록 두 화면의 이동 버튼과 번호 표시를 공통으로 구성했다.

### 최종 동작

- 누른 사진부터 열고 왼쪽, 오른쪽 버튼 또는 키보드 방향키로 이전, 다음 사진을 본다.
- `현재 사진 번호 / 전체 사진 수`를 한 장일 때도 표시한다. 영상, 미지원 파일, 원본 주소 없는 항목은 사진 수에 넣지 않는다.
- 첫 장의 이전 버튼과 마지막 장의 다음 버튼은 비활성화한다. 연속 입력도 범위를 넘기거나 닫힌 창을 다시 열지 않는다.
- 사진마다 설명과 로딩, 실패 상태를 함께 바꾼다. 같은 URL을 가진 사진도 별개의 순서와 설명을 유지한다.
- 실패한 사진에서 다른 사진으로 이동할 수 있고 이전 사진의 늦은 로딩 결과가 현재 상태를 덮어쓰지 않게 한다.
- 공개 쪽지의 기존 휠 확대, 드래그, 스와이프는 유지한다. 버튼, 방향키, 스와이프로 사진을 바꾸면 확대 배율과 이동 위치를 초기화한다.
- Esc, 닫기, 배경 클릭은 사진 창만 닫는다. 닫은 뒤 누른 사진 버튼으로 초점을 복구한다.
- 사진 창 아래의 쪽지 입력은 막고 Tab 초점을 안에 유지한다. 이동 버튼이 비활성화된 직후에도 배경으로 초점이 빠지지 않게 보완했다.

### 변경 파일과 영향 범위

- `frontend/src/features/jarDetail/components/OwnNotesModal.jsx`: 이미 조회한 본인 쪽지의 사진 목록, 순서를 보관하고 원본 이동을 처리한다.
- `frontend/src/features/jarDetail/components/JarZoomNoteDetailModal.jsx`: 사진 전용 목록과 공통 버튼을 사용하고 키보드, 초점, 확대 상태를 함께 관리한다.
- `frontend/src/features/note/components/NoteImageNavigation.jsx`: 두 확대창의 좌우 버튼, 사진 번호, 접근성 이름을 공통으로 표시한다.
- `frontend/src/features/note/imageGallery.mjs`, `imageGallery.test.mjs`: 사진 목록 선택과 안전한 순서 이동을 처리, 검증한다.
- `frontend/tests/note-gallery-preview.html`, `note-gallery-preview.jsx`, `note-gallery.browser.cjs`: 실제 컴포넌트를 합성 사진, API 대역으로 검증한다.

새 의존성, 백엔드, DB, API, 권한 변경은 없다. 서버에서 현재 사용자에게 반환한 첨부만 사용하며,
사진 이동을 위한 쪽지 API 재조회는 추가하지 않는다. 해당 원본 이미지 요청은 브라우저가 필요할 때 수행한다.
영상은 기존 첨부 슬라이드에서 재생한다. 이번 작업은 사진 이동 기능의 공통화이며 쪽지 전체 구조를 바꾸지 않는다.

### 실행한 검증과 결과

- 프론트 Node 테스트 **296개 통과**(사진 목록, 이동 신규 6개 포함).
- `npm run build` 성공. 기존 500kB 초과 JS 청크 경고는 남아 있다.
- `node frontend/tests/note-gallery.browser.cjs`: Chrome **390px, 1,280px**, 본인, 공개 쪽지 양쪽에서 8개 시나리오 묶음 통과.
  복수 사진, 영상 제외, 사진 순서, 원본 비율, 설명, 실패 후 이동, 연속 클릭, 방향키, Tab, 닫기 후 초점 복구,
  한 장, 사진 없음, 동일 URL, 다른 쪽지로 변경 시 닫기, 공개 쪽지 휠 확대, 드래그, 스와이프와 배율 초기화를 검사했다.
- `frontend`에서 `node tests/user-state.browser.cjs`: 기존 본인 쪽지 조회, 검색, 원본 확대와 실시간 관련 **16개 시나리오 통과**.
- PC, 모바일 합성 화면 캡처를 `build/note-gallery/`에서 확인했다. 이미지 요청 실패와 경계 이동에서 쪽지 API 호출 수가 늘지 않는 것도 확인했다.

실제 사용자 사진, 운영 배포 후 화면은 이 시험에 포함하지 않았다. 로컬 화면 새로고침 후 같은 쪽지의 여러 사진으로 마지막 사용 확인을 할 수 있다.

[맨 위로](#실시간-상태-갱신과-오픈-전-본인-쪽지-확인)
