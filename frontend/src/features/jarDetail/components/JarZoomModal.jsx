// 확대 화면에서 전체 쪽지와 내 쪽지를 검색하고 페이지별로 보여 준다.
import { useModalFocus } from "../hooks/useModalFocus";
import { useLayoutEffect, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { storedSlot, slotDimensions } from "../../jarDesign/slotGeometry.mjs";
import ReactionBar from "./ReactionBar";
import { NoteScrapbookCard, scrapbookPalette } from "./NoteScrapbookCard";
import { getThemeIcon } from "../theme/jarDetailTheme";
import JarCustomDesignVisual from "./JarCustomDesignVisual";

/*
 * JarZoomModal 역할
 *
 * 저금통을 크게 들여다보는 모달 컴포넌트야.
 *
 * 쉽게 말하면:
 * - 오픈 전에는 본인이 넣은 쪽지만 보여주고
 * - 오픈 후에는 쪽지를 스크랩북 카드로 모아 보여주고
 * - 제목/내용/장소/태그로 쪽지를 검색할 수 있게 해준다.
 *
 * 이 컴포넌트는 직접 서버 요청을 하지 않고,
 * 부모인 JarDetailPage가 넘겨준 notes, loading, error 값으로 화면만 그린다.
 */
export default function JarZoomModal({
  open,
  suspended = false,
  jar,
  notes,
  pagination,
  scope = "ALL",
  onQueryChange,
  loading,
  error,
  onClose,
  onRetry,
  onOpenNoteDetail,
  onReactNote,
  reactingNoteId,
  onReloadDesignImage = null,
}) {

  const dialogRef = useRef(null);
  useModalFocus(open, suspended, dialogRef, onClose);
  // notes가 혹시 배열이 아니어도 화면이 터지지 않게 안전하게 맞춘다.
  const safeNotes = Array.isArray(notes) ? notes : [];

  // 저금통이 실제로 열렸는지 확인하는 값이야.
  // 오픈 전에는 전체 쪽지 탭·리액션·댓글을 표시하지 않는다.
  const isJarOpen = !!jar?.isOpen;
  const palette = scrapbookPalette;

  // 서버가 오픈 전에는 본인 쪽지만, 오픈 후에는 선택한 범위만 반환한다.
  const visibleNotes = safeNotes;

  // 오른쪽 검색창 상태
  const [searchForm, setSearchForm] = useState("");
  const [composingSearch, setComposingSearch] = useState(false);

  // 오른쪽 목록 페이지
  const notePage = (pagination?.page ?? 0) + 1;
  const [selectedNoteId, setSelectedNoteId] = useState(null);
  const [appliedSearch, setAppliedSearch] = useState("");

  // 검색어/태그 기준으로 필터링
  // 서버가 전체 본문·태그를 검색하므로 짧은 previewContent로 다시 필터링하지 않는다.
  const filteredNotes = visibleNotes;

  // 왼쪽 저금통 안에 보여줄 쪽지도 검색 결과 기준으로 8개만
  const previewNotes = useMemo(() => {
    return isJarOpen ? [] : filteredNotes.slice(0, 8);
  }, [isJarOpen, filteredNotes]);

  // 오른쪽 총 페이지 수
  const notePageCount = Math.max(1, pagination?.totalPages || 0);

  // 왼쪽 둥둥 떠다니는 쪽지들
  const floatingNotes = useMemo(() => {
    return previewNotes.map((note, index) => {
      const topList = [20, 28, 35, 43, 51, 59, 32, 47];
      const leftList = [18, 47, 30, 56, 22, 50, 40, 62];
      const rotateList = [-12, 9, -7, 11, -9, 8, -5, 10];
      const durationList = [4.8, 5.6, 5.2, 6.0, 4.9, 5.8, 5.1, 6.2];
      const delayList = [0, 0.4, 0.8, 1.1, 0.2, 1.4, 0.6, 1.7];
      const driftXList = [-8, 10, -6, 12, -10, 7, -5, 9];
      const driftYList = [-12, -9, -14, -10, -13, -8, -11, -9];

      return {
        id: note?.noteId ?? note?.id ?? `floating-note-${index}`,
        note,
        top: topList[index % topList.length],
        left: leftList[index % leftList.length],
        rotate: rotateList[index % rotateList.length],
        duration: durationList[index % durationList.length],
        delay: delayList[index % delayList.length],
        driftX: driftXList[index % driftXList.length],
        driftY: driftYList[index % driftYList.length],
      };
    });
  }, [previewNotes]);

  // 모달 새로 열릴 때 검색 초기화 + 첫 페이지
  useEffect(() => {
    if (!open) return;

    setSearchForm("");
    setComposingSearch(false);

    setSelectedNoteId(null);
    setAppliedSearch("");
    onQueryChange?.({ page: 0, q: "", tag: "", scope: isJarOpen ? "ALL" : "MINE" });
  }, [open, isJarOpen]);

  // 전체 쪽지와 내가 쓴 쪽지 사이를 전환한다.
  function changeScope(nextScope) {
    setSearchForm("");
    setComposingSearch(false);
    setAppliedSearch("");
    onQueryChange?.({ page: 0, q: "", tag: "", scope: isJarOpen ? nextScope : "MINE" });
  }

  // 선택한 쪽지 목록 페이지로 이동한다.
  function changePage(page) {
    onQueryChange?.({ page: page - 1, q: appliedSearch, tag: "" });
  }

  // 현재 조건으로 쪽지를 검색한다.
  function runSearch(query) {
    setAppliedSearch(query);
    onQueryChange?.({ page: 0, q: query, tag: "" });
  }

  // 한글 조합이 끝나고 입력이 멈췄을 때만 조회한다. 범위 변경과 닫기 때 예약도 정리된다.
  const runScheduledSearch = useEffectEvent(runSearch);
  // 화면 상태가 달라지면 이전에 예약한 타이머를 정리한다.
  useEffect(() => {
    const query = searchForm.trim();
    if (!open || composingSearch || query === appliedSearch) return;
    const timer = window.setTimeout(() => runScheduledSearch(query), 300);
    return () => window.clearTimeout(timer);
  }, [open, scope, composingSearch, searchForm, appliedSearch]);

  // 입력한 검색 조건을 목록에 반영한다.
  function applySearch(event) {
    event.preventDefault();
    const query = searchForm.trim();
    if (!composingSearch && query !== appliedSearch) runSearch(query);
  }

  // Hook과 함수 선언이 끝난 뒤에 return null 처리해야 한다.
  if (!open) return null;

  const pageNavigation = (
    <nav aria-label="쪽지 목록 페이지" className="scrapbook-pages">
      <span className="sr-only" aria-live="polite">{notePage} / {notePageCount} 페이지</span>
      <button type="button" aria-label="이전 페이지"
        onClick={() => changePage(notePage - 1)} disabled={loading || notePage <= 1}>‹</button>
      {Array.from({ length: Math.min(5, notePageCount) }, (_, index) =>
        Math.max(1, Math.min(notePage - 2, notePageCount - 4)) + index
      ).map(page => (
        <button key={page} type="button" aria-current={page === notePage ? "page" : undefined}
          onClick={() => changePage(page)} disabled={loading || page === notePage}>
          {page}
        </button>
      ))}
      <button type="button" aria-label="다음 페이지"
        onClick={() => changePage(notePage + 1)} disabled={loading || notePage >= notePageCount}>›</button>
    </nav>
  );

  return createPortal(
    <div aria-hidden={suspended || undefined} style={suspended ? { visibility: "hidden" } : undefined} className="fixed inset-0 z-[9991] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-900/55 px-4 py-4 sm:py-6">
      <style>
        {`
          @keyframes jarZoomPop {
            0% {
              opacity: 0;
              transform: translateY(18px) scale(0.82);
            }
            100% {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
          }

          .jar-zoom-pop {
            animation: jarZoomPop 280ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          @keyframes floatJarNote {
            0% {
              transform: translate(0, 0) rotate(var(--note-rotate));
            }
            25% {
              transform:
                translate(calc(var(--drift-x) * 0.6), calc(var(--drift-y) * 0.4))
                rotate(calc(var(--note-rotate) + 4deg));
            }
            50% {
              transform:
                translate(var(--drift-x), var(--drift-y))
                rotate(calc(var(--note-rotate) - 3deg));
            }
            75% {
              transform:
                translate(calc(var(--drift-x) * 0.45), calc(var(--drift-y) * 0.65))
                rotate(calc(var(--note-rotate) + 2deg));
            }
            100% {
              transform: translate(0, 0) rotate(var(--note-rotate));
            }
          }

          .jar-floating-note {
            animation-name: floatJarNote;
            animation-timing-function: ease-in-out;
            animation-iteration-count: infinite;
            animation-direction: alternate;
          }

          .jar-zoom-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
          }

          .jar-zoom-scroll::-webkit-scrollbar {
            width: 8px;
          }

          .jar-zoom-scroll::-webkit-scrollbar-track {
            background: transparent;
            margin: 16px 0;
          }

          .jar-zoom-scroll::-webkit-scrollbar-thumb {
            background: rgba(148, 163, 184, 0.45);
            border-radius: 999px;
            border: 2px solid rgba(255, 255, 255, 0.95);
          }

          .jar-zoom-scroll::-webkit-scrollbar-thumb:hover {
            background: rgba(100, 116, 139, 0.65);
          }

          .jar-zoom-note-list-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
          }

          .jar-zoom-note-list-scroll::-webkit-scrollbar {
            width: 8px;
          }

          .jar-zoom-note-list-scroll::-webkit-scrollbar-track {
            background: transparent;
            margin: 12px 0;
          }

          .jar-zoom-note-list-scroll::-webkit-scrollbar-thumb {
            background: rgba(148, 163, 184, 0.45);
            border-radius: 999px;
            border: 2px solid rgba(255, 255, 255, 0.95);
          }

          .jar-zoom-note-list-scroll::-webkit-scrollbar-thumb:hover {
            background: rgba(100, 116, 139, 0.65);
          }
        `}
      </style>

      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="쪽지 확인" tabIndex={-1} inert={suspended ? true : undefined} data-opened={isJarOpen || undefined} className="note-scrapbook scrapbook-list jar-zoom-pop relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-[34px] border border-white/70 bg-white/95 shadow-[0_30px_90px_rgba(15,23,42,0.28)] backdrop-blur-sm sm:max-h-[calc(100dvh-3rem)]">
        {/* 상단 제목/닫기 영역 */}
        <div className="scrapbook-header scrapbook-list-header flex-none px-4 py-4 sm:px-6">
          <div className="scrapbook-title-row flex items-center justify-between gap-3">
            <div>
              <h2 className="scrapbook-title text-xl">쪽지 목록</h2>
              {isJarOpen && (
                <div role="group" aria-label="쪽지 보기 범위" className="scrapbook-tabs">
                  <button type="button" aria-pressed={scope === "ALL"} disabled={loading}
                    onClick={() => scope !== "ALL" && changeScope("ALL")}>전체 쪽지</button>
                  <button type="button" aria-pressed={scope === "MINE"} disabled={loading}
                    onClick={() => scope !== "MINE" && changeScope("MINE")}>내가 넣은 쪽지</button>
                </div>
              )}
            </div>

            {isJarOpen && (
              <div className="scrapbook-jar-art" aria-label="저금통 미리보기">
                {jar?.design ? (
                  <NoteJarPreview design={jar.design} name={jar.name} />
                ) : (
                  <div className="scrapbook-legacy-jar" role="img" aria-label={(jar?.name || "저금통") + " 디자인"}>
                    <span aria-hidden="true">{getThemeIcon(jar?.theme, 36)}</span>
                  </div>
                )}
              </div>
            )}

            {!isJarOpen && <button
              type="button"
              onClick={onClose}
              className="min-h-11 shrink-0 whitespace-nowrap rounded-full border border-slate-200 px-3 py-1 text-sm font-bold text-slate-500 transition hover:bg-slate-50"
            >
              닫기
            </button>}
          </div>
        </div>

        {/* 모달 본문 영역 */}
        <div className="jar-zoom-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain scrapbook-list-scroll px-4 pb-6 pt-4 sm:px-6">
          <div
            className={isJarOpen ? "min-w-0" : "grid min-w-0 gap-5 lg:grid-cols-2"}
          >
            {/* 왼쪽: 확대 저금통 */}
            {!isJarOpen && <section
              className={`flex self-stretch flex-col rounded-[30px] border p-6 shadow-sm lg:h-full scrapbook-paper`}
            >
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${palette.countChip}`}
                >
                  {isJarOpen ? "OPEN" : "LOCKED"}
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${palette.countChip}`}
                >
                  {scope === "MINE" ? `내 쪽지 ${pagination?.totalElements ?? safeNotes.length}개` : `쪽지 ${pagination?.totalElements ?? safeNotes.length}개`}
                </span>
              </div>

              <div className="relative mx-auto flex h-[520px] w-full max-w-[430px] items-center justify-center">
                <div
                  className={`absolute inset-8 rounded-full blur-3xl bg-[#e5ecdf]`}
                />

                {jar?.design ? (
                  <div className="relative z-10 flex w-full min-w-0 flex-col items-center gap-4">
                    <JarCustomDesignVisual
                      design={jar.design}
                      alt={`${jar?.name || "저금통"} 확대 디자인`}
                      centerCustomBody
                      className="w-full max-w-[280px] sm:max-w-[360px]"
                      onReload={onReloadDesignImage}
                      allow3D
                    />
                    <span className="rounded-full bg-white/90 px-4 py-2 text-sm font-black text-slate-700 shadow">
                      {scope === "MINE" ? "내가 넣은 쪽지만 보여요" : `쪽지 ${pagination?.totalElements ?? safeNotes.length}개`}
                    </span>
                  </div>
                ) : (
                  <>
                    {/* 디자인이 없는 기존 Jar만 Theme 기반 뚜껑과 몸통을 표시한다. */}
                    <div
                      className={`absolute top-[86px] z-20 h-14 w-52 rounded-full bg-[#32624b] shadow-lg`}
                    />
                    <div className="absolute top-[103px] z-30 h-3 w-20 rounded-full bg-slate-700/80" />

                    <div
                      className={`relative z-10 mt-14 h-[320px] w-full max-w-[280px] overflow-hidden sm:h-[360px] rounded-[42%_42%_28%_28%] border-[5px] border-[#c6d7c9] bg-white/45 shadow-[0_24px_60px_rgba(15,23,42,0.16)]`}
                    >
                  <div className="absolute left-8 top-10 h-40 w-10 rounded-full bg-white/55 blur-sm" />
                  <div className="absolute right-10 top-16 h-24 w-5 rounded-full bg-white/38 blur-sm" />

                  {/* 저금통 안 쪽지들 */}
                  {!loading && !error && floatingNotes.length > 0 && (
                    <div className="absolute inset-0">
                      {floatingNotes.map((item) => {
                        const note = item.note;

                        return (
                          <div
                            key={item.id}
                            className="jar-floating-note absolute flex h-[78px] w-[92px] items-center justify-center rounded-[18px] border-2 border-sky-300 bg-white/88 p-2 text-center shadow-[0_10px_22px_rgba(15,23,42,0.12)]"
                            style={{
                              top: `${item.top}%`,
                              left: `${item.left}%`,
                              "--note-rotate": `${item.rotate}deg`,
                              "--drift-x": `${item.driftX}px`,
                              "--drift-y": `${item.driftY}px`,
                              animationDuration: `${item.duration}s`,
                              animationDelay: `${item.delay}s`,
                              transform: `rotate(${item.rotate}deg)`,
                            }}
                          >
                            <div className="absolute right-0 top-0 h-4 w-4 rounded-bl-[10px] border-b-2 border-l-2 border-sky-300 bg-white/80" />

                            <p className="line-clamp-2 px-2 text-center text-[11px] font-black leading-4 text-slate-700">
                              {note?.title || "제목 없는 쪽지"}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 비어 있음 */}
                  {!loading && !error && previewNotes.length === 0 && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                      <div className="flex h-[82px] w-[82px] items-center justify-center">
                        {getThemeIcon(jar?.theme, 76)}
                      </div>

                      <div className="rounded-full bg-white/80 px-4 py-2 text-sm font-bold text-slate-700 shadow">
                        {appliedSearch ? "검색 조건에 맞는 쪽지가 없어요" : scope === "MINE" ? "아직 내가 넣은 쪽지가 없어요" : "아직 쪽지가 없어요"}
                      </div>
                    </div>
                  )}

                  {/* 로딩 */}
                  {loading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                      <div className="h-24 w-24 animate-pulse rounded-full bg-white/60" />
                      <div className="h-5 w-36 animate-pulse rounded-full bg-white/70" />
                    </div>
                  )}

                  {/* 에러 */}
                  {!loading && error && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
                      <p className="text-sm font-bold text-slate-700">
                        쪽지를 불러오지 못했어요.
                      </p>

                      <p className="text-xs leading-6 text-slate-500">
                        {error}
                      </p>

                      <button
                        type="button"
                        onClick={onRetry}
                        className={`rounded-2xl border px-4 py-2 text-sm font-bold transition ${palette.outlineBtn}`}
                      >
                        다시 불러오기
                      </button>
                    </div>
                  )}
                    </div>
                  </>
                )}
              </div>

            </section>}
            {/* 오른쪽: 쪽지 요약 목록 */}
            {(
              <aside className="min-w-0">
                {/* 검색창 위쪽 영역 */}
                <div className="shrink-0">
                  {!isJarOpen && <span className="scrapbook-primary mb-4 inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-bold">내가 넣은 쪽지</span>}
                  {!isJarOpen && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm leading-6 text-emerald-900">내가 넣은 쪽지만 확인할 수 있어요. 다른 멤버의 쪽지와 작성 여부는 저금통이 열린 뒤에 공개돼요.</p>}

                  <form
                    onSubmit={applySearch}
                    className="scrapbook-search"
                  >
                    <span className="scrapbook-search-icon" aria-hidden="true" />
                    <input
                      type="search"
                      value={searchForm}
                      maxLength={200}
                      onChange={event => setSearchForm(event.target.value)}
                      onCompositionStart={() => setComposingSearch(true)}
                      onCompositionEnd={event => {
                        setSearchForm(event.currentTarget.value);
                        setComposingSearch(false);
                      }}
                      placeholder="제목, 내용, 태그 검색"
                      aria-label="제목, 내용, 태그 검색"
                      className="scrapbook-input min-h-11 w-full rounded-xl px-4 text-sm font-semibold"
                    />
                  </form>

                  <div className={isJarOpen && !appliedSearch ? "sr-only" : "mb-4 flex items-center justify-between"}>
                    <p className="text-xs font-semibold text-slate-500">
                      검색 결과 {pagination?.totalElements ?? filteredNotes.length}개
                    </p>

                    {appliedSearch && (
                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-bold ${palette.countChip}`}
                      >
                        필터 적용됨
                      </span>
                    )}
                  </div>
                </div>

                <div aria-busy={loading}>
                  {loading && <p className="scrapbook-message" role="status">쪽지를 불러오고 있어요.</p>}

                  {!loading && error && (
                    <div className="scrapbook-message" role="alert">
                      <p>{error}</p>
                      <button type="button" onClick={onRetry} className="scrapbook-outline mt-3 min-h-11 rounded-xl px-4 font-bold">
                        다시 불러오기
                      </button>
                    </div>
                  )}

                  {!loading && !error && filteredNotes.length === 0 && (
                    <p className="scrapbook-message">
                      {appliedSearch ? "검색 조건에 맞는 쪽지가 없어요." : scope === "MINE" ? "아직 내가 넣은 쪽지가 없어요." : "아직 들어간 쪽지가 없어요."}
                    </p>
                  )}

                  {!loading && !error && filteredNotes.length > 0 && (
                    <div className={isJarOpen ? "scrapbook-grid" : "grid gap-3"}>
                      {filteredNotes.map(note => {
                        const noteId = note.noteId ?? note.id;
                        return (
                          <NoteScrapbookCard
                            key={noteId}
                            note={note}
                            selected={noteId === selectedNoteId}
                            onOpen={() => {
                              setSelectedNoteId(noteId);
                              onOpenNoteDetail?.(noteId);
                            }}
                          >
                            {isJarOpen && (
                              <details className="scrapbook-card-reactions">
                                <summary className="flex min-h-11 cursor-pointer items-center gap-4 text-sm">
                                  <span aria-label="리액션">♡ {(note.reactionCounts ?? []).reduce((sum, item) => sum + (item?.count ?? 0), 0)}</span>
                                  <span>댓글 {note.commentCount ?? 0}</span>
                                </summary>
                                <ReactionBar
                                  note={note}
                                  palette={palette}
                                  loading={reactingNoteId === noteId}
                                  onReact={emoji => onReactNote?.(noteId, emoji)}
                                />
                              </details>
                            )}
                          </NoteScrapbookCard>
                        );
                      })}
                    </div>
                  )}
                </div>

                {!isJarOpen && !error && notePageCount > 1 && pageNavigation}
              </aside>
            )}
          </div>
        </div>
        {isJarOpen && (
          <footer className="scrapbook-list-footer">
            {!error && pageNavigation}
            <button className="scrapbook-outline min-h-11 rounded-xl px-5 text-sm font-bold"
              type="button" onClick={onClose}>닫기</button>
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
}

/** 열린 쪽지 목록에서만 그림판의 빈 여백을 제외하고 저금통 전체를 맞춘다. */
function NoteJarPreview({ design, name }) {
  const preview = useRef(null);
  useLayoutEffect(() => {
    const node = preview.current;
    node.style.transform = "";
    const points = design.bodyStyle === "CUSTOM" ? design.customBody?.points : null;
    const xs = [], ys = [];
    if (points?.length) {
      for (const { x, y } of points) {
        xs.push(x);
        ys.push(y);
      }
    } else {
      // 기본 저금통은 귀와 꼬리 등 별도 SVG 장식도 포함한다.
      for (const svg of node.querySelectorAll(".jar-artwork > svg")) {
        const { x, y, width, height } = svg.getBBox();
        if (!width || !height) continue;
        xs.push(x / 480, (x + width) / 480);
        ys.push(y / 480, (y + height) / 480);
      }
    }
    if (!xs.length) return;
    const slot = storedSlot(design);
    if (slot) {
      const { width, height } = slotDimensions(slot.sizeRatio, slot.slotStyle);
      xs.push(slot.centerX - width / 2, slot.centerX + width / 2);
      ys.push(slot.centerY - height / 2, slot.centerY + height / 2);
    }
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    const span = Math.max(right - left, bottom - top);
    if (!(span > 0)) return;
    // 가장자리에 테두리와 그림자 여유를 남기고 사진과 투입구도 함께 이동한다.
    node.style.transform = `scale(${0.92 / span}) translate(${(1 - left - right) * 50}%, ${(1 - top - bottom) * 50}%)`;
  }, [design]);

  return <div ref={preview} className="aspect-square w-full">
    <JarCustomDesignVisual design={design} alt={(name || "저금통") + " 디자인"} className="w-full" compact />
  </div>;
}
