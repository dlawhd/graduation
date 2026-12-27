/** 비밀번호 재설정 진행 단계를 표시한다. */
export default function ResetSteps({ currentStep }) {
  return (
    <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-2">
      {[
        [1, "아이디"],
        [2, "본인 인증"],
        [3, "재설정"],
      ].map(([step, label]) => {
        const completed =
          currentStep > step;

        const active =
          currentStep === step;

        return (
          <div
            key={step}
            className="text-center"
          >
            <div
              className={[
                "mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-black transition",
                completed
                  ? "bg-emerald-500 text-white"
                  : active
                    ? "bg-emerald-100 text-emerald-700 ring-2 ring-emerald-200"
                    : "bg-slate-100 text-slate-400",
              ].join(" ")}
            >
              {completed
                ? "✓"
                : step}
            </div>

            <p
              className={[
                "mt-1.5 text-[11px] font-black",
                active || completed
                  ? "text-emerald-700"
                  : "text-slate-400",
              ].join(" ")}
            >
              {label}
            </p>
          </div>
        );
      })}
    </div>
  );
}
