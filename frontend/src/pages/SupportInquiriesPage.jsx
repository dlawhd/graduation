// 현재 권한에 맞게 내 문의 목록과 운영 문의함을 표시한다.
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import SupportInquiryDetail from "../features/support/SupportInquiryDetail";
import SupportStatusBadge from "../features/support/SupportStatusBadge";
import StatusNotice from "../components/feedback/StatusNotice";
import SupportCenterLayout from "../features/support/SupportCenterLayout";
import { SupportLetterIcon } from "../features/support/SupportLetterLayout";
import OperatorSupportInbox from "../features/support/OperatorSupportInbox";
import SupportInquiryList, { SupportNumberedPagination } from "../features/support/SupportInquiryList";
import { useSupportInquiryList } from "../features/support/useSupportInquiryList";
import { supportCenterPaths, supportInquiryId } from "../features/support/supportCenter.mjs";

/** 내 문의와 운영 문의함의 권한·화면을 분리한다. 계정 전환 시 이전 문의 상태를 재사용하지 않는다. */
export default function SupportInquiriesPage({ me, checkingAuth, operator = false, onInquiryViewed }) {
  const key = me?.userId ?? me?.id ?? "anonymous";
  return operator ? <OperatorSupportInbox key={key} me={me} checkingAuth={checkingAuth} onInquiryViewed={onInquiryViewed}/> : <UserSupportInquiries key={key} me={me} checkingAuth={checkingAuth} onInquiryViewed={onInquiryViewed}/>;
}

/** 본인 문의의 목록·상세를 표시하고 실시간 갱신은 로그인한 목록에서만 연결한다. */
function UserSupportInquiries({ me, checkingAuth, onInquiryViewed }) {
  const { inquiryId: rawId } = useParams(), location = useLocation();
  const userId = me?.userId ?? me?.id, inquiryId = supportInquiryId(rawId);
  const paths = supportCenterPaths(location.search);
  const list = useSupportInquiryList({ userId, numbered: true, enabled: Boolean(userId && !checkingAuth && !rawId) });
  const [searchInput, setSearchInput] = useState("");
  const [summary, setSummary] = useState(null);
  const ticket = summary?.inquiryId === inquiryId ? summary : null;
  const firstVisit = !list.loading && !list.error && !list.query && list.result?.items.length === 0;
  const loginUrl = `/?${new URLSearchParams({ returnTo: location.pathname + location.search })}`;
  return <SupportCenterLayout active="inquiries" title={rawId ? "문의와 답변" : "내 문의"} description={rawId ? "필요한 설명을 이어서 남기고, 해결됐다면 알려주세요." : "남긴 문의와 답변을 한곳에서 확인하세요."} showLoginHelp={!checkingAuth && !me}>
    {checkingAuth ? <StatusNotice type="loading" title="로그인을 확인하고 있어요."/> : !me ? <section className="sc-empty-card"><h2>로그인 후 내 문의를 확인할 수 있어요.</h2><p>로그인 없이 남긴 문의는 로그인 문제 문의에서 확인해 주세요.</p><Link to={loginUrl} className="support-letter-action is-primary">로그인하기</Link><Link to={paths.login} className="sc-text-link">로그인 문제 문의 →</Link></section> : rawId ? !inquiryId ? <StatusNotice type="error">문의 번호가 올바르지 않아요. <Link to={paths.inquiries} className="underline">내 문의 목록으로</Link></StatusNotice> : <div className="sc-detail-grid">
      <aside className="sc-detail-nav"><Link to={paths.inquiries}>← 내 문의 목록</Link>{ticket && <section><h2>문의 진행 상태</h2><SupportStatusBadge status={ticket.status}/><p>{ticket.contentExpired ? "문의 보관 기간이 지났습니다." : ticket.status === "WAITING_USER" ? "운영자가 확인에 필요한 내용을 추가로 요청했어요. 아래에 설명을 이어서 남겨주세요." : ticket.status === "RESOLVED" ? "해결된 문의예요. 문제가 계속되면 다시 문의할 수 있어요." : "문의와 답변을 확인하고, 필요한 설명을 이어서 남길 수 있어요."}</p></section>}<section><h3>내 문의에 대해</h3><p>다른 사용자에게 공개되지 않아요.<br/>문제가 해결됐다면 ‘해결됐어요’를 눌러주세요.</p></section></aside>
      <div className="sc-detail-card"><SupportInquiryDetail key={`${userId}:${inquiryId}`} inquiryId={inquiryId} userId={userId} onLoaded={setSummary} onInquiryViewed={onInquiryViewed}/></div>
    </div> : <section className="sc-my-inquiries">
      {!firstVisit && <><div className="sc-list-toolbar"><div><h2>내가 남긴 문의</h2><p>{list.result ? `현재 페이지에 ${list.result.items.length}건` : "문의 목록을 확인하고 있어요."}</p></div><div className="sc-refresh"><button type="button" disabled={list.loading} className="support-letter-action" onClick={list.refresh}>새로고침</button><Link to={paths.new} className="support-letter-action is-primary">+ 문의하기</Link></div></div>
      <form className="sc-inquiry-filters" role="search" aria-label="내 문의 검색"
        onSubmit={event => { event.preventDefault(); list.search(searchInput); }}>
        <div className="sc-inquiry-search">
          <input type="search" aria-label="문의 제목이나 내용 검색" placeholder="제목이나 내용으로 검색"
            value={searchInput} maxLength={100} onChange={event => setSearchInput(event.target.value)}/>
          <button type="submit" className="support-letter-action">검색</button>
          {(searchInput || list.query) && <button type="button" className="support-letter-action"
            onClick={() => { setSearchInput(""); list.search(""); }}>초기화</button>}
        </div>
        <fieldset className="sc-inquiry-sort">
          <legend className="sr-only">문의 정렬</legend>
          {[["DESC", "최신순"], ["ASC", "오래된 순"]].map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="inquiry-sort" value={value} className="sr-only"
                checked={list.sort === value} onChange={() => list.changeSort(value)}/>
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      </form></>}
      {list.error && <StatusNotice type="error" onRetry={list.refresh} busy={list.loading}>{list.error}</StatusNotice>}
      {!list.result && !list.error && <StatusNotice type="loading" title="문의 목록을 불러오고 있어요."/>}
      {!list.error && !list.loading && list.result?.items.length === 0 && (list.query
        ? <div className="sc-empty-card" role="status"><h3>검색 결과가 없어요.</h3><p>다른 검색어를 입력해 주세요.</p></div>
        : <div className="sc-empty-card"><div className="sc-empty-icon"><SupportLetterIcon name="info"/></div><h3>아직 남긴 문의가 없어요</h3><p>도움이 필요한 순간이 생기면 편하게 남겨주세요.<br/>사진 없이도 문의할 수 있어요.</p><Link to={paths.new} className="support-letter-action is-primary">첫 문의 남기기</Link><Link to={paths.help} className="sc-text-link">자주 묻는 질문 먼저 보기 →</Link></div>)}
      {list.result?.items.length > 0 && <div aria-busy={list.loading}><SupportInquiryList items={list.result.items} pathFor={id => `/support/inquiries/${id}`}/></div>}
      <SupportNumberedPagination page={list.page} totalPages={list.totalPages} busy={list.loading} onPageChange={list.goToPage}/>
      <aside className="sc-list-note"><SupportLetterIcon name="info"/><p>로그인 문제로 로그인 없이 남긴 문의는 <Link to={paths.login}>로그인 문제 문의</Link>에서 확인해 주세요.</p></aside>
    </section>}
  </SupportCenterLayout>;
}
