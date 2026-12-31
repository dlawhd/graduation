// 입력한 쪽지를 작성, 미리보기, 확인 순으로 보여 주는 모달이다.
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import FieldLetter from "../../onboarding/components/FieldLetter";
import { askUser } from "../../../components/userFeedback";
import NoteLocationField from "./NoteLocationField";
import NoteIntoJarIcon from "../../../components/icons/NoteIntoJarIcon";
import FailedAttachmentNotice from "./FailedAttachmentNotice";
import NoteAttachmentPicker from "./NoteAttachmentPicker";
import { NOTE_TAG_LIMIT, toSafeText, normalizeTags, formatDateOnly } from "../notePresentation.mjs";
/*
 * 작성 미리보기와 저장된 쪽지의 첨부를
 * 모바일 슬라이드 방식으로 보여주는 공통 컴포넌트야.
 */
import NoteAttachmentCarousel from "./NoteAttachmentCarousel";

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
export default function PaperComposeModal({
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
  const overlayRef = useRef(null);
  // resize·scroll·focusin 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(() => {
    const overlay = overlayRef.current;
    const viewport = window.visualViewport;
    if (!open || !overlay || !viewport) return;
    let frame;
    // 모바일 키보드는 화면 일부만 가려서 100dvh 값이 그대로인 경우가 있다.
    function fitComposer() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const mobile = window.matchMedia("(max-width: 767px)").matches;
        overlay.style.top = mobile ? viewport.offsetTop + "px" : "";
        overlay.style.setProperty("--compose-height", mobile ? viewport.height + "px" : "");
        overlay.toggleAttribute("data-short", mobile && viewport.height < 550);
        const input = document.activeElement;
        if (!mobile || !overlay.contains(input) || !input.matches("input, textarea")) return;
        const scroll = input.closest(".paper-compose-scroll");
        if (!scroll) return;
        const box = scroll.getBoundingClientRect();
        const field = input.getBoundingClientRect();
        // 페이지 전체가 움직이면 모달 아래의 저금통까지 스크롤되므로 본문만 조절한다.
        if (field.top < box.top || field.height > box.height) scroll.scrollTop += field.top - box.top;
        else if (field.bottom > box.bottom) scroll.scrollTop += field.bottom - box.bottom + 6;
      });
    }
    fitComposer();
    viewport.addEventListener("resize", fitComposer);
    viewport.addEventListener("scroll", fitComposer);
    window.addEventListener("resize", fitComposer);
    overlay.addEventListener("focusin", fitComposer);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", fitComposer);
      viewport.removeEventListener("scroll", fitComposer);
      window.removeEventListener("resize", fitComposer);
      overlay.removeEventListener("focusin", fitComposer);
    };
  }, [open]);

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
    <div ref={overlayRef} className="compose-overlay fixed inset-0 z-[9999] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-900/55 px-4 py-4 sm:py-6">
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
                <FieldLetter topic="note" />
                <section data-simple={!draft.available && !draft.pendingCount && !draft.error && !["loading","restoring"].includes(draft.status)} className="compose-draft rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4" aria-label="비공개 쪽지 초안">
                  <p className="text-sm font-bold text-emerald-950">{draft.available ? "작성 중인 쪽지가 있어요" : draft.status === "loading" ? "저장한 초안을 확인하는 중이에요" : "나만의 쪽지 초안"}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">초안은 이 브라우저에서 나만 볼 수 있어요.</p>
                  <p role="status" className="mt-1 text-xs text-emerald-800">{draft.status === "saved" ? "작성 내용을 저장했어요." : draft.status === "restoring" ? "첨부파일과 작성 내용을 복구하는 중이에요." : ""}</p>
                  {draft.error && <p role="alert" className="mt-2 text-sm text-rose-700">{draft.error} <button type="button" disabled={loading || uploading} onClick={() => draft.reload()} className="underline">저장한 초안 다시 불러오기</button></p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {draft.available && <button type="button" disabled={loading || uploading || draft.status === "restoring"} onClick={() => draft.resume()} className="min-h-11 rounded-xl border border-emerald-200 bg-white px-3 text-sm font-bold text-emerald-800 disabled:opacity-50">이어서 쓰기</button>}
                    {draft.pendingCount > 0 && !draft.available && <button type="button" disabled={loading || uploading || draft.status === "restoring"} onClick={() => draft.recoverPending()} className="min-h-11 rounded-xl border border-emerald-200 bg-white px-3 text-sm font-bold text-emerald-800">미완료 첨부 다시 시도 ({draft.pendingCount})</button>}
                    <button type="button" disabled={loading || uploading || draft.status === "loading" || draft.status === "restoring"} onClick={async () => { if (await askUser("이 저금통에서 작성 중인 쪽지와 초안 첨부를 지울까요? 이미 넣은 쪽지는 유지돼요.")) draft.discard({ title:"", content:"", noteDate:"", location:"", tagsText:"", attachments:[] }); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 disabled:opacity-50">작성 내용 지우기</button>
                  </div>
                </section>
                {/* 초안이 잠겨도 미완료 파일은 재시도 버튼 옆에서 확대할 수 있다. */}
                {draft.pendingCount > 0 && uploadError && <FailedAttachmentNotice error={uploadError} />}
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
                  uploadError={draft.pendingCount > 0 ? null : uploadError}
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
