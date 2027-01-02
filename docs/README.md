# Memory Jar 기술 문서

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![서비스 열기](images/ui/open.svg)](https://esjh.shop)

처음 방문했다면 [저금통 이용 흐름](PROJECT_OVERVIEW.md)부터 살펴보세요. 사진을 담은 쪽지 한 장이 어떻게 저장되는지 따라가려면 아래 순서로 읽으면 됩니다.

[① 업로드와 작성 요청](API.md#사진을-담은-쪽지-한-장-보내기)　→　[② 입력값과 응답](DTO.md#쪽지-한-장을-저장할-때)　→　[③ 저장 구조](ERD.md#쪽지와-첨부)

| 궁금한 내용 | 읽는 순서 |
| --- | --- |
| 어떤 서비스인가요? | [서비스 시연](../README.md#서비스-미리보기) → [기능과 공개 범위](PROJECT_OVERVIEW.md) |
| 요청은 어디로 가나요? | [시스템 구성도](images/system-architecture.svg) → [코드 읽는 순서](CODE_READING_GUIDE.md) |
| 조회가 왜 느렸나요? | [지연 원인](LOCAL_READ_DIAGNOSIS_2026-10-30.md) → [개선 결과](LOCAL_READ_FIXES_2026-10-31.md) |
| 직접 실행하려면? | [개발 환경 준비](LOCAL_DEVELOPMENT.md) → [화면 실행](../frontend/README.md) |

## 백엔드 구현과 검증

[설계 결정과 검증](architecture/decisions.md)에서 다섯 가지 사례의 제약과 대안, 실제 구현을 확인할 수 있습니다.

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

## 전체 문서 찾아보기

주제를 펼치면 관련 문서를 바로 열 수 있습니다. 날짜가 있는 자료는 당시의 설계와 측정 조건을 기준으로 읽어 주세요.

<details>
<summary><strong>사용자 화면과 문의 기능</strong> (15개)</summary>

- [AI 실패 문의 — V49 구현 계약](AI_SUPPORT_V49.md)
- [프론트엔드 개선 기록](FRONTEND_CHANGES_2026-12-26.md)
- [프론트엔드 회귀 테스트 가이드](FRONTEND_QA_2026-12-26.md)
- [화면 오류와 작업 복구](FRONTEND_RECOVERY_2026-12-27.md)
- [화면 개선부터 무료 서버 확인, 메모리 진단까지](FRONTEND_TO_FREE_CLOUD_AND_MEMORY_RECAP_2026-10-22.md)
- [저금통 삭제 전 추억 앨범](JAR_DELETION_PREVIEW_2026-12-28.md)
- [저금통 타격, 균열, 파괴 연출](JAR_OPENING_EXPERIENCE.md)
- [쪽지의 네이버 지도 장소 선택](NAVER_LOCATION_SETUP.md)
- [복을 담은 돼지 저금통 제작 가이드](PIG_JAR_DESIGN.md)
- [실시간 상태 갱신과 오픈 전 본인 쪽지 확인](REALTIME_OWN_NOTES_2026-11-05.md)
- [보관함, 제작 이어 만들기, 비공개 쪽지 초안 변경 및 테스트 안내](SHELF_DRAFTS_CHANGELOG_AND_TEST_GUIDE_2026-11-19.md)
- [도움말, 사용자 문의 화면 적용](SUPPORT_CENTER_2026-11-21.md)
- [문의 기능 확장 작업 기록](SUPPORT_EXPANSION_2026-11-02.md)
- [도움말, 문의 화면: 편지 스타일과 공통 헤더 통일](SUPPORT_LETTER_UI_2026-11-03.md)
- [비로그인 문의 이미지 첨부 실패 수정 — 2026-11-03](SUPPORT_UPLOAD_FIX_2026-11-03.md)

</details>

<details>
<summary><strong>서비스 구조와 데이터</strong> (15개)</summary>

- [HTTP API와 실시간 메시지](API.md)
- [백엔드 데이터 보존과 조회 개선 7~12](BACKEND_RETENTION_AND_QUERY_2026-12-27.md)
- [중복 정리와 책임 분리 13~20](CODE_CLEANUP_13_20_2026-12-27.md)
- [코드 읽기](CODE_READING_GUIDE.md)
- [API 요청과 응답 형식](DTO.md)
- [테이블과 데이터 관계](ERD.md)
- [로컬 개발과 테스트](LOCAL_DEVELOPMENT.md)
- [기능과 이용 흐름](PROJECT_OVERVIEW.md)
- [로그인, 저장 재시도, 파일 정리, 실시간 배달 안전성 보강](RELIABILITY_FIXES_2026-11-08.md)
- [추가 오류 수정과 검증 — 2026-11-01](SAFETY_FIXES_2026-11-01.md)
- [후속 오류 수정 — 2026-11-01](SAFETY_FOLLOWUP_2026-11-01.md)
- [3차 안전성 수정과 검증 — 2026-11-01](SAFETY_ROUND3_2026-11-01.md)
- [기술 스택, 인프라 전체 분류표](TECH_STACK_AND_INFRA_INVENTORY_2026-10-23.md)
- [동시 요청과 파일 복구 검증](WRITE_SAFETY_V48.md)
- [설계 결정과 검증](architecture/decisions.md)

</details>

<details>
<summary><strong>배포와 운영 보안</strong> (13개)</summary>

- [GitHub Actions 배포 시간 분석과 개선](CI_DEPLOY_TIMING_2026-12-19.md)
- [API 배포와 장애 복구](DEPLOYMENT_SAFETY.md)
- [새 배포 확인부터 50명 조회 시험까지](DEPLOYMENT_TO_50VU_2026-10-19.md)
- [운영 서버 디스크 부족과 배포 복구 기록](DEPLOY_DISK_RECOVERY_2026-12-17.md)
- [운영자 추가 인증 제거와 분할형 운영 문의함](OPERATOR_INBOX_2026-11-20.md)
- [운영 문의함 개선 기록](OPERATOR_INBOX_2026-12-28.md)
- [첨부 비공개, 운영자 추가 인증, 보안 자동화](OPERATOR_SECURITY_2026-11-10.md)
- [성능과 배포 검증 21~30](PERFORMANCE_AND_DEPLOY_21_30_2026-12-27.md)
- [커밋 전 비밀값 점검](SECRET_REVIEW_2026-11-03.md)
- [8개 보안 항목 보완 — 2026-11-08 착수 / 11-09 최종 검증](SECURITY_HARDENING_2026-11-08.md)
- [AWS 환경 설정](aws/AWS_OPTION.md)
- [저장소 이전 전 운영 기준점](repository-migration/00_BASELINE.md)
- [저장소 이전 기록](repository-migration/README.md)

</details>

<details>
<summary><strong>부하 실험과 병목 진단</strong> (22개)</summary>

- [부하 측정 전 DB 메모리 설정 보존](DB_MEMORY_BASELINE.md)
- [EC2 조회 10 VU 실행 준비](EC2_READ_10VU_RUNBOOK.md)
- [독립 계정 50~300 VU 조회 시험 준비](EC2_READ_SCALE_RUNBOOK.md)
- [EC2 조회 시험 준비 — 2026-10-18](EC2_READ_TEST_PREPARATION.md)
- [임시 조회 목표 2초와 스왑 회복 진단 계획](LOAD_TARGET_AND_SWAP_PLAN_2026-10-21.md)
- [서버 부하 시험 준비부터 10명 조회 재시험까지](LOAD_TEST_JOURNEY_2026-10-19.md)
- [부하 시험 사전 준비 — 2026-10-17](LOAD_TEST_PREPARATION_2026-10-17.md)
- [화요일 배포 이후 부하 시험을 어디까지 했을까?](LOAD_TEST_RECAP_2026-10-20_TO_21.md)
- [50명 시험 재정비부터 Oracle 서버 생성 재시도까지](LOAD_TO_ORACLE_JOURNEY_2026-10-21_TO_22.md)
- [로컬 1만 계정 저장 상태의 로그인, 조회 시험](LOCAL_10000_USERS_2026-10-30.md)
- [로컬 동시 사용자 1,000명 시험](LOCAL_1000_CONCURRENT_USERS_2026-10-30.md)
- [로컬 동시 사용자 500명 후속 시험](LOCAL_500_CONCURRENT_USERS_2026-10-30.md)
- [조회가 느려진 원인을 찾는 과정](LOCAL_READ_DIAGNOSIS_2026-10-30.md)
- [쪽지 목록 조회 최적화](LOCAL_READ_FIXES_2026-10-31.md)
- [로그인 단계, GC, 프로세스 페이지 폴트 계측 준비](LOGIN_DIAGNOSTICS.md)
- [반복 로그인 시간 초과: 메모리 정리 방식과 시험 정리 경로 수정](LOGIN_MEMORY_FIX_2026-10-19.md)
- [조회 부하 시험의 로컬 사전 검증](READ_LOAD_LOCAL_PREFLIGHT.md)
- [계정 준비, 조회 판정 분리와 재시험](READ_PHASE_SEPARATION_2026-10-21.md)
- [내 정보, 조회 요청 단계별 시간 계측](READ_REQUEST_DIAGNOSTICS_2026-10-20.md)
- [요청 제한 3초 기준본과 5초 소량 진단](REQUEST_TIMEOUT_DIAGNOSTIC.md)
- [Heap, Hikari 최소 계측](RESOURCE_MONITORING.md)
- [스왑 정책 한 가지를 바꾼 비교 실험](SWAP_POLICY_TRIAL_2026-10-21.md)

</details>

<details>
<summary><strong>AI와 저금통 디자인</strong> (17개)</summary>

- [AI 구현 작업 정리 — 오늘 완료분](ai/AI_10,12,13,14,15_RESULT.md)
- [저장된 저금통의 3D 텍스처 읽기](ai/AI_3D_TEXTURE_ACCESS.md)
- [V41 동물 본체 추가 — 2026-10-04](ai/AI_ANIMAL_BODIES.md)
- [직접 만드는 저금통 틀 — V51](ai/AI_CUSTOM_BODY_V51.md)
- [그린 테두리 보존과 자연스러운 사진 창 — V52](ai/AI_CUSTOM_BODY_V52.md)
- [AI 저금통 설계와 구현 기록](ai/AI_DESIGN_PLAN.md)
- [AI 이미지 생성 규칙](ai/AI_DESIGN_RULES.md)
- [AI 커스텀 디자인 — ERD 및 DB 계약 v1](ai/AI_ERD.md)
- [V44 모바일 제작, 사진 배치, 입구 확장](ai/AI_MOBILE_COMPOSITION_V44.md)
- [사진 배치 구현 계약 — 2026-10-04 / V39](ai/AI_PHOTO_FRAMING.md)
- [AI PIXEL 파이프라인 — 설계, 구현 가이드](ai/AI_PIXEL_PIPELINE.md)
- [AI 기능의 정책 검토 항목](ai/AI_POLICY.md)
- [귀여운 2D와 손그림 프롬프트 비교 준비](ai/AI_PROMPT_COMPARISON.md)
- [V45 — 다채로운 작은 입구와 더 큰 추억](ai/AI_SLOT_FINISHES_V45.md)
- [V43 상상의 작은 문 — 2026-10-04](ai/AI_SLOT_STYLES.md)
- [생성 화면, 보관함 개선과 AI 스타일 3종 추가](ai/AI_STYLES_V53.md)
- [AI 스타일 선택 예시 이미지](ai/AI_STYLE_PREVIEW_ASSETS.md)

</details>

<details>
<summary><strong>3D 렌더링과 전환 속도</strong> (14개)</summary>

- [연결 463ms의 내부 원인 확인 / 2026-10-26](performance/3d/CONNECTION_BREAKDOWN_2026-10-26.md)
- [곡면 사진을 처음 적용한 버전과 현재 버전의 전체 로컬 비교](performance/3d/CURVED_PHOTO_COMPARISON_2026-10-29.md)
- [저금통을 3D로 전환하는 시간은 얼마나 줄었을까?](performance/3d/FINAL_DIRECT_3D_COMPARISON_2026-10-29.md)
- [3D 전환 추가 최적화 — 같은 계산을 덜 하고 같은 모양을 만든다](performance/3d/FOLLOWUP_3D_OPTIMIZATION_2026-10-29.md)
- [저금통 3D 전환은 왜 느렸고 어떻게 개선했을까?](performance/3d/JOURNEY_2026-10-25.md)
- [과거 3D 버전의 사진 읽기 호환 수정](performance/3d/LEGACY_TEXTURE_COMPATIBILITY_2026-10-30.md)
- [초기 3D와 현재 3D를 분리된 로컬에서 비교했다](performance/3d/LOCAL_RELEASE_COMPARISON_2026-10-29.md)
- [저금통 3D 전환 성능 개선과 테두리 계산 검증](performance/3d/3D_OPTIMIZATION_2026-10-26.md)
- [사진형 저금통의 2D→3D 전환 성능 개선](performance/3d/3D_OPTIMIZATION_FINAL_2026-10-30.md)
- [운영에서 수정 전 계산을 재현하는 비교 준비](performance/3d/PRODUCTION_COMPARISON_PLAN_2026-10-27.md)
- [최종 수정본 운영 배포와 실제 전환 시간 측정](performance/3d/PRODUCTION_FINAL_MEASUREMENT_2026-10-29.md)
- [운영에서 확인한 저금통 2D→3D 전환 시간](performance/3d/PRODUCTION_FRONTEND_COMPARISON_2026-10-30.md)
- [저금통 3D 전환 성능 비교](performance/3d/README.md)
- [테두리 계산 최적화 / 2026-10-26](performance/3d/RIM_OPTIMIZATION_2026-10-26.md)

</details>

<details>
<summary><strong>코드 구조와 개발 도구</strong> (11개)</summary>

- [리팩터링 기준점](refactoring/00_BASELINE.md)
- [변경 영향과 검증 경로](refactoring/01_ANALYSIS.md)
- [설계 결정과 선택 근거](refactoring/02_DECISIONS.md)
- [기능별 코드 안내](refactoring/03_GUIDE.md)
- [2차 리팩터링 기록](refactoring/04_SECOND_PASS.md)
- [상세 화면과 회원가입 리팩터링](refactoring/05_DETAIL_SIGNUP.md)
- [리팩터링 결과](refactoring/README.md)
- [Frontend](../frontend/README.md)
- [Draft #44 — 귀여운 2D / 손그림 비교 도구](../tools/ai-prompt-compare/README.md)
- [옛 백엔드의 동일 저금통 조회 호환 시험](../tools/compat/README.md)
- [보관함, 초안 로컬 UI 검증](../tools/ui/README.md)

</details>
