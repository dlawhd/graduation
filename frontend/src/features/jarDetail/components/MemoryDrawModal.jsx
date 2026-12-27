import { useModalFocus } from "../hooks/useModalFocus";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getNoteDetail } from "../../../api/noteApi";
import "./memoryDraw.css";
import { formatNoteDateOnly } from "../utils/jarDetailDateUtils";

// 저금통 배경과 관계없이 공통 대화상자의 색상과 버튼을 사용한다.
const outlineButton = "min-h-11 border-emerald-200 bg-white text-[var(--jar-primary)] hover:bg-[var(--jar-tint)]";
const drawStyles = {
  panel: "border-emerald-100 bg-white text-[var(--jar-ink)]",
  softCard: "border-emerald-100 bg-white hover:bg-emerald-50",
  emptyBox: "border-emerald-100 bg-[var(--jar-tint)] text-[var(--jar-ink)]",
  hintBox: "border-emerald-100 bg-emerald-50 text-emerald-900",
  infoBox: "bg-[var(--jar-tint)] text-[var(--jar-ink)]",
  countChip: "bg-[var(--jar-tint)] text-[var(--jar-primary)]",
  activeChip: "bg-[var(--jar-primary)] text-white",
  primaryButton: "min-h-11 bg-[var(--jar-primary)] text-white hover:bg-emerald-900",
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
 export default function MemoryDrawModal({
   open,
   jar,
   today,
   history,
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

   // 완료 화면에서 "뽑기 기록 보기"를 눌렀을 때 오른쪽 기록 영역으로 이동하기 위한 ref다.
   const historyPanelRef = useRef(null);

   function handleScrollToDrawHistory() {
     historyPanelRef.current?.scrollIntoView({
       behavior: "smooth",
       block: "start",
     });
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
   async function handleSelectHistoryItem(item) {
     if (!item?.noteId) return;

     // 우선 어떤 기록을 선택했는지 저장한다.
     setSelectedHistoryItem(item);
     setSelectedHistoryNote(null);
     setSelectedHistoryError("");

     // 오늘 뽑힌 쪽지는 이미 today.dailyDraw.note 안에 상세 정보가 있다.
     // 그래서 같은 쪽지를 다시 누른 경우에는 API를 또 부르지 않고 기존 상세 데이터를 사용한다.
     const todayNote = today?.dailyDraw?.note;

     if (todayNote && Number(todayNote.noteId) === Number(item.noteId)) {
       setSelectedHistoryNote(todayNote);
       return;
     }

     const currentJarId = jar?.jarId ?? jar?.id;

     if (!currentJarId) {
       setSelectedHistoryNote({
         noteId: item.noteId,
         title: item.title,
         authorId: item.authorId,
         authorName: item.authorName,
         noteDate: item.noteDate,
         location: item.location,
         content: item.content,
         attachments: Array.isArray(item.attachments) ? item.attachments : [],
       });
       return;
     }

     setSelectedHistoryLoading(true);

     try {
       const detail = await getNoteDetail(currentJarId, item.noteId);
       setSelectedHistoryNote(detail || null);
     } catch (e) {
       // 상세 조회가 실패해도 화면이 깨지지 않게 요약 정보라도 보여준다.
       setSelectedHistoryNote({
         noteId: item.noteId,
         title: item.title,
         authorId: item.authorId,
         authorName: item.authorName,
         noteDate: item.noteDate,
         location: item.location,
         content: item.content,
         attachments: Array.isArray(item.attachments) ? item.attachments : [],
       });

       setSelectedHistoryError(
         "선택한 기록의 상세 정보를 불러오지 못해서 요약 정보만 보여줘요."
       );
     } finally {
       setSelectedHistoryLoading(false);
     }
   }

   // Hook 선언이 끝난 뒤에 open 체크를 해야 한다.
   const dialogRef = useRef(null);
   useModalFocus(open, false, dialogRef, onClose);
   if (!open) return null;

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
     ? selectedHistoryNote ?? {
         noteId: selectedHistoryItem.noteId,
         title: selectedHistoryItem.title,
         authorId: selectedHistoryItem.authorId,
         authorName: selectedHistoryItem.authorName,
         noteDate: selectedHistoryItem.noteDate,
         location: selectedHistoryItem.location,
         content: selectedHistoryItem.content,
         attachments: Array.isArray(selectedHistoryItem.attachments)
           ? selectedHistoryItem.attachments
           : [],
       }
     : todayNote;

   // 오늘 카드에 이미지가 있으면 대표 이미지로 사용한다.
   const coverImage = Array.isArray(note?.attachments)
     ? note.attachments.find((attachment) =>
         attachment?.contentType?.startsWith("image/")
       )
     : null;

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
   // 뽑기 기록이 있으면 아래 목록을 읽을 공간을 확보한다.
   const compact = drawAnimationPlaying || (showLetter && !history.length);

   return createPortal(
     <div
       role="dialog" aria-modal="true" aria-label="오늘의 추억 한 장" ref={dialogRef} tabIndex={-1}
       className="memory-draw-dialog fixed inset-0 z-[9993] flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/70 px-4 py-4 backdrop-blur-sm sm:py-6"
       onMouseDown={onClose}
     >
       <div className={`memory-paper ${compact ? "is-letter" : ""}`} onMouseDown={event => event.stopPropagation()}>
         <header>
           <p>MEMORY DRAW</p>
           <h2>오늘의 추억 한 장</h2>
           <button type="button" onClick={onClose} aria-label="닫기">
             <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
               <path d="M5 5l14 14M19 5L5 19" />
             </svg>
           </button>
         </header>
         <div className="memory-paper-body">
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

           {showLetter && (
             <DrawLetter empty={hasNoDrawableNotes} remaining={remainingCount} received={drawnCount}
               busy={drawing} onDraw={handleMemoryDrawClick} onClose={onClose} />
           )}

           {/* 열린 저금통 + 더 이상 받을 쪽지가 없을 때 */}
           {jar?.isOpen && !loading && !error && isAllMemoriesReceived && (
             <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
               <article className={`rounded-[30px] border p-8 text-center ${drawStyles.panel}`}>
                 <div className="mb-4 text-5xl">🎉</div>

                 <h3 className="text-2xl font-black text-[var(--jar-ink)]">
                   모든 추억을 다 열어봤어요
                 </h3>

                 <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-slate-500">
                   저금통에 담겨 있던 추억 쪽지를 모두 꺼내봤어요.
                   이제는 뽑기 기록에서 지난 추억을 다시 보거나
                   댓글과 채팅으로 이야기를 이어갈 수 있어요.
                 </p>

                 <div className="mt-4 flex flex-wrap justify-center gap-2">
                   <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.countChip}`}>
                     전체 추억 {totalDrawableCount}개
                   </span>

                   <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.activeChip}`}>
                     받은 추억 {drawnCount}개
                   </span>
                 </div>

                 <div className="mt-6 flex flex-wrap justify-center gap-2">


                   <button
                     type="button"
                     onClick={onOpenAllNotes}
                     className={`rounded-2xl px-4 py-2 text-sm font-bold shadow-sm transition hover:scale-[1.01] ${drawStyles.primaryButton}`}
                   >
                     전체 추억 보러가기
                   </button>

                   <button
                     type="button"
                     onClick={onOpenChat}
                     className={`rounded-2xl border px-4 py-2 text-sm font-bold transition ${outlineButton}`}
                   >
                     채팅하러가기
                   </button>
                 </div>
               </article>

               <aside
                 ref={historyPanelRef}
                 className={`rounded-[30px] border p-5 ${drawStyles.panel}`}
               >
                 <div className="mb-4 flex items-center justify-between">
                   <div>
                     <p className="text-sm font-black text-[var(--jar-ink)]">
                       뽑기 기록
                     </p>
                     <p className="mt-1 text-xs text-slate-500">
                       지금까지 받은 오늘의 추억들이에요.
                     </p>
                   </div>

                   <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.countChip}`}>
                     {historyPagination?.totalElements ?? history.length}개
                   </span>
                 </div>

                 {history.length === 0 && (
                   <div className={`rounded-2xl border px-4 py-6 text-center text-sm ${drawStyles.emptyBox}`}>
                     아직 뽑기 기록이 없어요.
                   </div>
                 )}

                 {history.length > 0 && (
                   <div className="space-y-3">
                     {history.map((item) => (
                       <button
                         key={item.drawId}
                         type="button"
                         onClick={() => handleSelectHistoryItem(item)}
                         className={`w-full rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${drawStyles.softCard}`}
                       >
                         <div className="mb-2 flex flex-wrap items-center gap-2">
                           <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${drawStyles.activeChip}`}>
                             {item.drawDate}
                           </span>

                           {item.noteDate && (
                             <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${drawStyles.countChip}`}>
                               {formatNoteDateOnly(item.noteDate)}
                             </span>
                           )}
                         </div>

                         <p className="text-sm font-black text-[var(--jar-ink)]">
                           {item.title || "제목 없는 추억"}
                         </p>

                         <p className="mt-1 text-xs text-slate-500">
                           {item.authorName || `사용자 ${item.authorId}`}
                           {item.location && <span className="block break-words">장소 {item.location}</span>}
                         </p>
                       </button>
                     ))}
                   </div>
                 )}
                 {historyPager}
               </aside>
             </div>
           )}

           {/* 열린 저금통 + 오늘 뽑은 쪽지가 있을 때 */}
           {jar?.isOpen && !loading && !error && !note && !isAllMemoriesReceived && history.length > 0 && (
             <aside className={`mt-5 rounded-[30px] border p-6 ${drawStyles.panel}`}>
               <h3 className="mb-3 text-sm font-black text-[var(--jar-ink)]">
                 이전 뽑기 기록 ({historyPagination?.totalElements ?? history.length}개)
               </h3>
               <div className="space-y-3">
                 {history.map((item) => (
                   <button key={item.drawId} type="button" onClick={() => handleSelectHistoryItem(item)}
                     className={`w-full rounded-2xl border p-4 text-left ${drawStyles.softCard}`}>
                     <p className="text-xs text-slate-500">{item.drawDate}</p>
                     <p className="text-sm font-black text-[var(--jar-ink)]">{item.title || "제목 없는 추억"}</p>
                   </button>
                 ))}
               </div>
               {historyPager}
             </aside>
           )}

           {jar?.isOpen && !loading && !error && note && (
             <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
               {/* 결과 카드 */}
               <article className={`overflow-hidden rounded-[30px] border ${drawStyles.panel}`}>
                 {coverImage ? (
                   <img
                     src={coverImage.thumbnailUrl || coverImage.url}
                     alt={note.title || "뽑힌 추억 이미지"}
                     className="h-64 w-full object-cover"
                   />
                 ) : (
                   <div className={`flex h-64 items-center justify-center ${drawStyles.infoBox}`}>
                     <div className="text-center">
                       <p className="text-sm font-bold text-slate-500">
                         이미지 없이 공개된 추억이에요
                       </p>
                     </div>
                   </div>
                 )}

                 <div className="p-5">
                   <div className="mb-3 flex flex-wrap items-center gap-2">
                     {selectedDrawItem?.drawDate && (
                       <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.countChip}`}>
                         {selectedDrawItem.drawDate}
                       </span>
                     )}

                     {note.noteDate && (
                       <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.activeChip}`}>
                         추억 날짜 {formatNoteDateOnly(note.noteDate)}
                       </span>
                     )}

                     {note.location && (
                       <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.countChip}`}>
                         {note.location}
                       </span>
                     )}
                   </div>

                   <p className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-[var(--jar-primary)]">
                     {selectedHistoryItem ? "이전에 받은 추억" : "오늘 받은 추억"}
                   </p>

                   <h3 className="text-2xl font-black text-[var(--jar-ink)]">
                     {note.title || "제목 없는 추억"}
                   </h3>

                   <p className="mt-3 line-clamp-4 text-sm leading-7 text-slate-600">
                     {note.content || "내용이 없는 추억이에요."}
                   </p>

                   <p className="mt-3 text-xs font-bold text-slate-400">
                     작성자: {note.authorName || `사용자 ${note.authorId}`}
                   </p>

                   <div className="mt-5 flex flex-wrap gap-2">
                     <button
                       type="button"
                       onClick={() => onOpenNoteDetail?.(note.noteId)}
                       className={`rounded-2xl px-4 py-2 text-sm font-bold shadow-sm transition hover:scale-[1.01] ${drawStyles.primaryButton}`}
                     >
                       자세히 보기
                     </button>

                     <button
                       type="button"
                       onClick={onReload}
                       className={`rounded-2xl border px-4 py-2 text-sm font-bold transition ${outlineButton}`}
                     >
                       새로고침
                     </button>
                   </div>
                 </div>
               </article>

               {/* 공개 기록 */}
               <aside
                 ref={historyPanelRef}
                 className={`rounded-[30px] border p-5 ${drawStyles.panel}`}
               >
                 <div className="mb-4 flex items-center justify-between">
                   <div>
                     <p className="text-sm font-black text-[var(--jar-ink)]">
                       뽑기 기록
                     </p>
                     <p className="mt-1 text-xs text-slate-500">
                       지금까지 받은 오늘의 추억들이에요.
                     </p>
                   </div>

                   <span className={`rounded-full px-3 py-1 text-xs font-bold ${drawStyles.countChip}`}>
                     {historyPagination?.totalElements ?? history.length}개
                   </span>
                 </div>

                 {history.length === 0 && (
                   <div className={`rounded-2xl border px-4 py-6 text-center text-sm ${drawStyles.emptyBox}`}>
                     아직 뽑기 기록이 없어요.
                   </div>
                 )}

                 {history.length > 0 && (
                   <div className="space-y-3">
                     {history.map((item) => (
                       <button
                         key={item.drawId}
                         type="button"
                         onClick={() => handleSelectHistoryItem(item)}
                         className={`w-full rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${drawStyles.softCard}`}
                       >
                         <div className="mb-2 flex flex-wrap items-center gap-2">
                           <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${drawStyles.activeChip}`}>
                             {item.drawDate}
                           </span>

                           {item.noteDate && (
                             <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${drawStyles.countChip}`}>
                               {formatNoteDateOnly(item.noteDate)}
                             </span>
                           )}
                         </div>

                         <p className="text-sm font-black text-[var(--jar-ink)]">
                           {item.title || "제목 없는 추억"}
                         </p>

                         <p className="mt-1 text-xs text-slate-500">
                           {item.authorName || `사용자 ${item.authorId}`}
                           {item.location && <span className="block break-words">장소 {item.location}</span>}
                         </p>
                       </button>
                     ))}
                   </div>
                 )}
                 {historyPager}
               </aside>
             </div>
           )}
           </>}
         </div>
       </div>
     </div>,
     document.body
   );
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
