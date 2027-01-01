# Memory Jar 설계 결정과 검증

[프로젝트 홈](../../README.md)　[기술 문서](../README.md)

아래 대안은 현재 구현을 기준으로 비교했습니다. 모든 대안을 운영 환경에서 실험한 것은 아닙니다.

## 1. 남은 한 자리를 누가 가져갈까?

세 명이 참여한 4인 저금통에서 관리자가 정원을 3명으로 줄이는 순간, 초대받은 사람이 참여한다고 가정합니다. 양쪽이 동시에 기존 인원을 읽으면 정원 변경과 신규 참여가 각각 유효해 보여도 결과는 3인 저금통에 4명이 됩니다.

| 먼저 처리된 요청 | 뒤 요청이 확인해야 할 상태 |
| --- | --- |
| 정원 축소 | 이미 세 자리가 찼으므로 신규 참여를 거절 |
| 초대 참여 | 참여자가 네 명이므로 세 명으로 축소하는 요청을 거절 |

두 경로 모두 같은 저금통을 `PESSIMISTIC_WRITE`로 잠급니다. `READ_COMMITTED`에서 잠금을 얻고 나서 현재 인원과 정원을 대조합니다. 멤버십의 복합 유일 제약은 같은 사용자의 중복 행을 막지만 서로 다른 사람의 총인원까지 제한할 수는 없습니다.

낙관적 잠금으로 풀려면 두 경로가 같은 버전을 갱신하고 충돌 후 업무 조건을 재검사해야 합니다. 현재 구조는 같은 저금통의 요청이 기다리는 비용을 감수합니다. 다른 저금통까지 한꺼번에 잠그지 않으며, 대량 참여가 몰릴 때의 대기 시간은 별도 측정 대상입니다.

[잠금 쿼리](../../src/main/java/shop/esjh/memoryjar/repository/jar/JarRepository.java)　[정원과 참여 처리](../../src/main/java/shop/esjh/memoryjar/service/jar/JarService.java)　[MariaDB 검증](../../src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java)

## 2. 방에서 나간 사용자에게 다른 방의 알림은 보내야 할까?

한 브라우저 연결로 여러 저금통과 개인 알림을 구독할 수 있습니다. 구독할 때만 권한을 확인하면 탈퇴한 뒤에도 기존 구독을 통해 내용이 전달될 수 있습니다.

| 전달 직전 상태 | 처리 | 지키려는 동작 |
| --- | --- | --- |
| 로그인과 참여 권한 모두 유효 | 메시지 통과 | 정상 수신 |
| 특정 저금통 참여 권한 상실 | 해당 메시지 차단 | 개인 상태 알림과 다른 저금통 구독 유지 |
| 로그인 무효 또는 토큰 만료 | 전달 차단, 연결 종료 시도 | 오래된 로그인으로 계속 수신하는 상황 방지 |

이 선택에는 수신자별 확인 비용이 듭니다. 캐시를 도입한다면 탈퇴와 세션 폐기가 언제 반영되는지 먼저 검증해야 합니다. 현재 단일 Simple Broker를 여러 서버로 확장하려면 메시지 분배와 구독 상태 공유도 별도로 설계해야 합니다.

[전달 직전 검사](../../src/main/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptor.java)　[구독 취소와 개인 채널 보호 테스트](../../src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java)

## 3. AI 결과 파일과 DB의 상태가 어긋나면 어떻게 복구할까?

S3 쓰기는 DB 롤백으로 취소할 수 없습니다. 외부 응답을 기다리는 동안 DB 트랜잭션을 유지해도 이 문제는 남습니다.

1. 업로드 전에 정리할 파일 키를 DB에 남깁니다.
2. 외부 파일 작업은 DB 트랜잭션 밖에서 진행합니다.
3. 실패 직후 삭제하지 못했으면 스케줄러가 미완료 기록을 다시 읽습니다.
4. 업로드 결과가 불분명하면 삭제를 미루고, 삭제 전에는 실패 상태와 대상 키를 다시 확인합니다.

실패 파일이 한동안 남을 수 있습니다. 그 대신 정상 파일의 오삭제를 피하고, 정리 도중 서버가 중단돼도 다음 실행에서 다시 확인할 근거가 남습니다.

[AI 생성](../../src/main/java/shop/esjh/memoryjar/service/ai/JarAiGenerationService.java)　[정리 스케줄러](../../src/main/java/shop/esjh/memoryjar/service/ai/AiDraftCleanupService.java)　[마이그레이션 검증](../WRITE_SAFETY_V48.md)

## 4. 조회가 느릴 때 연결 풀부터 늘려도 될까?

로컬 부하 발생기의 CPU 제한이 결과에 영향을 주고 있었습니다. 발생기의 자원 조건과 요청 구성을 고정한 뒤 기존 코드, JWT 검증만 변경한 코드, 목록 조회까지 변경한 코드를 비교했습니다.

| 완료한 조회당 평균 엔티티 로딩 | 기존 | JWT 변경 | 목록 조회까지 변경 |
| --- | ---: | ---: | ---: |
| 가상 사용자 500명, 목록, 상세, 쪽지 혼합 | 14.1994 | 14.1991 | 2.2002 |

JWT 변경만으로는 로딩 수가 거의 달라지지 않았습니다. 카드용 조회 결과를 따로 두면 화면에 필요한 필드가 바뀔 때 조회 정의도 함께 관리해야 합니다. 그 대신 쪽지와 작성자 엔티티 전체를 생성하지 않아도 됩니다. MariaDB 회귀 검사에서 작성자, 태그, 정렬과 페이지 정보가 유지되는지도 비교했습니다.

[병목 진단](../LOCAL_READ_DIAGNOSIS_2026-10-30.md)　[대조 실험](../LOCAL_READ_FIXES_2026-10-31.md)　[목록 전용 조회 결과](../../src/main/java/shop/esjh/memoryjar/repository/note/NoteListRow.java)

## 5. 알림에서 오래된 답글을 열면 다음 페이지가 달라질까?

답글의 맥락을 표시하기 위해 상위 댓글을 추가하면 화면에 보이는 마지막 ID와 실제 페이지 경계가 달라질 수 있습니다. 다음 커서는 일반 조회 결과에서 정하고, 알림에 필요한 상위 댓글은 표시용으로 합칩니다. 삭제는 500개 ID 단위로 나누어 반복합니다.

깊은 트리를 한 번에 재귀 호출하는 부담을 줄이지만, 삭제 범위가 크면 여러 차례 조회가 필요합니다. 1,100단계의 DB 검증과 10,000단계의 프론트 자료구조 검증은 각각 다른 범위를 다룹니다.

[댓글 서비스](../../src/main/java/shop/esjh/memoryjar/service/note/NoteCommentService.java)　[트리 처리](../../frontend/src/features/jarDetail/utils/commentPaging.mjs)　[조회 검증](../../src/test/java/shop/esjh/memoryjar/service/WriteSafetyQuerySmokeTest.java)
