// 회원 가입에 필요한 정보와 이메일 인증 결과를 확인하고 가입을 요청한다.
import SignupPasswordFields from "../components/auth/SignupPasswordFields";
import { checkPassword } from "../components/auth/passwordRules.mjs";
import SignupLoginIdField from "../components/auth/SignupLoginIdField";
import SignupEmailFields from "../components/auth/SignupEmailFields";
import { useSignupLoginId } from "../components/auth/useSignupLoginId";
import { useSignupEmail } from "../components/auth/useSignupEmail";
// src/pages/SignupPage.jsx

import {
  useState,
} from "react";
import { Link } from "react-router-dom";
import {
  validateNickname,
} from "../utils/nicknamePolicy";

/*
 * 자체 회원가입에서 사용하는 인증 API 함수
 *
 * checkLoginIdAvailability
 * → 아이디 중복 확인
 *
 * getAuthErrorMessage
 * → 서버에서 내려온 오류 문구를
 *   사용자에게 보여주기 쉬운 문자열로 바꿔준다.
 */
import {

  /*
   * 이메일 인증까지 완료한 사용자의 정보를
   * 백엔드 회원가입 API로 보내는 함수
   */
  signupLocal,

  getAuthErrorMessage,
} from "../api/authApi";

import AuthHeader from "../components/auth/AuthHeader";

/*
 * SignupPage 역할
 *
 * Memory Jar 자체 계정을 새로 만드는 회원가입 화면이야.
 *
 * 전체 회원가입 흐름:
 *
 * 1. 아이디 입력 / 중복 확인
 * 2. 비밀번호 / 비밀번호 확인
 * 3. 닉네임 입력
 * 4. 이메일 인증번호 실제 발송
 * 5. 인증번호 5분 만료 타이머
 * 6. 인증번호 재전송 60초 제한
 * 7. 이메일 인증번호 실제 확인
 * 8. 회원가입용 verificationToken 발급
 * 9. 자체 계정 회원가입
 * 10. Access / Refresh Token HttpOnly Cookie 발급
 * 11. 자동 로그인 상태로 /jars 이동
 */
export default function SignupPage() {

  /*
   * =========================================================
   * 회원가입 입력값
   * =========================================================
   */

  // 비밀번호
  const [password, setPassword] = useState("");

  /*
   * 비밀번호 보기 / 숨기기 상태
   *
   * false
   * → ••••••••
   *
   * true
   * → Memory123!
   */
  const [showPassword, setShowPassword] = useState(false);

  /*
   * 비밀번호 확인 칸도
   * 같은 방식으로 따로 제어한다.
   */
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  // 비밀번호를 한 번 더 입력해서 오타를 확인한다.
  const [passwordConfirm, setPasswordConfirm] = useState("");

  // 서비스 안에서 보여줄 이름
  const [nickname, setNickname] = useState("");

  /*
   * 최종 회원가입 요청 상태
   *
   * idle
   * → 아직 회원가입 요청 전
   *
   * submitting
   * → 현재 서버에서 회원가입 처리 중
   *
   * error
   * → 회원가입 실패
   *
   * 성공한 경우에는 바로 /jars로 이동하므로
   * 별도의 success 상태는 필요하지 않다.
   */
  const [signupStatus, setSignupStatus] = useState("idle");

  /*
   * =========================================================
   * 화면 안내 문구
   * =========================================================
   *
   * 회원가입 과정에서 발생하는
   * 진행 상태와 성공/실패 안내 문구를
   * 사용자에게 보여주기 위해 사용한다.
   */
  const [guideMessage, setGuideMessage] = useState("");

  const login = useSignupLoginId(setGuideMessage);
  const { loginId, loginIdCheckStatus, isLoginIdFormatValid } = login;
  const verification = useSignupEmail(setGuideMessage);
  const { email, verificationStatus, verificationToken, isEmailVerified, existingAccount } = verification;

  /*
   * =========================================================
   * 회원가입 입력값 유효성 검사
   * =========================================================
   *
   * 화면 곳곳에서 같은 조건을 여러 번 계산하지 않고
   * 여기에서 한 번만 정리한다.
   *
   * 이 값들은:
   *
   * 1. 입력칸 아래 안내 문구
   * 2. 비밀번호 일치 여부
   * 3. 마지막 "Memory Jar 시작하기" 버튼 활성화 여부
   *
   * 를 판단할 때 함께 사용한다.
   */

  const {
    isPasswordLengthValid, passwordHasLetter, passwordHasNumber,
    passwordHasSpecialCharacter, isPasswordValid, isPasswordMatched, passwordMismatch,
  } = checkPassword(password, passwordConfirm);

  /*
   * 공통 닉네임 정책으로 검사한다.
   *
   * 회원가입과 닉네임 변경이
   * 완전히 같은 규칙을 사용한다.
   */
  const nicknameValidation =
    validateNickname(nickname);

  const isNicknameValid =
    nicknameValidation.valid;

  /*
   * 최종 회원가입 버튼 활성화 조건.
   *
   * 기존 계정 이메일이라면
   * 이메일 인증까지 완료했더라도
   * 새로운 User를 만들면 안 된다.
   */
  const canSubmitSignup =
    isLoginIdFormatValid &&
    loginIdCheckStatus === "available" &&
    isPasswordValid &&
    isPasswordMatched &&
    isNicknameValid &&
    isEmailVerified &&

    /*
     * 신규 이메일일 때만 회원가입 가능
     */
    !existingAccount;

  /*
   * =========================================================
   * 회원가입 화면 이벤트 처리
   * =========================================================
   *
   * 아이디 중복 확인,
   * 이메일 인증번호 발송,
   * 인증번호 확인 등의
   * 실제 API 요청을 처리한다.
   */

  /*
   * 최종 회원가입
   *
   * 회원가입 버튼을 누르면:
   *
   * 1. 모든 입력값 확인
   * 2. 아이디 중복 확인 여부 확인
   * 3. 이메일 인증 완료 여부 확인
   * 4. POST /api/v1/auth/signup 호출
   * 5. 백엔드가 회원 생성
   * 6. Access / Refresh Token 쿠키 발급
   * 7. /jars로 이동
   */
  async function handleSubmit(
    event
  ) {
    /*
     * form 태그의 기본 동작인
     * 페이지 새로고침을 막는다.
     */
    event.preventDefault();

    /*
     * =========================================================
     * 기존 계정 회원가입 차단
     * =========================================================
     *
     * 버튼 자체는 기존 계정일 때 숨기고 있지만
     * Enter 키 등으로 form submit이 발생하더라도
     * 새 User를 만들지 않도록 한 번 더 막는다.
     */
    if (existingAccount) {

      setGuideMessage("이미 가입된 이메일이에요. 기존 로그인 방법을 이용해 주세요.");

      return;
    }

    /*
     * 신규 사용자라도
     * 아직 필요한 조건을 완료하지 않았다면 차단
     */
    if (!canSubmitSignup) {

      setGuideMessage("회원가입에 필요한 항목을 모두 완료해 주세요.");

      return;
    }

    /*
     * 이미 회원가입 요청 중이라면
     * 중복 요청을 보내지 않는다.
     *
     * 사용자가 버튼을 빠르게 여러 번 눌러
     * 회원가입 요청이 중복되는 상황을 막는다.
     */
    if (
      signupStatus ===
      "submitting"
    ) {
      return;
    }

    /*
     * =========================================================
     * 1. 필수 입력값 확인
     * =========================================================
     */
    if (
      !loginId.trim() ||
      !password ||
      !passwordConfirm ||
      !nickname.trim() ||
      !email.trim()
    ) {
      setGuideMessage("회원가입 정보를 모두 입력해 주세요.");

      return;
    }

    /*
     * =========================================================
     * 2. 비밀번호 확인
     * =========================================================
     */
    if (passwordMismatch) {
      setGuideMessage("비밀번호와 비밀번호 확인이 일치하지 않아요.");

      return;
    }

    /*
     * =========================================================
     * 3. 아이디 중복 확인
     * =========================================================
     *
     * 사용 가능 여부를 확인하지 않았거나,
     * 중복 확인 후 아이디를 다시 수정했다면
     * 회원가입을 진행하지 않는다.
     */
    if (
      loginIdCheckStatus !==
      "available"
    ) {
      setGuideMessage("아이디 중복 확인을 완료해 주세요.");

      return;
    }

    /*
     * =========================================================
     * 4. 이메일 인증 확인
     * =========================================================
     *
     * 프론트의 verified 상태만 확인하는 것이 아니라
     * 서버가 발급한 verificationToken이 실제로
     * 존재하는지도 함께 확인한다.
     */
    if (
      verificationStatus !==
        "verified" ||
      !verificationToken
    ) {
      setGuideMessage("이메일 인증을 완료해 주세요.");

      return;
    }

    /*
     * 백엔드에 보내기 전에
     * 문자열 값을 한 번 정리한다.
     */
    const normalizedLoginId =
      loginId
        .trim()
        .toLowerCase();

    const normalizedEmail =
      email
        .trim()
        .toLowerCase();

    const normalizedNickname =
      nickname.trim();

    /*
     * 회원가입 요청 시작
     */
    setSignupStatus("submitting");

    setGuideMessage("Memory Jar 계정을 만들고 있어요.");

    try {
      /*
       * =======================================================
       * 실제 회원가입 API
       * =======================================================
       *
       * POST /api/v1/auth/signup
       *
       * Body:
       *
       * {
       *   loginId,
       *   password,
       *   nickname,
       *   email,
       *   verificationToken
       * }
       *
       *
       * 주의:
       *
       * passwordConfirm은 보내지 않는다.
       *
       * passwordConfirm은 프론트에서
       * 사용자가 비밀번호를 잘못 입력하지 않았는지
       * 확인하기 위한 값일 뿐 실제 회원정보가 아니다.
       */
      await signupLocal({
        loginId:
          normalizedLoginId,

        password,

        nickname:
          normalizedNickname,

        email:
          normalizedEmail,

        verificationToken,
      });

      /*
       * =======================================================
       * 회원가입 성공 = 로그인 성공
       * =======================================================
       *
       * 회원가입 백엔드가 성공하면서
       * Access Token과 Refresh Token을
       * HttpOnly Cookie에 저장한다.
       *
       * 따라서 프론트에서 JWT를
       * localStorage 등에 저장할 필요가 없다.
       *
       * loginLocal()을 다시 호출할 필요도 없다.
       */

      /*
       * 여기서는 React Router navigate 대신
       * 실제 페이지 이동을 사용한다.
       *
       * 이유:
       *
       * 회원가입 직후 App 전체를 새로 시작하면
       * 기존 App의 인증 초기화 로직이 다시 실행되면서
       * /api/v1/me를 통해 방금 생성된 로그인 세션을
       * 정확하게 읽을 수 있다.
       *
       * 그래서 공통 Header의 로그인 상태도
       * 바로 최신 상태가 된다.
       */
      window.location.replace(
        "/jars"
      );
    } catch (error) {
      /*
       * 회원가입 실패
       *
       * 예:
       *
       * - 아이디가 그 사이 다른 사용자에게 선점됨
       * - 이메일 인증 토큰 문제
       * - 입력값 검증 실패
       * - 서버 오류
       */
      setSignupStatus("error");

      setGuideMessage(
        getAuthErrorMessage(
          error,
          "회원가입에 실패했어요. 입력한 정보를 확인한 뒤 다시 시도해 주세요."
        )
      );
    }
  }

  return (
    /*
     * =========================================================
     * 페이지 전체
     * =========================================================
     *
     * 기존 Memory Jar의
     * 흰색 + 민트 + 연한 보라 계열 분위기를 유지한다.
     */
    <section className="relative min-h-[calc(100vh-5rem)] overflow-hidden bg-gradient-to-b from-white via-emerald-50/30 to-cyan-50/40 px-4 py-8 sm:px-6 sm:py-12">

      {/* 왼쪽 배경 장식 */}
      <div
        className="pointer-events-none absolute -left-24 top-20 h-72 w-72 rounded-full bg-emerald-100/50 blur-3xl"
        aria-hidden="true"
      />

      {/* 오른쪽 배경 장식 */}
      <div
        className="pointer-events-none absolute -right-24 bottom-16 h-72 w-72 rounded-full bg-violet-100/45 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto w-full max-w-[560px]">

        {/* =====================================================
            로그인 화면으로 돌아가기
           ===================================================== */}
        <Link
          to="/"
          className="mb-5 inline-flex items-center gap-2 rounded-full px-1 py-2 text-sm font-bold text-slate-500 transition hover:text-emerald-600"
        >
          <span aria-hidden="true">
            ←
          </span>

          로그인으로 돌아가기
        </Link>

        {/* =====================================================
            회원가입 카드
           ===================================================== */}
        <div className="overflow-hidden rounded-[32px] border border-white bg-white/90 shadow-[0_24px_70px_rgba(15,23,42,0.10)] backdrop-blur-xl">

          <AuthHeader title="새로운 추억을 시작해요">
            사용할 계정 정보와 이메일을 입력하면 Memory Jar를 바로 시작할 수 있어요.
          </AuthHeader>

          {/* =====================================================
              회원가입 입력 폼
             ===================================================== */}
          <form
            onSubmit={handleSubmit}
            className="space-y-6 px-6 py-7 sm:px-8 sm:py-8"
          >

            <SignupLoginIdField {...login.field} />

            <SignupPasswordFields
              showPassword={showPassword}
              password={password}
              setPassword={setPassword}
              setSignupStatus={setSignupStatus}
              setGuideMessage={setGuideMessage}
              setShowPassword={setShowPassword}
              isPasswordLengthValid={isPasswordLengthValid}
              passwordHasLetter={passwordHasLetter}
              passwordHasNumber={passwordHasNumber}
              passwordHasSpecialCharacter={passwordHasSpecialCharacter}
              showPasswordConfirm={showPasswordConfirm}
              passwordConfirm={passwordConfirm}
              setPasswordConfirm={setPasswordConfirm}
              passwordMismatch={passwordMismatch}
              setShowPasswordConfirm={setShowPasswordConfirm}
              isPasswordMatched={isPasswordMatched}
            />

            {/* ===================================================
                닉네임
               =================================================== */}
            <div>
              <label
                htmlFor="signup-nickname"
                className="mb-2 block text-sm font-black text-slate-800"
              >
                닉네임
              </label>

              <input
                id="signup-nickname"
                type="text"

                value={nickname}

                /*
                 * 영어/숫자는 최대 16글자이므로
                 * HTML에서도 일단 16글자를 넘지 못하게 막는다.
                 *
                 * 한글 8자 제한은
                 * nicknameValidation에서 별도로 계산한다.
                 */
                maxLength={16}

                onChange={(event) => {

                  setNickname(
                    event.target.value
                  );

                  /*
                   * 닉네임을 수정하면
                   * 이전 공통 안내 문구를 지운다.
                   */
                  setGuideMessage("");
                }}

                autoComplete="nickname"

                placeholder="Memory Jar에서 보여줄 이름"

                className={[
                  "w-full rounded-2xl border bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-300 focus:ring-4",

                  /*
                   * 아무것도 입력하지 않았을 때는 기본 테두리.
                   *
                   * 입력했는데 규칙에 맞지 않으면 빨간색.
                   *
                   * 사용할 수 있으면 민트색.
                   */
                  !nickname
                    ? "border-slate-200 focus:border-emerald-300 focus:ring-emerald-100/70"

                    : nicknameValidation.valid
                      ? "border-emerald-300 focus:border-emerald-300 focus:ring-emerald-100/70"

                      : "border-rose-300 focus:border-rose-300 focus:ring-rose-100",

                ].join(" ")}
              />

              {/*
               * 사용자가 닉네임을 입력하기 시작하면
               * 현재 닉네임이 사용 가능한지 바로 알려준다.
               */}
              {nickname && (

                <p
                  role="status"
                  aria-live="polite"

                  className={[
                    "mt-2 text-xs font-bold leading-5",

                    nicknameValidation.valid
                      ? "text-emerald-600"
                      : "text-rose-500",

                  ].join(" ")}
                >
                  {nicknameValidation.message}
                </p>

              )}

              {/*
               * 닉네임 기본 규칙 안내
               */}
              <p className="mt-1.5 text-xs font-medium leading-5 text-slate-600">
                한글은 최대 8자, 영문과 숫자는 최대 16자까지 사용할 수 있어요.
                특수문자와 공백은 사용할 수 없습니다.
              </p>

              <p className="mt-1 text-xs font-medium text-slate-600">
                다른 사용자와 같은 닉네임도 사용할 수 있어요.
              </p>
            </div>

            <SignupEmailFields {...verification.fields} />

            {/* ===================================================
                현재 단계 안내 문구
               =================================================== */}
            {guideMessage && (
              <div
                role="status"
                aria-live="polite"

                className={[
                  "rounded-2xl border px-4 py-3 text-sm font-bold leading-5",

                  /*
                   * 회원가입 오류일 때는
                   * 빨간 계열 안내 박스
                   */
                  signupStatus === "error"
                    ? "border-rose-100 bg-rose-50/80 text-rose-600"

                    /*
                     * 회원가입 진행 중이거나
                     * 일반 안내는 Memory Jar 민트색
                     */
                    : "border-emerald-100 bg-emerald-50/70 text-emerald-700",
                ].join(" ")}
              >
                {guideMessage}
              </div>
            )}

            {/*
             * 기존 계정이면:
             *
             * 소셜/LOCAL 로그인 선택지만 보여준다.
             *
             * 신규 계정이면:
             *
             * Memory Jar 시작하기 버튼을 보여준다.
             */}
            {!existingAccount && (

              <button
                type="submit"

                /*
                 * 모든 회원가입 조건 완료 전이거나
                 * 이미 서버 요청 중이면 클릭할 수 없다.
                 */
                disabled={
                  !canSubmitSignup ||
                  signupStatus ===
                    "submitting"
                }

                className={[
                  "w-full rounded-[20px] px-5 py-4 text-sm font-black transition",

                  canSubmitSignup &&
                  signupStatus !==
                    "submitting"
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-200/60 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-emerald-200/70 active:translate-y-0"
                    : "cursor-not-allowed bg-slate-200 text-slate-600 shadow-none",
                ].join(" ")}
              >
                {signupStatus ===
                "submitting"
                  ? "Memory Jar 계정 만드는 중..."
                  : "Memory Jar 시작하기"}
              </button>
            )}

            {/* 이미 계정이 있는 사용자 */}
            <p className="text-center text-sm font-medium text-slate-500">
              이미 Memory Jar 계정이 있나요?{" "}

              <Link
                to="/"
                className="font-black text-emerald-600 transition hover:text-emerald-700"
              >
                로그인
              </Link>
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
