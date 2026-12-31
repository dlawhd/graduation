// 가입 비밀번호와 확인 입력, 표시 전환, 조건 안내를 함께 보여 준다.
import PasswordChecklist from "../PasswordChecklist";
import PasswordVisibilityIcon from "../auth/PasswordVisibilityIcon";

export default function SignupPasswordFields({
  showPassword,
  password,
  setPassword,
  setSignupStatus,
  setGuideMessage,
  setShowPassword,
  isPasswordLengthValid,
  passwordHasLetter,
  passwordHasNumber,
  passwordHasSpecialCharacter,
  showPasswordConfirm,
  passwordConfirm,
  setPasswordConfirm,
  passwordMismatch,
  setShowPasswordConfirm,
  isPasswordMatched,
}) {
  return (
    <>
      {/* ===================================================
          비밀번호
         =================================================== */}
      <div>
        <label
          htmlFor="signup-password"
          className="mb-2 block text-sm font-black text-slate-800"
        >
          비밀번호
        </label>

        {/*
         * 비밀번호 입력창 + 눈 버튼
         *
         * showPassword가:
         *
         * false → 비밀번호를 ••••• 형태로 숨김
         * true  → 실제 입력한 글자를 보여줌
         */}
        <div className="relative">

          <input
            id="signup-password"

            /*
             * 눈 버튼 상태에 따라
             * input type을 바꾼다.
             */
            type={
              showPassword
                ? "text"
                : "password"
            }

            value={password}

            onChange={(event) => {
              setPassword(
                event.target.value
              );

              /*
               * 사용자가 비밀번호를 수정하면
               * 이전 회원가입 오류 상태를 초기화한다.
               */
              setSignupStatus("idle");
              setGuideMessage("");
            }}

            autoComplete="new-password"

            placeholder="비밀번호를 입력해 주세요."

            /*
             * pr-12:
             *
             * 오른쪽에 눈 버튼이 들어가기 때문에
             * 입력한 글자가 눈 아이콘과 겹치지 않도록
             * 오른쪽 여백을 넉넉하게 준다.
             */
            className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-4 pr-12 text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-emerald-300 focus:ring-4 focus:ring-emerald-100/70"
          />


          {/*
           * 비밀번호 보기 / 숨기기 버튼
           *
           * type="button"이 매우 중요하다.
           *
           * 이 버튼이 회원가입 form 안에 있기 때문에
           * type을 지정하지 않으면
           * 실수로 회원가입 submit 버튼처럼 동작할 수 있다.
           */}
          <button
            type="button"

            onClick={() => {
              setShowPassword(
                (previous) =>
                  !previous
              );
            }}

            aria-label={
              showPassword
                ? "비밀번호 숨기기"
                : "비밀번호 보기"
            }

            title={
              showPassword
                ? "비밀번호 숨기기"
                : "비밀번호 보기"
            }

            className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
          >

            <PasswordVisibilityIcon
              visible={showPassword}
            />

          </button>

        </div>
        <PasswordChecklist started={Boolean(password)} lengthValid={isPasswordLengthValid} letter={passwordHasLetter} number={passwordHasNumber} special={passwordHasSpecialCharacter} />
      </div>

      {/* ===================================================
          비밀번호 확인
         =================================================== */}
      <div>
        <label
          htmlFor="signup-password-confirm"
          className="mb-2 block text-sm font-black text-slate-800"
        >
          비밀번호 확인
        </label>

        {/*
         * 비밀번호 확인 입력창 + 눈 버튼
         */}
        <div className="relative">

          <input
            id="signup-password-confirm"

            /*
             * 비밀번호 확인은
             * showPasswordConfirm 상태를 따로 사용한다.
             *
             * 그래서 첫 번째 비밀번호 눈 버튼과
             * 서로 독립적으로 동작한다.
             */
            type={
              showPasswordConfirm
                ? "text"
                : "password"
            }

            value={passwordConfirm}

            onChange={(event) => {
              setPasswordConfirm(
                event.target.value
              );

              setGuideMessage("");
            }}

            autoComplete="new-password"

            placeholder="비밀번호를 한 번 더 입력해 주세요."

            className={[
              /*
               * 오른쪽 눈 아이콘 때문에
               * pr-12를 사용한다.
               */
              "w-full rounded-2xl border bg-white py-3.5 pl-4 pr-12 text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-300 focus:ring-4",

              passwordMismatch
                ? "border-rose-300 focus:border-rose-300 focus:ring-rose-100"
                : "border-slate-200 focus:border-emerald-300 focus:ring-emerald-100/70",

            ].join(" ")}
          />


          {/*
           * 비밀번호 확인 보기 / 숨기기
           */}
          <button
            type="button"

            onClick={() => {
              setShowPasswordConfirm(
                (previous) =>
                  !previous
              );
            }}

            aria-label={
              showPasswordConfirm
                ? "비밀번호 확인 숨기기"
                : "비밀번호 확인 보기"
            }

            title={
              showPasswordConfirm
                ? "비밀번호 확인 숨기기"
                : "비밀번호 확인 보기"
            }

            className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
          >

            <PasswordVisibilityIcon
              visible={
                showPasswordConfirm
              }
            />

          </button>

        </div>

        {/*
         * 비밀번호 확인 결과
         *
         * 아직 입력하지 않았다면 아무것도 보여주지 않고,
         * 입력한 뒤에는 일치 / 불일치를 바로 알려준다.
         */}
        {passwordConfirm && (
          <p
            role="status"
            aria-live="polite"
            className={[
              "mt-2 text-xs font-bold",

              isPasswordMatched
                ? "text-emerald-600"
                : "text-rose-500",
            ].join(" ")}
          >
            {isPasswordMatched
              ? "✓ 비밀번호가 일치해요."
              : "비밀번호가 서로 일치하지 않아요."}
          </p>
        )}
      </div>
    </>
  );
}
