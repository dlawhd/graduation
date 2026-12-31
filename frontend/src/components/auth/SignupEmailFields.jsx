// 인증번호 발송과 확인, 이미 가입한 계정의 로그인 방법을 보여준다.
import { Link } from "react-router-dom";
import { formatRemainingTime } from "./verification.mjs";

export default function SignupEmailFields({
  email, handleEmailChange, handleSendVerificationCode, emailSendStatus, emailSendMessage,
  resendRemainingSeconds, verificationRemainingSeconds, verificationCode, handleCodeChange,
  handleConfirmVerificationCode, verificationStatus, verificationMessage, isEmailVerified,
  existingAccount, existingLoginMethods, handleExistingOAuthLogin, redirectingProvider,
}) {
  return (
    <>
      {/* ===================================================
          이메일
         =================================================== */}
      <div>
        <label
          htmlFor="signup-email"
          className="mb-2 block text-sm font-black text-slate-800"
        >
          이메일
        </label>

        <div className="flex gap-2">
          <input
            id="signup-email"
            type="email"
            value={email}

            /*
             * 이메일 인증이 완료된 뒤에는
             * 인증받은 주소가 실수로 변경되지 않도록 잠근다.
             */
            disabled={isEmailVerified}

            onChange={handleEmailChange}
            autoComplete="email"
            placeholder="example@email.com"
            className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-emerald-300 focus:ring-4 focus:ring-emerald-100/70 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
          />

          <button
            type="button"
            onClick={
              handleSendVerificationCode
            }

            /*
             * 메일을 보내고 있는 동안
             * 또는 재전송 대기시간 동안은
             * 다시 누르지 못하게 한다.
             */
            disabled={
              /*
               * 이메일 인증이 이미 끝났다면
               * 새로운 인증번호를 받을 필요가 없다.
               */
              isEmailVerified ||

              /*
               * 현재 이메일 전송 중
               */
              emailSendStatus ===
                "sending" ||

              /*
               * 재전송 제한 시간
               */
              resendRemainingSeconds > 0
            }

            className={[
              "shrink-0 rounded-2xl border px-3.5 py-3 text-sm font-black transition sm:px-4",

              isEmailVerified ||
              emailSendStatus ===
                "sending" ||
              resendRemainingSeconds > 0
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
            ].join(" ")}
          >
            {/*
             * 이메일 상태에 따라
             * 버튼 문구도 함께 바꾼다.
             */}
            {isEmailVerified
              ? "인증 완료"

              : emailSendStatus ===
                  "sending"
                ? "전송 중..."

                : resendRemainingSeconds > 0
                  ? `재전송 ${resendRemainingSeconds}초`

                  : emailSendStatus ===
                      "sent"
                    ? "다시 받기"

                    : "인증번호 받기"}
          </button>
        </div>

        <p className="mt-2 text-xs font-medium leading-5 text-slate-600">
          회원가입과 계정 복구에 사용할 이메일이에요.
        </p>
        {emailSendMessage && (
          <p
            role="status"
            aria-live="polite"
            className={[
              "mt-1.5 text-xs font-bold leading-5",

              emailSendStatus ===
              "sent"
                ? "text-emerald-600"

                : emailSendStatus ===
                    "sending"
                  ? "text-slate-600"

                  : "text-rose-500",
            ].join(" ")}
          >
            {emailSendMessage}
          </p>
        )}
      </div>

      {/* ===================================================
          이메일 인증번호
         =================================================== */}
      <div>
        <label
          htmlFor="signup-verification-code"
          className="mb-2 block text-sm font-black text-slate-800"
        >
          인증번호
        </label>

        <div className="flex gap-2">
          <input
            id="signup-verification-code"
            type="text"
            value={verificationCode}

            disabled={
              /*
               * 인증번호를 아직 받지 않았거나
               */
              emailSendStatus !== "sent" ||

              /*
               * 인증번호가 만료됐거나
               */
              verificationRemainingSeconds <=
                0 ||

              /*
               * 이미 인증을 완료했다면
               * 더 이상 번호를 수정하지 못하게 한다.
               */
              verificationStatus ===
                "verified"
            }

            onChange={handleCodeChange}

            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6자리 입력"

            className={[
              "min-w-0 flex-1 rounded-2xl border px-4 py-3.5 text-sm font-bold tracking-[0.18em] outline-none transition placeholder:tracking-normal placeholder:text-slate-300",

              emailSendStatus !== "sent" ||
              verificationRemainingSeconds <= 0 ||
              verificationStatus === "verified"
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"

                : "border-slate-200 bg-white text-slate-800 focus:border-emerald-300 focus:ring-4 focus:ring-emerald-100/70",
            ].join(" ")}
          />

          <button
            type="button"
            onClick={
              handleConfirmVerificationCode
            }

            /*
             * 인증번호 확인 버튼 비활성 조건
             */
            disabled={
              emailSendStatus !== "sent" ||
              verificationRemainingSeconds <= 0 ||
              verificationCode.length !== 6 ||
              verificationStatus ===
                "verifying" ||
              verificationStatus ===
                "verified"
            }

            className={[
              "shrink-0 rounded-2xl border px-5 py-3 text-sm font-black transition",

              /*
               * 인증 성공 상태는 초록색으로 보여준다.
               */
              verificationStatus ===
              "verified"
                ? "cursor-default border-emerald-300 bg-emerald-100 text-emerald-700"

                : emailSendStatus !==
                    "sent" ||
                  verificationRemainingSeconds <=
                    0 ||
                  verificationCode.length !==
                    6 ||
                  verificationStatus ===
                    "verifying"
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"

                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700",
            ].join(" ")}
          >
            {verificationStatus ===
            "verifying"
              ? "확인 중..."

              : verificationStatus ===
                  "verified"
                ? "인증 완료"

                : "확인"}
          </button>
        </div>

        {/*
         * =========================================================
         * 이미 가입된 이메일 안내
         * =========================================================
         *
         * 이메일 인증번호 확인까지 성공했고
         * 서버가 existingAccount=true를 내려준 경우에만 보인다.
         *
         * 이 화면이 보일 때는 아래쪽
         * "Memory Jar 시작하기" 버튼은 숨긴다.
         */}
        {isEmailVerified &&
          existingAccount && (

          <div className="rounded-[24px] border border-amber-100 bg-amber-50/70 p-4">

            <p className="text-sm font-black text-slate-800">
              이미 가입된 이메일이에요.
            </p>

            <p className="mt-1 text-xs font-medium leading-5 text-slate-500">
              기존에 사용하던 로그인 방법으로 계속해 주세요.
            </p>

            <div className="mt-4 grid gap-2">

              {/* ================================================
                  LOCAL 로그인
                 ================================================ */}
              {existingLoginMethods.includes(
                "LOCAL"
              ) && (

                <Link
                  to="/"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm font-black text-emerald-700 transition hover:bg-emerald-50"
                >
                  아이디로 로그인
                </Link>
              )}

              {/* ================================================
                  NAVER 로그인
                 ================================================ */}
              {existingLoginMethods.includes(
                "NAVER"
              ) && (

                <button
                  type="button"
                  onClick={() =>
                    handleExistingOAuthLogin(
                      "naver"
                    )
                  }
                  disabled={
                    Boolean(
                      redirectingProvider
                    )
                  }
                  className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-2xl bg-[#03C75A] px-4 py-3 text-sm font-black text-white shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-60"
                >
                  <span className="text-base font-black">
                    N
                  </span>

                  <span>
                    {redirectingProvider ===
                    "naver"
                      ? "네이버로 이동 중..."
                      : "네이버로 로그인"}
                  </span>
                </button>
              )}

              {/* ================================================
                  GOOGLE 로그인
                 ================================================ */}
              {existingLoginMethods.includes(
                "GOOGLE"
              ) && (

                <button
                  type="button"
                  onClick={() =>
                    handleExistingOAuthLogin(
                      "google"
                    )
                  }
                  disabled={
                    Boolean(
                      redirectingProvider
                    )
                  }
                  className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-60"
                >
                  {/*
                   * 현재 회원가입 화면에서는
                   * 작은 G 문자로 로그인 종류를 표시한다.
                   *
                   * 이후 원하면 LoginJarCard의
                   * 4색 GoogleLogo를 공용 아이콘 컴포넌트로
                   * 분리해서 완전히 같은 디자인으로 맞출 수 있다.
                   */}
                  <span className="text-base font-black text-blue-500">
                    G
                  </span>

                  <span>
                    {redirectingProvider ===
                    "google"
                      ? "Google로 이동 중..."
                      : "Google로 로그인"}
                  </span>
                </button>
              )}

              {/* ================================================
                  KAKAO 로그인
                 ================================================ */}
              {existingLoginMethods.includes(
                "KAKAO"
              ) && (

                <button
                  type="button"
                  onClick={() =>
                    handleExistingOAuthLogin(
                      "kakao"
                    )
                  }
                  disabled={
                    Boolean(
                      redirectingProvider
                    )
                  }
                  className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-2xl bg-[#FEE500] px-4 py-3 text-sm font-black text-[#191919] shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:translate-y-0 disabled:opacity-60"
                >
                  <span aria-hidden="true">
                    💬
                  </span>

                  <span>
                    {redirectingProvider ===
                    "kakao"
                      ? "카카오로 이동 중..."
                      : "카카오로 로그인"}
                  </span>
                </button>
              )}

              {/* ================================================
                  로그인 방법을 찾지 못한 경우
                 ================================================

                 soft delete 계정처럼
                 이메일 사용 기록은 있지만
                 현재 활성 로그인 방법이 없는 경우를 위한
                 안전한 빠져나가기 버튼이다.
               */}
              {existingLoginMethods.length ===
                0 && (

                <Link
                  to="/"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-700 transition hover:bg-slate-50"
                >
                  로그인 화면으로 돌아가기
                </Link>
              )}
            </div>
          </div>
        )}

        {/*
         * 다음 단계에서 인증번호가 발송되면
         * 여기에 05:00 → 04:59 형태의 타이머를 붙인다.
         */}
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-600">
            이메일로 받은 6자리 번호를 입력해 주세요.
          </span>

          <span
            className={[
              "font-bold",

              verificationStatus ===
              "verified"
                ? "text-emerald-600"

                : emailSendStatus === "sent" &&
                    verificationRemainingSeconds >
                      0
                  ? "text-emerald-600"

                  : emailSendStatus ===
                      "sent"
                    ? "text-rose-500"

                    : "text-slate-600",
            ].join(" ")}
          >
            {verificationStatus ===
            "verified"
              ? "인증 완료"

              : emailSendStatus ===
                  "sent"
                ? formatRemainingTime(
                    verificationRemainingSeconds
                  )

                : "--:--"}
          </span>
        </div>
        {/*
         * 인증번호 확인 결과
         */}
        {verificationMessage && (
          <p
            role="status"
            aria-live="polite"
            className={[
              "mt-2 text-xs font-bold leading-5",

              verificationStatus ===
              "verified"
                ? "text-emerald-600"

                : verificationStatus ===
                    "verifying"
                  ? "text-slate-600"

                  : "text-rose-500",
            ].join(" ")}
          >
            {verificationMessage}
          </p>
        )}
      </div>
    </>
  );
}
