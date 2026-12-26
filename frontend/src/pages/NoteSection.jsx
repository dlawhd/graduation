import { askUser } from "../components/userFeedback";
import { playBadge } from "../features/jarDesign/memoryBadgeMotion.mjs";
import "../features/jarDetail/components/noteScrapbook.css";
// src/pages/NoteSection.jsx

import { useEffect, useMemo, useRef, useState } from "react";
import { useRequestGate } from "../api/useRequestGate";
import { usePrivateNoteDraft } from "../features/note/usePrivateNoteDraft";
import noteApi from "../api/noteApi";
import FeedbackToast from "../components/feedback/FeedbackToast";
import NoteLocationField from "../features/note/components/NoteLocationField";
import "../features/note/noteComposer.css";
import fileApi from "../api/fileApi";
import MemoryDrawNoteIcon from "../components/icons/MemoryDrawNoteIcon";
import NoteIntoJarIcon from "../components/icons/NoteIntoJarIcon";
import FlyingNote from "../features/note/components/FlyingNote";
import { createNoteFlight, NOTE_FLIGHT_DURATION } from "../features/jarDetail/utils/noteFlightGeometry.mjs";
import { createPortal } from "react-dom";
import NoteAttachmentPicker, {
  NOTE_ATTACHMENT_LIMIT,
  NOTE_ATTACHMENT_CAPTION_LIMIT,
  NOTE_IMAGE_MAX_SIZE,
  NOTE_VIDEO_MAX_SIZE,
} from "../features/note/components/NoteAttachmentPicker";

/*
 * 작성 미리보기와 저장된 쪽지의 첨부를
 * 모바일 슬라이드 방식으로 보여주는 공통 컴포넌트야.
 */
import NoteAttachmentCarousel from "../features/note/components/NoteAttachmentCarousel";

// 리액션 enum 값을 화면용 이모지/이름으로 바꿔주는 표
const REACTION_META = {
  LOVE: { emoji: "❤️", label: "사랑해" },
  SMILE: { emoji: "😊", label: "좋아" },
  LAUGH: { emoji: "😂", label: "웃겨" },
  TOUCHING: { emoji: "🥹", label: "감동" },
  MISS_YOU: { emoji: "🫶", label: "보고 싶어" },
  PROUD: { emoji: "🥰", label: "뿌듯해" },
  CHEER: { emoji: "👏", label: "응원해" },
  THANKFUL: { emoji: "🙏", label: "고마워" },
};

// 버튼 보여줄 순서
const REACTION_ORDER = [
  "LOVE",
  "SMILE",
  "LAUGH",
  "TOUCHING",
  "MISS_YOU",
  "PROUD",
  "CHEER",
  "THANKFUL",
];

// 쪽지 태그는 서버 DTO 기준 최대 10개까지 보낼 수 있다.
// 프론트에서도 같은 숫자를 사용해서 안내 문구와 검증 기준을 맞춘다.
const NOTE_TAG_LIMIT = 10;

/*
 * 배열 안의 항목 하나를 원하는 위치로 옮기는 함수
 *
 * 예:
 * [A, B, C]에서 C를 0번째로 이동하면
 * [C, A, B]가 된다.
 */
function moveArrayItem(
  items,
  fromIndex,
  toIndex
) {
  if (!Array.isArray(items)) {
    return [];
  }

  // 존재하지 않는 위치로 이동하려는 경우에는
  // 기존 배열을 그대로 반환한다.
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }

  // 원본 상태를 직접 바꾸지 않도록 새 배열을 만든다.
  const nextItems = [...items];

  // 이동할 항목을 기존 위치에서 꺼낸다.
  const [movedItem] = nextItems.splice(
    fromIndex,
    1
  );

  // 원하는 위치에 다시 넣는다.
  nextItems.splice(
    toIndex,
    0,
    movedItem
  );

  return nextItems;
}

/*
 * 브라우저 미리보기 카드용 임시 id를 만드는 함수
 *
 * 파일명이 같은 사진 두 장을 올려도
 * React가 서로 다른 카드로 구분할 수 있게 한다.
 */
function createAttachmentClientId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `attachment-${Date.now()}-${Math.random()
    .toString(16)
    .slice(2)}`;
}

/*
 * 새 쪽지 첨부파일의 용량을 검사하는 함수
 *
 * 역할:
 * 사용자가 파일을 선택하자마자 브라우저에서
 * 사진 10MB / 영상 30MB 제한을 먼저 확인한다.
 *
 * 반환값:
 *
 * 정상 파일
 * → 빈 문자열 ""
 *
 * 용량 초과 파일
 * → 사용자에게 보여줄 오류 문구
 *
 * 예:
 * 사진 12MB
 * → "사진은 1개당 최대 10MB까지 가능해요."
 *
 * 영상 35MB
 * → "영상은 1개당 최대 30MB까지 가능해요."
 */
function getAttachmentSizeError(file) {
  if (!file) {
    return "";
  }

  const contentType =
    file.type || "";

  // 사진 파일인지 확인한다.
  const isImage =
    contentType.startsWith("image/");

  // 영상 파일인지 확인한다.
  const isVideo =
    contentType.startsWith("video/");

  /*
   * 사진은 최대 10MB까지 허용한다.
   *
   * 정확히 10MB는 허용하고,
   * 10MB보다 클 때만 제외한다.
   */
  if (
    isImage &&
    file.size > NOTE_IMAGE_MAX_SIZE
  ) {
    return "사진은 1개당 최대 10MB까지 가능해요.";
  }

  /*
   * 영상은 최대 30MB까지 허용한다.
   *
   * 정확히 30MB는 허용하고,
   * 30MB보다 클 때만 제외한다.
   */
  if (
    isVideo &&
    file.size > NOTE_VIDEO_MAX_SIZE
  ) {
    return "영상은 1개당 최대 30MB까지 가능해요.";
  }

  // 용량 문제가 없으면 빈 문자열을 반환한다.
  return "";
}

// 입력값이 문자열이면 앞뒤 공백을 정리해줘.
function toSafeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

// note id를 안전하게 꺼내기
function getNoteId(note) {
  return note?.noteId ?? note?.id ?? note?.note_id ?? null;
}

// 태그가 배열일 수도 있고, 문자열일 수도 있으니 모두 처리해줘.
function normalizeTags(tags) {
  if (Array.isArray(tags)) {
    return tags.map((tag) => toSafeText(tag)).filter(Boolean);
  }

  if (typeof tags === "string") {
    return tags
      .split(",")
      .map((tag) => toSafeText(tag))
      .filter(Boolean);
  }

  return [];
}

// 목록 응답이 paging 형태여도 되고, 그냥 배열이어도 되게 맞춰줘.
function normalizeListPayload(payload) {
  if (Array.isArray(payload)) {
    return {
      items: payload,
      page: 0,
      size: payload.length || 6,
      totalElements: payload.length,
      totalPages: 1,
    };
  }

  const items = Array.isArray(payload?.items) ? payload.items : [];

  return {
    items,
    page: Number(payload?.page ?? 0),
    size: Number(payload?.size ?? (items.length || 6)),
    totalElements: Number(payload?.totalElements ?? items.length),
    totalPages: Math.max(1, Number(payload?.totalPages ?? 1)),
  };
}

// 날짜만 예쁘게 보여주기
function formatDateOnly(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

// reactionCounts 배열을 안전하게 정리
function normalizeReactionCounts(counts) {
  if (!Array.isArray(counts)) return [];
  return counts.filter((item) => item && item.emoji);
}

// 특정 리액션 개수 찾기
function getReactionCount(note, emoji) {
  const counts = normalizeReactionCounts(note?.reactionCounts);
  const found = counts.find((item) => item.emoji === emoji);
  return found?.count ?? 0;
}

// 리액션 응답을 기존 note 객체에 합쳐주는 함수
function mergeReactionSummary(note, summary) {
  if (!note) return note;

  return {
    ...note,
    myReaction: summary?.myReaction ?? null,
    reactionCounts: Array.isArray(summary?.counts)
      ? summary.counts
      : Array.isArray(summary?.reactionCounts)
      ? summary.reactionCounts
      : [],
  };
}

// 작성 요청용 payload 만들기
// 이 함수는 "서버에 보낼 최종 note 생성 데이터"를 만드는 역할을 함
// 화면 미리보기에 필요한 정보는 form.attachments 안에 그대로 두고, 서버에는 s3Key만 보내도록 바꾼다.
function buildCreatePayload(form) {
  const title =
    toSafeText(form.title);

  const content =
    toSafeText(form.content);

  const location =
    toSafeText(form.location);

  const tags =
    normalizeTags(form.tagsText);

  const payload = {
    title,
    content,

    /*
     * 화면 배열 순서대로 s3Key를 서버에 보낸다.
     *
     * attachments[0] → sortOrder 0
     * attachments[1] → sortOrder 1
     */
    attachments:
      Array.isArray(form.attachments)
        ? form.attachments
            .filter((attachment) =>
              toSafeText(
                attachment?.s3Key
              )
            )
            .map((attachment) => ({
              // 실제 S3 파일을 찾는 값
              s3Key:
                attachment.s3Key,

              // 사용자가 사진/영상에 적은 추억 설명
              // 아무것도 적지 않았으면 null로 보낸다.
              caption:
                toSafeText(
                  attachment?.caption
                ) || null,
            }))
        : [],
  };

  if (form.noteDate) {
    payload.noteDate =
      form.noteDate;
  }

  if (location) {
    payload.location =
      location;
  }

  if (tags.length > 0) {
    payload.tags = tags;
  }

  return payload;
}

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/*
 * PaperComposeModal 역할
 *
 * 새 쪽지를 작성하는 종이 모달이야.
 *
 * 부모인 NoteSection에서:
 * - 입력값
 * - 첨부파일 처리 함수
 * - 추억 설명 변경 함수
 * - 저장 함수
 * 를 받아서 화면에 연결해준다.
 */
function PaperComposeModal({
  open,
  phase,
  step,
  form,
  setForm,
  setFormError,
  palette,
  loading,
  formError,
  uploading,
  uploadProgress,
  uploadError,
  handleAttachFiles,
  handleRemoveAttachment,
  handleMoveAttachment,
  onClose,
  onShowPreview,
  onShowConfirm,
  onBackToForm,
  onBackToPreview,
  onSubmit,
  draft,
  // 사진/영상의 추억 설명을 변경하는 함수를 부모 NoteSection에서 전달받는다.
  handleChangeAttachmentCaption,
}) {
  // 선택 항목은 입력값을 지우지 않고 접기만 하며, 태그 오류가 있으면 바로 펼친다.
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => { if (!open) setOptionsOpen(false); }, [open]);
  useEffect(() => { if (formError?.tags) setOptionsOpen(true); }, [formError?.tags]);
  if (!open) return null;

  const tags = normalizeTags(form.tagsText);

  // 현재 입력한 태그 개수가 최대 개수를 넘었는지 확인한다.
  // 이 값으로 안내 숫자 색과 에러 문구를 같이 제어한다.
  const isTagLimitExceeded = tags.length > NOTE_TAG_LIMIT;

  const tagCounterClass = isTagLimitExceeded
    ? "text-rose-500"
    : tags.length === NOTE_TAG_LIMIT
    ? "text-amber-500"
    : "text-slate-400";


  const isFormStep = step === "form";
  const isPreviewStep = step === "preview";
  const isConfirmStep = step === "confirm";

  const isClosing = phase === "closing" || phase === "submitting";

  const paperAnimationClass =
    phase === "opening"
      ? "paper-unfold"
      : isClosing
      ? "paper-fold-away"
      : "paper-idle";

  const contentAnimationClass = isClosing
    ? "paper-content-hide"
    : "paper-content-show";

  // 파일 업로드 중에 모달을 닫으면
  // S3 업로드 상태와 화면 상태가 어긋날 수 있으므로 닫기를 잠근다.
  const disableClose =
    loading ||
    uploading ||
    phase === "submitting";

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-900/55 px-4 py-4 sm:py-6">
        {/* 새 쪽지 작성 모달 전체 배경 */}

      {/* 어두운 배경 */}
      <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-[2px] paper-overlay-open" />

      {/* 새 쪽지 모달 안쪽 스크롤바 디자인 */}
      <style>
        {`
          .paper-compose-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(148, 163, 184, 0.45) transparent;
          }

          .paper-compose-scroll::-webkit-scrollbar {
            width: 8px;
          }

          .paper-compose-scroll::-webkit-scrollbar-track {
            background: transparent;
            margin: 16px 0;
          }

          .paper-compose-scroll::-webkit-scrollbar-thumb {
            background: rgba(148, 163, 184, 0.45);
            border-radius: 999px;
            border: 2px solid rgba(255, 253, 248, 0.95);
          }

          .paper-compose-scroll::-webkit-scrollbar-thumb:hover {
            background: rgba(100, 116, 139, 0.65);
          }
        `}
      </style>

      {/* 종이 본체 */}
      <div className={`relative z-10 flex w-full max-w-2xl origin-top ${paperAnimationClass}`}>
        <div role="dialog" aria-modal="true" aria-label="쪽지 작성" className="note-composer relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[24px] border border-white/80 bg-[linear-gradient(180deg,#fffdf8_0%,#fff8ef_100%)] shadow-[0_30px_80px_rgba(15,23,42,0.28)] sm:max-h-[calc(100dvh-3rem)]">
          {/* 접힌 모서리 */}
          <div className="absolute right-0 top-0 h-16 w-16 rounded-bl-[28px] border-b border-l border-white/80 bg-white/80" />

          {/* 꾸깃한 종이 느낌 장식 */}
          <div className="pointer-events-none absolute left-8 top-10 h-20 w-[2px] rotate-[10deg] bg-slate-200/60" />
          <div className="pointer-events-none absolute right-16 top-16 h-24 w-[2px] -rotate-[14deg] bg-slate-200/50" />
          <div className="pointer-events-none absolute left-20 bottom-14 h-16 w-[2px] rotate-[18deg] bg-slate-200/50" />
          <div className="pointer-events-none absolute left-6 top-6 h-24 w-10 rounded-full bg-white/45 blur-md" />

          <div className={`relative z-10 flex min-h-0 flex-1 flex-col ${contentAnimationClass}`}>
            {/* 헤더는 위에 고정된 영역처럼 분리 */}
            <div className="note-composer-header shrink-0 px-4 py-3 sm:px-6">
              <div className="note-composer-titlebar">
                <button type="button" className="note-composer-icon-button" aria-label={isFormStep ? "작성 취소" : "이전 단계"} disabled={disableClose} onClick={isFormStep ? onClose : isPreviewStep ? onBackToForm : onBackToPreview}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></button>
                <div className="min-w-0">
                <p className="text-lg font-black text-slate-800">
                  {isFormStep && "새 쪽지 쓰기"}
                  {isPreviewStep && "쪽지 미리보기"}
                  {isConfirmStep && "정말 넣을까요?"}
                </p>

                <p className={isFormStep ? "sr-only" : "mt-1 text-sm text-slate-500"}>
                  {isFormStep &&
                    "오늘 기억하고 싶은 순간을 적어주세요."}
                  {isPreviewStep &&
                    "실제로 들어갈 모양을 보고 마지막으로 한 번 더 확인해요."}
                  {isConfirmStep &&
                    "넣는 순간 종이가 다시 접히면서 저금통 안으로 들어가요."}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={disableClose}
                aria-label="닫기"
                className="note-composer-icon-button"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
              </button>
              </div>
              <ol aria-label="쪽지 작성 순서" className="note-composer-steps">
                {[['form', '작성'], ['preview', '미리보기'], ['confirm', '확인']].map(([value, label]) => <li key={value} aria-current={step === value ? "step" : undefined}>{label}</li>)}
              </ol>
            </div>

            {/* 아래 내용만 스크롤되는 영역 */}
            <div className="paper-compose-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-5 sm:px-6">


            {/* 1단계: 작성 */}
            {isFormStep && (
              <div className="space-y-4">
                <section className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4" aria-label="비공개 쪽지 초안">
                  <p className="text-sm font-bold text-emerald-950">{draft.available ? "작성 중인 쪽지가 있어요" : draft.status === "loading" ? "저장한 초안을 확인하는 중이에요" : "나만의 쪽지 초안"}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">이 계정으로 이 저금통에 쓰던 쪽지만 이 브라우저에 저장해요. 다른 멤버에게는 작성 여부도 보이지 않아요.</p>
                  <p role="status" className="mt-1 text-xs text-emerald-800">{draft.status === "saved" ? "작성 내용을 저장했어요." : draft.status === "restoring" ? "첨부파일과 작성 내용을 복구하는 중이에요." : ""}</p>
                  {draft.error && <p role="alert" className="mt-2 text-sm text-rose-700">{draft.error} <button type="button" disabled={loading || uploading} onClick={() => draft.reload()} className="underline">저장한 초안 다시 불러오기</button></p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {draft.available && <button type="button" disabled={loading || uploading || draft.status === "restoring"} onClick={() => draft.resume()} className="min-h-11 rounded-xl border border-emerald-200 bg-white px-3 text-sm font-bold text-emerald-800 disabled:opacity-50">이어서 쓰기</button>}
                    {draft.pendingCount > 0 && !draft.available && <button type="button" disabled={loading || uploading || draft.status === "restoring"} onClick={() => draft.recoverPending()} className="min-h-11 rounded-xl border border-emerald-200 bg-white px-3 text-sm font-bold text-emerald-800">미완료 첨부 다시 시도 ({draft.pendingCount})</button>}
                    <button type="button" disabled={loading || uploading || draft.status === "loading" || draft.status === "restoring"} onClick={async () => { if (await askUser("이 저금통에서 작성 중인 쪽지와 초안 첨부를 지울까요? 이미 넣은 쪽지는 유지돼요.")) draft.discard({ title:"", content:"", noteDate:"", location:"", tagsText:"", attachments:[] }); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 disabled:opacity-50">작성 내용 지우기</button>
                  </div>
                </section>
                <fieldset disabled={draft.blocked} className="m-0 min-w-0 space-y-4 border-0 p-0">
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    제목 <span className="sr-only">(필수)</span>
                  </span>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => {
                      const nextValue = e.target.value;

                      setForm((prev) => ({ ...prev, title: nextValue }));

                      if (toSafeText(nextValue)) {
                        setFormError((prev) => ({ ...prev, title: "" }));
                      }
                    }}
                    placeholder="예: 우리 첫 여행"
                    required
                    aria-invalid={Boolean(formError?.title)}
                    aria-describedby={formError?.title ? "compose-title-error" : undefined}
                    maxLength={100}
                    className="note-composer-title w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition"
                  />
                  {formError?.title && (
                    <p id="compose-title-error" role="alert" className="mt-2 text-sm font-semibold text-rose-700">
                      {formError.title}
                    </p>
                  )}
                </label>

                <label className="block">
                  <span className="sr-only">
                    내용 (필수)
                  </span>
                  <textarea
                    rows="7"
                    maxLength={300}
                    aria-invalid={Boolean(formError?.content)}
                    aria-describedby={formError?.content ? "compose-content-error" : undefined}
                    value={form.content}
                    onChange={(e) => {
                      const nextValue = e.target.value;

                      setForm((prev) => ({ ...prev, content: nextValue }));

                      if (toSafeText(nextValue)) {
                        setFormError((prev) => ({ ...prev, content: "" }));
                      }
                    }}
                    placeholder="남기고 싶은 추억을 자유롭게 적어 주세요."
                    required
                    className="note-composer-letter w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition"
                  />
                  <p className="mt-1 text-right text-xs text-slate-400" aria-live="polite">
                    {(form.content || "").length} / 300자
                  </p>
                  {formError?.content && (
                    <p id="compose-content-error" role="alert" className="mt-2 text-sm font-semibold text-rose-700">
                      {formError.content}
                    </p>
                  )}
                </label>

                {/*
                  첨부파일 선택, 개수 안내, 순서 변경, 삭제 UI를 NoteAttachmentPicker 컴포넌트에 맡긴다.
                */}
                <NoteAttachmentPicker
                  compact
                  attachments={
                    Array.isArray(form.attachments)
                      ? form.attachments
                      : []
                  }
                  palette={palette}
                  uploading={uploading}
                  loading={loading}
                  uploadProgress={uploadProgress}
                  uploadError={uploadError}
                  onSelectFiles={handleAttachFiles}
                  onRemoveAttachment={handleRemoveAttachment}
                  onMoveAttachment={handleMoveAttachment}
                  onChangeAttachmentCaption={
                    handleChangeAttachmentCaption
                  }
                />


                <details open={optionsOpen} onToggle={(event) => setOptionsOpen(event.currentTarget.open)} className="note-composer-options rounded-2xl border border-slate-200 bg-white/60 px-4">
                  {/* 첨부 추가처럼 화살표로 hover를 알리고 공통 사각형 강조는 적용하지 않는다. */}
                  <summary data-hover-feedback="custom" className="group min-h-11 cursor-pointer rounded-2xl py-3 text-sm font-bold text-slate-700"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/></svg><span>날짜, 장소, 태그 추가 <span className="sr-only">(선택)</span></span><span className="note-options-chevron transition group-hover:translate-x-0.5 group-hover:text-slate-400" aria-hidden="true">⌄</span></summary>
                <div className="grid gap-4 pb-4 pt-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-xs font-semibold text-slate-500">
                      추억 날짜 (선택)
                    </span>
                    <input
                      type="date"
                      value={form.noteDate}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          noteDate: e.target.value,
                        }))
                      }
                      className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${palette.input}`}
                    />
                  </label>

                  <NoteLocationField value={form.location} disabled={disableClose} onChange={location => setForm(prev => ({ ...prev, location }))} />
                </div>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold text-slate-500">
                    태그 (선택)
                  </span>
                    <input
                      type="text"
                      value={form.tagsText}
                      onChange={(e) => {
                        const nextValue = e.target.value;
                        const nextTags = normalizeTags(nextValue);

                        setForm((prev) => ({
                          ...prev,
                          tagsText: nextValue,
                        }));

                        // 태그 개수가 다시 10개 이하가 되면 에러 문구를 바로 지워준다.
                        if (nextTags.length <= NOTE_TAG_LIMIT) {
                          setFormError((prev) => ({ ...prev, tags: "" }));
                        }
                      }}
                      placeholder="예: 여행, 봄, 웃음"
                      className={`w-full rounded-2xl border px-4 py-3 text-sm font-semibold outline-none transition ${palette.input}`}
                    />

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-400">
                        쉼표(,)로 구분해서 여러 개를 넣을 수 있어요. 최대 {NOTE_TAG_LIMIT}개까지 가능해요.
                      </p>

                      <p className={`text-xs font-black ${tagCounterClass}`}>
                        {tags.length}/{NOTE_TAG_LIMIT}
                      </p>
                    </div>

                    {isTagLimitExceeded && !formError?.tags && (
                      <p className="mt-2 text-sm font-semibold text-rose-500">
                        태그는 최대 {NOTE_TAG_LIMIT}개까지 입력할 수 있어요.
                      </p>
                    )}

                    {formError?.tags && (
                      <p className="mt-2 text-sm font-semibold text-rose-500">
                        {formError.tags}
                      </p>
                    )}
                </label>

                </details>
                </fieldset>
              </div>
            )}

            {/* 2단계: 미리보기 */}
            {isPreviewStep && (
              <div className="note-scrapbook">
                <div className="rounded-[28px] border p-5 scrapbook-paper">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="scrapbook-tag font-semibold">
                      제출 전 미리보기
                    </span>

                    {form.noteDate && (
                      <span className="scrapbook-tag font-semibold">
                        {formatDateOnly(form.noteDate)}
                      </span>
                    )}

                    {toSafeText(form.location) && (
                      <span className="scrapbook-tag font-semibold">
                        {form.location}
                      </span>
                    )}

                    {Array.isArray(form.attachments) &&
                      form.attachments.length > 0 && (
                        <div className="mt-4 w-full rounded-2xl border border-slate-200 bg-white/60 p-4">
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <p className="text-xs font-semibold text-slate-500">
                              함께 들어갈 첨부
                            </p>

                            {form.attachments.length >
                              1 && (
                              <span className="text-[11px] font-medium text-slate-400">
                                좌우로 넘겨보세요
                              </span>
                            )}
                          </div>

                          {/*
                           * 작성 중인 첨부는 previewUrl이 들어 있으므로
                           * S3 이미지를 기다리지 않고 바로 슬라이드로 볼 수 있다.
                           *
                           * 설명이 없는 경우에도
                           * 작성 미리보기에서는 안내 문구를 보여준다.
                           */}
                          <NoteAttachmentCarousel
                            attachments={
                              form.attachments
                            }
                            showEmptyCaption={true}
                          />
                        </div>
                      )}
                  </div>

                  <h3 className="mb-3 text-xl font-black text-slate-800">
                    {toSafeText(form.title) || "제목 없는 추억"}
                  </h3>

                  <div className="rounded-2xl border px-4 py-4 whitespace-pre-wrap text-sm leading-7 text-slate-700 scrapbook-compose-body">
                    {toSafeText(form.content) || "내용이 비어 있어요."}
                  </div>

                  {tags.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="scrapbook-tag font-semibold"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* 3단계: 최종 확인 */}
            {isConfirmStep && (
              <div className="py-4 text-center">

                <NoteIntoJarIcon
                  className="mb-4"
                  sizeClass="h-28 w-28"
                  withShadow={true}
                />

                <p className="text-sm leading-7 text-slate-500">
                  넣은 쪽지는 수정하거나 삭제할 수 없어요.
                </p>

                <h3 className="mb-2 text-xl font-black text-slate-800">
                    이 쪽지를 정말 넣을까요?
                </h3>

              </div>
            )}
          </div>
          {/* 스크롤 영역 밖에 두어 PC·모바일 모두 다음 행동을 바로 찾을 수 있다. */}
          <footer className="note-composer-footer shrink-0 px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {isFormStep && <p className="note-composer-warning"><span aria-hidden="true">!</span>한 번 넣은 쪽지는 수정하거나 삭제할 수 없어요.</p>}
            <div className="note-composer-actions flex justify-end gap-2">
              <button type="button" disabled={disableClose} onClick={isFormStep ? onClose : isPreviewStep ? onBackToForm : onBackToPreview} className={`min-h-11 rounded-xl border px-4 py-3 text-sm font-bold disabled:opacity-50 ${palette.outlineBtn}`}>{isFormStep ? "취소" : isPreviewStep ? "다시 수정하기" : "다시 보기"}</button>
              <button type="button" disabled={uploading || loading || isClosing || draft.blocked} onClick={isFormStep ? onShowPreview : isPreviewStep ? onShowConfirm : onSubmit} className="min-h-11 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50">{uploading ? "파일 업로드 중..." : loading ? "넣는 중..." : isFormStep ? "미리보기 보기" : isPreviewStep ? "제출 확인으로" : "저금통에 넣기"}</button>
            </div>
          </footer>
        </div>
      </div>
    </div>
    </div>,
    document.body
  );
}

/*
 * 이 컴포넌트는 리액션 버튼들을 한 줄로 보여주는 역할을 해.
 * - 현재 내가 누른 리액션은 강조해서 보여주고
 * - 각 리액션 개수도 같이 보여줘.
 */
function ReactionBar({
  note,
  palette,
  disabled = false,
  loading = false,
  onReact,
}) {
  const currentReaction = note?.myReaction ?? null;

  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
        리액션
      </p>

      <div className="flex flex-wrap gap-2">
        {REACTION_ORDER.map((reactionKey) => {
          const meta = REACTION_META[reactionKey];
          const isActive = currentReaction === reactionKey;
          const count = getReactionCount(note, reactionKey);

          return (
            <button
              key={reactionKey}
              type="button"
              disabled={disabled || loading}
              onClick={(e) => {
                e.stopPropagation();
                onReact?.(reactionKey);
              }}
              title={meta.label}
              className={`rounded-2xl border px-3 py-2 text-sm font-bold transition ${
                isActive ? palette.primaryButton : palette.outlineButton
              } ${
                disabled || loading
                  ? "cursor-not-allowed opacity-60"
                  : "hover:scale-[1.02]"
              }`}
            >
              <span className="mr-1">{meta.emoji}</span>
              <span>{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NoteDetailModal({
  open,
  note,
  loading,
  error,
  jar,
  palette,
  formatDate,
  onClose,
  onRetry,
  onReact,
  reacting,
}) {
  if (!open) return null;

  const tags = normalizeTags(note?.tags);
  const hasContent = toSafeText(note?.content).length > 0;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 px-4 py-6">
      <div className="w-full max-w-3xl rounded-[32px] border border-white/70 bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-black text-slate-800">쪽지 상세 보기</p>
            <p className="mt-1 text-sm text-slate-500">
              저금통 상태에 맞는 정보만 보여줘요.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 px-3 py-1 text-sm font-bold text-slate-500 transition hover:bg-slate-50"
          >
           닫기
          </button>
        </div>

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
          <div className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm ${palette.emptyBox}`}>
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
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">


              {note.noteDate && (
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${palette.countChip}`}>
                  {formatDateOnly(note.noteDate)}
                </span>
              )}

              {toSafeText(note.location) && (
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${palette.activeChip}`}>
                  {note.location}
                </span>
              )}
            </div>

            <div>
              <h3 className="text-2xl font-black text-slate-800">
                {toSafeText(note.title) || "제목 없는 추억"}
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                작성 시간: {formatDate(note.createdAt)}
              </p>
            </div>

            <div className={`rounded-[28px] border p-5 ${palette.panel}`}>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
                내용
              </p>

              <div className={`rounded-2xl border px-4 py-4 text-sm leading-7 text-slate-700 ${palette.infoBox}`}>
                {hasContent
                  ? note.content
                  : "오픈 전이라 내용이 잠겨 있거나, 아직 공개되지 않은 정보예요."}
              </div>
            </div>

            <ReactionBar
              note={note}
              palette={palette}
              disabled={!jar?.isOpen}
              loading={reacting}
              onReact={onReact}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className={`rounded-2xl border px-4 py-4 ${palette.infoBox}`}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  추억 날짜
                </p>
                <p className="text-sm font-semibold text-slate-700">
                  {formatDateOnly(note.noteDate)}
                </p>
              </div>

              <div className={`rounded-2xl border px-4 py-4 ${palette.infoBox}`}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  장소
                </p>
                <p className="text-sm font-semibold text-slate-700">
                  {toSafeText(note.location) || "-"}
                </p>
              </div>
            </div>

            {Array.isArray(note?.attachments) &&
              note.attachments.length > 0 && (
                <section className="mt-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h4 className="text-sm font-bold text-slate-700">
                      첨부
                    </h4>

                    {note.attachments.length >
                      1 && (
                      <span className="text-xs font-medium text-slate-400">
                        좌우로 넘겨볼 수 있어요.
                      </span>
                    )}
                  </div>

                  <NoteAttachmentCarousel
                    attachments={
                      note.attachments
                    }
                  />
                </section>
              )}

            {tags.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  태그
                </p>

                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${palette.outlineButton}`}
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function NoteSection({
  jar,
  userId,
  palette,
  formatDate,
  showCreateButton = true,
  showSearchControls = true,
  createRequestId = 0,
  onNoteCreated,
  onComposerOpenChange,
  getJarDropTargetRect,
  onTargetViewed,
}) {

  // 목록 첫 로딩 때 사용할 기본 검색 조건
  const initialQuery = useMemo(
    () => ({
      q: "",
      tag: "",
      page: 0,
      size: 6,
    }),
    []
  );

  const requests = useRequestGate(jar?.jarId);
  const [listData, setListData] = useState({
    items: [],
    page: 0,
    size: 6,
    totalElements: 0,
    totalPages: 1,
  });

  const [query, setQuery] = useState(initialQuery);
  const [searchForm, setSearchForm] = useState({
    q: "",
    tag: "",
  });

  // 입력 에러 문구를 저장하는 상태
  const [formError, setFormError] = useState({
    title: "",
    content: "",
    tags: "",
    attachments: "",
  });

  // 토스트 메시지를 저장하는 상태
  const [toast, setToast] = useState({
    show: false,
    type: "success", // success | error
    message: "",
  });

  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState("");

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailNoteId, setDetailNoteId] = useState(null);
  const [detailNote, setDetailNote] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  // 지금 어떤 note에 리액션 요청이 진행 중인지 저장
  const [reactingNoteId, setReactingNoteId] = useState(null);

const [paperVisible, setPaperVisible] = useState(false);
useEffect(() => {
  onComposerOpenChange?.(paperVisible);
  return () => {
    if (paperVisible) onComposerOpenChange?.(false);
  };
}, [paperVisible, onComposerOpenChange]);
const [composerPhase, setComposerPhase] = useState("closed");
const [composerStep, setComposerStep] = useState("form");
const [createLoading, setCreateLoading] = useState(false);
// 같은 프레임의 연속 클릭에서도 저장 요청은 하나만 보낸다.
const createInFlight = useRef(false);
const createAttempt = useRef({ key: null, id: null });
const [justCreatedNoteId, setJustCreatedNoteId] = useState(null);

  // 저장 완료 후 저금통으로 날아가는 작은 쪽지 상태
  const [flyingNote, setFlyingNote] = useState(null);

  const [writeForm, setWriteForm] = useState({
    title: "",
    content: "",
    noteDate: "",
    location: "",
    tagsText: "",
    attachments: [],
  });

  const draft = usePrivateNoteDraft({ userId, jarId: jar?.jarId, form: writeForm, setForm: setWriteForm, attempt: createAttempt,
    getAttemptKey: value => JSON.stringify({ jarId: jar.jarId, payload: buildCreatePayload(value) }) });

  // 첨부 업로드 중인지 저장한다.
  const [uploading, setUploading] =
    useState(false);

  // 현재 몇 번째 파일을 업로드 중인지 저장한다.
  const [uploadProgress, setUploadProgress] =
    useState({
      completed: 0,
      total: 0,
      currentFileName: "",
    });

  // 업로드 오류 또는 개수 초과 안내를 저장한다.
  const [uploadError, setUploadError] =
    useState("");


  // 화면에 잠깐 뜨는 토스트를 보여주는 함수
  function showToast(type, message) {
    setToast({
      show: true,
      type,
      message,
    });

    window.setTimeout(() => {
      setToast((prev) => ({
        ...prev,
        show: false,
      }));
    }, 3000);
  }

  /*
   * 쪽지 작성값 검증 함수
   *
   * 제목, 내용, 태그, 첨부파일 개수를 검사한다.
   */
  function validateWriteForm(form) {
    const nextError = {
      title: "",
      content: "",
      tags: "",
      attachments: "",
    };

    const title = toSafeText(form.title);
    const content = toSafeText(form.content);
    const tags = normalizeTags(form.tagsText);

    if (!title) {
      nextError.title =
        "제목을 꼭 입력해 주세요.";
    }

    if (!content) {
      nextError.content =
        "내용을 꼭 입력해 주세요.";
    }
    if ((form.content || "").length > 300) {
      nextError.content = "쪽지 본문은 300자까지 입력할 수 있어요.";
    }

    if (tags.length > NOTE_TAG_LIMIT) {
      nextError.tags =
        `태그는 최대 ${NOTE_TAG_LIMIT}개까지 입력할 수 있어요.`;
    }

    if (
      (form.attachments || []).length >
      NOTE_ATTACHMENT_LIMIT
    ) {
      nextError.attachments =
        `첨부파일은 최대 ${NOTE_ATTACHMENT_LIMIT}개까지 넣을 수 있어요.`;

      setUploadError(
        nextError.attachments
      );
    }

    setFormError(nextError);

    return (
      !nextError.title &&
      !nextError.content &&
      !nextError.tags &&
      !nextError.attachments
    );
  }

  // 화면 가운데에서 저금통 입구까지 쪽지를 날려 보내는 함수
  function startFlyingNoteToJar() {
    const target = getJarDropTargetRect?.();
    // 저장 성공 시에만 자동 동작을 잠시 대신한다. 배지와 편지 비행은 기존대로 재생한다.
    if (target?.friend && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.friend.setAttribute("data-reaction", "note");
    }
    // 새 배지는 편지까지 직접 그린다. 기존 입구는 화면 중앙에서 출발하는 연출을 유지한다.
    if (target?.badge?.animate) {
      playBadge(target.badge);
      return NOTE_FLIGHT_DURATION;
    }
    const geometry = createNoteFlight(target, { width: window.innerWidth, height: window.innerHeight });
    if (!geometry) return 0;

    const nextFlight = { id: Date.now(), ...geometry };
    setFlyingNote(nextFlight);

    // 애니메이션 끝나면 화면에서 제거
    window.setTimeout(() => {
      setFlyingNote((current) =>
        current?.id === nextFlight.id ? null : current
      );
    }, NOTE_FLIGHT_DURATION);

    return NOTE_FLIGHT_DURATION;
  }

  async function loadNotes(nextQuery = query) {
    if (!jar?.jarId) return;
    // 잠긴 저금통의 공용 목록은 읽지 않는다. 본인 기록은 별도의 읽기 전용 창에서 조회한다.
    if (!jar.isOpen) {
      requests.begin("list");
      setListData({ items: [], page: 0, size: nextQuery.size || 6, totalElements: 0, totalPages: 1 });
      setNotesLoading(false);
      setNotesError("");
      return;
    }

    const isCurrent = requests.begin("list");
    setNotesLoading(true);
    setNotesError("");

    try {
      const data = await noteApi.getNotes(jar.jarId, nextQuery);
      if (!isCurrent()) return;
      setListData(normalizeListPayload(data));
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "쪽지 목록을 불러오지 못했어요.";

      setNotesError(serverMessage);
      setListData({
        items: [],
        page: 0,
        size: nextQuery.size || 6,
        totalElements: 0,
        totalPages: 1,
      });
    } finally {
      if (isCurrent()) setNotesLoading(false);
    }
  }

  async function openDetail(noteId) {
    if (!noteId) return;

    const isCurrent = requests.begin("detail");
    setDetailOpen(true);
    setDetailNoteId(noteId);
    setDetailLoading(true);
    setDetailError("");
    setDetailNote(null);

    try {
      const data = await noteApi.getNoteDetail(jar.jarId, noteId);
      if (!isCurrent()) return;
      setDetailNote(data || null);
      if (data) onTargetViewed?.(jar.jarId, noteId);
    } catch (e) {
      if (!isCurrent()) return;
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "쪽지 상세를 불러오지 못했어요.";

      setDetailError(serverMessage);
    } finally {
      if (isCurrent()) setDetailLoading(false);
    }
  }

  function closeDetail() {
    requests.begin("detail");
    setDetailOpen(false);
    setDetailNoteId(null);
    setDetailNote(null);
    setDetailError("");
    setDetailLoading(false);
  }

  // 목록 카드 중 딱 1개만 리액션 정보 갱신
  function patchNoteInList(noteId, summary) {
    setListData((prev) => ({
      ...prev,
      items: (prev.items || []).map((item) =>
        getNoteId(item) === noteId ? mergeReactionSummary(item, summary) : item
      ),
    }));
  }

  // 상세 모달에 열려 있는 note도 같이 갱신
  function patchDetailNote(noteId, summary) {
    setDetailNote((prev) => {
      if (!prev) return prev;
      if (getNoteId(prev) !== noteId) return prev;
      return mergeReactionSummary(prev, summary);
    });
  }

  // 사용자가 리액션 버튼을 눌렀을 때 호출되는 함수
  async function handleReactToNote(noteId, emoji) {
    if (!jar?.jarId || !noteId) return;

    if (!jar?.isOpen) {
      showToast("error", "저금통이 열린 뒤에 리액션을 남길 수 있어요.");
      return;
    }

    setReactingNoteId(noteId);

    try {
      // 백엔드가 알아서 생성 / 취소 / 변경을 처리해 줘
      const summary = await noteApi.reactToNote(jar.jarId, noteId, emoji);

      // 상세 모달이 열려 있으면 상세도 갱신
      patchDetailNote(noteId, summary);

      // 목록 카드도 해당 note만 부분 갱신
      patchNoteInList(noteId, summary);
    } catch (e) {
      const serverMessage =
        e?.response?.data?.error?.message ||
        e?.response?.data?.message ||
        e?.message ||
        "리액션 처리에 실패했어요.";

      showToast("error", serverMessage);
    } finally {
      setReactingNoteId(null);
    }
  }

/*
 * 새 쪽지 작성 상태를 처음 상태로 되돌리는 함수
 */
function resetWriteForm() {
  createAttempt.current = { key: null, id: null };
  // URL.createObjectURL로 만든 임시 주소를 해제한다.
  // 해제하지 않으면 브라우저 메모리가 계속 남을 수 있다.
  (writeForm.attachments || []).forEach(
    (attachment) => {
      if (attachment?.previewUrl) {
        URL.revokeObjectURL(
          attachment.previewUrl
        );
      }
    }
  );

  setWriteForm({
    title: "",
    content: "",
    noteDate: "",
    location: "",
    tagsText: "",
    attachments: [],
  });

  setFormError({
    title: "",
    content: "",
    tags: "",
    attachments: "",
  });

  setUploadProgress({
    completed: 0,
    total: 0,
    currentFileName: "",
  });

  setUploadError("");
}

function openComposer() {
  setFormError({
    title: "",
    content: "",
    tags: "",
    attachments: "",
  });

  setComposerStep("form");
  setPaperVisible(true);
  setComposerPhase("opening");
}

async function closeComposer() {
  if (
    createLoading ||
    uploading ||
    composerPhase === "submitting"
  ) {
    return;
  }

  setComposerPhase("closing");
  await wait(480);

  setPaperVisible(false);
  setComposerPhase("closed");
  setComposerStep("form");
}

function handleOpenPreview() {
  if (draft.blocked) return;
  const isValid = validateWriteForm(writeForm);

  if (!isValid) {
    // 입력칸 옆 오류를 읽고 수정하도록 작성 단계에 머문다.
    requestAnimationFrame(() => document.querySelector('[aria-label="쪽지 작성"] [aria-invalid="true"]')?.focus());
    return;
  }

  setComposerStep("preview");
}

function handleOpenConfirm() {
  if (draft.blocked) return;
  setComposerStep("confirm");
}

function handleBackToForm() {
  setComposerStep("form");
}

function handleBackToPreview() {
  setComposerStep("preview");
}

async function handleCreateNote() {
  if (createInFlight.current || createLoading || uploading || draft.blocked) return;
  const isValid = validateWriteForm(writeForm);

  if (!isValid) {
    setComposerStep("form");
    return;
  }


  const isCurrent = requests.begin("create");
  const payload = buildCreatePayload(writeForm);
  const attemptKey = JSON.stringify({ jarId: jar.jarId, payload });
  // 응답 유실 후 같은 제출은 같은 번호로 복구한다. 실제 내용을 바꾸면 새 작성으로 구분한다.
  if (createAttempt.current.key !== attemptKey) createAttempt.current = { key: attemptKey, id: crypto.randomUUID() };
  payload.requestId = createAttempt.current.id;

  createInFlight.current = true;
  setCreateLoading(true);
  setComposerPhase("submitting");

  try {
    await draft.persist(writeForm, { required: true });
    if (!isCurrent()) return;
    // 서버 저장 먼저 시작
    const createPromise = noteApi.createNote(jar.jarId, payload);

    // 종이가 한 번 접히는 느낌을 잠깐 보여줌
    // 저장 실패도 즉시 처리하도록 애니메이션과 저장 결과를 함께 기다린다.
    const [createdNote] = await Promise.all([createPromise, wait(420)]);
    if (!isCurrent()) return;
    const createdNoteId = getNoteId(createdNote);
    if (createdNoteId) onNoteCreated?.();

    // 모달은 먼저 닫아줘
    setPaperVisible(false);
    setComposerPhase("closed");
    setComposerStep("form");

    // 모달 제거가 화면에 반영된 뒤 측정해야 모바일 스크롤·레이아웃의 최신 위치를 목표로 삼는다.
    // 백그라운드 탭에서는 RAF가 멈출 수 있으므로 저장 완료 처리를 기다리게 하지 않는다.
    if (!document.hidden) await new Promise((resolve) => window.requestAnimationFrame(resolve));

    // 작은 접힌 쪽지를 저금통 쪽으로 날려 보냄
    const flightDuration = startFlyingNoteToJar();

    // 성공한 요청의 초안만 정리한다. 저장 오류가 나더라도 같은 요청 번호로 복구할 수 있다.
    await draft.discard({ title:"", content:"", noteDate:"", location:"", tagsText:"", attachments:[] });
    // 입력 폼도 초기화
    resetWriteForm();

    // 쪽지가 날아가는 시간만큼 잠깐 기다렸다가 목록 갱신
    if (flightDuration > 0) {
      await wait(Math.max(0, flightDuration - 120));
    }

    const resetQuery = {
      q: "",
      tag: "",
      page: 0,
      size: query.size || 6,
    };

    setSearchForm({ q: "", tag: "" });
    setQuery(resetQuery);

    await loadNotes(resetQuery);

    if (createdNoteId) {
      setJustCreatedNoteId(createdNoteId);
    }

    showToast("success", "쪽지를 저금통에 넣었어요.");
  } catch (e) {
    const serverMessage =
      e?.response?.data?.error?.message ||
      e?.response?.data?.message ||
      e?.message ||
      "쪽지 작성에 실패했어요.";

    setComposerPhase("ready");
    setComposerStep("confirm");

    showToast("error", serverMessage);
  } finally {
    createInFlight.current = false;
    setCreateLoading(false);
  }
}

   /*
    * 새 쪽지에서 여러 사진/영상을 선택했을 때
    * 파일을 안전하게 업로드하는 함수
    *
    * 처리 순서:
    *
    * 1. 첨부 가능한 남은 개수를 확인한다.
    *
    * 2. 파일 선택 즉시 용량을 검사한다.
    *    - 사진 최대 10MB
    *    - 영상 최대 30MB
    *
    * 3. 용량 초과 파일만 제외한다.
    *
    * 4. 정상 파일은 선택한 순서대로
    *    한 개씩 S3에 업로드한다.
    *
    * 5. 특정 파일 하나가 업로드에 실패해도
    *    전체 업로드를 멈추지 않고 다음 파일을 계속 처리한다.
    *
    * 6. 성공한 파일만 첨부 목록에 넣는다.
    *
    * 7. 마지막에 성공 / 실패 개수를 한 번에 알려준다.
    *
    * 예:
    *
    * 1~5번 사진 성공
    * 6번 영상 35MB → 제외
    * 7~10번 사진 성공
    *
    * 결과:
    * → 사진 9개 정상 추가
    * → 영상 1개만 제외
    */
   async function handleAttachFiles(files) {
     // 아무 파일도 선택하지 않았다면 끝낸다.
     if (files.length === 0) {
       return;
     }

     // 현재 이미 들어 있는 첨부파일 개수
     const currentAttachmentCount =
       writeForm.attachments?.length || 0;

     // 앞으로 추가할 수 있는 남은 개수
     const remainingCount =
       NOTE_ATTACHMENT_LIMIT -
       currentAttachmentCount;

     /*
      * 이미 최대 10개를 모두 채운 경우
      *
      * 백엔드나 S3 요청을 보내지 않고
      * 프론트에서 바로 막는다.
      */
     if (remainingCount <= 0) {
       setUploadError(
         `첨부파일은 최대 ${NOTE_ATTACHMENT_LIMIT}개까지 넣을 수 있어요. ` +
           "기존 파일을 삭제한 뒤 다시 선택해 주세요."
       );

       return;
     }

     /*
      * 현재 남은 자리보다 파일을 많이 선택했다면
      * 기존 정책 그대로 전체 업로드를 시작하지 않는다.
      *
      * 예:
      * 이미 8개 있음
      * 새로 3개 선택
      *
      * → 남은 자리는 2개뿐이므로 업로드하지 않는다.
      */
     if (files.length > remainingCount) {
       setUploadError(
         `현재 ${currentAttachmentCount}개가 있어 ` +
           `${remainingCount}개만 더 넣을 수 있어요. ` +
           `${files.length}개를 선택해서 이번 업로드는 시작하지 않았어요.`
       );

       return;
     }

     /*
      * ------------------------------------------------
      * 1차 검사
      * ------------------------------------------------
      *
      * S3에 보내기 전에 브라우저에서
      * 사진 10MB / 영상 30MB를 먼저 검사한다.
      */

     // 실제 업로드를 진행할 정상 파일들
     const uploadCandidates = [];

     /*
      * 실패하거나 제외된 파일을 저장한다.
      *
      * 형태:
      *
      * [
      *   {
      *     fileName: "video.mp4",
      *     reason: "영상은 최대 30MB..."
      *   }
      * ]
      */
     const failedFiles = [];

     for (const file of files) {
       // 이 파일에 용량 문제가 있는지 확인한다.
       const sizeError =
         getAttachmentSizeError(file);

       if (sizeError) {
         /*
          * 용량을 초과했다면 업로드 목록에는 넣지 않고
          * 실패 목록에만 저장한다.
          *
          * 중요한 점:
          * 여기서 return이나 throw를 하지 않는다.
          *
          * 따라서 다음 파일 검사를 계속 진행한다.
          */
         failedFiles.push({
           fileName:
             file.name || "이름 없는 파일",
           reason: sizeError,
         });

         continue;
       }

       // 용량이 정상이라면 실제 업로드 대상으로 넣는다.
       uploadCandidates.push(file);
     }

     /*
      * 선택한 파일이 전부 용량 초과라면
      * S3 요청을 하나도 보내지 않고 바로 안내한다.
      */
     if (uploadCandidates.length === 0) {
       /*
        * 실패한 파일을 한 줄에 하나씩 보여준다.
        *
        * 예:
        * - video1.mp4
        * - video2.mp4
        * - video3.mp4
        */
       const failedFileNames =
         failedFiles
           .map(
             (failed) =>
               `- ${failed.fileName}`
           )
           .join("\n");

       /*
        * 같은 실패 이유는 한 번만 보여주기 위해
        * Set으로 중복을 제거한다.
        */
       const uniqueFailureReasons = [
         ...new Set(
           failedFiles
             .map(
               (failed) =>
                 failed.reason
             )
             .filter(Boolean)
         ),
       ];

       const failureReasonMessage =
         uniqueFailureReasons.join(" ");

       /*
        * 파일 이름들을 먼저 보여주고,
        * 마지막에 공통 실패 이유를 한 번만 보여준다.
        */
       const resultMessage =
         `선택한 ${files.length}개 파일을 모두 추가하지 못했어요.\n\n` +
         `통과하지 못한 파일:\n` +
         `${failedFileNames}\n\n` +
         failureReasonMessage;

       setUploadError(
         resultMessage
       );

       showToast(
         "error",
         `파일 ${failedFiles.length}개를 추가하지 못했어요.`
       );


       return;
     }

     // 이전 업로드 오류 문구는 새로운 작업을 시작할 때 지운다.
     setUploadError("");

     /*
      * 진행 상태에는 "실제로 업로드를 시도할 파일 수"를 넣는다.
      *
      * 예:
      * 10개 선택
      * 영상 1개가 프론트 용량 검사에서 제외됨
      *
      * → total = 9
      */
     setUploadProgress({
       completed: 0,
       total: uploadCandidates.length,
       currentFileName:
         uploadCandidates[0]?.name || "",
     });

     setUploading(true);

     /*
      * 실제 업로드까지 성공한 첨부파일들.
      *
      * 파일을 for...of로 순서대로 처리하기 때문에
      * 성공한 파일끼리는 사용자가 선택한 순서가 유지된다.
      */
     const uploadedAttachments = [];
     const isUploadCurrent = requests.begin("upload");
     const stagedFiles = new Map(uploadCandidates.map(file => [file, {
       clientId: createAttachmentClientId(), sourceFile: file, fileName: file.name,
       contentType: file.type, size: file.size, lastModified: file.lastModified, caption: "", pending: true,
     }]));
     // 업로드 중 새로고침되어도 선택한 원본을 되찾도록 서버 전송 전에 기기에 보관한다.
     await draft.stage([...stagedFiles.values()]);

     try {
       /*
        * ------------------------------------------------
        * 순차 업로드
        * ------------------------------------------------
        *
        * Promise.all을 사용하지 않고 for...of를 사용해서
        * 첫 번째 → 두 번째 → 세 번째 순서로 처리한다.
        */
       for (const file of uploadCandidates) {
         if (!isUploadCurrent()) break;
         setUploadProgress(
           (prev) => ({
             ...prev,
             currentFileName:
               file.name,
           })
         );

         /*
          * ★ 가장 중요한 변경점
          *
          * try/catch를 for문 "안쪽"에 둔다.
          *
          * 예전:
          *
          * try {
          *   for (...) {
          *     ...
          *   }
          * } catch {
          * }
          *
          * → 6번째 실패 시 for문 전체 종료
          *
          *
          * 변경 후:
          *
          * for (...) {
          *   try {
          *     ...
          *   } catch {
          *     ...
          *   }
          * }
          *
          * → 6번째 실패해도 7번째 계속 진행
          */
         try {
           /*
            * 1. 백엔드에서 Presigned URL을 받는다.
            *
            * 백엔드에서도 다시
            * 사진 10MB / 영상 30MB를 검증한다.
            *
            * 즉 프론트 검사는 편의성,
            * 백엔드 검사는 최종 보안장치 역할을 한다.
            */
           const presignData =
             await fileApi.presignNoteFile({
               fileName:
                 file.name,
               contentType:
                 file.type,
               size:
                 file.size,
             });

           /*
            * 2. Spring 서버를 거치지 않고
            * 브라우저에서 S3로 직접 파일을 올린다.
            */
           if (!isUploadCurrent()) break;
           await fileApi.uploadFileToS3(
             presignData.uploadUrl,
             file,
             file.type
           );

           /*
            * 3. 백엔드에:
            *
            * "S3 업로드가 끝났어요."
            *
            * 라고 알려준다.
            */
           if (!isUploadCurrent()) break;
           await fileApi.completeNoteFile({
             s3Key:
               presignData.s3Key,
           });

           /*
            * 4. 화면과 최종 쪽지 저장에 사용할
            * 첨부 객체를 만든다.
            */
           if (!isUploadCurrent()) break;
           const attachmentPayload =
             fileApi.toNoteAttachmentPayload(
               presignData,
               file
             );

           /*
            * 모든 과정이 성공한 파일만
            * 성공 배열에 추가한다.
            */
           uploadedAttachments.push({
             ...attachmentPayload,
             sourceFile: file, uploadedAt: Date.now(), pending: false,

             // React에서 같은 파일명도 구별하기 위한 임시 ID
             clientId:
               stagedFiles.get(file).clientId,

             // 사용자가 선택한 원본 파일명
             fileName:
               file.name,

             // 원본 파일의 마지막 수정 시간
             lastModified:
               file.lastModified,

             /*
              * 실제 S3 URL을 기다리지 않고
              * 브라우저의 로컬 파일을 즉시 미리보기 한다.
              */
             previewUrl:
               URL.createObjectURL(
                 file
               ),

             // 사진/영상별 추억 설명은 처음에는 빈 값
             caption: "",
           });
           await draft.complete(uploadedAttachments[uploadedAttachments.length - 1]);
         } catch (error) {
           /*
            * ------------------------------------------------
            * 한 파일 업로드 실패
            * ------------------------------------------------
            *
            * 여기서는 throw를 다시 하지 않는다.
            *
            * 실패 정보만 저장하고
            * 다음 파일로 계속 넘어간다.
            */

           const serverMessage =
             error?.response?.data?.error
               ?.message ||
             error?.response?.data
               ?.message ||
             error?.message ||
             "파일 업로드에 실패했어요.";

           failedFiles.push({
             fileName:
               file.name ||
               "이름 없는 파일",

             reason:
               serverMessage,
           });
         } finally {
           /*
            * 성공하든 실패하든
            * 이 파일 하나의 처리는 끝났다.
            *
            * 따라서 진행 숫자를 1 증가시킨다.
            */
           setUploadProgress(
             (prev) => ({
               ...prev,
               completed:
                 prev.completed + 1,
             })
           );
         }
       }
     } finally {
       if (!isUploadCurrent()) {
         uploadedAttachments.forEach(item => { if (item.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(item.previewUrl); });
         return;
       }
       /*
        * ------------------------------------------------
        * 모든 파일 처리가 끝난 뒤
        * ------------------------------------------------
        */

       /*
        * 성공한 파일이 하나라도 있다면
        * 기존 첨부 목록 뒤에 한 번에 추가한다.
        *
        * React state 업데이트를 파일마다 하지 않고
        * 마지막에 한 번만 하기 때문에 더 깔끔하다.
        */
       if (
         uploadedAttachments.length > 0
       ) {
         setWriteForm(
           (prev) => ({
             ...prev,

             attachments: [
               ...(prev.attachments || []),
               ...uploadedAttachments,
             ],
           })
         );
       }

       /*
        * ------------------------------------------------
        * 최종 결과 안내
        * ------------------------------------------------
        *
        * 여기에는:
        *
        * - 프론트 용량 검사에서 제외된 파일
        * - Presign 실패
        * - S3 업로드 실패
        * - complete 실패
        *
        * 모두 들어 있다.
        */

       const successCount =
         uploadedAttachments.length;

       const failedCount =
         failedFiles.length;

       /*
        * 실패한 파일이 하나라도 있는 경우
        * 파일명 + 실패 이유를 보여준다.
        */
       if (failedCount > 0) {
         /*
          * 실패한 파일을 한 줄에 하나씩 보여준다.
          *
          * 예:
          * - video1.mp4
          * - video2.mp4
          * - video3.mp4
          */
         const failedFileNames =
           failedFiles
             .map(
               (failed) =>
                 `- ${failed.fileName}`
             )
             .join("\n");

         /*
          * 실패 이유는 중복을 제거한다.
          *
          * 예를 들어 영상 4개가 모두 30MB를 넘었다면
          *
          * 기존:
          * 영상은 최대 30MB...
          * 영상은 최대 30MB...
          * 영상은 최대 30MB...
          * 영상은 최대 30MB...
          *
          * 변경:
          * 영상은 최대 30MB...
          *
          * 딱 한 번만 표시한다.
          */
         const uniqueFailureReasons = [
           ...new Set(
             failedFiles
               .map(
                 (failed) =>
                   failed.reason
               )
               .filter(Boolean)
           ),
         ];

         /*
          * 실패 이유들을 마지막에 붙인다.
          *
          * 사진과 영상이 동시에 실패했다면:
          *
          * 사진은 1개당 최대 10MB까지 가능해요.
          * 영상은 1개당 최대 30MB까지 가능해요.
          *
          * 처럼 각각 한 번씩만 나온다.
          */
         const failureReasonMessage =
           uniqueFailureReasons.join(" ");

         /*
          * 최종 안내 문구
          *
          * 순서:
          *
          * 1. 성공 / 실패 개수
          * 2. 통과하지 못한 파일 이름들
          * 3. 실패 이유
          */
         const resultMessage =
           `선택한 ${files.length}개 중 ` +
           `${successCount}개를 추가했고 ` +
           `${failedCount}개는 제외했어요.\n\n` +
           `통과하지 못한 파일:\n` +
           `${failedFileNames}\n\n` +
           failureReasonMessage;

         // 첨부 영역 아래에 자세한 결과를 보여준다.
         setUploadError(
           resultMessage
         );

         // 토스트에는 간단하게 개수만 보여준다.
         showToast(
           "error",
           `파일 ${successCount}개 추가, ${failedCount}개 제외했어요.`
         );
       } else {
         /*
          * 전부 성공했다면 이전 오류 문구를 지우고
          * 성공 안내만 보여준다.
          */
         setUploadError("");

         showToast(
           "success",
           `파일 ${successCount}개를 모두 추가했어요.`
         );
       }

       // 업로드 상태 종료
       setUploading(false);

       // 진행 상태 초기화
       setUploadProgress({
         completed: 0,
         total: 0,
         currentFileName: "",
       });

       /*
        * 같은 파일을 다시 선택해도
        * onChange 이벤트가 발생하도록 input을 비운다.
        */
     }
   }

   /*
    * 사진/영상 하나에 적는 추억 설명을 변경한다.
    *
    * 예:
    * attachments[1]의 설명만 바꾸고 싶으면
    * 나머지 첨부는 그대로 두고 1번째 항목의 caption만 바꾼다.
    */
   function handleChangeAttachmentCaption(
     index,
     nextCaption
   ) {
     setWriteForm((prev) => ({
       ...prev,

       attachments: (
         prev.attachments || []
       ).map((attachment, itemIndex) => {
         // 지금 수정하고 있는 첨부가 아니라면 그대로 둔다.
         if (itemIndex !== index) {
           return attachment;
         }

         return {
           ...attachment,

           // 혹시 예상치 못한 코드로 200자를 넘겨도
           // 프론트 상태에서는 최대 200자까지만 보관한다.
           caption: String(
             nextCaption || ""
           ).slice(
             0,
             NOTE_ATTACHMENT_CAPTION_LIMIT
           ),
         };
       }),
     }));
   }

   /*
    * 첨부파일 카드의 순서를 변경한다.
    *
    * 화면 배열 순서가 그대로 서버에 전송되므로
    * 이 함수가 바꾼 순서가 DB sortOrder 순서가 된다.
    */
   function handleMoveAttachment(
     fromIndex,
     toIndex
   ) {
     setWriteForm((prev) => ({
       ...prev,
       attachments: moveArrayItem(
         prev.attachments || [],
         fromIndex,
         toIndex
       ),
     }));
   }

   /*
    * 작성 중 필요 없는 첨부파일을 화면 목록에서 제거한다.
    */
   function handleRemoveAttachment(index) {
     setWriteForm((prev) => {
       const target =
         prev.attachments?.[index];

       /*
        * 브라우저가 만든 임시 미리보기 URL을 해제한다.
        * 메모리가 계속 남는 일을 줄여준다.
        */
       if (target?.previewUrl) {
         URL.revokeObjectURL(
           target.previewUrl
         );
       }

       return {
         ...prev,
         attachments: (
           prev.attachments || []
         ).filter(
           (_, itemIndex) =>
             itemIndex !== index
         ),
       };
     });

     // 개수 초과 안내가 떠 있었다면 삭제 후 비운다.
     setUploadError("");
   }

  function handleSearchSubmit(e) {
    e.preventDefault();

    const nextQuery = {
      ...query,
      q: toSafeText(searchForm.q),
      tag: toSafeText(searchForm.tag),
      page: 0,
    };

    setQuery(nextQuery);
    loadNotes(nextQuery);
  }

  function handleResetSearch() {
    const nextQuery = {
      ...query,
      q: "",
      tag: "",
      page: 0,
    };

    setSearchForm({ q: "", tag: "" });
    setQuery(nextQuery);
    loadNotes(nextQuery);
  }

  function handleMovePage(nextPage) {
    const nextQuery = {
      ...query,
      page: nextPage,
    };

    setQuery(nextQuery);
    loadNotes(nextQuery);
  }

  useEffect(() => {
    if (!jar?.jarId) return;

    closeDetail();
    setListData({ items: [], page: 0, size: 6, totalElements: 0, totalPages: 1 });
    setQuery(initialQuery);
    setSearchForm({ q: "", tag: "" });
    loadNotes(initialQuery);
  }, [jar?.jarId, jar?.isOpen, initialQuery]);

  // 방금 만들어진 카드만 1.4초 동안 “새 카드” 취급하고 그 뒤에는 평범한 카드로 돌아가게 해줌
  useEffect(() => {
    if (!justCreatedNoteId) return;

    const timer = window.setTimeout(() => {
      setJustCreatedNoteId(null);
    }, 1400);

    return () => window.clearTimeout(timer);
  }, [justCreatedNoteId]);

  useEffect(() => {
    if (!paperVisible || composerPhase !== "opening") return;

    const timer = window.setTimeout(() => {
      setComposerPhase("ready");
    }, 520);

    return () => window.clearTimeout(timer);
  }, [paperVisible, composerPhase]);

  useEffect(() => {
    if (!createRequestId) return;
    openComposer();
  }, [createRequestId]);

  const previewTags = useMemo(
    () => normalizeTags(writeForm.tagsText),
    [writeForm.tagsText]
  );

  return (
    <>
      <style>
        {`
          @keyframes noteCardEnter {
            0% {
              opacity: 0;
              transform: translateY(-22px) scale(0.88) rotate(-6deg);
            }
            55% {
              opacity: 1;
              transform: translateY(6px) scale(1.03) rotate(2deg);
            }
            75% {
              transform: translateY(-2px) scale(0.99) rotate(-1deg);
            }
            100% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
          }

          @keyframes noteCornerEnter {
            0% {
              opacity: 0;
              transform: translate(8px, -8px) scale(0.55) rotate(12deg);
            }
            60% {
              opacity: 1;
              transform: translate(0, 0) scale(1.06) rotate(-2deg);
            }
            100% {
              opacity: 1;
              transform: translate(0, 0) scale(1) rotate(0deg);
            }
          }

          @keyframes paperOverlayOpen {
            0% {
              opacity: 0;
            }
            100% {
              opacity: 1;
            }
          }

          @keyframes paperUnfold {
            0% {
              opacity: 0;
              transform: translateY(22px) scale(0.62) rotate(-10deg);
            }
            35% {
              opacity: 1;
              transform: translateY(0) scale(0.9) rotate(6deg);
            }
            70% {
              transform: translateY(-4px) scale(1.02) rotate(-1deg);
            }
            100% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
          }

          @keyframes paperFoldAway {
            0% {
              opacity: 1;
              transform: translateY(0) scale(1) rotate(0deg);
            }
            25% {
              opacity: 1;
              transform: translateY(0) scale(0.94) rotate(-4deg);
            }
            100% {
              opacity: 0;
              transform: translate(180px, 220px) scale(0.18) rotate(18deg);
            }
          }

          @keyframes paperContentShow {
            0% {
              opacity: 0;
              transform: translateY(10px);
            }
            100% {
              opacity: 1;
              transform: translateY(0);
            }
          }

          @keyframes paperContentHide {
            0% {
              opacity: 1;
              transform: translateY(0);
            }
            100% {
              opacity: 0;
              transform: translateY(-8px);
            }
          }

          .note-card-enter {
            animation: noteCardEnter 720ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          .note-corner-enter {
            animation: noteCornerEnter 620ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          .paper-overlay-open {
            animation: paperOverlayOpen 220ms ease-out;
          }

          .paper-unfold {
            animation: paperUnfold 560ms cubic-bezier(0.22, 1, 0.36, 1);
          }

          .paper-idle {
            transform: translateY(0) scale(1);
          }

          .paper-fold-away {
            animation: paperFoldAway 680ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
          }

          .paper-content-show {
            animation: paperContentShow 280ms ease-out both;
            animation-delay: 120ms;
          }

          .paper-content-hide {
            animation: paperContentHide 180ms ease-in both;
          }

        `}
      </style>

      <PaperComposeModal
        open={paperVisible}
        draft={draft}
        phase={composerPhase}
        step={composerStep}
        form={writeForm}
        setForm={setWriteForm}
        setFormError={setFormError}
        palette={palette}
        loading={createLoading}
        formError={formError}
        uploading={uploading}
        uploadError={uploadError}
        uploadProgress={uploadProgress}

        //첨부파일 관련 함수
        handleAttachFiles={handleAttachFiles}
        handleRemoveAttachment={handleRemoveAttachment}
        handleMoveAttachment={handleMoveAttachment}


        // 사진/영상마다 작성하는 추억 설명을 PaperComposeModal로 전달한다.
        handleChangeAttachmentCaption={
          handleChangeAttachmentCaption
        }

        onClose={closeComposer}
        onShowPreview={handleOpenPreview}
        onShowConfirm={handleOpenConfirm}
        onBackToForm={handleBackToForm}
        onBackToPreview={handleBackToPreview}
        onSubmit={handleCreateNote}
      />

      <NoteDetailModal
        open={detailOpen}
        note={detailNote}
        loading={detailLoading}
        error={detailError}
        jar={jar}
        palette={palette}
        formatDate={formatDate}
        onClose={closeDetail}
        onRetry={() => openDetail(detailNoteId)}
        reacting={reactingNoteId === detailNoteId}
        onReact={(emoji) => handleReactToNote(detailNoteId, emoji)}
      />
      {/* 저금통으로 날아가는 쪽지도 같은 SVG를 사용하고, 화면 좌표에 맞춘 공통 이동 레이어에 표시한다. */}
      <FlyingNote flight={flyingNote} />
      <FeedbackToast message={toast.show ? toast.message : ""} type={toast.type} onClose={() => setToast((prev) => ({ ...prev, show: false }))} />
    </>
  );
}
