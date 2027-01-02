/** 서버의 문의 상태와 스타일 식별자를 사용자에게 익숙한 표현으로 바꾼다. */
export const SUPPORT_STATUS = {
  COPYING: "사진 보관 중", COPY_FAILED: "접수 미완료", OPEN: "접수", IN_PROGRESS: "확인 중", ANSWERED: "답변 완료",
  WAITING_USER: "추가 정보 대기", RESOLVED: "해결 완료",
};
export const OPERATOR_STATUS = { ...SUPPORT_STATUS, IN_PROGRESS: "처리 중", RESOLVED: "종료" };
/** 저장 결과를 모르는 연결 오류, 5xx에서는 번호를 보존한다. 서버가 실패를 확정한 422만 새 번호로 보낸다. */
export function requiresNewSupportAttachmentRequest(error) {
  return error?.response?.status === 422;
}
/** 상태 색만으로 구분하지 않도록 아이콘도 함께 제공하며 알 수 없는 상태는 중립색으로 표시한다. */
export function supportStatusPresentation(status) {
  return {
    OPEN: { icon: "○", className: "border-slate-200 bg-slate-100 text-slate-700" },
    COPYING: { icon: "…", className: "border-slate-200 bg-slate-100 text-slate-700" },
    IN_PROGRESS: { icon: "◷", className: "border-amber-200 bg-amber-50 text-amber-900" },
    ANSWERED: { icon: "✓", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
    COPY_FAILED: { icon: "!", className: "border-rose-200 bg-rose-50 text-rose-800" },
    WAITING_USER: { icon: "↩", className: "border-amber-200 bg-amber-50 text-amber-900" },
    RESOLVED: { icon: "✓", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  }[status] || { icon: "—", className: "border-slate-200 bg-slate-100 text-slate-700" };
}
export { AI_STYLE_LABELS as SUPPORT_STYLE } from "../jarDesign/aiStylePreviews.mjs";
/** 로그인 전이나 계정 전환 중에는 이전 계정의 운영 권한을 재사용하지 않는다. 서버 권한 검사도 별도로 유지한다. */
export function canViewSupportInquiries(operator, userId, permission) {
  if (!operator) return true;
  return Boolean(userId != null && permission?.userId === userId && permission?.operator === true);
}
// 문의 작성과 제출이 가능한 상태인지 확인한다.
export function canSubmitInquiry(description, agreed, imageReady, busy) {
  return Boolean(!busy && agreed && imageReady && description.trim().length > 0 && description.length <= 1000);
}
// 문의 상태에 맞는 버튼 문구를 정한다.
export function inquiryButtonLabel(ticket) {
  return ticket && ["OPEN", "IN_PROGRESS", "ANSWERED", "WAITING_USER", "RESOLVED"].includes(ticket.status)
    ? "접수한 문의 보기" : ticket?.status === "COPYING" ? "접수 상태 확인" : "운영자에게 문의하기";
}
// 문의 시각을 화면에 맞게 표시한다.
export function supportTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ko-KR");
}
// 문의 알림에서 이동할 화면 주소를 구한다.
export function supportNotificationPath(item) {
  if (!Number.isSafeInteger(item?.inquiryId) || item.inquiryId <= 0) return null;
  if (item.type === "SUPPORT_REPLIED") return `/support/inquiries/${item.inquiryId}`;
  // 운영자 알림은 별도 운영 화면으로 연결한다. 실제 접근 권한은 서버에서 다시 검사한다.
  if (["SUPPORT_INQUIRY_RECEIVED","SUPPORT_FOLLOWED_UP"].includes(item.type)) return `/admin/support/inquiries/${item.inquiryId}`;
  return null;
}
