# 저장소 이전 전 운영 기준점

[![프로젝트 홈](../images/ui/home.svg)](../../README.md) [![기술 문서](../images/ui/docs.svg)](../README.md)

2027-01-01 점검 기준. 이전 대상은 dlawhd/graduation → dlawhd/memory_jar이며 이 문서는 변경 직전 상태를 기록한다.

## Phase 0 기준점

| 대상 | 확인 결과 |
| --- | --- |
| GitHub | 저장소 ID 1147801728, main, 원격 브랜치 22개, 태그 0개 |
| 작업 기준 | 로컬과 원격 main 모두 751b87d9edcd326f3dfe5952fdf9d8f9a7b0edc8. 로컬 브랜치에만 있는 커밋 0개. 두 작업 트리의 기존 변경은 보존한다. |
| [게시 기록](https://github.com/dlawhd/graduation/actions/runs/52931262012) | 프론트 검증, CodeQL, 프론트 의존성 감사, 백엔드, 이미지 게시 성공. dependency-review는 건너뜀. |
| [서버 배포 기록](https://github.com/dlawhd/graduation/actions/runs/52932547719) | DEPLOYED, dbUnchanged=true, 롤백 시도 없음. 실행기 온라인. 현재 서버의 직접 조회 결과와 구분한다. |
| Vercel | 해당 커밋 상태 success. 운영 도메인에 연결된 실제 배포 ID는 별도 확인 필요. |
| 외부 응답 | esjh.shop → www.esjh.shop 및 www.esjh.shop HTTP 200, api.esjh.shop/api/v1/csrf HTTP 200 |
| DB 백업 | 기존 도구가 저장하는 로컬 폴더에서 가장 최근 사본은 2026-10-21. 체크섬 및 gzip 검사 통과. 복원 시험과 최근 서버 백업 여부는 미확인. |

## 복구용 이미지 식별자

- 게시 명세와 GHCR에서 직접 대조한 이미지 주소는 `ghcr.io/dlawhd/graduation@sha256:71b7e2e91fa1036dfcfd6ccdcaf05c6a166178d226c63d12e6135f8343535bdb`이다.
- 당시 EC2 배포 로그의 Docker 이미지 ID는 `sha256:6aef693cf2c38c18c8c70251c8add6651e0d1e200a0c3ebccf030d9c7bc31a20`이다. 게시 명세의 이미지 인덱스와 Docker 로컬 이미지 ID는 서로 다른 대상이다.
- 기존 패키지와 서버 복구 기록은 새 배포와 복구 경로가 검증될 때까지 보존한다.

## EC2 직접 대조

2027-01-01에 실행 중인 API 이미지 ID와 digest가 위 기록과 일치했다. 내부 health는 UP, MariaDB는 볼륨을 사용하며 두 컨테이너의 재시작 횟수는 0이었다. 기존 백업과 별도로 서버 안에 신규 일관성 덤프를 만들고 완료 표시, gzip, SHA-256 검사를 통과했다. 신규 덤프의 실제 복원은 미검증이다. 운영 자료는 서버 밖으로 복사하지 않았다.

## Phase 1~3 의존성 및 준비

- 기존 이름이 있는 문서 39개는 과거 기록과 현재 링크를 구분한다. SSH 키 파일명과 로컬 DB 오사용 방지 예시는 유지한다.
- 운영 Compose 기본값은 기존 패키지 latest, 실제 자동 배포는 검증한 digest로 덮어쓴다. 과거 배포 기록과 이전 이미지 보존이 필요하다.
- 디스크 여유 4.8GiB. EC2는 기존 패키지를 익명 조회할 수 있었고 새 이름의 latest 조회는 거절됐다. GitHub 작업 토큰으로 게시와 읽기를 각각 검증한 뒤 전환한다.
- Vercel 프로젝트 및 도메인, DB 볼륨, 이미지 저장소, 외부 인증 콜백은 기존 설정을 유지한다.
