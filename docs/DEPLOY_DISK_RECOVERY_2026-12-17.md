# 운영 서버 디스크 부족과 배포 복구 기록

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

<details>
<summary><strong>목차 보기</strong></summary>

- [2026년 12월 17일 장애](#2026년-12월-17일-장애)
- [반복된 이유](#반복된-이유)
- [운영 조치와 측정 결과](#운영-조치와-측정-결과)
- [배포 성공 후 정리 정책](#배포-성공-후-정리-정책)
- [재발 시 확인](#재발-시-확인)
- [Docker 빌드 캐시](#docker-빌드-캐시)

</details>

## 2026년 12월 17일 장애

GitHub Actions deploy #303의 두 번째 시도도 `PRECHECK`에서
`INSUFFICIENT_DISK_SPACE`로 종료됐다. 대상 커밋은 `d15bcb0`이다.
배포 스크립트가 이미지 다운로드 전에 여유 공간 1GiB를 검사한다.
확인 당시 989,818,880바이트가 남아 약 80MiB가 부족했다.
컨테이너 교체 전이어서 기존 API는 계속 실행됐고 롤백도 필요하지 않았다.
공간을 확보해도 실패한 작업이 자동으로 재개되지는 않는다.

## 반복된 이유

운영 서버의 루트 파일 시스템을 Docker, 배포 작업 디렉터리, 시스템 저널이 함께 쓴다.
배포는 GHCR에서 digest로 이미지를 내려받아 API를 교체했다.
종료된 버전의 로컬 이미지는 계속 남았고 태그 없이 digest만 있는 이미지도 있었다.
따라서 일반 이미지 목록의 태그와 생성 시각만으로 롤백 대상을 판별하기 어렵다.

최근 이미지의 공통 기본 레이어는 약 296MB였다. FFmpeg 설치 레이어 약 465MB의
식별값이 버전마다 달랐고 실행 JAR 약 105MB까지 합쳐 버전당 약 570MB가 추가됐다.
시스템 저널도 약 1.2GiB까지 증가했다. BuildKit, Runner, 패키지 캐시는 그대로 유지했다.

## 운영 조치와 측정 결과

| 시점 | 루트 여유 공간 | 사용률 |
| --- | ---: | ---: |
| 조치 전 | 944MiB | 94% |
| 과거 API 이미지 4개 삭제 후 | 3.36GiB | 79% |
| 저널 설정 적용 후 | 4.13GiB | 74% |
| 오래된 로컬 latest 이미지 삭제 후 | 4.52GiB | 71% |

순증가량은 약 3.60GiB다. 수치는 각 시점의 파일 시스템 측정값이며 다른 쓰기 작업도 포함된다.

- 배포 잠금과 컨테이너 참조를 확인하고 현재 `7eefec255977`, 직전 정상 `54e25515a04e`를 유지했다.
- 과거 배포 성공 기록에 있던 `f235c19c77a3`, `73d26eed56d4`, `05c27188f688`, `75b05e77f1f7`를 로컬에서 삭제했다.
- 수동 Compose 설정이 참조하는 과거 `latest`의 로컬 ID는 `3990c9ab088a`였다.
  GHCR에서 태그와 과거 digest의 매니페스트를 조회한 후 로컬 사본만 삭제했다.
  정확한 과거 참조는 `ghcr.io/dlawhd/graduation@sha256:494b7ea7e0109922419eb99f14198c08cc672768dce6aa578f6e3f6069454c77`이다.
  수동 실행 시 latest를 다시 내려받아야 할 수 있으며 태그는 다른 버전을 가리킬 수 있다.
  복구할 때는 해당 배포의 rollback.json에 기록된 로컬 이미지 ID를 우선 확인한다.
- 서버의 `/etc/systemd/journald.conf.d/90-memoryjar-size.conf`에 아래 설정을 적용하고
  journald 재시작, 로그 회전 및 보관 로그 정리 후 사용량 448MiB와 서비스 활성 상태를 확인했다.
  삭제된 과거 로그는 서버에서 다시 조회할 수 없다. 활성 로그 때문에 실제 크기는 일시적으로 달라질 수 있다.

```ini
[Journal]
SystemMaxUse=500M
```

API 상태는 UP이었다. API와 MariaDB의 컨테이너 ID가 유지됐고 DB 및 BuildKit 볼륨도 확인했다.
이번 조치에서 API를 재배포하지 않았다. 새 서버로 이전할 때는 저널 설정도 별도로 적용해야 한다.

## 배포 성공 후 정리 정책

변경 파일은 `tools/deploy/deploy-api.py`와 `tools/deploy/test_deploy.py`다.
변경을 포함한 커밋으로 배포할 때부터 다음 절차를 실행한다.

1. 기존 배포 잠금과 1GiB 사전 검사를 유지한다. 실패하거나 원복하는 배포에서는 정리하지 않는다.
2. API 준비 상태 검증 후 현재 및 교체 전 이미지와 DB 이미지를 보호한다.
   같은 이미지 재배포에서는 이전 정상 버전을 보존하기 위해 정리를 생략한다.
3. 이전 baseline.json의 GHCR 저장소, digest, 커밋이 Docker 정보와 일치하는 이미지만 허용한다.
   이전에 다운로드만 하고 실패한 이미지도 다음 성공 시 일치하면 정리할 수 있다.
   기록 누락, 태그 보유, 여러 digest, 컨테이너 참조가 있으면 남긴다. 두 개보다 많이 남을 수 있다.
4. 삭제 직전 API와 DB의 변경 여부를 검사하고 이미지 ID로만 삭제한다.
   강제 삭제, 전체 정리, 볼륨 삭제는 사용하지 않는다.
5. Actions 로그와 result.json에서 삭제 목록, 정리 전후 공간, 순변화량을 확인한다.
   정리 오류는 이후 삭제를 중단하고 경고한다. 정상 배포는 유지한다.
   정리 후 2GiB 미만이면 다음 배포 전에 점검하도록 경고한다.

## 재발 시 확인

```bash
df -h / /home/ubuntu/deploy /var/lib/docker
df -i /
docker system df -v
docker image ls -aq --no-trunc
docker ps -a --no-trunc
docker inspect --format '{{.Image}}' spring-api
journalctl --disk-usage
systemd-analyze cat-config systemd/journald.conf | grep '^SystemMaxUse'
```

최근 성공 기록과 현재 API 이미지 ID를 대조한다. 롤백용 이미지는 컨테이너 참조가 없을 수 있으므로
회수 가능 공간 전체를 삭제 대상으로 간주하지 않는다. 연속 배포 실패로 사전 검사를 통과할 수 없으면
자동 정리가 실행되지 않는다. 이 경우 별도 승인 후 확인된 미사용 이미지만 선별한다.

배포 테스트는 저장소 루트에서 `python -B -m unittest discover -s tools/deploy -p "test_*.py"`로 실행한다.
첫 실배포에서는 직전 정상 이미지가 남았는지, API가 UP인지, 정리 경고가 있는지 확인한다.

## Docker 빌드 캐시

기존 publish-ghcr.yml의 Buildx 게시 단계에서 GitHub Actions 캐시 범위 `memoryjar-api`를 사용한다.
`mode=min`으로 최종 이미지에 필요한 레이어를 저장하고 캐시 내보내기 실패는 게시를 막지 않는다.
기본 이미지는 빌드마다 새 버전을 확인한다. UTC 기준 ISO 주차가 바뀌면 다음 빌드에서
`RUNTIME_PACKAGE_WEEK` 값이 달라져 패키지 목록을 새로 읽고 FFmpeg를 설치한다.
별도 예약 배포는 없다. 긴급 패치 시에는 주차를 기다리지 말고 캐시를 무효화해야 한다.

첫 실행은 캐시를 채운다. 같은 주에 기본 이미지와 설치 명령이 유지된 후속 빌드에서
Actions 로그의 캐시 가져오기와 FFmpeg 설치 단계의 `CACHED`를 확인한다.
서버에서는 `docker system df -v`로 두 버전의 공유 용량과 고유 용량을 비교한다.
캐시 누락, 만료, 기본 이미지 변경 시 설치가 다시 실행될 수 있다.
