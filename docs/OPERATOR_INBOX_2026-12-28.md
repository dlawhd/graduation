# 운영 문의함 개선 기록

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

2026년 12월 28일 한국 시간 기준

## 문제와 변경점

목록을 열면 첫 문의가 자동으로 열렸고 접수 상태만으로는 새 문의와 확인한 문의를 구분하기 어려웠다. 이제 운영자가 목록에서 직접 문의를 선택하거나 상세 링크를 열어 내용을 확인할 때 읽음으로 기록한다. 날짜와 시간 표시는 유지한다.

| 목록 표시 | 기준 |
| --- | --- |
| 주황색 NEW, 민트색 배경, 굵은 제목 | 읽지 않은 새 문의 |
| 파란색 새 메시지, 하늘색 배경 | 읽지 않은 추가 답변이 있으면 NEW보다 우선 |
| 기본 배경 | 읽은 문의. 읽음 처리만으로 접수 상태가 바뀌지 않는다 |
| 처리 중 / 답변 완료 / 종료 | 각각 노랑, 초록, 회색 배지 |

필터 숫자는 모든 페이지에서 집계한다. 안 읽음은 운영자별로 같은 문의를 한 건만 센다. 답변 대기는 접수와 처리 중, 완료는 답변 완료와 종료를 포함한다. 사용자에게 추가 정보를 요청한 상태는 전체 및 세부 상태에서 찾을 수 있다. 안 읽음은 처리 상태와 겹치므로 필터 숫자를 합산하지 않는다.

## 구현과 배포

- `frontend/src/features/support/`의 OperatorSupportInbox, useOperatorSupportInbox, SupportInquiryDetail에서 자동 선택을 제거하고 필터와 읽음 처리 시점을 관리한다. 읽은 항목이 목록에서 빠져도 상세와 작성 중인 답변은 유지한다.
- `frontend/src/api/`와 `frontend/src/components/layout/useHeaderNotifications.js`에서 읽음 성공 후 상단 알림과 목록을 갱신한다. 숨겨진 탭은 다시 표시될 때까지 기다린다. 읽음 요청이 실패하면 다음 상세 조회 때 다시 시도한다.
- `src/main/java/shop/esjh/memoryjar/` 아래 support 및 notification 관련 컨트롤러, 서비스, DTO, 저장소를 변경했다. GET /api/v1/admin/support/inquiries는 filter와 기존 status를 지원하고 items, nextBefore 외에 badges와 counts를 반환한다. 운영 권한을 확인하고 목록의 읽지 않은 알림을 문의별로 묶어 조회한다. 문의마다 개별 조회하지 않는다.
- 상세 조회가 시작될 때 운영자 본인의 마지막 미확인 알림 번호를 readThroughId로 얻는다. POST /api/v1/notifications/support/{inquiryId}/read에 throughId로 전달해 이후 도착한 알림은 남긴다. 기존 클라이언트의 생략도 지원한다.
- 기존 알림 DB를 사용한다. 별도 마이그레이션은 없다. 과거에 이미 읽거나 삭제된 알림, 수신 기록이 없는 문의는 새 문의로 소급 표시하지 않는다. 백엔드를 먼저 배포한 후 프론트엔드를 배포한다.

## 확인 순서

1. 테스트 운영자 두 명과 일반 사용자 한 명을 준비한다. 사용자가 새 문의를 보내면 두 운영자의 상단 숫자가 각각 한 건 늘어나는지 확인한다.
2. 한 운영자가 목록만 열고 새로고침한다. 첫 대화가 자동으로 열리지 않고 NEW가 유지돼야 한다. 상세 요청을 실패시켜도 읽음 처리가 없어야 한다.
3. 안 읽음에서 직접 선택한다. 본문 표시 후 해당 운영자의 숫자만 줄고 대화는 열린 채로 남아야 한다. 재로그인 후에도 같은지 확인한다.
4. 사용자가 같은 문의에 추가 메시지를 두 번 보낸다. 한 건의 새 메시지로 표시돼야 한다. 상세 조회와 읽음 요청 사이에 추가된 메시지는 다음 조회 전까지 읽지 않은 상태여야 한다.
5. 처리 상태와 필터를 바꾸고 다음 페이지, 마지막 항목 읽기, 빈 목록, 권한 없는 접근을 확인한다. 모바일에서도 제목과 배지, 버튼이 겹치지 않는지 확인한다.

## 자동 검사

- 프로젝트 루트에서 `gradlew.bat test --tests "*NotificationRepositoryTest" --tests "*NotificationServiceTest" --tests "*SupportOperatorAccessHttpTest" --tests "*.service.support.*"` 실행. MariaDB 기반 검사 포함 97개 통과.
- frontend에서 `npm run test:unit` 388개 통과. `npm run build` 성공. 기존 500 kB 초과 묶음 경고가 남아 있다.
- frontend에서 `npm run test:browser -- operator-inbox.browser.cjs support-expansion.browser.cjs`로 검증할 수 있다. 두 시나리오 파일을 각각 실행해 통과했다. 운영 문의함 전용 검사는 1,280px와 390px에서 합성 데이터로 진행했다.
- 운영 환경에서 실제 두 계정으로 재로그인 및 상단 알림을 확인하는 절차는 별도로 남아 있다.
- `npm run test:browser -- user-state.browser.cjs` 단독 재실행 통과. 앞선 두 실행에서는 쪽지 선택과 재접속 확인에서 각각 대기 시간이 초과됐다. 원인은 확정하지 못했으며 테스트 제한 시간은 변경하지 않았다.
