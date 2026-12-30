// 오늘 받은 추억과 이전에 뽑은 쪽지를 한 화면에서 살펴보게 한다.
import { useModalFocus } from "../hooks/useModalFocus";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getNoteDetail } from "../../../api/noteApi";
import "./memoryDraw.css";
import { useRequestGate } from "../../../api/useRequestGate";
import envelope from "./drawEnvelope.svg";

// 저금통 배경과 관계없이 공통 대화상자의 색상과 버튼을 사용한다.
const outlineButton = "min-h-11 border-emerald-200 bg-white text-[var(--jar-primary)] hover:bg-[var(--jar-tint)]";
const drawStyles = {
  softCard: "border-emerald-100 bg-white hover:bg-emerald-50",
  emptyBox: "border-emerald-100 bg-[var(--jar-tint)] text-[var(--jar-ink)]",
  hintBox: "border-emerald-100 bg-emerald-50 text-emerald-900",
};

/*
 * MemoryDrawModal 역할
 *
 * "추억 쪽지 뽑기"를 모달로 보여주는 컴포넌트야.
 *
 * 쉽게 말하면:
 * - 평소에는 화면에 보이지 않는다.
 * - 사용자가 "추억 쪽지 뽑기" 버튼을 누르면 열린다.
 * - 오늘 받을 수 있는 추억이 있으면 뽑기 버튼을 보여준다.
 * - 이미 뽑은 추억이 있으면 결과 카드와 뽑기 기록을 보여준다.
 * - 뽑기 기록을 누르면 해당 쪽지 상세 정보를 다시 불러와서 보여준다.
 */
export default function MemoryDrawModal({ open, ...props }) {
  // 닫은 기록이나 다른 저금통의 요청이 다음 창에 남지 않도록 세션을 분리한다.
  return open ? <DrawSession key={props.jar?.jarId ?? props.jar?.id} {...props} /> : null;
}

// 이번 추억 뽑기와 이력 선택 상태를 관리한다.
function DrawSession({
   jar,
   today,
   history = [],
   historyPagination,
   onHistoryPageChange,
   loading,
   drawing,
   error,
   onClose,
   onDraw,
   onReload,
   onOpenNoteDetail,
   realtimeMessage,
   onOpenAllNotes,
   onOpenChat,
 }) {
   const historyPage = historyPagination?.page || 0;
   const historyPageCount = historyPagination?.totalPages || 0;
   // 오늘 결과를 유지하면서 과거 기록만 5개씩 이동한다.
   const historyPager = historyPageCount > 1 ? (
     <nav aria-label="추억 뽑기 기록 페이지" className="mt-4 flex items-center justify-center gap-3 text-sm">
       <button type="button" disabled={loading || historyPage === 0}
         onClick={() => onHistoryPageChange?.(historyPage - 1)}
         className={`rounded-2xl border px-3 py-2 disabled:opacity-40 ${outlineButton}`}>이전</button>
       <span>{historyPage + 1} / {historyPageCount}</span>
       <button type="button" disabled={loading || historyPage + 1 >= historyPageCount}
         onClick={() => onHistoryPageChange?.(historyPage + 1)}
         className={`rounded-2xl border px-3 py-2 disabled:opacity-40 ${outlineButton}`}>다음</button>
     </nav>
   ) : null;
   // 추억 쪽지 뽑기 애니메이션이 재생 중인지 저장한다.
   // true면 결과를 바로 보여주지 않고, 가운데에서 쪽지 뽑기 연출을 먼저 보여준다.
   const [drawAnimationPlaying, setDrawAnimationPlaying] = useState(false);

   // 사용자가 뽑기 기록에서 선택한 기록을 저장한다.
   // null이면 기본으로 "오늘 뽑힌 추억"을 보여준다.
   const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

   // 사용자가 뽑기 기록에서 선택한 쪽지의 "상세 정보"를 저장한다.
   // 히스토리 목록 item은 요약 정보라서 사진 attachments가 없을 수 있기 때문에,
   // 클릭할 때 상세 API로 다시 가져온 데이터를 여기에 넣는다.
   const [selectedHistoryNote, setSelectedHistoryNote] = useState(null);

   // 기록을 눌렀을 때 상세 정보를 불러오는 중인지 저장한다.
   const [selectedHistoryLoading, setSelectedHistoryLoading] = useState(false);

   // 기록 상세 조회에 실패했을 때 보여줄 안내 문구다.
   const [selectedHistoryError, setSelectedHistoryError] = useState("");

   const gate = useRequestGate(jar?.isOpen);
   const stageRef = useRef(null);
   const backRef = useRef(null);
   const bodyRef = useRef(null);
   const lastRow = useRef(null);
   const scroll = useRef(0);

   // 모바일은 목록과 미리보기를 번갈아 보여주므로 돌아올 때 읽던 위치와 초점을 복구한다.
   useLayoutEffect(() => {
     if (selectedHistoryItem) {
       if (stageRef.current) stageRef.current.scrollTop = 0;
       if (lastRow.current && !lastRow.current.getClientRects().length) {
         bodyRef.current.scrollTop = 0;
         backRef.current?.focus({ preventScroll: true });
       }
     } else if (lastRow.current) {
       bodyRef.current.scrollTop = scroll.current;
       lastRow.current.focus({ preventScroll: true });
       lastRow.current = null;
     }
   }, [selectedHistoryItem]);

   // 선택한 과거 쪽지를 닫고 오늘의 화면으로 돌아간다.
   function returnToOverview() {
     gate.begin();
     setSelectedHistoryItem(null);
     setSelectedHistoryNote(null);
     setSelectedHistoryError("");
     setSelectedHistoryLoading(false);
   }

   // 선택한 추억의 미리보기를 다시 읽는다.
   function reloadPreview() {
     if (selectedHistoryItem && selectedHistoryItem.noteId !== today?.dailyDraw?.note?.noteId) {
       return handleSelectHistoryItem(selectedHistoryItem);
     }
     return onReload?.();
   }

   // 응답이 먼저 와도 편지가 펼쳐질 때까지 결과를 가린다. 모션 축소 시에는 즉시 표시한다.
   async function handleMemoryDrawClick() {
     if (drawing || drawAnimationPlaying) return;
     setDrawAnimationPlaying(true);
     try {
       const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
       await Promise.all([
         onDraw?.(),
         reduced ? Promise.resolve() : new Promise(resolve => window.setTimeout(resolve, 1600)),
       ]);
     } finally {
       setDrawAnimationPlaying(false);
     }
   }

   /*
    * 뽑기 기록 클릭 함수
    *
    * 역할:
    * - 뽑기 기록을 눌러도 상세 화면으로 바로 넘어가지 않는다.
    * - 대신 선택한 기록의 쪽지 상세 정보를 다시 불러와서 왼쪽 카드에 보여준다.
    *
    * 왜 상세 조회를 다시 하냐면?
    * - history item은 목록용 요약 데이터라서 attachments가 없을 수 있다.
    * - 사진은 note 상세 데이터에 들어있는 attachments를 써야 안정적으로 보인다.
    */
   async function handleSelectHistoryItem(item, row) {
     if (!item?.noteId || (row && item.noteId === selectedHistoryItem?.noteId)) return;
     if (row) {
       lastRow.current = row;
       scroll.current = bodyRef.current.scrollTop;
     }
     // 연속 선택 시 느리게 도착한 응답이 현재 쪽지를 덮지 않도록 한다.
     const isCurrent = gate.begin();
     setSelectedHistoryLoading(false);

     // 우선 어떤 기록을 선택했는지 저장한다.
     setSelectedHistoryItem(item);
     setSelectedHistoryNote(null);
     setSelectedHistoryError("");

     // 오늘 뽑힌 쪽지는 이미 today.dailyDraw.note 안에 상세 정보가 있다.
     // 그래서 같은 쪽지를 다시 누른 경우에는 API를 또 부르지 않고 기존 상세 데이터를 사용한다.
     const todayNote = today?.dailyDraw?.note;

     if (todayNote && Number(todayNote.noteId) === Number(item.noteId)) {
       return;
     }

     const currentJarId = jar?.jarId ?? jar?.id;
     if (!currentJarId) return;

     setSelectedHistoryLoading(true);

     try {
       const detail = await getNoteDetail(currentJarId, item.noteId);
       if (!isCurrent()) return;
       if (!detail) throw new Error("빈 쪽지 응답");
       setSelectedHistoryNote(detail);
     } catch (e) {
       // 상세 조회가 실패해도 화면이 깨지지 않게 요약 정보라도 보여준다.
       if (!isCurrent()) return;
       setSelectedHistoryError(
         "선택한 기록의 상세 정보를 불러오지 못해서 요약 정보만 보여줘요."
       );
     } finally {
       if (isCurrent()) setSelectedHistoryLoading(false);
     }
   }

   const dialogRef = useRef(null);
   useModalFocus(true, false, dialogRef, onClose);

   // 오늘 뽑기 결과를 안전하게 꺼낸다.
   // today는 부모 컴포넌트가 넘겨준 dailyDrawToday 값이다.
   const dailyDraw = today?.dailyDraw ?? null;

   // 오늘 뽑힌 쪽지 상세 정보
   const todayNote = dailyDraw?.note ?? null;

   // 왼쪽 카드가 어떤 뽑기 날짜를 보여줄지 정한다.
   // 기록을 선택했으면 선택한 기록, 아니면 오늘 뽑기 결과를 보여준다.
   const selectedDrawItem = selectedHistoryItem ?? dailyDraw;

   // 왼쪽 카드에 실제로 보여줄 쪽지 정보다.
   // 기록을 선택했으면 상세 조회로 가져온 selectedHistoryNote를 우선 사용한다.
   // 아무 기록도 선택하지 않았으면 오늘 뽑힌 쪽지 todayNote를 사용한다.
   const note = selectedHistoryItem
     ? (todayNote?.noteId === selectedHistoryItem.noteId ? todayNote : selectedHistoryNote ?? selectedHistoryItem)
     : todayNote;

   /*
    * 오늘의 추억 한 장 상태 계산
    *
    * 이 코드는 MemoryDrawModal 안에서만 사용한다.
    * 그래서 컴포넌트 밖이 아니라 여기 안에 있어야 한다.
    */
   const totalDrawableCount = Number(today?.totalDrawableCount ?? 0);
   const remainingCount = Number(today?.remainingCount ?? 0);
   const drawnCount = Number(today?.drawnCount ?? 0);

   const hasTodayDraw = Boolean(today?.hasTodayDraw && todayNote);
   const hasRemainingNotes =
     Boolean(today?.hasRemainingNotes) || remainingCount > 0;

   const canReceiveTodayMemory =
     jar?.isOpen &&
     !selectedHistoryItem &&
     !hasTodayDraw &&
     hasRemainingNotes;

   const hasNoDrawableNotes =
     jar?.isOpen &&
     !selectedHistoryItem &&
     !hasTodayDraw &&
     totalDrawableCount <= 0;

   const isAllMemoriesReceived =
     jar?.isOpen &&
     !selectedHistoryItem &&
     !hasTodayDraw &&
     totalDrawableCount > 0 &&
     !hasRemainingNotes &&
     drawnCount > 0;
   const showLetter = jar?.isOpen && !loading && !error && (canReceiveTodayMemory || hasNoDrawableNotes);
   // 뽑기 기록이 있으면 목록을 읽을 공간을 확보한다.
   const compact = drawAnimationPlaying || (showLetter && !history.length);
   const book = jar?.isOpen && !compact && !loading && !error;

   return createPortal(
     <div
       role="dialog" aria-modal="true" aria-label="오늘의 추억 한 장" ref={dialogRef} tabIndex={-1}
       className="memory-draw-dialog fixed inset-0 z-[9993] flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/70 px-4 py-4 backdrop-blur-sm sm:py-6"
       onMouseDown={onClose}
     >
       <div className={`memory-paper ${compact ? "is-letter" : book ? "is-book" : ""}`} onMouseDown={event => event.stopPropagation()}>
         <header>
           {!book && <p>MEMORY DRAW</p>}
           <h2>오늘의 추억 한 장</h2>
           <button type="button" onClick={onClose} aria-label="닫기">
             <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
               <path d="M5 5l14 14M19 5L5 19" />
             </svg>
           </button>
         </header>
         <div className="memory-paper-body" ref={bodyRef}>
           {drawAnimationPlaying ? (
             <DrawLetter opening />
           ) : <>
           {/* 실시간 안내 */}
           {jar?.isOpen && realtimeMessage && (
             <div className={`mb-5 rounded-2xl border px-4 py-3 text-sm font-bold ${drawStyles.hintBox}`}>
               ✨ {realtimeMessage}
             </div>
           )}

           {/* 저금통이 아직 열리지 않았을 때 */}
           {!jar?.isOpen && (
             <div className={`rounded-[30px] border px-6 py-10 text-center ${drawStyles.emptyBox}`}>
               <div className="mb-4 text-5xl">🔒</div>

               <h3 className="text-xl font-black">
                 저금통이 열린 뒤 이용할 수 있어요
               </h3>

               <p className="mx-auto mt-3 max-w-md text-sm leading-7">
                 아직 저금통이 열리지 않았어요.
                 오픈 시간이 지나면 오늘의 추억 한 장을 받을 수 있어요.
               </p>
             </div>
           )}

           {/* 로딩 중 */}
           {jar?.isOpen && loading && (
             <div className="grid gap-5 lg:grid-cols-[1fr_0.8fr]">
               <div className={`animate-pulse rounded-[30px] border p-5 ${drawStyles.softCard}`}>
                 <div className="mb-4 h-5 w-40 rounded-full bg-slate-200" />
                 <div className="h-56 rounded-[24px] bg-slate-100" />
               </div>

               <div className={`animate-pulse rounded-[30px] border p-5 ${drawStyles.softCard}`}>
                 <div className="mb-4 h-5 w-32 rounded-full bg-slate-200" />
                 <div className="space-y-3">
                   <div className="h-14 rounded-2xl bg-slate-100" />
                   <div className="h-14 rounded-2xl bg-slate-100" />
                   <div className="h-14 rounded-2xl bg-slate-100" />
                 </div>
               </div>
             </div>
           )}

           {/* 에러 */}
           {jar?.isOpen && !loading && error && (
             <div role="alert" className="rounded-[30px] border border-rose-200 bg-rose-50 px-6 py-8 text-center text-sm text-rose-800">
               <p>{error}</p>

               <button
                 type="button"
                 onClick={onReload}
                 className={`mt-4 rounded-2xl border px-4 py-2 text-sm font-bold transition ${outlineButton}`}
               >
                 다시 불러오기
               </button>
             </div>
           )}

           {jar?.isOpen && !loading && !error && (
             <div className="draw-layout" data-selected={Boolean(selectedHistoryItem)}>
               <div className="draw-stage" ref={stageRef} aria-live="polite">
                 {showLetter && (
                   <DrawLetter empty={hasNoDrawableNotes} remaining={remainingCount} received={drawnCount}
                     busy={drawing} onDraw={handleMemoryDrawClick} onClose={onClose} />
                 )}
                 {/* 열린 저금통 + 더 이상 받을 쪽지가 없을 때 */}
                 {isAllMemoriesReceived && (
                   <article className="draw-finished">
                     <img src={envelope} alt="" width="110" height="108" />
                     <h3>모든 추억을 다 열어봤어요</h3>
                     <p>{history.length ? "기록을 누르면 추억이 다시 열려요." : "함께한 순간은 언제든 다시 볼 수 있어요."}</p>
                     <div className="draw-actions">
                       <button type="button" onClick={onOpenAllNotes}>전체 추억 보기</button>
                       <button type="button" onClick={onOpenChat}>채팅하기</button>
                     </div>
                   </article>
                 )}
                 {/* 열린 저금통 + 오늘 뽑은 쪽지가 있을 때 */}
                 {note && (
                   <article className="draw-preview" key={note.noteId} aria-busy={selectedHistoryLoading}>
                     {selectedHistoryItem
                       ? <button className="draw-back" type="button" onClick={returnToOverview} ref={backRef}>
                           <DrawIcon name="back" /> 처음으로
                         </button>
                       : <p className="draw-today">오늘 받은 추억</p>}
                     {/* 결과 카드 */}
                     <DrawPhoto url={photoOf(note) || selectedHistoryItem?.coverUrl} large />
                     <h3>{note.title || "제목 없는 추억"}</h3>
                     <p className="draw-excerpt">{selectedHistoryLoading ? "추억을 불러오고 있어요…" :
                       selectedHistoryError || note.content || "내용이 없는 추억이에요."}</p>
                     <p className="draw-byline">
                       {note.location && <DrawIcon name="pin" />}
                       {[note.authorName, shortDate(note.noteDate || selectedDrawItem?.drawDate), note.location].filter(Boolean).join(" · ")}
                     </p>
                     <div className="draw-actions">
                       <button type="button" onClick={() => onOpenNoteDetail?.(note.noteId)}>자세히 보기</button>
                       <button type="button" disabled={selectedHistoryLoading} onClick={reloadPreview}>
                         <DrawIcon name="refresh" />새로고침
                       </button>
                     </div>
                   </article>
                 )}
               </div>
               {/* 공개 기록 */}
               {!compact && (
                 <aside className="draw-history" aria-label="뽑기 기록">
                   <div className="draw-history-title">
                     <h3>뽑기 기록</h3>
                     <span>{historyPagination?.totalElements ?? history.length}개</span>
                   </div>
                   {!history.length && <p>아직 뽑기 기록이 없어요.</p>}
                   <div className="draw-rows" key={historyPage}>
                     {history.map(item => {
                       const active = item.noteId === note?.noteId;
                       const source = active ? note : item.noteId === todayNote?.noteId ? todayNote : item;
                       return (
                         <button type="button" key={item.drawId} aria-pressed={active}
                           onClick={event => handleSelectHistoryItem(item, event.currentTarget)}>
                           <DrawPhoto url={item.coverUrl || photoOf(source)} />
                           <span className="draw-summary">
                             <strong>{item.title || "제목 없는 추억"}</strong>
                             <time dateTime={item.drawDate} title={item.drawDate}>{shortDate(item.drawDate, true)}</time>
                           </span>
                         </button>
                       );
                     })}
                   </div>
                   {historyPager}
                 </aside>
               )}
             </div>
           )}
           </>}
         </div>
       </div>
     </div>,
     document.body
   );
 }

// 서버 날짜는 한국 달력 날짜이므로 브라우저 시간대로 변환하지 않는다.
function shortDate(value, compact = false) {
  if (!value) return "";
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!parts) return value;
  return compact ? parts[2] + ". " + parts[3] + "." : Number(parts[2]) + "월 " + Number(parts[3]) + "일";
}

// 기록에 표시할 대표 사진을 찾는다.
function photoOf(note) {
  const image = note?.attachments?.find(file => file.contentType?.startsWith("image/") && (file.thumbnailUrl || file.url));
  return image?.thumbnailUrl || image?.url;
}

// 사진이 없는 쪽지나 열람할 수 없게 된 파일은 편지 그림으로 표시한다.
function DrawPhoto({ url, large }) {
  const [failed, setFailed] = useState(null);
  return <div className={large ? "draw-cover" : "draw-thumb"}>
    {url && failed !== url
      ? <img src={url} alt="" loading={large ? "eager" : "lazy"} decoding="async" onError={() => setFailed(url)} />
      : <img className="draw-placeholder" src={envelope} alt="" />}
  </div>;
}

const paths = {
  back: "M20 12H4m7-7-7 7 7 7",
  refresh: "M21 4v6h-6M3 20v-6h6M4 9a8.5 8.5 0 0 1 16-1l1 2M3 14l1 2a8.5 8.5 0 0 0 16-1",
  pin: "M12 22s8-8 8-13a8 8 0 0 0-16 0c0 5 8 13 8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
};
// 뽑기 상태에 맞는 그림을 표시한다.
function DrawIcon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
    strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

 // 빈 저금통과 뽑기 전후에 같은 그림을 사용하고, 개봉할 때만 덮개와 편지를 따로 움직인다.
 function DrawLetter({ empty, opening, remaining, received, busy, onDraw, onClose }) {
   return (
     <section className="draw-letter" data-state={opening ? "opening" : empty ? "empty" : "ready"}>
       <div className="draw-art" aria-hidden="true">
         <img src="/images/memory-draw-letter.webp" width="900" height="600" alt="" />
         {opening && <><div className="draw-flap" /><div className="draw-sheet">♥</div></>}
         <i /><i /><i /><i />
       </div>
       {opening ? (
         <h3 role="status">오늘의 추억을 펼치고 있어요</h3>
       ) : (
         <>
           <h3>{empty ? "담긴 추억 쪽지가 없어요" : "오늘의 쪽지를 열어볼까요?"}</h3>
           <p>{empty ? "저금통이 열리기 전에 담긴 쪽지만 뽑을 수 있어요." : "아직 열어보지 않은 쪽지를 하루에 한 장씩 만나보세요."}</p>
           {!empty && <div className="mt-3 flex justify-center gap-3 text-sm font-semibold">
             <span>남은 추억 {remaining}개</span><span>받은 추억 {received}개</span>
           </div>}
           <button type="button" disabled={!empty && busy} onClick={empty ? onClose : onDraw}>
             {empty ? "저금통으로 돌아가기" : busy ? "오늘의 추억 고르는 중..." : "오늘의 추억 받기"}
           </button>
         </>
       )}
     </section>
   );
 }
