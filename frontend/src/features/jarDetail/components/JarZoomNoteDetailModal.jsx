// 선택한 쪽지의 내용과 첨부를 보여 주고 확대와 이동을 처리한다.
import { useModalFocus } from "../hooks/useModalFocus";
import { PrivateImage } from "../../../components/PrivateMedia";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactionBar from "./ReactionBar";
import CommentSection from "./CommentSection";
import {
  formatNoteDateOnly,
} from "../utils/jarDetailDateUtils";
import {
  normalizeJarZoomTags,
  toSafeNoteText,
} from "../utils/jarDetailUtils";
/*
 * 쪽지 첨부를 모바일 스와이프 슬라이드로 보여주는
 * 공통 첨부 컴포넌트야.
 */
import NoteAttachmentCarousel from "../../note/components/NoteAttachmentCarousel";
import { scrapbookPalette } from "./NoteScrapbookCard";
import NoteImageNavigation from "../../note/components/NoteImageNavigation";
import { getNoteImages, nextImageIndex } from "../../note/imageGallery.mjs";

/** 태그는 사진 위의 일반 흐름에 놓여 펼쳐진 줄 수만큼 읽기 영역을 민다. */
function ScrapbookTags({ tags }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (!tags.length) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="태그">
      <ul id={listId} className="contents">
        {tags.map((tag, index) => (
          <li
            className={"scrapbook-tag" + (!expanded && index >= 2 ? index === 2 ? " hidden sm:inline-block" : " hidden" : "")}
            key={index + ":" + tag}
          >
            #{tag}
          </li>
        ))}
      </ul>
      {tags.length > 2 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded(value => !value)}
          className={"scrapbook-tag-toggle" + (!expanded && tags.length === 3 ? " sm:hidden" : "")}
        >
          {expanded ? "접기" : (
            <>
              <span className="sm:hidden">+{tags.length - 2}개</span>
              <span className="hidden sm:inline">+{tags.length - 3}개</span>
              <span className="sr-only"> 태그 더 보기</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

/*
 * JarZoomNoteDetailModal 역할
 *
 * 저금통 확대 보기에서 쪽지 하나를 눌렀을 때
 * 쪽지 상세 내용을 모달로 보여주는 컴포넌트야.
 *
 * 쉽게 말하면:
 * - 쪽지 제목/내용/날짜/장소/태그를 보여주고
 * - 첨부 이미지나 영상을 보여주고
 * - 이미지를 클릭하면 크게 확대해서 볼 수 있고
 * - 리액션과 댓글 영역도 함께 보여준다.
 */
export default function JarZoomNoteDetailModal({
  open,
  note,
  loading,
  error,
  jar,
  onClose,
  readingList,
  activeNoteId,
  onNavigate,
  onRetry,
  onReact,
  reacting,
  comments,
  commentPageInfo,
  onLoadMoreComments,
  commentsLoading,
  commentsError,
  currentUserId,
  commentDraft,
  onCommentDraftChange,
  onCreateComment,
  commentSubmitting,
  editingCommentId,
  editingContent,
  onStartEditComment,
  onEditCommentChange,
  onCancelEditComment,
  onUpdateComment,
  deletingCommentId,
  onDeleteComment,
  replyTargetCommentId,
  replyDraftMap,
  onToggleReply,
  onReplyDraftChange,
  onCreateReply,
  replyExpandedMap,
  onToggleReplies,
  focusedCommentId,
}) {
  const palette = scrapbookPalette;
  const tags = normalizeJarZoomTags(note?.tags);
  const location = toSafeNoteText(note?.location);
  const hasContent = toSafeNoteText(note?.content).length > 0;

  // 첨부 이미지 확대 보기 상태
  const [gallery, setGallery] = useState(null);
  const noteDialogRef = useRef(null);
  useModalFocus(open, Boolean(gallery), noteDialogRef, onClose);
  const selectedIndex = gallery?.index ?? null;
  const imageStatus = gallery?.status || "loading";
  const [zoom, setZoom] = useState(1);
  const imageDialogRef = useRef(null), imageCloseRef = useRef(null), imageReturnFocusRef = useRef(null);

  /*
   * 확대 이미지 DOM을 직접 잡기 위한 ref야.
   *
   * 이유:
   * React의 onWheel에서 preventDefault를 쓰면
   * 브라우저가 passive listener 경고를 띄울 수 있어.
   *
   * 그래서 wheel 이벤트만 직접 passive: false로 등록해서
   * 이미지 확대/축소 중 페이지 스크롤을 막아준다.
   */
  const zoomImageRef = useRef(null);

  const images = gallery?.items || [];
  const currentImage = open && !loading && !error && gallery?.noteId === note?.noteId && selectedIndex !== null ? images[selectedIndex] : null;

  /** 현재 갤러리 범위만 이동하고 닫은 뒤 도착하는 입력은 무시한다. */
  function setSelectedIndex(value) {
    setGallery(current => {
      if (!current) return current;
      const requested = typeof value === "function" ? value(current.index) : value;
      if (requested === null) return null;
      const index = nextImageIndex(requested, 0, current.items.length);
      if (index === null) return null;
      return index === current.index ? current : { ...current, index, status: "loading" };
    });
  }

  // 다른 쪽지로 바뀌거나 닫히면 이전 사진을 남겨 두지 않는다.
  useEffect(() => { setSelectedIndex(null); }, [open, note?.noteId]);

  // 사진 이동 때는 초점을 옮기지 않고, 확대창을 열고 닫을 때만 복구한다.
  useEffect(() => {
    if (!currentImage) return undefined;
    const previous = imageReturnFocusRef.current;
    previous?.blur?.(); imageCloseRef.current?.focus();
    return () => {
      // 부모 창의 초점 복구가 끝난 뒤 확대를 시작한 사진으로 돌아간다.
      requestAnimationFrame(() => {
        if (previous?.isConnected && !imageCloseRef.current) previous.focus({ preventScroll: true });
      });
    };
  }, [Boolean(currentImage)]);

  /** 버튼·키보드 이동 모두 같은 경계 검사를 거치고 확대 배율·이동 위치를 초기화한다. */
  function moveImage(delta) {
    setSelectedIndex(index => nextImageIndex(index, delta, images.length));
    setZoom(1); setPosition({ x: 0, y: 0 }); setDragging(false); setSwipeStart(null);
  }

  // 확대 이미지 드래그 이동 상태
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [lastPosition, setLastPosition] = useState({ x: 0, y: 0 });
  /*
   * 모바일 확대 화면에서
   * 손가락 스와이프 시작 위치를 기억한다.
   */
  const [swipeStart, setSwipeStart] =
    useState(null);

  // 첨부 이동을 시작할 기준점을 기록한다.
  function handleDragStart(e) {
    if (zoom <= 1) return;

    setDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
    setLastPosition(position);
  }

  // 드래그 거리에 따라 확대된 첨부 위치를 바꾼다.
  function handleDragMove(e) {
    if (!dragging) return;

    const deltaX = e.clientX - dragStart.x;
    const deltaY = e.clientY - dragStart.y;

    setPosition({
      x: lastPosition.x + deltaX,
      y: lastPosition.y + deltaY,
    });
  }

  // 첨부 이동을 마무리한다.
  function handleDragEnd() {
    setDragging(false);
  }

  /*
   * 확대 화면에서 모바일 손가락을 처음 댔을 때 실행된다.
   *
   * x, y 좌표를 기억해 두었다가
   * 손가락을 뗐을 때 얼마나 움직였는지 계산한다.
   */
  function handleSwipeStart(event) {
    /*
     * 사진을 확대해서 이동 중일 때는
     * 사진 넘기기와 충돌할 수 있으므로
     * zoom이 1일 때만 스와이프를 허용한다.
     */
    if (zoom > 1) {
      return;
    }

    const touch =
      event.touches?.[0];

    if (!touch) {
      return;
    }

    setSwipeStart({
      x: touch.clientX,
      y: touch.clientY,
    });
  }

  /*
   * 손가락을 뗐을 때
   * 좌우 이동 거리를 계산해서 이전/다음 사진으로 이동한다.
   */
  function handleSwipeEnd(event) {
    if (!swipeStart || zoom > 1) {
      setSwipeStart(null);
      return;
    }

    const touch =
      event.changedTouches?.[0];

    if (!touch) {
      setSwipeStart(null);
      return;
    }

    const deltaX =
      touch.clientX -
      swipeStart.x;

    const deltaY =
      touch.clientY -
      swipeStart.y;

    setSwipeStart(null);

    /*
     * 세로 스크롤을 좌우 스와이프로
     * 잘못 판단하지 않게 한다.
     *
     * 좌우 움직임이 세로 움직임보다 커야 한다.
     */
    if (
      Math.abs(deltaX) <=
      Math.abs(deltaY)
    ) {
      return;
    }

    /*
     * 너무 작은 움직임은 그냥 터치로 본다.
     */
    const SWIPE_DISTANCE = 50;

    if (
      Math.abs(deltaX) <
      SWIPE_DISTANCE
    ) {
      return;
    }

    /*
     * 왼쪽으로 밀었다.
     * → 다음 사진
     */
    if (
      deltaX < 0 &&
      selectedIndex <
        images.length - 1
    ) {
      setSelectedIndex(
        (prev) => prev + 1
      );

      setZoom(1);
      setPosition({
        x: 0,
        y: 0,
      });

      return;
    }

    /*
     * 오른쪽으로 밀었다.
     * → 이전 사진
     */
    if (
      deltaX > 0 &&
      selectedIndex > 0
    ) {
      setSelectedIndex(
        (prev) => prev - 1
      );

      setZoom(1);
      setPosition({
        x: 0,
        y: 0,
      });
    }
  }

  /*
   * 확대 이미지에서 마우스 휠을 굴리면
   * 이미지 확대/축소를 처리한다.
   *
   * 중요:
   * addEventListener의 passive: false 옵션을 줘야
   * e.preventDefault()로 페이지 스크롤을 막을 수 있다.
   */
  useEffect(() => {
    if (!currentImage) return;

    const imageElement = zoomImageRef.current;

    if (!imageElement) return;

    // 휠 입력에 따라 확대 수준을 조절한다.
    function handleWheel(e) {
      e.preventDefault();

      const delta = e.deltaY > 0 ? -0.1 : 0.1;

      setZoom((z) => {
        const nextZoom = Math.max(0.5, Math.min(3, z + delta));

        // 다시 1 이하로 줄어들면 위치를 원위치로 돌려준다.
        if (nextZoom <= 1) {
          setPosition({ x: 0, y: 0 });
        }

        return nextZoom;
      });
    }

    imageElement.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => {
      imageElement.removeEventListener("wheel", handleWheel, {
        passive: false,
      });
    };
  }, [currentImage]);

  /*
   * 이미지가 확대된 상태에서 마우스를 움직이면
   * 이미지 위치를 같이 움직이게 해준다.
   */
  useEffect(() => {
    if (!dragging) return;

    // 마우스 이동에 맞춰 확대된 이미지 위치를 바꾼다.
    function onMouseMove(e) {
      handleDragMove(e);
    }

    // 마우스를 놓으면 이미지 이동을 끝낸다.
    function onMouseUp() {
      handleDragEnd();
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [dragging, dragStart, lastPosition]);

  /*
   * 확대 이미지 보기에서 키보드 조작을 지원한다.
   *
   * - Escape: 확대 이미지 닫기
   * - ArrowRight: 다음 이미지
   * - ArrowLeft: 이전 이미지
   */
  useEffect(() => {
    // 사진을 연 상태에서 Esc로 닫거나 방향키로 다른 사진을 선택한다.
    const handler = (e) => {
      if (!currentImage) return;

      if (["Escape", "ArrowRight", "ArrowLeft"].includes(e.key)) {
        e.preventDefault(); e.stopPropagation();
      }

      if (e.key === "Escape") {
        setSelectedIndex(null);
      }

      if (e.key === "ArrowRight") {
        moveImage(1);
      }

      if (e.key === "ArrowLeft") {
        moveImage(-1);
      }
      if (e.key === "Tab") {
        const controls = Array.from(imageDialogRef.current?.querySelectorAll('button:not(:disabled)') || []);
        const first = controls[0], last = controls.at(-1);
        if (!controls.includes(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first)?.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };

    // 아래의 첨부 슬라이드가 같은 방향키 입력을 함께 처리하지 않게 먼저 받는다.
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [currentImage, images.length]);

  // Hook 선언이 끝난 뒤에 open 체크를 해야 한다.
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9994] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-900/60 px-4 py-4 sm:py-6">
      <style>
        {`
          .jar-note-detail-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
          }

          .jar-note-detail-scroll::-webkit-scrollbar {
            width: 8px;
          }

          .jar-note-detail-scroll::-webkit-scrollbar-track {
            background: transparent;
            margin: 16px 0;
          }

          .jar-note-detail-scroll::-webkit-scrollbar-thumb {
            background: rgba(148, 163, 184, 0.45);
            border-radius: 999px;
            border: 2px solid rgba(255, 255, 255, 0.95);
          }

          .jar-note-detail-scroll::-webkit-scrollbar-thumb:hover {
            background: rgba(100, 116, 139, 0.65);
          }
        `}
      </style>

      <div ref={noteDialogRef} tabIndex={-1} role="dialog" aria-label="쪽지 상세 보기" aria-modal="true" inert={currentImage ? true : undefined} aria-hidden={currentImage ? true : undefined} className="note-scrapbook relative z-10 flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-[32px] border border-white/70 bg-white shadow-[0_30px_90px_rgba(15,23,42,0.28)] sm:max-h-[calc(100dvh-3rem)]">
        <div className="scrapbook-header flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {readingList ? (
            <NoteNavigation
              initialList={readingList}
              activeId={activeNoteId}
              busy={loading || commentSubmitting || reacting || Boolean(deletingCommentId)}
              onNavigate={onNavigate}
            />
          ) : (
            <h2 className="scrapbook-title text-lg">쪽지 상세 보기</h2>
          )}
          <button type="button" onClick={onClose} aria-label="닫기" title={readingList ? "쪽지 닫고 목록 보기" : "닫기"}
            className="scrapbook-outline grid size-11 shrink-0 place-items-center rounded-full">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>

        <div key={activeNoteId} className="jar-note-detail-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-5 sm:px-6">
          {loading && (
            <div className="space-y-3">
              <div className="h-6 w-48 animate-pulse rounded-full bg-slate-200" />
              <div className="h-28 animate-pulse rounded-[24px] bg-slate-100" />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="h-20 animate-pulse rounded-[24px] bg-slate-100" />
                <div className="h-20 animate-pulse rounded-[24px] bg-slate-100" />
              </div>
            </div>
          )}

          {!loading && error && (
            <div
              className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm ${palette.emptyBox}`}
            >
              <p>{error}</p>

              <button
                type="button"
                onClick={onRetry}
                className={`mt-4 rounded-2xl border px-4 py-2 text-sm font-bold transition ${palette.outlineBtn}`}
              >
                다시 불러오기
              </button>
            </div>
          )}

          {!loading && !error && note && (
            <div>
              <header>
                <h3 className="scrapbook-title text-2xl [overflow-wrap:anywhere]">
                  {toSafeNoteText(note.title) || "제목 없는 추억"}
                </h3>
                <div className="scrapbook-metadata mt-3 text-sm">
                  {note.noteDate && (
                    <p><span className="font-semibold">추억 날짜</span>{" "}
                      <time dateTime={note.noteDate}>{formatNoteDateOnly(note.noteDate)}</time>
                    </p>
                  )}
                  {location && (
                    <p className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-semibold">장소</span> {location}
                    </p>
                  )}
                </div>
                <ScrapbookTags key={note.noteId} tags={tags} />
              </header>

              <div className="scrapbook-reading mt-4 text-sm sm:text-base">
                {Array.isArray(note.attachments) && note.attachments.length > 0 && (
                  <div className="scrapbook-media scrapbook-print">
                    <NoteAttachmentCarousel
                      key={note.noteId}
                      scrapbook
                      attachments={note.attachments}
                      /* 슬라이드 안의 사진을 누르면 기존 확대 화면을 그대로 사용한다. */
                      onImageClick={attachment => {
                        const photos = getNoteImages(note.attachments);
                        const photoIndex = photos.indexOf(attachment);
                        if (photoIndex < 0) return;
                        imageReturnFocusRef.current = document.activeElement;
                        document.activeElement?.blur?.();
                        setGallery({ noteId: note.noteId, items: photos, index: photoIndex, status: "loading" });

                        // 다른 사진에서 사용했던 확대 배율과 이동 위치를 초기화한다.
                        setZoom(1);
                        setPosition({ x: 0, y: 0 });
                      }}
                    />
                  </div>
                )}
                <p className="whitespace-pre-wrap">
                  {hasContent
                    ? note.content
                    : "오픈 전이라 내용이 잠겨 있거나, 아직 공개되지 않은 정보예요."}
                </p>
              </div>

              {jar?.isOpen && (
                <>
                  <ReactionBar
                    note={note}
                    palette={palette}
                    disabled={!jar?.isOpen}
                    loading={reacting}
                    onReact={onReact}
                  />

                  <div className="mt-4 border-t border-[#e7e6df] pt-4">
                    <CommentSection
                      palette={palette}
                      comments={comments}
                      pageInfo={commentPageInfo}
                      onLoadMore={onLoadMoreComments}
                      loading={commentsLoading}
                      error={commentsError}
                      currentUserId={currentUserId}
                      draft={commentDraft}
                      onDraftChange={onCommentDraftChange}
                      onCreate={onCreateComment}
                      submitting={commentSubmitting}
                      editingCommentId={editingCommentId}
                      editingContent={editingContent}
                      onStartEdit={onStartEditComment}
                      onEditChange={onEditCommentChange}
                      onCancelEdit={onCancelEditComment}
                      onUpdate={onUpdateComment}
                      deletingCommentId={deletingCommentId}
                      onDelete={onDeleteComment}
                      replyTargetCommentId={replyTargetCommentId}
                      replyDraftMap={replyDraftMap}
                      onToggleReply={onToggleReply}
                      onReplyDraftChange={onReplyDraftChange}
                      onCreateReply={onCreateReply}
                      replyExpandedMap={replyExpandedMap}
                      onToggleReplies={onToggleReplies}
                      focusedCommentId={focusedCommentId}
                    />
                  </div>
                </>
              )}


            </div>
          )}
        </div>
      </div>

      {currentImage && (
        <div
          ref={imageDialogRef} role="dialog" aria-modal="true" aria-label="원본 사진 보기"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80"
          onClick={() =>
            setSelectedIndex(null)
          }

          /*
           * 모바일에서 검은 확대 화면을 좌우로 밀면
           * 이전/다음 첨부로 이동한다.
           */
          onTouchStart={
            handleSwipeStart
          }
          onTouchEnd={
            handleSwipeEnd
          }
        >
        {/* 현재 보고 있는 첨부 순서 */}
        <NoteImageNavigation index={selectedIndex} total={images.length} onMove={moveImage}/>
          {imageStatus === "loading" && <p role="status" className="absolute text-sm text-white">원본 사진을 불러오고 있어요.</p>}
          {imageStatus === "error" && <p role="alert" className="z-10 max-w-sm rounded-xl bg-white p-4 text-sm text-rose-800">원본 사진을 불러오지 못했어요. 다른 사진을 선택하거나 쪽지를 다시 열어 주세요.</p>}

          {currentImage.contentType?.startsWith("image/") ? (
            <PrivateImage
              key={`${selectedIndex}:${currentImage.url}`} draggable={false} referrerPolicy="no-referrer"
              onLoad={() => setGallery(current => current === gallery ? { ...current, status: "ready" } : current)}
              onError={() => setGallery(current => current === gallery ? { ...current, status: "error" } : current)}
              ref={zoomImageRef}
              src={currentImage.url}
              alt="원본 사진"
              className={`max-h-[80vh] max-w-[90vw] object-contain rounded-2xl shadow-lg transition ${imageStatus === "ready" ? "" : "invisible"} ${
                dragging
                  ? "cursor-grabbing"
                  : zoom > 1
                    ? "cursor-grab"
                    : "cursor-default"
              }`}
              style={{
                transform: `translate(${position.x}px, ${position.y}px) scale(${zoom})`,
                transition: dragging ? "none" : "transform 0.15s ease-out",
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => {
                e.stopPropagation();
                handleDragStart(e);
              }}
            />
          ) : currentImage.contentType?.startsWith("video/") ? (
            <PrivateVideo
              src={currentImage.url}
              controls
              autoPlay
              className="max-h-[80vh] max-w-[90vw] rounded-2xl bg-black shadow-lg"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <div
              className="rounded-2xl bg-white px-6 py-4 text-sm text-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              미리보기를 지원하지 않는 파일이에요.
            </div>
          )}

          {/* 확대해서 보는 동안에도 사진의 추억 설명을 같이 보여준다. */}
          {toSafeNoteText(currentImage.caption) && (
            <div
              className="
                absolute bottom-6 left-1/2 max-h-28 overflow-y-auto break-words
                w-[calc(100%-2rem)] max-w-xl
                -translate-x-1/2
                rounded-2xl
                bg-black/65
                px-4 py-3
                text-center
                backdrop-blur-sm
              "
              onClick={(event) =>
                event.stopPropagation()
              }
            >
              <p className="text-xs font-bold text-white/60">
                추억 설명
              </p>

              <p className="mt-1 whitespace-pre-wrap text-sm font-medium leading-6 text-white">
                {currentImage.caption}
              </p>
            </div>
          )}

          <button
            ref={imageCloseRef} aria-label="원본 사진 닫기"
            type="button"
            className="absolute right-4 top-4 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-xl text-white focus-visible:outline-2 focus-visible:outline-white"
            onClick={event => { event.stopPropagation(); setSelectedIndex(null); }}
          >
            ✕
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}


// 같은 페이지는 메모리에서 이동하고, 경계를 넘을 때만 옆 페이지를 조회한다.
function NoteNavigation({ initialList, activeId, busy, onNavigate }) {
  const [current, setCurrent] = useState(initialList);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const request = useRef(null);
  const ids = current.notes.map(note => note.noteId ?? note.id);
  const index = ids.indexOf(activeId);

  // 상세를 닫은 뒤 도착한 응답이 쪽지를 다시 열지 않게 한다.
  useLayoutEffect(() => () => { request.current = null; }, []);

  async function move(direction) {
    if (busy || request.current || index < 0) return;
    const token = {};
    request.current = token;
    setFailure("");
    setPending(true);
    try {
      let target = ids[index + direction];
      if (target == null) {
        const adjacent = await initialList.readPage(current.page + direction);
        if (request.current !== token) return;
        const note = adjacent.notes.at(direction > 0 ? 0 : -1);
        target = note?.noteId ?? note?.id;
        if (target == null || target === activeId) {
          setFailure("쪽지 목록이 바뀌었어요. 목록에서 다시 선택해 주세요.");
          return;
        }
        setCurrent(adjacent);
      }
      await onNavigate(target);
    } catch {
      if (request.current === token) setFailure("쪽지를 불러오지 못했어요. 다시 눌러 주세요.");
    } finally {
      if (request.current === token) {
        request.current = null;
        setPending(false);
      }
    }
  }

  const buttonClass = "scrapbook-outline min-h-11 rounded-xl px-2 text-sm font-bold disabled:opacity-40 sm:px-4";
  const disabled = busy || pending || index < 0;
  return (
    <nav aria-label="쪽지 이동" className="min-w-0">
      <div className="flex gap-2 whitespace-nowrap">
        <button type="button" className={buttonClass} onClick={() => move(-1)}
          disabled={disabled || (index === 0 && current.page === 0)}>
          <span aria-hidden="true">‹ </span>이전 쪽지
        </button>
        <button type="button" className={buttonClass} onClick={() => move(1)}
          disabled={disabled || (index === ids.length - 1 && !(current.page + 1 < current.totalPages))}>
          다음 쪽지<span aria-hidden="true"> ›</span>
        </button>
      </div>
      {failure && <p role="alert" className="mt-1 text-sm text-rose-700">{failure}</p>}
    </nav>
  );
}
