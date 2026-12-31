// 가입 이메일이 바뀌면 이전 인증 상태와 계정 안내를 함께 지운다.
import { useState } from "react";
import { tabStorage } from "../../browserStorage.mjs";
import {
  sendSignupEmailVerification, confirmSignupEmailVerification, getAuthErrorMessage,
} from "../../api/authApi";
import { useOAuthRedirectState } from "./useOAuthRedirectState";
import { useVerificationTimers } from "./useVerificationTimers";
import { verificationDeadline, normalizeLoginMethods } from "./verification.mjs";

export function useSignupEmail(setGuideMessage) {
  // 인증번호를 받을 이메일
  const [email, setEmail] = useState("");

  /*
   * 이메일 인증번호 발송 상태
   *
   * idle
   * → 아직 발송하지 않음
   *
   * sending
   * → 서버/AWS SES가 현재 메일을 보내는 중
   *
   * sent
   * → 정상적으로 발송 완료
   *
   * error
   * → 발송 실패
   */
  const [emailSendStatus, setEmailSendStatus] = useState("idle");

  /*
   * 이메일 입력칸 아래에 표시할
   * 발송 성공/실패 문구
   */
  const [emailSendMessage, setEmailSendMessage] = useState("");

  /*
   * 인증번호가 만료되는 실제 시각.
   *
   * Date.now()처럼 밀리초 숫자로 보관한다.
   */
  const {
    verificationRemainingSeconds, resendRemainingSeconds,
    checks, startVerification, clearVerification, resetTimers,
  } = useVerificationTimers();

  // 사용자가 이메일로 받은 6자리 인증번호
  const [verificationCode, setVerificationCode] = useState("");

  /*
   * 이메일 인증번호 확인 상태
   *
   * idle
   * → 아직 인증번호 확인을 하지 않음
   *
   * verifying
   * → 서버에서 인증번호를 확인하는 중
   *
   * verified
   * → 인증 성공
   *
   * error
   * → 인증번호가 틀렸거나 만료됨
   */
  const [verificationStatus, setVerificationStatus] = useState("idle");

  /*
   * 인증번호 입력칸 아래에 보여줄
   * 인증 성공 / 실패 메시지
   */
  const [verificationMessage, setVerificationMessage] = useState("");

  /*
   * 이메일 인증에 성공하면
   * 서버가 내려주는 1회성 회원가입 토큰.
   *
   * 실제 회원가입 API를 호출할 때:
   *
   * {
   *   loginId,
   *   password,
   *   nickname,
   *   email,
   *   verificationToken
   * }
   *
   * 형태로 함께 보낸다.
   *
   * 이 값이 있어야
   * "실제로 이메일 인증을 완료한 사람"인지
   * 서버가 확인할 수 있다.
   */
  const [verificationToken, setVerificationToken] = useState("");

  /*
   * =========================================================
   * 기존 계정 로그인 방법
   * =========================================================
   *
   * 이메일 인증번호까지 성공한 뒤
   * 서버가 이 이메일이 기존 계정인지 알려준다.
   *
   * false
   * → 신규 사용자
   *
   * true
   * → 이미 Memory Jar에서 사용 중인 이메일
   */
  const [existingAccount, setExistingAccount] = useState(false);

  /*
   * 기존 계정에서 사용할 수 있는 로그인 방법.
   *
   * 예:
   *
   * ["NAVER"]
   *
   * ["LOCAL", "GOOGLE"]
   *
   * ["NAVER", "GOOGLE", "KAKAO"]
   */
  const [existingLoginMethods, setExistingLoginMethods] = useState([]);

  /*
   * 기존 계정 안내에서
   * 어느 OAuth 로그인 화면으로 이동 중인지 저장한다.
   *
   * null
   * → 이동 중 아님
   *
   * "naver"
   * "google"
   * "kakao"
   * → 해당 Provider로 이동 중
   */
  const [redirectingProvider, setRedirectingProvider] = useOAuthRedirectState();

  /*
   * 이메일 인증은 인증번호 확인 성공뿐 아니라
   * 서버에서 받은 verificationToken까지
   * 존재해야 진짜 완료로 판단한다.
   */
  const isEmailVerified =
    verificationStatus === "verified" &&
    Boolean(verificationToken);

  /*
   * 이메일이 바뀌거나
   * 새로운 인증번호를 다시 받으면
   * 이전 이메일의 기존 계정 판별 결과를 지운다.
   *
   * 예:
   *
   * A 이메일 → NAVER 기존 계정
   *
   * 그 뒤 B 이메일로 변경
   *
   * 이때 A 이메일의 NAVER 정보가
   * B 이메일 화면에 남아 있으면 안 된다.
   */
  function resetExistingAccountInfo() {
    setExistingAccount(false);
    setExistingLoginMethods([]);
    setRedirectingProvider(null);
  }

  function handleEmailChange(event) {
    const nextEmail =
      event.target.value;

    checks.begin("verify");
    checks.begin("send");
    setEmail(nextEmail);

    /*
     * 이메일 주소 자체가 바뀌었다면
     * 이전 이메일로 받은 인증번호는 더 이상 유효한
     * 화면 상태로 취급하면 안 된다.
     */
    setEmailSendStatus("idle");
    setEmailSendMessage("");

    /*
     * 기존 만료 타이머 초기화
     */
    resetTimers();

    /*
     * 이전 이메일에서 받은 인증번호도 지운다.
     */
    setVerificationCode("");

    /*
     * 이전 이메일에 대한 인증 완료 상태와
     * 회원가입용 verificationToken도 모두 제거한다.
     */
    setVerificationStatus("idle");
    setVerificationMessage("");
    setVerificationToken("");

    /*
     * 이메일이 달라졌으므로
     * 이전 이메일의 계정 정보도 모두 무효화한다.
     */
    resetExistingAccountInfo();

    setGuideMessage("");
  }

  function handleCodeChange(event) {
    /*
     * 숫자만 최대 6자리까지 입력
     */
    const onlyNumbers =
      event.target.value
        .replace(/\D/g, "")
        .slice(0, 6);

    checks.begin("verify");
    setVerificationCode(onlyNumbers);

    /*
     * 사용자가 번호를 다시 수정하고 있다면
     * 이전 실패 문구는 지워준다.
     *
     * 이미 인증 완료된 상태에서는 input 자체가
     * 아래에서 disabled 되기 때문에 이 코드가 실행되지 않는다.
     */
    if (
      verificationStatus !==
      "verified"
    ) {
      setVerificationStatus("idle");
      setVerificationMessage("");
      setVerificationToken("");
    }

    setGuideMessage("");
  }

  /*
   * 이메일 인증번호 실제 발송
   *
   * 사용자가 [인증번호 받기] 버튼을 누르면:
   *
   * 1. 이메일 형식 확인
   * 2. 백엔드 API 호출
   * 3. 백엔드에서 인증번호 생성
   * 4. AWS SES 발송
   * 5. 서버가 내려준 expiresAt을 이용해 타이머 시작
   */
  async function handleSendVerificationCode() {
    const isCurrent = checks.begin("send");
    /*
     * Memory Jar에서는 이메일도
     * 앞뒤 공백 제거 + 소문자 형태로 통일해서 사용한다.
     */
    const normalizedEmail =
      email
        .trim()
        .toLowerCase();

    if (!normalizedEmail) {
      setEmailSendStatus("error");

      setEmailSendMessage("인증번호를 받을 이메일을 입력해 주세요.");

      return;
    }

    /*
     * 프론트의 1차 이메일 형식 검사.
     *
     * 최종 검증은 백엔드의 @Email에서도
     * 다시 수행되기 때문에 이 검사가 보안의 전부는 아니다.
     *
     * 화면에서 명백한 오타를 빠르게 알려주는 역할이다.
     */
    const emailPattern =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
      !emailPattern.test(
        normalizedEmail
      )
    ) {
      setEmailSendStatus("error");

      setEmailSendMessage("이메일 형식을 확인해 주세요.");

      return;
    }

    /*
     * 화면의 이메일도 정규화된 값으로 맞춘다.
     */
    setEmail(normalizedEmail);

    /*
     * 새로운 인증번호를 요청하므로
     * 이전 인증번호와 이전 만료시간은 모두 무효화한다.
     */
    checks.begin("verify");
    setVerificationCode("");

    /*
     * 새로운 인증번호를 요청했다는 것은
     * 이전 인증 성공 결과 역시 더 이상 사용하지 않는다는 뜻이다.
     */
    setVerificationStatus("idle");
    setVerificationMessage("");
    setVerificationToken("");

    /*
     * 새로운 이메일 인증을 시작하므로
     * 이전 계정 판별 결과를 제거한다.
     */
    resetExistingAccountInfo();

    /*
     * 이전 인증번호의 5분 타이머도 종료한다.
     *
     * 새 번호 발송에 성공하면
     * 서버가 내려준 새로운 expiresAt으로 다시 시작한다.
     */
    clearVerification();

    setEmailSendStatus("sending");

    setEmailSendMessage("인증번호를 보내고 있어요.");

    setGuideMessage("");

    try {
      /*
       * 실제 API 호출
       *
       * POST /api/v1/auth/email-verifications
       */
      const result = await sendSignupEmailVerification(normalizedEmail);
      if (!isCurrent()) return;

      /*
       * 응답 예:
       *
       * {
       *   email: "user@example.com",
       *   expiresAt: "2026-08-28T16:30:00"
       * }
       */
      const expiresAt = verificationDeadline(result);

      setEmailSendStatus("sent");

      setEmailSendMessage(
        `${result?.email ?? normalizedEmail}로 인증번호를 보냈어요. 메일함을 확인해 주세요.`
      );

      /*
       * 서버가 알려준 실제 만료 시각 저장.
       *
       * 공통 타이머가 서버 시각을 기준으로
       * 5분 타이머를 시작한다.
       */
      startVerification(expiresAt);
    } catch (error) {
      if (!isCurrent()) return;
      setEmailSendStatus("error");

      setEmailSendMessage(
        getAuthErrorMessage(
          error,
          "인증번호를 보내지 못했어요. 잠시 후 다시 시도해 주세요."
        )
      );
    }
  }

  /*
   * 이메일 인증번호 실제 확인
   *
   * 사용자가 이메일로 받은 6자리 번호를
   * 백엔드에 보내서 실제로 맞는지 검사한다.
   *
   * 성공하면:
   *
   * 1. verificationToken을 받는다.
   * 2. 기존 계정인지 확인한다.
   * 3. 기존 계정이면 로그인 방법을 저장한다.
   */
  async function handleConfirmVerificationCode() {
    const isCurrent = checks.begin("verify");

    /*
     * 이메일은 앞뒤 공백 제거 + 소문자로 통일한다.
     */
    const normalizedEmail =
      email
        .trim()
        .toLowerCase();

    /*
     * =========================================================
     * 1. 인증번호 발송 여부 확인
     * =========================================================
     */
    if (
      emailSendStatus !== "sent"
    ) {

      setVerificationStatus("error");

      setVerificationMessage("먼저 이메일 인증번호를 받아 주세요.");

      return;
    }

    /*
     * =========================================================
     * 2. 인증번호 만료 여부 확인
     * =========================================================
     */
    if (
      verificationRemainingSeconds <= 0
    ) {

      setVerificationStatus("error");

      setVerificationMessage("인증번호가 만료됐어요. 인증번호를 다시 받아 주세요.");

      return;
    }

    /*
     * =========================================================
     * 3. 인증번호 형식 확인
     * =========================================================
     *
     * 정확히 숫자 6자리만 허용한다.
     */
    if (
      !/^\d{6}$/.test(
        verificationCode
      )
    ) {

      setVerificationStatus("error");

      setVerificationMessage("이메일로 받은 인증번호 6자리를 입력해 주세요.");

      return;
    }

    /*
     * =========================================================
     * 4. 서버 확인 시작
     * =========================================================
     */
    setVerificationStatus("verifying");

    setVerificationMessage("인증번호를 확인하고 있어요.");

    setGuideMessage("");

    try {

      /*
       * =======================================================
       * 실제 이메일 인증 API 호출
       * =======================================================
       *
       * POST
       * /api/v1/auth/email-verifications/confirm
       *
       * 응답 예:
       *
       * {
       *   verificationToken: "...",
       *   existingAccount: true,
       *   loginMethods: ["NAVER"]
       * }
       */
      const result =
        await confirmSignupEmailVerification({
          email:
            normalizedEmail,

          code:
            verificationCode,
        });
      if (!isCurrent()) return;

      /*
       * =======================================================
       * 5. verificationToken 확인
       * =======================================================
       */
      const token =
        result?.verificationToken;

      /*
       * 인증 성공 응답인데
       * 회원가입용 토큰이 없다면
       * 정상 완료로 처리하지 않는다.
       */
      if (!token) {

        throw new Error(
          "이메일 인증 토큰을 확인하지 못했어요."
        );
      }

      /*
       * =======================================================
       * 6. 기존 계정 여부 확인
       * =======================================================
       *
       * true
       * → 이미 가입된 이메일
       *
       * false
       * → 신규 회원가입 가능
       */
      const accountAlreadyExists =
        result?.existingAccount ===
        true;

      /*
       * loginMethods가 배열인지 확인한다.
       *
       * 서버 응답에 문제가 있어도
       * 화면이 깨지지 않도록
       * 기본값은 빈 배열로 사용한다.
       */
      const normalizedLoginMethods = normalizeLoginMethods(result?.loginMethods);

      /*
       * 기존 계정 여부 저장
       */
      setExistingAccount(accountAlreadyExists);

      /*
       * NAVER / GOOGLE / KAKAO / LOCAL
       * 로그인 방법 저장
       */
      setExistingLoginMethods(normalizedLoginMethods);

      /*
       * =======================================================
       * 7. 이메일 인증 성공 처리
       * =======================================================
       */
      setVerificationStatus("verified");

      setVerificationMessage(
        accountAlreadyExists
          /*
           * 기존 사용자는 새 계정을 만들지 않고
           * 아래에 표시되는 기존 로그인 방법으로 이동한다.
           */
          ? "이메일 인증이 완료됐어요. 기존 로그인 방법을 이용해 주세요."

          /*
           * 신규 사용자는 회원가입을 계속 진행한다.
           */
          : "이메일 인증이 완료됐어요."
      );

      /*
       * 신규 회원가입에 사용할
       * 일회성 verificationToken 저장
       *
       * 기존 계정에서는 실제 회원가입 버튼이 숨겨지지만,
       * 인증 결과 자체는 정상적으로 보관한다.
       */
      setVerificationToken(token);

    } catch (error) {
      if (!isCurrent()) return;

      /*
       * =======================================================
       * 인증 실패
       * =======================================================
       */

      setVerificationStatus("error");

      /*
       * 실패한 인증 토큰을
       * 화면 상태에 남겨두면 안 된다.
       */
      setVerificationToken("");

      /*
       * 이전 계정 판별 결과 역시
       * 더 이상 신뢰하지 않는다.
       */
      resetExistingAccountInfo();

      setVerificationMessage(
        getAuthErrorMessage(
          error,
          "인증번호를 확인하지 못했어요. 번호를 다시 확인해 주세요."
        )
      );
    }
  }

  /*
   * =========================================================
   * 기존 소셜 계정으로 로그인 이동
   * =========================================================
   *
   * 이메일 인증 후 기존 계정으로 확인되면:
   *
   * NAVER
   * GOOGLE
   * KAKAO
   *
   * 중 사용자가 실제 연결해 둔 Provider로 이동한다.
   */
  function handleExistingOAuthLogin(
    provider
  ) {

    /*
     * naver / google / kakao 형태로 통일한다.
     */
    const normalizedProvider =
      String(provider ?? "")
        .trim()
        .toLowerCase();

    /*
     * 예상하지 못한 Provider로
     * OAuth 주소를 만들지 않도록 방어한다.
     */
    if (
      ![
        "naver",
        "google",
        "kakao",
      ].includes(
        normalizedProvider
      )
    ) {

      setGuideMessage("지원하지 않는 로그인 방법이에요.");

      return;
    }

    /*
     * Home.jsx와 동일한
     * 백엔드 주소 환경변수를 사용한다.
     */
    const backendUrl =
      import.meta.env
        .VITE_API_BASE_URL
        ?.replace(
          /\/+$/,
          ""
        );

    if (!backendUrl) {

      setGuideMessage("로그인 서버 주소를 확인하지 못했어요.");

      return;
    }

    /*
     * 다른 Provider 버튼을
     * 연속으로 누르지 못하게 한다.
     */
    setRedirectingProvider(normalizedProvider);

    setGuideMessage("");

    /*
     * 로그인에 성공한 뒤에는
     * 저금통 목록으로 이동하도록 기본 목적지를 저장한다.
     */
    tabStorage.setItem(
      "postLoginRedirect",
      "/jars"
    );

    /*
     * Spring Security OAuth2 로그인 시작.
     *
     * 예:
     *
     * https://api.esjh.shop
     * /oauth2/authorization/naver
     */
    window.location.href =
      `${backendUrl}` +
      `/oauth2/authorization/${normalizedProvider}`;
  }

  // 인증 토큰은 가입 제출에만 사용하고 입력 컴포넌트에는 넘기지 않는다.
  return {
    email, verificationStatus, verificationToken, isEmailVerified, existingAccount,
    fields: {
      email, handleEmailChange, handleSendVerificationCode, emailSendStatus, emailSendMessage,
      resendRemainingSeconds, verificationRemainingSeconds, verificationCode, handleCodeChange,
      handleConfirmVerificationCode, verificationStatus, verificationMessage, isEmailVerified,
      existingAccount, existingLoginMethods, handleExistingOAuthLogin, redirectingProvider,
    },
  };
}
