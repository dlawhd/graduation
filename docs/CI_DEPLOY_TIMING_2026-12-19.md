# GitHub Actions 배포 시간 분석과 개선

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

- 분석 대상과 수정일은 2026년 12월 19일이다. 시각은 한국 시간 기준이다.
- 기준 커밋은 [9e4753b](https://github.com/dlawhd/graduation/commit/9e4753b)이다.
- [보안 검사 #69](https://github.com/dlawhd/graduation/actions/runs/50461517405), [이미지 게시 #307](https://github.com/dlawhd/graduation/actions/runs/50461517351), [배포 #308](https://github.com/dlawhd/graduation/actions/runs/50462343855)의 로그를 대조했다.

## 1. 변경 전 실제 측정값

푸시부터 배포 완료까지 약 11분이 걸렸다. 독립 보안 검사는 게시 워크플로와 동시에 실행됐으므로 아래 시간을 모두 합산하면 중복된다.

| 구간 | 기록 | 해석 |
| --- | ---: | --- |
| 독립 보안 검사 | 2분 44초 | 게시 내부에서도 같은 검사를 실행 |
| 이미지 게시 전체 | 9분 24초 | 보안 검사, 테스트, 빌드, 업로드 포함 |
| 게시 내부 Java CodeQL | 16:46:16 ~ 16:48:57 | 뒤 작업이 검사 완료까지 대기 |
| Gradle test 명령 | 16:49:22 ~ 16:53:31 | 약 4분 9초로 가장 긴 단일 단계 |
| Docker 빌드 및 업로드 | 16:53:38 ~ 16:55:05 | 이 중 55.9초가 컨테이너 안의 clean bootJar |
| 서버 배포 전체 | 1분 27초 | 배포 스크립트는 약 65초, 롤백 없이 성공 |

FFmpeg 설치 레이어는 캐시를 사용했다. 배포 후 정리로 99.9 MiB를 확보했다. 이번 지연과 이전 디스크 부족 장애는 원인이 다르다.

## 2. 문제별 원인과 해결

### 2.1 보안 검사 대기

기존 build-and-push 작업은 security 완료 후 Java 준비와 전체 테스트를 시작했다. 이제 [게시 워크플로](../.github/workflows/publish-ghcr.yml)가 security와 changes를 동시에 시작한다. API 변경을 확인하면 backend가 즉시 시작한다. 두 검증이 모두 성공한 경우에만 build-and-push가 실행된다. 패키지 쓰기 권한은 게시 작업에만 부여한다.

### 2.2 같은 커밋에 대한 보안 검사 중복

[보안 워크플로](../.github/workflows/security.yml)의 직접 push 트리거를 제거했다. main 푸시마다 게시 워크플로에서 한 번 호출한다. PR, 매주 예약 실행, 수동 실행은 유지한다. 독립 검사를 없애면 러너 사용량이 줄어든다. 이전에도 병렬로 실행됐으므로 2분 44초를 별도로 절감 시간에 더하지 않는다.

| 푸시 종류 | 보안 검사 | 백엔드 검증 | 운영 서버 |
| --- | --- | --- | --- |
| 프론트 또는 문서만 | 실행 | 생략 | 접근 안 함 |
| API 또는 API와 프론트 혼합 | 실행 | 실행 | 두 검증과 게시 성공 후 배포 |
| 비교 실패 또는 검증 실패 | 실행 | 실패한 단계에 따라 중단 | 배포 안 함 |

푸시 전후 커밋을 git diff로 비교한다. 여러 커밋을 묶어 보낸 경우 이전 커밋이 없으면 추가로 가져온다. 이름 변경은 삭제와 추가로 처리한다. main 최초 생성은 전체 검증을 실행한다.

[배포 워크플로](../.github/workflows/deploy.yml)는 GitHub 호스팅 러너에서 해당 실행의 build-and-push 결과를 확인한다. 프론트 전용 변경도 Actions에 게시 및 배포 워크플로 이름은 표시될 수 있다. 이때 실제 게시 작업과 자체 호스팅 서버 작업은 skipped여야 한다. 게시 작업 이름을 바꿀 때는 배포 결과 조회 조건도 함께 수정한다.

### 2.3 Docker 내부 재컴파일

기존 Docker 빌드는 테스트에서 컴파일한 클래스를 버리고 다시 빌드했다. 변경 후에는 같은 Gradle 실행에서 test bootJar를 수행한다. 테스트와 배포 도구 검사를 통과하면 실행 JAR을 압축 없이 하루간 보관한다. plain JAR과 AI 비교 도구는 제외한다. 게시 작업은 같은 실행의 backend가 전달한 아티팩트 이름을 사용한다. 파일이 없거나 여러 개면 이미지 생성을 중단한다.

[Dockerfile](../Dockerfile)의 JAR_SOURCE 기본값은 build다. 로컬에서는 기존 소스 빌드를 유지한다. CI에서는 prebuilt를 지정해 BuildKit이 소스 빌드를 건너뛴다. Java CodeQL 전용 컴파일은 분석에 필요하므로 유지한다. 주간 FFmpeg 갱신, 레이어 캐시, 이미지 digest 검증, 헬스 체크, 롤백과 이미지 정리 정책도 유지한다.

### 2.4 테스트별 소요 시간 파악

Actions 실행의 Summary에서 느린 클래스와 개별 테스트를 각각 상위 10개까지 확인한다. [요약 스크립트](../tools/deploy/summarize_tests.py)는 실패 시에도 생성된 Gradle XML을 읽고 테스트 이름과 초 단위 시간만 표에 출력한다. XML이 없으면 빌드 로그를 확인한다. 클래스 시간에는 준비와 종료 비용도 포함될 수 있으므로 개별 테스트 시간과 중복 합산하지 않는다.

```sh
./gradlew test bootJar
python3 tools/deploy/summarize_tests.py
python3 -B -m unittest discover -s tools/deploy -p 'test_*.py'
python3 -B -m unittest discover -s tools/load -p 'test_auth*.py'
node --test tools/monitoring/deploy-workflow.test.mjs
```

## 3. 효과 확인과 장애 대응

- 사전 예상은 전체 약 7~8분이다. 러너 대기, JAR 전송, 캐시 상태와 추가 검증 작업에 따라 달라진다. 변경 후 API 배포 3회 이상에서 푸시부터 배포 완료까지의 중앙값을 비교한다.
- security와 backend의 시작 및 종료 시각이 겹치는지, Docker 로그에 prebuilt 복사만 있고 clean bootJar 실행이 없는지 확인한다.
- 같은 클래스가 반복해서 느리면 Spring 컨텍스트 시작, Testcontainers 초기화, 외부 요청 대기 순으로 조사한다. 이번 변경으로 테스트를 삭제하거나 병렬로 실행하지 않는다.
- JAR이 만료되면 게시만 재시도하지 말고 전체 워크플로를 다시 실행한다. 프로젝트 이름을 바꿀 때는 build/libs/demo-*.jar 패턴도 함께 확인한다.
- 보안 검사나 테스트가 실패하면 원인을 수정하고 재검증한다. 이미 운영 중인 컨테이너는 교체하지 않는다. 서버 교체 후 검증 실패 시에는 기존 자동 롤백 기록을 확인한다.
- 파이프라인 자체를 원복할 때는 변경 커밋 전체를 git revert로 되돌려 세 워크플로와 Dockerfile의 계약을 함께 복구한다.
