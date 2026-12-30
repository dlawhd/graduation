// 현재 계정에서 접근 가능한 도움말 또는 운영 문의함으로 연결한다.
import { Link, useLocation } from "react-router-dom";
import { supportNewUrl } from "./supportContext.mjs";
import { useEffect, useState } from "react";

export const OPERATOR_INBOX_PATH = "/admin/support/inquiries";

/** PC와 모바일 헤더에서 같은 운영자 권한과 목적지를 사용한다. */
export function HeaderSupportLink({ isSupportOperator, supportUnreadCount = 0, ...props }) {
  const label = isSupportOperator ? "운영 문의함" : "도움말 및 문의";
  const content = <>{label}{supportUnreadCount > 0 && (
    <span aria-label={`읽지 않은 문의 알림 ${supportUnreadCount}개`}
      className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-xs font-bold leading-5 text-white">
      {supportUnreadCount > 99 ? "99+" : supportUnreadCount}
    </span>
  )}</>;
  if (isSupportOperator) return <Link to={OPERATOR_INBOX_PATH} {...props}>{content}</Link>;
  return <SupportHelpLink {...props}>{content}</SupportHelpLink>;
}

/** 현재 화면에서 도움말을 열 때 허용된 저금통/디자인 번호만 함께 연결한다. */
export default function SupportHelpLink({children="도움말 및 문의",...props}) {
  const [,refresh]=useState(0);
  // memoryjar 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(()=>{const update=()=>refresh(n=>n+1);window.addEventListener("memoryjar:support-context",update);return()=>window.removeEventListener("memoryjar:support-context",update);},[]);
  const location=useLocation();return <Link to={supportNewUrl(location).replace("/support/new","/help")} {...props}>{children}</Link>;
}
