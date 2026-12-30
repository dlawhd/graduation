// 회원과 비회원의 문의 기록을 목록으로 표시한다.
import { Link } from "react-router-dom";
import SupportStatusBadge from "./SupportStatusBadge";
import { supportTime } from "./supportView.mjs";
import { SUPPORT_CATEGORIES } from "./supportContext.mjs";

/** 본인 문의와 브라우저 문의의 표시만 재사용한다. 목록 데이터의 접근 권한은 각 API에서 검사한다. */
export default function SupportInquiryList({ items, pathFor, history = false }) {
  return <div className={`sc-ticket-list${history ? " sc-history-list" : ""}`}>{items.map(ticket => <Link key={ticket.inquiryId} to={pathFor(ticket.inquiryId)} className="sc-ticket-row">
    <div><span className="sc-meta">{SUPPORT_CATEGORIES[ticket.category] || "AI 생성 및 결과 품질"}</span><h3>{ticket.title || (ticket.style ? "AI 생성 문의" : "문의")}</h3>
      <p>{ticket.contentExpired ? "문의 보관 기간이 지났습니다." : ticket.description}</p><time>{supportTime(ticket.createdAt)}</time></div>
    <div><SupportStatusBadge status={ticket.status}/><span className="sc-row-open">문의 확인 →</span></div>
  </Link>)}</div>;
}

/** 한 페이지뿐일 때는 의미 없는 이전·다음 버튼을 숨긴다. 커서가 있는 목록에서만 이동한다. */
export function SupportListPagination({ page, nextBefore, busy, onPrevious, onNext }) {
  if (page === 0 && !nextBefore) return null;
  return <nav className="sc-pages" aria-label="문의 목록 페이지"><button type="button" disabled={busy || page === 0} className="support-letter-action" onClick={onPrevious}>이전</button><span>{page + 1} 페이지</span><button type="button" disabled={busy || !nextBefore} className="support-letter-action" onClick={onNext}>다음</button></nav>;
}

/** 내 문의는 페이지가 많아져도 현재 번호 주변과 처음·마지막 번호만 표시한다. */
export function SupportNumberedPagination({ page, totalPages, busy, onPageChange }) {
  if (!(totalPages > 1)) return null;
  const start = Math.max(0, Math.min(page - 1, totalPages - 3));
  const nearby = Array.from({ length: Math.min(3, totalPages) }, (_, index) => start + index);
  const visible = [...new Set([0, ...nearby, totalPages - 1])];
  return <nav className="sc-pages flex-wrap !gap-2" aria-label="내 문의 페이지">
    {visible.map((index, position) => <div key={index} className="flex items-center gap-2">
      {position > 0 && index - visible[position - 1] > 1 && <span aria-hidden="true">…</span>}
      <button type="button" aria-label={`${index + 1} 페이지`} aria-current={index === page ? "page" : undefined}
        disabled={busy} className={`support-letter-action${index === page ? " is-primary" : ""}`}
        onClick={() => onPageChange(index)}>{index + 1}</button>
    </div>)}
  </nav>;
}
