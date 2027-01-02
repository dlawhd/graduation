# Memory Jar 저장소 이전 기록

[![프로젝트 홈](../images/ui/home.svg)](../../README.md) [![기술 문서](../images/ui/docs.svg)](../README.md)

2027-01-01에 GitHub 저장소 이름을 `dlawhd/graduation`에서 [dlawhd/memory_jar](https://github.com/dlawhd/memory_jar)로 변경했다.
저장소 ID는 1147801728이다. 로컬 디렉터리, Vercel 프로젝트명, 카페24 DNS, 인증 콜백, DB 구조는 유지했다.

## 단계별 근거

| 단계 | 확인 내용 |
| --- | --- |
| 0~3 | [운영 기준점과 의존성](00_BASELINE.md). 운영 DB 덤프의 압축 및 체크섬을 확인했다. 복원 시험은 수행하지 않았다. |
| 4~5 | [사전 게시](https://github.com/dlawhd/memory_jar/actions/runs/53092624054)에서 같은 이미지를 두 패키지에 게시했다. [EC2 검증](https://github.com/dlawhd/memory_jar/actions/runs/53093480967)에서 새 패키지를 읽은 뒤 기존 경로로 배포했다. |
| 6~7 | 이름 변경 직전과 직후 원격 참조 차이 0건, 브랜치 22개, 태그 0개. 두 작업 트리의 origin과 기존 URL 리다이렉트, 실행기 온라인 상태를 확인했다. |
| 8 | [새 이미지 게시](https://github.com/dlawhd/memory_jar/actions/runs/53093801550) 및 [서버 배포](https://github.com/dlawhd/memory_jar/actions/runs/53094616047) 성공. 서버의 실제 이미지 digest, 커밋, 내부 상태와 DB 컨테이너 ID를 대조했다. |
| 9~10 | Vercel Production 배포 8999822038 성공. 카페24 네임서버와 www의 Vercel 연결을 확인했다. 루트 주소는 www로 연결되며 HTTPS 응답은 200이었다. |
| 11 | 서버 테스트와 빌드, 배포 도구 63개, API 계약 3개, 프론트 단위 396개, 브라우저 29개 파일과 빌드 결과 검사 통과. 실제 사이트는 Chrome 390px와 1,440px에서 페이지 로드, 가로 넘침, CSRF 토큰 발급과 WebSocket 연결을 확인했다. |
| 12~13 | 운영 Compose 설정을 백업하고 API 이미지 기본 주소만 교체했다. 적용 전후 컨테이너 ID가 같았다. 이전 패키지 및 복구 이미지는 보존했다. 설치 안내와 배포 설명을 갱신했다. |
| 14 | 아래 복구 기준과 미검증 항목을 기록했다. |

## 기술 선택

저장소와 GHCR 패키지의 주소는 각각 관리된다. 이름 변경 전에 새 패키지의 게시와 읽기 권한을 검증했고 이후 임시 태그 게시 단계를 제거했다.
운영 실행기는 작업 중에만 읽기 권한이 있는 토큰과 임시 Docker 설정을 사용한다. 서버에 장기 토큰을 추가하지 않았다.
기본 Compose 파일의 latest는 수동 실행용 기본값이다. 자동 배포는 배포 명세의 digest로 고정한다.
이름 변경 이전 패키지의 이미지가 신규 배포 정리 대상으로 잘못 선택되지 않는지 모의 테스트로 검사한다.

## 복구 기준

- 전환 직전 커밋은 `6a11838`이다. 마지막 정상 이미지는 `ghcr.io/dlawhd/graduation@sha256:db5dd84146581819876d54dd3387c25becfb70249441cc6f3a516cfc5198b6bc`이다.
- 전환 직후 커밋은 `6cbda86`이다. 실행 이미지는 `ghcr.io/dlawhd/memory_jar@sha256:04d30a314956767986ff3809350f1de4bdb31d565ec339c19c5a88ddd1061479`이다.
- 게시 또는 다운로드 실패 시 실행 중인 API는 유지한다. 교체 이후 실패하면 해당 실행의 result.json에서 rollbackHealthy와 manualRecoveryRequired를 확인한다.
- 수동 복구 시 진행 중인 배포가 없는지 확인하고 해당 실행의 baseline.json에 기록된 API ID와 rollback.json의 이미지가 일치하는지 검사한다. 운영 Compose와 사용 중인 진단 설정 위에 rollback.json을 마지막으로 적용한다. 기존 로컬 이미지가 확인된 경우에만 같은 deploy 프로젝트에서 API만 --no-deps --pull never로 재기동한다. DB 볼륨은 그대로 둔다.
- 기본 설정 자체를 되돌려야 한다면 서버 내부의 docker-compose.prod.before-memory-jar-6cbda86.yml과 현재 설정의 차이를 먼저 확인한다. 설정 파일에는 민감한 정보가 있을 수 있으므로 저장소에 올리지 않는다.
- 복구 후 내부 health, API 응답, DB 컨테이너 ID 및 도메인을 재검증한다. 이미지 전환과 DB 복원은 별개다.

## 확인 범위

실제 회원 데이터 변경, 유료 AI 호출, 메일 발송, 소셜 로그인, 인증된 채팅과 파일 업로드는 운영 환경에서 실행하지 않았다. 브라우저 자동 테스트와 구분한다. 신규 Preview 배포와 DB 복원도 미검증이다.
기존 주소의 리다이렉트를 유지하기 위해 graduation이라는 이름의 저장소를 다시 만들지 않는다.
