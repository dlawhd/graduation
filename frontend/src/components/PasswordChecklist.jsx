/** 입력한 비밀번호의 충족 조건만 받아 가입 화면에 표시한다. */
export default function PasswordChecklist({ started, lengthValid, letter, number, special }) {
  const rules = [[lengthValid,"8~100자"], [letter,"영문 1자 이상"], [number,"숫자 1자 이상"], [special,"특수문자 1자 이상"]];
  return <ul aria-label="비밀번호 조건" className="mt-3 grid gap-1 rounded-2xl bg-slate-50 p-3 text-sm font-semibold sm:grid-cols-2">
    {rules.map(([valid, label]) => <li key={label} className={!started ? "text-slate-600" : valid ? "text-emerald-800" : "text-rose-700"}>
      {started && valid ? "✓ " : started ? "× " : "• "}{label}
    </li>)}
  </ul>;
}
