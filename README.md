<div align="center">

# Memory Jar

[![Memory Jar 실제 첫 화면. 추억 저금통 소개와 로그인](docs/images/login.png)](https://esjh.shop)

[![서비스 열기](docs/images/ui/open.svg)](https://esjh.shop) [![서비스 시연](docs/images/ui/demo.svg)](#서비스-미리보기) [![시스템 설계](docs/images/ui/system.svg)](#시스템-구성) [![성능 검증](docs/images/ui/perf.svg)](#성능-검증) [![기술 문서](docs/images/ui/docs.svg)](docs/README.md) [![로컬 실행](docs/images/ui/run.svg)](#로컬-실행)

</div>

**약속한 날 서로의 쪽지를 열어 보는 비공개 추억 저금통**입니다. 친구나 가족과 함께 사진, 영상, 글을 모읍니다. 저금통이 열리면 서로의 기록에 댓글과 리액션을 남길 수 있습니다.

> **개인 프로젝트**　2026년 2월 시작 / 운영 중<br>
> Java 17 / Spring Boot 3.5 / React 19

<details>
<summary>담당한 일과 AI 활용 범위</summary>

기획부터 배포와 운영까지 혼자 맡았습니다. 데이터 모델과 API를 설계하고 사용자 화면을 구현했습니다. 개발 전 과정에서 AI 코딩 도구를 활용했습니다. 쪽지 공개 범위와 저금통 개봉 규칙을 정하고 실제 화면과 테스트 결과를 확인하며 개선했습니다.

</details>

## 주요 기술 성과

<div align="center">

[![로컬 500 VU 혼합 조회에서 엔티티 로딩 84.5% 감소](docs/images/ui/results.svg)](docs/LOCAL_READ_FIXES_2026-10-31.md) [![운영 읽기 API 최대 300 VU 시험에서 p95 85.01ms](docs/images/ui/latency.svg)](#성능-검증)

[조회 실험](docs/LOCAL_READ_FIXES_2026-10-31.md)　[부하 조건](#성능-검증)　[설계와 대안](docs/architecture/decisions.md)

</div>

| 어떻게 처리할까요? | 설계와 검증 |
| --- | --- |
| 정원 변경과 참여가 겹치면? | [잠금 순서](docs/architecture/decisions.md#1-남은-한-자리를-누가-가져갈까)<br>[동시성 검증](src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java) |
| 탈퇴한 방에서 채팅이 오면? | [권한 검사](docs/architecture/decisions.md#2-방에서-나간-사용자에게-다른-방의-알림은-보내야-할까)<br>[수신 테스트](src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java) |
| AI 생성 후 파일만 남으면? | [파일 정리](docs/architecture/decisions.md#3-ai-결과-파일과-db의-상태가-어긋나면-어떻게-복구할까)<br>[복구 검증](docs/WRITE_SAFETY_V48.md) |

### 종이 쪽지에서 시작한 저금통

소중한 사람과 1년 동안 쪽지를 모아 함께 열어 보기로 했습니다. 졸업 후 멀리 떨어져 지내면서 같은 저금통에 쪽지를 넣기가 어려워졌습니다.

> **멀리 떨어져 있어도 함께 추억을 모을 수 있다면 어떨까?**

상대가 어떤 순간을 적었을지 기다리는 즐거움을 지키고 싶었습니다. 그래서 [약속한 날까지는 각자 쓴 쪽지만 볼 수 있도록](docs/PROJECT_OVERVIEW.md#누가-어떤-기록을-볼-수-있나요) 설계했습니다.

## 서비스 미리보기

저금통을 만들고 친구를 초대해 추억을 모은 뒤 약속한 날 함께 열어 보세요. 각 장면을 누르면 크게 볼 수 있습니다.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>① 나만의 저금통 만들기</strong>
      <p><a href="docs/images/demos/design.webp"><img src="docs/images/demos/design.webp" width="100%" alt="돼지에서 토끼로 바꾼 뒤 3D로 회전하는 모습"></a></p>
      마음에 드는 동물을 고르고 드래그해 옆모습까지 확인합니다.
      <p><a href="docs/performance/3d/FINAL_DIRECT_3D_COMPARISON_2026-10-29.md">3D 전환 성능 비교 →</a></p>
    </td>
    <td width="50%" valign="top">
      <strong>② AI로 저금통 꾸미기</strong>
      <p><a href="docs/images/demos/ai.webp"><img src="docs/images/demos/ai.webp" width="100%" alt="꽃 그림의 손그림 원본과 3D 스타일 예시 비교"></a></p>
      그림이나 사진에 스타일을 입히고 원본과 번갈아 보며 고릅니다.
      <p><a href="docs/ai/AI_DESIGN_PLAN.md">AI 변환과 결과 저장 →</a></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>③ 소중한 사람 초대하기</strong>
      <p><a href="docs/images/demos/invite.webp"><img src="docs/images/demos/invite.webp" width="100%" alt="초대 링크 발급부터 초대장 수락까지"></a></p>
      링크를 받은 친구가 초대장을 열고 같은 저금통에 참여합니다.
      <p><a href="docs/architecture/decisions.md#1-남은-한-자리를-누가-가져갈까">참여와 정원 변경의 동시 처리 →</a></p>
    </td>
    <td width="50%" valign="top">
      <strong>④ 함께 추억 쌓기</strong>
      <p><a href="docs/images/demos/note.webp"><img src="docs/images/demos/note.webp" width="100%" alt="노을 사진을 첨부한 쪽지가 저금통에 들어가는 모습"></a></p>
      사진과 함께 그날의 이야기를 적고 미리 본 뒤 저금통에 넣습니다.
      <p><a href="#사진-한-장이-쪽지에-담기기까지">사진 업로드와 검증 →</a></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>⑤ 실시간으로 이야기하기</strong>
      <p><a href="docs/images/demos/chat.webp"><img src="docs/images/demos/chat.webp" width="100%" alt="채팅으로 노을 사진 이야기를 주고받는 모습"></a></p>
      개봉을 기다리는 동안에도 저금통에 참여한 사람끼리 대화를 나눕니다.
      <p><a href="#채팅을-구독한-뒤-방을-나가면">메시지 전달 전 권한 검사 →</a></p>
    </td>
    <td width="50%" valign="top">
      <strong>⑥ 약속한 날 함께 열기</strong>
      <p><a href="docs/images/demos/journey.webp"><img src="docs/images/demos/journey.webp" width="100%" alt="봄부터 겨울까지 기차로 여행한 뒤 전체 쪽지 열람"></a></p>
      기차 창밖으로 함께한 계절이 흐릅니다. 역에 도착하면 서로의 쪽지를 열어 봅니다.
      <p><a href="docs/PROJECT_OVERVIEW.md#자동-오픈-처리">개봉 시각과 자동 처리 →</a></p>
    </td>
  </tr>
</table>

실제 React 화면에 시연용 데이터를 넣어 촬영했습니다. AI 변환은 미리 준비한 스타일 예시를 사용했습니다. 초대, 파일 저장, 채팅은 로컬에서 서버 응답을 재현했습니다.

<details>
<summary>🎨 저금통 디자인 기능</summary>

- 그림판에서 직접 그리거나 사진을 불러와 AI 스타일을 적용합니다.
- 3D로 모양을 살펴보고 배경과 쪽지를 넣을 투입구를 정합니다.

</details>

<details>
<summary>💌 개봉 이후의 기능</summary>

- 전체 쪽지와 내가 넣은 쪽지를 나눠 보고 제목, 내용, 태그로 검색합니다.
- 이모지와 댓글로 마음을 전하고 ‘오늘의 추억’에서 지난 쪽지를 다시 만납니다.

</details>

<details>
<summary>🔐 계정과 저금통 관리</summary>

- 소셜 계정으로 로그인하고 초대코드의 유효 시간과 사용 횟수를 정합니다.
- 사용하지 않는 코드를 폐기하고 참여자와 권한을 관리합니다. 새 소식은 알림에서 확인합니다.

</details>

[전체 기능과 공개 범위 보기](docs/PROJECT_OVERVIEW.md)

---

## 시스템 구성

Vercel에서 내려받은 React 앱은 브라우저에서 실행됩니다. 쪽지를 읽거나 채팅을 할 때는 EC2의 Nginx를 거쳐 Spring Boot에 연결합니다. 사진을 올릴 때는 파일 본문과 업로드 요청이 서로 다른 경로로 이동합니다.

[![브라우저와 서버의 통신 경로 및 S3 직접 업로드](docs/images/system-architecture.svg)](docs/images/system-architecture.svg)

EC2에서는 Docker Compose로 Spring Boot와 MariaDB를 실행합니다. 인증 메일은 AWS SES, 이미지 심사는 Rekognition, 이미지 변환은 Cloudflare Workers AI가 담당합니다.

### 사진 한 장이 쪽지에 담기기까지

서버가 업로드를 예약한 뒤 브라우저에 임시 업로드 주소(Presigned URL)를 발급합니다. 브라우저가 사진을 S3에 전송하면 서버는 임시 파일의 정보와 내용을 검사하고 검증한 버전만 최종 경로에 복사합니다.

[![업로드 예약부터 S3 전송과 검증을 거쳐 쪽지에 첨부하는 네 단계](docs/images/note-upload.svg)](docs/images/note-upload.svg)

**파일 전송과 쪽지 등록은 별개의 작업입니다.** S3 검사와 복사는 DB 트랜잭션 밖에서 처리합니다. 검증이 끝나면 짧은 트랜잭션으로 업로드 행을 잠그고 완료 상태를 기록합니다. 사용자가 쪽지를 등록할 때 서버가 작성자와 파일 용도, 완료 상태를 다시 확인합니다.

[브라우저 업로드](frontend/src/features/note/useNoteAttachments.js)　[예약과 한도](src/main/java/shop/esjh/memoryjar/service/file/FileUploadReservationService.java)　[검증과 복사](src/main/java/shop/esjh/memoryjar/service/file/FileService.java)　[쪽지 첨부](src/main/java/shop/esjh/memoryjar/service/note/NoteAttachmentService.java)

### 채팅을 구독한 뒤 방을 나가면

브라우저는 `/ws`에 연결한 뒤 STOMP로 저금통별 채널을 구독합니다. 현재는 Spring Boot 한 대의 Simple Broker가 메시지를 전달합니다. 구독 이후에도 사용자가 나가거나 로그인 상태가 바뀔 수 있어 서버는 전달 직전에 권한을 다시 검사합니다.

[![참여 중이면 전달하고 탈퇴한 방은 차단하며 로그인 무효 시 연결 종료를 시도하는 흐름](docs/images/chat-authorization.svg)](docs/images/chat-authorization.svg)

[WebSocket 설정](src/main/java/shop/esjh/memoryjar/config/WebSocketConfig.java)　[메시지 전달 검사](src/main/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptor.java)

## 기술 스택

| 분&#8288;야 | 사용 기술 |
| --- | --- |
| **Backend** | ![Java 17](https://img.shields.io/badge/Java_17-27866D?style=flat&logo=openjdk&logoColor=white) ![Spring Boot 3.5](https://img.shields.io/badge/Spring_Boot_3.5-27866D?style=flat&logo=springboot&logoColor=white) ![Spring Security](https://img.shields.io/badge/Spring_Security-27866D?style=flat&logo=springsecurity&logoColor=white) ![Spring Data JPA](https://img.shields.io/badge/Spring_Data_JPA-27866D?style=flat&logo=spring&logoColor=white) |
| **인증과 실시간 통신** | ![OAuth2](https://img.shields.io/badge/OAuth2-27866D?style=flat&logoColor=white) ![JWT](https://img.shields.io/badge/JWT-27866D?style=flat&logoColor=white) ![WebSocket](https://img.shields.io/badge/WebSocket-27866D?style=flat&logoColor=white) ![STOMP](https://img.shields.io/badge/STOMP-27866D?style=flat&logoColor=white) |
| **Database** | ![MariaDB 10.11](https://img.shields.io/badge/MariaDB_10.11-327F84?style=flat&logo=mariadb&logoColor=white) ![Hibernate](https://img.shields.io/badge/Hibernate-27866D?style=flat&logo=hibernate&logoColor=white) ![Flyway](https://img.shields.io/badge/Flyway-327F84?style=flat&logo=flyway&logoColor=white) |
| **Test** | ![JUnit 5](https://img.shields.io/badge/JUnit_5-476A5A?style=flat&logo=junit5&logoColor=white) ![Mockito](https://img.shields.io/badge/Mockito-476A5A?style=flat&logoColor=white) ![Testcontainers](https://img.shields.io/badge/Testcontainers-476A5A?style=flat&logo=testcontainers&logoColor=white) ![H2](https://img.shields.io/badge/H2-476A5A?style=flat&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-476A5A?style=flat&logoColor=white) ![k6](https://img.shields.io/badge/k6-476A5A?style=flat&logo=k6&logoColor=white) |
| **Infra** | ![AWS EC2](https://img.shields.io/badge/AWS_EC2-14594C?style=flat&logoColor=white) ![AWS S3](https://img.shields.io/badge/AWS_S3-14594C?style=flat&logoColor=white) ![AWS SES](https://img.shields.io/badge/AWS_SES-14594C?style=flat&logoColor=white) ![Nginx](https://img.shields.io/badge/Nginx-14594C?style=flat&logo=nginx&logoColor=white) ![Docker Compose](https://img.shields.io/badge/Docker_Compose-14594C?style=flat&logo=docker&logoColor=white) |
| **CI/CD** | ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-14594C?style=flat&logo=githubactions&logoColor=white) ![GHCR](https://img.shields.io/badge/GHCR-14594C?style=flat&logo=github&logoColor=white) ![Vercel](https://img.shields.io/badge/Vercel-14594C?style=flat&logo=vercel&logoColor=white) |
| **이미지 처리** | ![AWS Rekognition](https://img.shields.io/badge/AWS_Rekognition-14594C?style=flat&logoColor=white) ![Cloudflare Workers AI](https://img.shields.io/badge/Cloudflare_Workers_AI-14594C?style=flat&logo=cloudflare&logoColor=white) |
| **Frontend** | ![React 19](https://img.shields.io/badge/React_19-327F84?style=flat&logo=react&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-327F84?style=flat&logo=javascript&logoColor=white) ![Vite 8](https://img.shields.io/badge/Vite_8-327F84?style=flat&logo=vite&logoColor=white) ![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS_4-327F84?style=flat&logo=tailwindcss&logoColor=white) |
| **그래픽** | ![Canvas](https://img.shields.io/badge/Canvas-327F84?style=flat&logoColor=white) ![Three.js](https://img.shields.io/badge/Three.js-2F8086?style=flat&logo=threedotjs&logoColor=white) ![Framer Motion](https://img.shields.io/badge/Framer_Motion-327F84?style=flat&logo=framer&logoColor=white) |

<details>
<summary>기술 선택의 이유와 제약</summary>

| 선&#8288;택 | 이유와 운영상 고려할 점 |
| --- | --- |
| JPA와 목록 전용 조회 | 변경은 엔티티로 처리하고 조회 빈도가 높은 목록은 필요한 값만 읽습니다. 카드 항목이 바뀌면 조회 정의도 함께 관리합니다. |
| MariaDB와 Flyway | 한 DB에서 참여 관계와 유일 제약을 관리합니다. 테이블 변경은 순서가 있는 마이그레이션으로 남기고 기존 데이터가 보존되는지 검사합니다. |
| WebSocket과 STOMP | 하나의 연결에서 저금통별 메시지와 개인 알림을 구독합니다. 연결이 살아 있는 도중에도 참여 권한은 변할 수 있습니다. |
| S3 Presigned URL | 파일 본문을 브라우저에서 S3로 직접 보냅니다. 서버에는 발급과 완료 사이에 중단된 요청을 추적하고 정리할 책임이 남습니다. |
| Testcontainers | 잠금과 마이그레이션을 MariaDB에서 재현합니다. Docker가 필요하므로 빠른 단위 테스트와 구분합니다. |

</details>

## 데이터 모델과 API

저금통 참여 관계는 `jar_members`에 기록합니다. 누가 어떤 쪽지를 남겼는지는 `notes`에 기록합니다. 이 두 관계를 구분하면 같은 저금통에서도 개봉 전에는 본인 기록을 보여 주고 개봉 후에는 참여자들이 함께 모은 기록을 보여줄 수 있습니다.

[![사용자와 저금통의 참여 관계, 쪽지와 첨부 파일, 댓글, 리액션을 연결하는 핵심 테이블](docs/images/core-erd.svg)](docs/images/core-erd.svg)

그림은 참여와 작성 흐름을 따라 주요 열만 보여줍니다. 저금통 소유자와 댓글 작성자는 `users`를 참조하고 답글은 `parent_comment_id`로 상위 댓글과 연결됩니다. [전체 테이블과 관계 보기](docs/ERD.md)

- [참여 관계](src/main/resources/db/migration/V6__create_jar_members.sql)는 `(jar_id, user_id)`를 유일하게 유지합니다. 서로 다른 사용자의 참여로 정원을 초과하는 경우는 서비스에서 별도로 검사합니다.
- [리액션](src/main/resources/db/migration/V15__create_note_reactions.sql)은 `(note_id, user_id)`당 한 건입니다. 첫 리액션을 동시에 누르면 아직 잠글 리액션이 없으므로 해당 쪽지 행을 먼저 잠급니다.

| 쪽지 API | 용도 |
| --- | --- |
| `POST /api/v1/jars/{jarId}/notes` | 새 쪽지 등록 |
| `GET /api/v1/jars/{jarId}/notes/mine` | 내가 넣은 쪽지 조회 |
| `GET /api/v1/jars/{jarId}/notes` | 개봉한 저금통의 전체 쪽지 조회 |
| `GET /api/v1/jars/{jarId}/notes/{noteId}` | 접근 권한이 있는 쪽지 상세 조회 |

[컨트롤러](src/main/java/shop/esjh/memoryjar/controller/note/NoteController.java)　[API 명세](docs/API.md)　[요청과 응답 DTO](docs/DTO.md)　[AI 디자인 초안 API](docs/API.md#디자인과-ai)

## 백엔드 설계

같은 데이터에 여러 요청이 겹치거나 권한이 바뀌면 **어떤 시점의 상태로 판단하는지**가 결과를 바꿉니다. 아래 두 사례는 각각 DB 변경 직전과 메시지 전달 직전에 상태를 확인한 이유를 보여줍니다. [설계 대안과 검증 기록](docs/architecture/decisions.md)

### 정원을 줄이는 순간 다른 사람이 참여하면 어떻게 될까?

정원이 4명인 저금통에 3명이 참여하고 있습니다. 관리자가 정원을 3명으로 줄이는 순간 한 명이 더 들어오면 어떻게 될까요? 두 요청이 모두 기존 인원을 기준으로 승인되면 정원은 3명인데 참여자는 4명이 됩니다.

<details>
<summary>잠금 순서와 동시 요청 테스트</summary>

**정원 변경과 참여 신청이 같은 행을 잠그도록 했습니다.**

두 요청 모두 저금통 행에 쓰기 잠금을 얻은 뒤 현재 인원과 정원을 확인합니다. 정원을 먼저 줄였다면 새 참여 요청을 거절합니다. 친구가 먼저 참여했다면 현재 인원보다 적은 수로 정원을 줄일 수 없습니다. 같은 저금통에 요청이 몰리면 잠금 대기가 생길 수 있습니다.

첫 리액션도 같은 원리를 적용합니다. 아직 리액션 행이 없으므로 상위 쪽지 행을 잠그고 기존 반응을 조회합니다. 같은 이모지를 다시 누르면 취소되는 동작은 유지했습니다.

MariaDB에서 첫 리액션의 동시 요청을 검증하고 정원 축소와 초대 참여가 겹치는 테스트를 6회 반복했습니다.

[리액션 구현](src/main/java/shop/esjh/memoryjar/service/note/NoteReactionService.java) | [정원 처리](src/main/java/shop/esjh/memoryjar/service/jar/JarService.java) | [동시성 테스트](src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java)

</details>

### 탈퇴한 방의 채팅만 차단하고 개인 알림은 어떻게 유지할까?

한 연결에 여러 방의 구독과 개인 알림이 함께 있습니다. 특정 방을 나갔다는 이유로 연결 전체를 닫으면 다른 저금통의 소식까지 끊깁니다.

<details>
<summary>개인 알림을 유지하는 권한 검사</summary>

**참여 권한과 로그인 유효성을 구분했습니다.**

저금통 채널로 메시지를 보내기 전에 수신자의 세션과 멤버십을 함께 조회합니다. 방에서 나간 사용자에게는 해당 메시지를 보내지 않습니다. 로그인 자체가 무효라면 다른 구독도 보호해야 하므로 연결 종료를 시도합니다.

비밀번호를 재설정하면 기존 `Refresh Token`을 폐기하고 세션 버전을 바꿉니다. [전달 권한 테스트](src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java)에서는 개인 채널이 유지되는 경우와 기존 구독 전체가 차단되는 경우를 나눠 확인했습니다.

[전달 권한 검사](src/main/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptor.java) | [세션 검사](src/main/java/shop/esjh/memoryjar/jwt/SessionValidityService.java) | [통합 테스트](src/test/java/shop/esjh/memoryjar/service/SessionAndChatConcurrencyIntegrationTest.java)

</details>

## 파일 복구와 댓글 처리

### AI 변환 실패 후 S3 파일 삭제까지 실패하면 어떻게 할까?

AI 이미지 생성 중에 오류가 발생하면 S3에 파일만 남을 수 있습니다. DB 트랜잭션을 롤백해도 S3에 전송된 파일은 사라지지 않으므로 삭제에 실패한 파일을 다시 찾을 수 있도록 키를 기록합니다.

<details>
<summary>파일 정리 절차 절차</summary>

**문제 — 이미지 파일과 DB 기록이 따로 저장됨**

S3에는 이미지가 올라갔지만 DB에는 생성 결과가 저장되지 않을 수 있습니다. 이때 사용하지 않는 파일을 삭제하는 요청까지 실패하면 파일이 그대로 남습니다.

**설계 — 삭제할 파일을 잊지 않도록 먼저 기록**

업로드 전에 파일의 위치를 나타내는 키를 DB에 기록하고 삭제가 성공한 시각도 남깁니다. 바로 삭제하지 못한 파일은 정리 스케줄러가 기록을 보고 다시 처리합니다.

업로드 완료 여부가 불확실하면 삭제를 잠시 미룹니다. 삭제 직전에는 실패 상태와 파일 키를 다시 확인해 정상적으로 생성된 파일을 보호합니다.

DB 작업을 오래 붙잡지 않도록 외부 파일 요청은 DB 트랜잭션 밖에서 처리합니다. 파일 정리 작업도 별도 스케줄러로 분리해 자동 오픈과 로그인 상태 확인 작업에 미치는 영향을 줄였습니다.

**검증 — 삭제 재시도와 정상 파일 보호 확인**

실패 후 삭제 재시도와 정상 생성 파일 보호를 테스트했습니다. 실제 MariaDB에서는 파일 정리 기록을 추가한 **DB 구조 변경(V47→V48)**이 기존 데이터를 유지하며 적용되는지 확인했습니다.

[생성 처리](src/main/java/shop/esjh/memoryjar/service/ai/JarAiGenerationService.java) | [정리 처리](src/main/java/shop/esjh/memoryjar/service/ai/AiDraftCleanupService.java) | [V48 검증 기록](docs/WRITE_SAFETY_V48.md)

</details>

### 답글이 1,100단계까지 이어지면 어떻게 조회하고 삭제할까?

오래된 답글을 알림으로 열면 화면에는 상위 댓글도 함께 보여야 합니다. 화면에 추가한 상위 댓글은 페이지 기준에서 제외하고 일반 조회의 마지막 ID로 다음 페이지를 이어 갑니다.

<details>
<summary>댓글 커서와 일괄 삭제 방식</summary>

**문제 — 댓글이 늘수록 한 번에 처리할 일이 많아짐**

댓글 전체를 한꺼번에 읽고 작성자 정보도 각각 조회하면 DB 요청이 늘어납니다. 답글 안의 답글을 계속 따라가는 재귀 처리도 깊이가 커질수록 부담이 됩니다.

**설계 — 읽을 범위를 나누고 깊은 답글은 반복 처리**

마지막으로 읽은 댓글 ID를 기준으로 다음 댓글을 가져오는 커서 조회를 사용합니다. 작성자 정보도 함께 읽어 추가 조회를 줄였습니다.

알림에서 특정 답글로 이동할 때 필요한 상위 댓글을 추가하더라도 다음 페이지의 기준은 일반 조회 결과로 유지해 중간 댓글을 건너뛰지 않도록 했습니다.

하위 답글 삭제는 재귀 대신 **최대 500개 ID씩** 나눠 반복 처리합니다.

**검증 — 깊은 답글에서도 조회와 삭제 확인**

MariaDB에서 **1,100단계 답글**의 페이지 조회와 삭제를 확인했습니다. 프론트 로직 테스트에서는 **10,000단계 답글**의 개수 계산과 경로 탐색을 검증했습니다.

[댓글 처리](src/main/java/shop/esjh/memoryjar/service/note/NoteCommentService.java) | [프론트 페이지와 트리 처리](frontend/src/features/jarDetail/utils/commentPaging.mjs) | [조회 테스트](src/test/java/shop/esjh/memoryjar/service/WriteSafetyQuerySmokeTest.java)

</details>

---

## 성능 검증

저금통 목록과 상세 화면 및 쪽지 목록을 조회할 때 서버가 읽는 데이터의 양을 살펴봤습니다. 3D 보기에서는 사진이 나타날 때까지 걸리는 시간을 측정했습니다. 두 실험은 각각 다른 조건에서 로컬로 진행했습니다.

![서로 다른 로컬 실험 두 건. 조회당 엔티티 로딩 14.20개에서 2.20개, 3D 반복 전환 중앙값 3,243ms에서 1,002ms](docs/images/measurements.svg)

**목록을 그리는 데 쪽지와 작성자 엔티티가 모두 필요할까?**<br>
목록 카드에 필요한 필드를 [전용 조회 결과](src/main/java/shop/esjh/memoryjar/repository/note/NoteListRow.java)로 읽고 요청 안에서 중복되던 JWT 검증을 한 번으로 줄였습니다. 로컬에서 가상 사용자 500명이 저금통 목록, 저금통 상세, 쪽지 목록을 조회하도록 했습니다. 조회 한 건당 평균 엔티티 로딩 수는 **14.20개에서 2.20개로 84.5% 감소**했습니다. 이 비율은 응답 시간이나 메모리 절감률을 뜻하지 않습니다.

[원인 분석](docs/LOCAL_READ_DIAGNOSIS_2026-10-30.md)　[측정 조건과 회귀 검사](docs/LOCAL_READ_FIXES_2026-10-31.md)　[조회 코드](src/main/java/shop/esjh/memoryjar/repository/note/NoteRepository.java)

**같은 사진으로 3D 보기를 반복하면 얼마나 기다릴까?**<br>
동일한 사진과 윤곽, 배치 조건으로 과거 버전과 수정본을 로컬에서 비교했습니다. 버전별 반복 전환 10회의 중앙값은 **3.243초에서 1.002초로 69.1% 감소**했습니다. 버전마다 12회 측정했고 새 화면에서 처음 전환한 2회는 반복 전환 중앙값에서 제외했습니다.

[3D 전환 실험과 원시 기록](docs/performance/3d/FINAL_DIRECT_3D_COMPARISON_2026-10-29.md)

<details>
<summary><b>운영 읽기 API 부하 시험</b>　최대 300 VU / 12,813건 / 실패율 0% / p95 85.01ms</summary>

2026년 9월 30일 k6 콘솔에 기록된 결과입니다. 전체 요청의 95%가 85.01ms 안에 응답했습니다. 300 VU는 부하 도구의 최대 가상 사용자 수입니다.

- **부하 패턴:** 30초 상승 → 2분 유지 → 30초 하강. 요청 사이에는 2~5초의 생각 시간을 두었습니다.
- **추가 지표:** 전체 평균 69.92 req/s, 평균 응답 43.03ms, p99 275.10ms입니다. 요청 속도는 상승/하강 구간을 포함한 전체 평균입니다.
- **검증 범위:** 인증 쿠키를 공유하는 GET 시나리오입니다. 쓰기 요청, AI 생성, WebSocket 전체 처리량이나 장시간 혼합 부하로 일반화하지 않습니다.
- **기록 범위:** 공유된 k6 콘솔 결과를 요약했으며 원시 결과 파일은 저장소에 포함되어 있지 않습니다.

[📈 k6 읽기 시나리오](k6/user-journey-read.js)

</details>

## 테스트 전략

쓰기 정합성, 조회, 세션, 메시지 전달을 다룬 백엔드 테스트 40건과 프론트엔드 단위 테스트 396건이 통과했습니다. 프론트엔드 프로덕션 빌드도 성공했습니다. 브라우저에서는 시연용 데이터로 저금통 제작부터 개봉과 쪽지 탐색까지 확인했습니다.

| 검증 대상 | 테스트 코드 |
| --- | --- |
| 정원 변경, 동시 참여, 리액션 | [쓰기 정합성 25건](src/test/java/shop/esjh/memoryjar/service/WriteSafetyIntegrationTest.java) |
| 조회 결과와 페이지 처리 | [조회 검증 3건](src/test/java/shop/esjh/memoryjar/service/WriteSafetyQuerySmokeTest.java) |
| 로그인 갱신과 폐기, 채팅 동시 처리 | [세션 통합 검증 7건](src/test/java/shop/esjh/memoryjar/service/SessionAndChatConcurrencyIntegrationTest.java) |
| 탈퇴, 로그인 만료, 개인 알림 유지 | [전달 권한 5건](src/test/java/shop/esjh/memoryjar/config/WebSocketDeliveryAuthorizationInterceptorTest.java) |
| PC와 모바일 사용자 흐름 | [제작](frontend/tests/creation-shelf.browser.cjs)　[개봉](frontend/tests/jar-opening.browser.cjs)　[쪽지 탐색](frontend/tests/user-state.browser.cjs) |

[검증 절차와 준비 사항](docs/LOCAL_DEVELOPMENT.md)　[기존 MariaDB 및 마이그레이션 검증 기록](docs/WRITE_SAFETY_V48.md)

## 배포와 복구

[![검증한 JAR로 이미지를 만들고 EC2에서 배포 결과를 확인하는 흐름](docs/images/deployment-pipeline.svg)](docs/images/deployment-pipeline.svg)

서버 변경이 있으면 테스트를 통과한 JAR로 이미지를 만들고 GHCR에 게시합니다. EC2에서는 배포 명세에 기록한 이미지 digest를 확인해 API 컨테이너를 교체합니다. 프론트엔드는 Vercel에서 별도로 배포합니다.

<details>
<summary>변경 범위 판단과 배포 실패 시 복구 절차</summary>

### 1. 변경 범위별 검증

`main`에 푸시하면 프론트엔드 빌드와 브라우저 테스트, 보안 검사를 실행합니다.
마지막 게시 워크플로 성공 시점부터 서버 코드나 배포 경로에 변경이 있으면 Java 17에서
`./gradlew test bootJar`와 배포 안전 검사를 실행합니다. 비교 기준이 없을 때도 서버를 검사합니다.

### 2. 검증한 JAR로 이미지 게시

CI에서는 검사한 JAR를 Dockerfile의 prebuilt 단계에 전달합니다. 빌드한 이미지를
`ghcr.io/dlawhd/memory_jar`에 `latest`와 `sha-<커밋>` 태그로 게시하고 저장소, 커밋, 이미지 digest를 배포 명세에 기록합니다.

### 3. 운영 반영과 복구

실제로 이미지 게시가 성공한 경우에만 EC2 실행기가 배포 명세와 현재 저장소 및 커밋을 대조합니다.
실행 중인 배포는 취소하지 않습니다. 실행기에서 임시 Docker 인증으로 명세에 기록한 digest의 이미지를 받고
API만 교체합니다. 교체 후 내부 상태, DB 유지 여부, CSRF 응답 등을 확인합니다.
검증에 실패하면 안전 조건을 확인하고 이전 로컬 이미지로 복구를 시도합니다. 단일 API 교체 중에는 잠시 요청이 실패할 수 있습니다.

프론트엔드는 Vercel에서 별도로 배포합니다. 문서만 바꿔 이미지 게시가 생략되면 현재 API 커밋은 최신 문서 커밋과 다를 수 있습니다.
[저장소 이전 기록과 복구 절차](docs/repository-migration/README.md)

[📦 검증과 이미지 게시 워크플로](.github/workflows/publish-ghcr.yml) | [🚢 운영 배포 워크플로](.github/workflows/deploy.yml) | [🐳 다단계 Dockerfile](Dockerfile) | [🧪 로컬 검증 방법](docs/LOCAL_DEVELOPMENT.md#먼저-코드-검증하기)

</details>

## 로컬 실행

<details>
<summary>개발 환경 준비와 테스트 명령 보기</summary>

JDK 17, Node.js 22.12 이상, npm과 Docker를 준비합니다. 아래 명령은 저장소 루트에서 시작하며 운영 인증정보 없이 빌드와 테스트를 실행합니다.

```bash
./gradlew test bootJar
cd frontend
npm ci
npm run test:unit
npm run build
```

Windows PowerShell에서는 첫 명령을 `.\gradlew.bat test bootJar`로 실행합니다. Google Chrome이 설치되어 있으면 `frontend`에서 `npm run test:browser`로 브라우저 동작을 확인할 수 있습니다.

전체 서비스를 구동하려면 개발용 MariaDB와 외부 서비스 설정이 필요합니다. [백엔드와 DB 설정](docs/LOCAL_DEVELOPMENT.md)　[프론트엔드 실행](frontend/README.md)

</details>

### 코드를 읽는 순서

| 관심 영역 | 시작 위치 |
| --- | --- |
| API 처리와 저장 | [Controller](src/main/java/shop/esjh/memoryjar/controller) → [Service](src/main/java/shop/esjh/memoryjar/service) → [Repository](src/main/java/shop/esjh/memoryjar/repository) |
| 저금통 만들기와 열어 보기 | [디자인](frontend/src/features/jarDesign) → [상세와 개봉](frontend/src/features/jarDetail) |
| 변경 이력과 설계 이유 | [DB 마이그레이션](src/main/resources/db/migration)　[리팩터링 기록](docs/refactoring/README.md)　[배포 안전장치](docs/DEPLOYMENT_SAFETY.md) |

## 운영하면서 배운 점

조회가 느려졌을 때 처음에는 DB 연결 대기에 주목했습니다. 하지만 연결 풀을 늘려도 기대한 만큼 나아지지 않았고 부하를 만드는 도구의 CPU 제한도 결과에 영향을 주고 있었습니다. 그래서 부하 도구의 자원 조건을 고정하고 요청 하나를 처리하는 동안 실제로 몇 개의 엔티티를 읽는지 비교했습니다.

다음 검증 과제는 읽기와 쓰기가 장시간 섞일 때의 잠금 대기와 지연입니다. 현재 API를 한 대씩 교체하는 동안에는 요청이 잠시 실패할 수 있고 서버를 여러 대로 늘리려면 인스턴스 사이에서 채팅 구독과 메시지를 공유할 방법도 필요합니다.

---

<div align="center">

[![서비스 열기](docs/images/ui/open.svg)](https://esjh.shop) [![기술 문서](docs/images/ui/docs.svg)](docs/README.md) [![맨 위로](docs/images/ui/top.svg)](#memory-jar)

</div>
