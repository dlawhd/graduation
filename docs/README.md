# Memory Jar 기술 문서

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![서비스 열기](images/ui/open.svg)](https://esjh.shop)

프로젝트의 설계 근거와 검증 기록을 주제별로 모았습니다. 각 질문 옆에서 구현 코드와 테스트를 바로 열어 볼 수 있습니다.

## 백엔드 구현과 검증

[설계 결정과 검증](portfolio/decisions.md)에서 다섯 가지 사례의 제약과 대안, 실제 구현을 확인할 수 있습니다.

| 질문 | 구현과 검증 |
| --- | --- |
| 저금통 정원과 초대 참여는 어떻게 동기화하나요? | [잠금 쿼리](../src/main/java/shop/esjh/memoryjar/repository/jar/JarRepository.java)　[동시성 테스트](../src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java) |
| 탈퇴한 사용자가 이미 구독한 채팅은 어떻게 되나요? | [전달 권한 검사](../src/main/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptor.java)　[세션과 개인 채널 검증](../src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java) |
| 쪽지 목록에서 무엇을 덜 읽었나요? | [목록 조회](../src/main/java/shop/esjh/memoryjar/repository/note/NoteRepository.java)　[500 VU 실험](LOCAL_READ_FIXES_2026-10-31.md) |
| 파일 전송이나 AI 생성이 중단되면 어떻게 복구하나요? | [업로드 예약](../src/main/java/shop/esjh/memoryjar/service/file/FileUploadReservationService.java)　[실패 파일 정리](../src/main/java/shop/esjh/memoryjar/service/ai/AiDraftCleanupService.java)　[V48 검증](WRITE_SAFETY_V48.md) |

## 그림으로 보는 요청 흐름

[시스템 구성](images/system-architecture.svg)　[사진 업로드](images/note-upload.svg)　[채팅 권한](images/chat-authorization.svg)　[핵심 ERD](images/core-erd.svg)

## 동작과 데이터

- [주요 기능과 정책](PROJECT_OVERVIEW.md)　[HTTP API](API.md)　[요청과 응답](DTO.md)
- [테이블과 관계](ERD.md)　[Flyway 변경 이력](../src/main/resources/db/migration)
- [AI 디자인 설계](ai/AI_DESIGN_PLAN.md)　[사진 배치](ai/AI_PHOTO_FRAMING.md)　[3D 전환 측정](performance/3d/FINAL_DIRECT_3D_COMPARISON_2026-10-29.md)

## 실행과 운영

- [개발 환경과 테스트](LOCAL_DEVELOPMENT.md)　[프론트엔드](../frontend/README.md)　[책임 분리와 리팩터링](refactoring/README.md)
- [배포 흐름도](images/deployment-pipeline.svg)　[배포 안전장치](DEPLOYMENT_SAFETY.md)
- [이미지 게시](../.github/workflows/publish-ghcr.yml)　[운영 반영](../.github/workflows/deploy.yml)　[저장소 이전 기록](repository-migration/README.md)

## 도구와 실험

[AI 프롬프트 비교](../tools/ai-prompt-compare/README.md)　[버전 호환성](../tools/compat/README.md)　[화면 검증](../tools/ui/README.md)　[3D 성능](performance/3d/README.md)

> 날짜가 붙은 실험 기록은 해당 시점의 데이터와 구현을 기준으로 작성했습니다. 현재 동작을 확인할 때는 연결된 소스 코드와 테스트를 함께 참고해 주세요.
