// 문의 처리 상태를 색상과 문구로 구분해 표시한다.
import { OPERATOR_STATUS, SUPPORT_STATUS, supportStatusPresentation } from "./supportView.mjs";

/** 문의 목록과 상세가 동일한 상태 이름·아이콘·색을 사용하게 하는 표시 전용 컴포넌트다. */
export default function SupportStatusBadge({ status, operator = false }) {
  const presentation = supportStatusPresentation(status);
  const label = operator ? OPERATOR_STATUS[status] : SUPPORT_STATUS[status];
  const color = operator && status === "RESOLVED" ? "border-slate-200 bg-slate-100 text-slate-600" : presentation.className;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${color}`}>
    <span aria-hidden="true">{presentation.icon}</span>{label || status || "상태 확인 중"}
  </span>;
}
