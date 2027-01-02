# 쪽지 목록 조회 최적화

[![프로젝트 홈](images/ui/home.svg)](../README.md) [![기술 문서](images/ui/docs.svg)](README.md)

쪽지 목록에서 작성자 정보는 이름과 ID만 필요합니다. 기존에는 이 두 값을 얻기 위해 회원 엔티티 전체를 불러왔습니다. 목록에 필요한 값만 조회하도록 바꾸고 JWT 중복 검증을 제거해 **운영 서비스에 반영했습니다.**

![로컬 500 VU 혼합 조회 결과. 요청당 평균 엔티티 로딩은 변경 전 14.20개에서 JWT만 개선했을 때 14.20개를 유지했고 쪽지 목록까지 개선한 뒤 2.20개로 줄었습니다.](images/read-entity-loads.svg)

로컬에서 가상 사용자 500명이 저금통 목록과 상세 화면, 쪽지 목록을 조회했을 때 **요청당 평균 엔티티 로딩이 14.20개에서 2.20개로 84.5% 줄었습니다.** SQL 실행 횟수는 같았습니다.

[개선 과정](#개선-과정)　[측정 결과](#측정-결과)　[회귀 테스트](#회귀-테스트)　[재현 방법](#재현-방법)

## 개선 과정

### DB 연결 대기부터 확인했습니다

처음에는 DB 연결을 기다리는 요청이 보여 연결 풀을 늘려 봤습니다. 전체 응답 시간은 나아지지 않았습니다. [자원 조건을 바꿔 가며 진단한 결과](LOCAL_READ_DIAGNOSIS_2026-10-30.md) 부하를 보내는 도구의 CPU 제한도 측정값에 영향을 주고 있었습니다.

먼저 부하 발생기에 CPU 4개를 고정하고 사용자별 세션과 응답 검사기를 한 번씩 준비했습니다. 응답 내용은 매 요청마다 확인했습니다. 그다음 JVM의 실행 기록인 JFR에서 객체가 생성되는 경로를 따라가 보니 JWT 파서와 쪽지 목록을 만드는 과정에서 반복 작업이 보였습니다.

### 인증 요청마다 토큰은 한 번만 검증

기존에는 JWT의 유효성을 확인한 뒤 사용자 정보를 꺼내려고 같은 토큰을 다시 해석했습니다. 파서도 그때마다 새로 만들었습니다.

이제 여러 스레드가 함께 쓸 수 있는 파서를 한 번 만들고 요청마다 검증한 결과에서 사용자 ID를 읽습니다. 검증 결과는 다음 요청에 재사용하지 않습니다. 로그아웃하거나 세션을 폐기한 사용자를 걸러 내기 위해 DB에서 세션 버전을 확인하는 절차도 유지했습니다.

[JWT 검증 코드](../src/main/java/shop/esjh/memoryjar/jwt/JwtTokenProvider.java)　[인증 필터](../src/main/java/shop/esjh/memoryjar/jwt/JwtAuthenticationFilter.java)　[파서 재사용 근거](https://javadoc.io/static/io.jsonwebtoken/jjwt-api/0.12.5/io/jsonwebtoken/JwtParserBuilder.html)

### 쪽지 목록에 필요한 값만 조회

읽기 전용 트랜잭션에서도 JPA는 조회한 엔티티를 관리합니다. 목록 화면에서는 쪽지나 작성자 정보를 수정할 일이 없어 조회 결과를 곧바로 `NoteListRow`에 담도록 바꿨습니다.

| 처리 단계 | 변경 전 | 변경 후 |
| --- | --- | --- |
| 목록 조회 | 쪽지와 작성자를 엔티티로 로딩 | 목록에 필요한 값을 한 번에 조회 |
| 작성자 표시 | `User`에서 ID와 이름 추출 | 조회 결과에서 ID와 이름 사용 |
| 부가 정보 조회 | 첨부 파일, 리액션, 댓글을 조회할 때마다 쪽지 ID 목록 생성 | ID 목록을 한 번 만들어 세 조회에 재사용 |

본문은 이전처럼 전체를 읽습니다. DB에서 먼저 잘라 버리면 긴 공백 뒤의 글자나 이모지가 기존 미리보기와 다르게 보일 수 있어 Java에서 앞 30글자를 처리하는 규칙을 유지했습니다.

[목록 조회 쿼리](../src/main/java/shop/esjh/memoryjar/repository/note/NoteRepository.java)　[목록 전용 객체](../src/main/java/shop/esjh/memoryjar/repository/note/NoteListRow.java)　[응답 조립 코드](../src/main/java/shop/esjh/memoryjar/service/note/NoteService.java)　[Spring Data JPA 조회 방식](https://docs.spring.io/spring-data/jpa/reference/3.5/repositories/projections.html)

## 측정 결과

2026년 10월 31일에 같은 PC에서 세 버전을 순서대로 비교했습니다. 버전마다 가상 사용자 500명이 30초 동안 조회하는 시험을 세 번 반복했습니다. 요청 비율은 저금통 목록 30%, 저금통 상세 30%, 쪽지 목록 40%로 맞췄습니다.

### 엔티티 로딩

각 버전의 세 구간에서 Hibernate가 불러온 엔티티 수를 합한 뒤 완료된 조회 수로 나눴습니다. 아래 수치는 세 API를 합친 평균입니다.

| 버전 | 완료한 조회 | 요청당 평균 엔티티 로딩 |
| --- | ---: | ---: |
| 변경 전 | 44,150건 | 14.1994개 |
| JWT만 개선 | 44,251건 | 14.1991개 |
| JWT와 쪽지 목록 개선 | **44,227건** | **2.2002개** |

> **감소율 84.5%** = (14.1993658 − 2.2002171) ÷ 14.1993658 × 100
>
> 이 수치는 Hibernate가 불러온 엔티티 수의 변화입니다. 응답 시간과 메모리 사용량은 별도 지표입니다.

**SQL 수가 같은데 왜 엔티티가 줄었을까요?** 기존 코드도 작성자와 부가 정보를 묶어서 읽었습니다. 변경 전후의 정상 요청 표본에서 저금통 목록은 6회, 상세는 6회, 쪽지 목록은 10회로 SQL 실행 횟수가 같았습니다. 차이는 조회 결과를 자바 객체로 만드는 과정에서 생겼습니다.

별도의 MariaDB 테스트에서 쪽지 두 건을 조회해 확인했습니다. 목록과 전체 개수를 읽는 SQL은 두 방식 모두 2회였습니다. 이때 쪽지와 작성자 엔티티는 기존 방식에서 3개 이상 로딩됐고 새 방식에서는 **0개**였습니다. 쪽지 내용, 작성자, 태그, 정렬 순서, 페이지 정보는 같았습니다.

### 쪽지 목록 응답 시간

응답 시간을 짧은 순서로 나열했을 때 95% 지점에 해당하는 값이 p95입니다. 예를 들어 최종 버전의 첫 시험에서는 쪽지 목록 요청의 95%가 44.22ms 안에 끝났습니다.

| 버전 | 1회 | 2회 | 3회 |
| --- | ---: | ---: | ---: |
| 변경 전 | 72.11ms | 58.10ms | 35.70ms |
| JWT만 개선 | 39.26ms | 57.27ms | 31.97ms |
| JWT와 쪽지 목록 개선 | 44.22ms | 45.76ms | 34.34ms |

세 API 모두 9개 측정 구간에서 p95가 목표인 500ms 이내였습니다. 준비 구간까지 합친 **156,350건 중 응답 검사 오류는 0건**이었습니다.

변경 전에도 첫 시험과 세 번째 시험 사이에 약 36ms 차이가 났습니다. 버전별 측정 범위도 겹쳐서 응답 시간이 몇 퍼센트 빨라졌다고 결론 내리기는 어렵습니다. 이번 비교에서 일관되게 줄어든 작업은 엔티티 로딩입니다.

<details>
<summary><strong>측정 환경과 실행 기록 보기</strong></summary>

| 항목 | 설정 |
| --- | --- |
| 애플리케이션 | CPU 2개, 메모리 1,536MiB, 최대 힙 768MiB, DB 연결 10개 |
| 부하 발생기 | k6 0.34.1, CPU 4개, 메모리 2,048MiB |
| 데이터 | 사용자 10,000명, 저금통 9,300개, 쪽지 21,000개 |
| 로그인 | 계정 1,000개로 순차 로그인한 뒤 서로 다른 계정 500개로 조회 |
| 진행 순서 | 100명과 300명으로 각각 20초 준비 후 500명으로 30초씩 3회 측정 |
| 요청 조건 | 응답 후 1초 대기, 요청 제한 시간 3초, 목표 오류율 1% 미만 |
| 계측 | 요청의 10%에서 구간별 시간 측정, Hibernate 통계, DB 집계, JFR 표본 |

매번 새 JVM과 임시 DB에서 동일한 규칙으로 데이터를 만들었습니다. DB 구조와 GC 설정은 고정했습니다. 500명은 동시에 요청을 반복한 가상 사용자 수입니다. 초당 요청 수는 응답 속도에 따라 달라집니다.

전체 9개 구간에서 Full GC는 0회였습니다. 최종 버전의 가장 긴 GC 정지는 약 62.36ms였습니다. JFR 할당 표본은 객체 생성 경로를 찾는 데 사용했습니다.

| 버전 | 실행 ID |
| --- | --- |
| 변경 전 | `memoryjar-e2e-06032014a2ec` |
| JWT만 개선 | `memoryjar-e2e-99607aab275e` |
| JWT와 쪽지 목록 개선 | `memoryjar-e2e-cadeae2dbda8` |

이 실험은 로컬 읽기 API를 대상으로 했습니다. 운영 환경의 수용 인원, 장시간 부하, 이미지 전송, 브라우저 3D 렌더링, WebSocket 통신은 별도로 측정해야 합니다.

[구간별 수치와 실행 파일 해시](performance/local-read-improvement-2026-10-31.json)

</details>

## 회귀 테스트

조회 방식을 바꿔도 개봉 전 쪽지가 다른 사람에게 노출되거나 이전 세션으로 다시 접근할 수 없어야 합니다. 다음은 변경 당시 확인한 항목입니다.

| 검사 | 확인한 동작 |
| --- | --- |
| 인증 | 정상 요청에서 JWT 검증은 한 번만 실행하고 세션 버전은 계속 확인 |
| 동시 요청 | 스레드 8개에서 토큰을 512회 검증해 사용자 정보가 섞이지 않는지 확인 |
| 공개 범위 | 멤버 권한, 개봉 전 본문 검색 제한, 잠금 단계별 노출 범위 유지 |
| 목록과 검색 | 삭제된 쪽지 제외, 본문과 태그 검색, 페이지 순서, 30글자 미리보기 유지 |
| 부가 정보 | 쪽지 20개의 첨부 파일, 리액션, 댓글을 묶어서 조회 |

<details>
<summary><strong>자동 테스트와 빌드 결과 보기</strong></summary>

- Java 테스트 87개를 모두 통과했습니다. 토큰 변조, 만료, 서명 키 불일치, 세션 폐기, CSRF 검사도 포함했습니다.
- Node 테스트 22개와 Python 테스트 3개를 통과했습니다. 계정 간 토큰 중복과 응답 내용 오류를 감지하고 부하 발생기의 CPU 조건을 구분해 기록했습니다.
- 격리 통합 테스트 4개를 통과했습니다. HTTP, 로그인, 권한, WebSocket, 관리 포트 접근 범위를 확인했습니다. 실행 ID는 `memoryjar-e2e-11da5435eb57`입니다.
- `bootJar` 빌드에 성공했습니다. 측정한 서비스 클래스 5개의 해시가 최종 빌드와 일치했습니다.
- 세 버전 모두 조회 전후 업무 데이터의 행 수가 같았습니다. 종료 후 임시 DB의 테이블 24개가 모두 비었고 임시 컨테이너와 네트워크도 정리됐습니다. PowerShell 검사로 임시 인증 파일 삭제와 무관한 파일 보존을 확인했습니다.

</details>

## 재현 방법

<details>
<summary><strong>로컬 실행 명령과 측정 도구 보기</strong></summary>

Java 17, Docker Desktop, Node.js, Python, PowerShell을 준비합니다. `JAVA_HOME`이 JDK 17을 가리키는지 확인한 뒤 저장소 루트에서 실행합니다.

```powershell
$env:AWS_EC2_METADATA_DISABLED='true'
node --test tools/load/read-contract.test.mjs tools/load/read-concurrent-1000.test.mjs tools/load/read-dataset-10k.test.mjs
python -B tools/load/test_read_reports.py
./tools/isolated/test-dataset-artifacts.ps1
./tools/isolated/run-e2e.ps1
./tools/isolated/run-e2e.ps1 -Concurrent500 -ProfileRead
```

마지막 명령은 현재 코드로 500명 구간을 세 번 측정합니다. 이전 버전과 비교할 때는 위의 실행 ID와 해시를 참고하세요. `-ProfileRead`에서도 지연 기준을 넘으면 최종 결과에 실패가 기록됩니다. 메모리, 실행 시간, 오류율에 따른 중단 조건도 유지됩니다.

| 단계 | 관련 코드 |
| --- | --- |
| 계정과 응답 검증 | [부하 시나리오](../tools/load/read-concurrent-1000.js), [세션 정책](../tools/load/read-concurrent-1000-policy.mjs), [응답 검사](../tools/load/read-contract.mjs) |
| 자원 고정과 반복 실행 | [부하 발생기](../tools/isolated/invoke-concurrent-1000.ps1), [격리 실행](../tools/isolated/run-e2e.ps1) |
| 객체 생성 경로 확인 | [JFR 계측](../src/test/java/shop/esjh/memoryjar/isolated/IsolatedReadProbe.java), [계측 테스트](../src/test/java/shop/esjh/memoryjar/isolated/IsolatedReadProbeTest.java) |
| 결과 집계 | [부하 결과 요약](../tools/load/summarize-concurrent-1000.py), [진단 결과 요약](../tools/load/summarize-read-diagnosis.py) |

상세 기록은 실행별 `build/isolated-e2e-results/` 폴더에 남습니다. 저장소에는 집계한 수치와 검증용 해시만 보관합니다.

</details>

---

[프로젝트로 돌아가기](../README.md)　[다른 설계 사례 보기](architecture/decisions.md)

[맨 위로](#쪽지-목록-조회-최적화)
