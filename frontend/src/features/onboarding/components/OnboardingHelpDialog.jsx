// 사용법을 검색하고 원하는 안내를 다시 시작하게 한다.
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ONBOARDING_TUTORIAL_KEY as tutorial } from "../../../api/onboardingApi";
import RecoveryBoundary, { lazyPage } from "../../../components/RecoveryBoundary";
import { askUser } from "../../../components/userFeedback";
import { CHAT_REPLAY_KEY, ONBOARDING_REPLAY_STATE_KEY } from "../constants/onboardingReplay";
import useOnboarding from "../hooks/useOnboarding";
import { tips } from "./FieldLetter";
import HelpIcon from "./HelpIcon";
import HelpJarSample from "./HelpJarSample";
import bird from "./help-postbird.webp";
import postbox from "./help-postbox.webp";
import "./onboardingHelp.css";

// 그림판과 3D 도구는 실제 연습을 선택한 뒤에만 내려받는다.
const HelpDesignDemo = lazyPage(() => import("./HelpDesignDemo"));
const createGuide = { id: "create", label: "새 저금통 만들기", key: tutorial.JAR_CREATE, path: "/jars/new", tags: "제작 방식 모양 사진 이미지 클래식 동물" };
const groups = [
  { title: "시작하기", items: [
    { id: "welcome", label: "전체 소개", key: tutorial.WELCOME, path: "/jars", tags: "Memory Jar 메모리 시작 처음 환영" },
    { id: "list", label: "내 저금통", key: tutorial.JAR_LIST, path: "/jars", tags: "목록 작업 이어하기" },
    createGuide,
  ] },
  { title: "함께하기", items: [
    { id: "note", key: tutorial.JAR_DETAIL, tags: "작성 미리보기 사진 영상 편지" },
    { id: "invite", key: tutorial.JAR_INVITE, tags: "관리 초대코드 링크 유효 시간" },
    { id: "chat", key: CHAT_REPLAY_KEY, tags: "대화 메시지 메세지" },
  ] },
  { title: "꾸미기", items: [
    { id: "draw", tags: "직접 만들기 그림판 펜 지우개 도형 테두리 틀" },
    { id: "scope", tags: "인공지능 에이아이 전체 변환 안쪽 그림 원본 유지" },
    { id: "cut", tags: "누끼 오려내기 점 잇기 자유 선택" },
    { id: "slot", tags: "위치 크기 조절 배지" },
  ] },
  { title: "추억 만나기", items: [
    { id: "turn", tags: "입체 회전 돌리기 정면 복귀 쓰리디" },
    { id: "daily", label: "오늘의 추억 한 장", key: tutorial.DAILY_DRAW, tags: "뽑기 개봉 쪽지 열기" },
  ] },
];

// 안내 항목에 표시할 이름을 찾는다.
function labelOf(item) {
  return item.label ?? tips[item.id][0];
}

// 검색어를 비교하기 쉬운 형태로 맞춘다.
function normalize(value) {
  return value.toLowerCase().replace(/\s/g, "");
}

// 안내 화면의 이동 경로를 그린다.
function FlightPath() {
  return <svg className="help-flight" aria-hidden="true" viewBox="0 0 250 22" preserveAspectRatio="none">
    <path d="M2 16 Q50 11 100 15 T217 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeDasharray=".1 7" />
    <path d="M221 8 247 2 236 20 230 14 227 17 227 12Z M227 12 247 2 230 14" fill="#efe9d4" stroke="currentColor" strokeLinejoin="round"/>
  </svg>;
}

/** 제목과 검색창은 고정하고 기능 목록만 스크롤할 수 있도록 분리한다. */
function HelpWindow({ jars, onClose }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { openTutorial } = useOnboarding();
  const dialogRef = useRef(null);
  const backRef = useRef(null);
  const lastTopic = useRef(null);
  const listRef = useRef(null);
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [practice, setPractice] = useState(null);
  const term = normalize(query);
  // 검색 조건에 맞는 안내 항목을 추린다.
  const results = groups.map(({ title, items }) => ({
    title, items: items.filter(item => normalize([title, labelOf(item), item.tags].join(" ")).includes(term)),
  })).filter(group => group.items.length);
  const count = results.reduce((total, group) => total + group.items.length, 0);

  // 모바일 메뉴가 먼저 잠금을 해제한 다음 도움말이 스크롤 상태를 인계받아야 한다.
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    const opener = Array.from(document.querySelectorAll('[aria-controls="mobile-header-menu"], [aria-controls="header-profile"]'))
      .find(button => button.getClientRects().length);
    document.body.style.overflow = "hidden";
    dialog.showModal();
    // 모바일 키보드가 올라오면 실제로 보이는 영역 안에 검색 결과와 닫기 버튼을 둔다.
    const viewport = window.visualViewport;
    // 창 크기에 맞춰 도움말 배치를 갱신한다.
    function resize() {
      dialog.style.setProperty("--help-height", viewport.height + "px");
      dialog.style.setProperty("--help-top", viewport.offsetTop + "px");
    }
    if (viewport) {
      resize();
      viewport.addEventListener("resize", resize);
      viewport.addEventListener("scroll", resize);
    }
    return () => {
      viewport?.removeEventListener("resize", resize);
      viewport?.removeEventListener("scroll", resize);
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // 창이 열린 동안 키보드 초점을 관리한다.
  useLayoutEffect(() => {
    if (practice) backRef.current.focus({ preventScroll: true });
    else lastTopic.current?.focus({ preventScroll: true });
  }, [practice]);

  // 검색어로 이용 안내를 찾는다.
  function search(value) {
    setQuery(value);
    listRef.current.scrollTop = 0;
  }

  // 상세 화면에서는 지금 보고 있는 저금통을 우선한다. 그 밖의 화면은 내정보의 최근 목록을 재사용한다.
  function jarFor(id) {
    const current = location.pathname.match(/^\/jars\/(\d+)\/?$/)?.[1];
    if (current) return current;
    const recent = jars.filter(jar => jar?.jarId);
    if (id === "invite") return recent.find(jar => ["OWNER", "ADMIN"].includes(jar.myRole))?.jarId;
    if (id === "daily") return (recent.find(jar => jar.isOpen) ?? recent[0])?.jarId;
    return recent[0]?.jarId;
  }

  /** 같은 화면의 안내는 바로 열고, 화면 이동이 필요한 안내는 목적지의 버튼이 준비된 뒤 연다. */
  async function select(item, button) {
    const jarId = item.key && !item.path ? jarFor(item.id) : null;
    if (!item.path && !jarId) {
      lastTopic.current = button;
      setPractice(item);
      return;
    }
    const path = item.path ?? "/jars/" + jarId;
    const same = location.pathname === path && (item.id !== "create" || !location.search);
    if (!same && location.pathname === "/jars/design/new") {
      const proceed = await askUser("안내 화면으로 이동하면 저장하지 않은 작업이 사라질 수 있어요.\n이동할까요?");
      if (!proceed || !dialogRef.current?.open) return;
    }
    onClose();
    if (same && item.path) {
      openTutorial(item.key, { force: true });
      return;
    }
    // 상세 안내는 같은 주소에서도 모달·권한 확인을 거치도록 한 번만 쓰는 이동 상태로 전달한다.
    navigate(same ? location : path, {
      replace: same, preventScrollReset: same,
      state: { ...(same ? location.state : null), [ONBOARDING_REPLAY_STATE_KEY]: item.key },
    });
  }

  return <dialog ref={dialogRef} className="help-post" data-practice={practice?.id}
    aria-labelledby={practice ? "practice-title" : "onboarding-help-title"}
    onKeyDown={event => event.stopPropagation()}
    onCancel={event => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      if (practice) setPractice(null);
      else onClose();
    }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
    }}>
    <button type="button" className="help-close" aria-label="이용 방법 선택창 닫기" onClick={onClose}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24"><path d="m5 5 14 14M19 5 5 19" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round"/></svg>
    </button>
    <div className="help-index" hidden={!!practice}>
      <header>
        <h2 id="onboarding-help-title">어떤 방법을 다시 볼까요?</h2>
        <p>궁금한 기능을 누르면 안내가 시작돼요.</p>
        <img className="help-bird" src={bird} alt="" />
      </header>
      <div className="help-search">
        <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2.2" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="8" /><path d="M16.5 16.5 22 22" strokeLinecap="round" />
        </svg>
        <input ref={searchRef} type="search" placeholder="기능 검색" aria-label="기능 검색" value={query} maxLength={60}
          onChange={event => search(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && count === 1) {
              event.preventDefault();
              listRef.current.querySelector("button").click();
            }
          }} />
        {query && <button type="button" aria-label="검색어 지우기" onClick={() => { search(""); searchRef.current.focus(); }}>×</button>}
      </div>
      <span role="status" className="sr-only">{term && "검색 결과 " + count + "개"}</span>
      <div className="help-results" ref={listRef}>
        {results.map(({ title, items }) => <section key={title} aria-label={title}>
          <h3>{title}<FlightPath /></h3>
          {items.map(item => <button key={item.id} className="help-topic" type="button"
            onClick={event => select(item, event.currentTarget)}>
            <HelpIcon topic={item.id} />{labelOf(item)}
            <span aria-hidden="true" className="help-arrow" />
          </button>)}
          {title === "추억 만나기" && !term && <img className="help-box" alt="" src={postbox} />}
        </section>)}
        {!count && <p className="help-empty">일치하는 기능이 없어요. 다른 단어로 검색해 보세요.</p>}
      </div>
    </div>
    {practice && <div className="help-practice">
      <header>
        <button ref={backRef} type="button" aria-label="이용 방법 목록으로" onClick={() => setPractice(null)}>← 목록</button>
        <h2 id="practice-title">{labelOf(practice)}</h2>
        <p>예시로 연습해요. 실제로 저장되거나 전송되지 않아요.</p>
      </header>
      <div className="help-workspace">
        <RecoveryBoundary>
          {practice.key ? <HelpJarSample topic={practice.id} /> :
            <Suspense fallback={<p role="status">연습할 도구를 준비하고 있어요…</p>}>
              <HelpDesignDemo topic={practice.id} />
            </Suspense>}
        </RecoveryBoundary>
      </div>
    </div>}
  </dialog>;
}

/**
 * 내정보의 이용 방법에서 원하는 안내를 다시 선택하는 공통 창이다.
 * 완료·건너뛰기 기록은 지우지 않는다. 닫으면 검색어와 임시 연습 데이터만 함께 버린다.
 */
export default function OnboardingHelpDialog({ isOpen, jars = [], onClose }) {
  if (!isOpen || typeof document === "undefined") return null;
  return createPortal(<HelpWindow jars={jars} onClose={onClose} />, document.body);
}
