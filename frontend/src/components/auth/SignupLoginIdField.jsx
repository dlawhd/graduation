// 아이디 입력칸과 중복 확인 결과를 함께 표시한다.
export default function SignupLoginIdField({
  loginId, loginIdCheckStatus, loginIdCheckMessage, handleLoginIdChange, handleCheckLoginId,
}) {
  return (
    <>
      {/* ===================================================
          아이디
         =================================================== */}
      <div>
        <label
          htmlFor="signup-login-id"
          className="mb-2 block text-sm font-black text-slate-800"
        >
          아이디
        </label>

        <div className="flex gap-2">
          <input
            id="signup-login-id"
            type="text"
            value={loginId}
            onChange={handleLoginIdChange}
            autoComplete="username"
            placeholder="memory_user"
            className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-emerald-300 focus:ring-4 focus:ring-emerald-100/70"
          />

          <button
            type="button"
            onClick={handleCheckLoginId}

            /*
             * 서버 확인 중에는 여러 번 누르지 못하게 막는다.
             *
             * 사용자가 빠르게 10번 눌러서
             * 같은 요청이 여러 번 나가는 것을 방지한다.
             */
            disabled={
              loginIdCheckStatus ===
              "checking"
            }

            className={[
              "shrink-0 rounded-2xl border px-4 py-3 text-sm font-black transition",

              loginIdCheckStatus ===
              "checking"
                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"

                : loginIdCheckStatus ===
                    "available"
                  ? "border-emerald-300 bg-emerald-100 text-emerald-700"

                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
            ].join(" ")}
          >
            {loginIdCheckStatus ===
            "checking"
              ? "확인 중..."
              : loginIdCheckStatus ===
                  "available"
                ? "확인 완료"
                : "중복 확인"}
          </button>
        </div>

        {/*
         * 아이디 형식 안내
         *
         * 밑줄(_)이 반드시 들어가야 하는 것처럼
         * 보이지 않도록 "사용할 수 있습니다"라고
         * 선택 사항임을 명확하게 알려준다.
         */}
        <p className="mt-2 text-xs font-medium leading-5 text-slate-600">
          4~20자의 영문 소문자와 숫자를 사용해 주세요.
          밑줄(_)도 사용할 수 있습니다.
        </p>
        {/*
         * 아이디 중복 확인 결과
         */}
        {loginIdCheckMessage && (
          <p
            role="status"
            aria-live="polite"
            className={[
              "mt-1.5 text-xs font-bold leading-5",

              /*
               * 사용 가능하면 초록색
               */
              loginIdCheckStatus ===
              "available"
                ? "text-emerald-600"

                /*
                 * 확인 중이면 회색
                 */
                : loginIdCheckStatus ===
                    "checking"
                  ? "text-slate-600"

                  /*
                   * 나머지 오류/중복은 빨간색
                   */
                  : "text-rose-500",
            ].join(" ")}
          >
            {loginIdCheckMessage}
          </p>
        )}
      </div>
    </>
  );
}
