// 저금통을 만들기 전 최종 모습과 이름, 개봉 일시 등 설정을 확인한다.
import { useEffect, useRef, useState } from "react";
import { readDesignResume, writeDesignResume } from "../designResume.mjs";
import CreationExperience from "./CreationExperience";
import { ThemePreviewStage } from "./ThemeMoodPicker";
// import ThemeMoodPicker from "./ThemeMoodPicker";
import { DEFAULT_JAR_SCENERY, findJarScenery } from "../../jarDetail/scenery/jarScenery";
import { presentCreation } from "../creationTiming.mjs";
import { isFutureJarOpenTime, jarOpenTimeAfterDays } from "../../jarDetail/utils/jarOpenTime.mjs";
import { getThemeIcon } from "../../jarDetail/theme/jarDetailTheme";
import { draftTextureUrls } from "../textureSource.mjs";
import { draftImageRendering } from "../imageRendering.mjs";
import { Link, useNavigate } from "react-router-dom";
import {
  finalizeJarDesignDraft,
  getJarDesignDraftError,
  getJarDesignGenerationPreview,
  getJarDesignOriginalPreview,
} from "../../../api/jarDesignDraftApi";
import { storedSlot } from "../slotGeometry.mjs";
import {
  createPreviewImageKey,
  resolvePreviewImageState,
} from "../previewImageState.mjs";
import { toCutoutMaskStyle } from "../cutoutGeometry.mjs";
import JarDesignImage from "./JarDesignImage";
import JarSceneryPicker from "./JarSceneryPicker";
import JarSceneryPreview from "./JarSceneryPreview";

const INITIAL_JAR_FORM = {
  name: "",
  description: "",
  theme: "SPRING",
  maxMembers: 2,
  openAt: "",
  openMode: "ALL_AT_ONCE",
  lockLevel: "HIDDEN",
  scenery: DEFAULT_JAR_SCENERY,
};

const THEME_LABELS = {
  SPRING: "봄",
  SUMMER: "여름",
  AUTUMN: "가을",
  WINTER: "겨울",
  LAVENDER: "라벤더",
  DEW: "이슬",
  SAND: "모래",
  MOONLIGHT: "달빛",
};

/**
 * 선택한 디자인·저장된 Slot과 Jar 정보를 한 화면에서 확인한 뒤 Draft를 실제 Jar로 확정한다.
 * 이미 구현된 Finalize API만 호출하며, 기본 Jar 생성 화면이나 Draft 밖의 Jar를 수정하지 않는다.
 */
export default function JarDesignFinalizePanel({
  draft,
  userId,
  previewUrl,
  slotDirty,
  slotSaving,
  cutoutDirty,
  cutoutSaving,
  disabled,
  onRefresh,
  onBusyChange,
}) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => {
    const saved = readDesignResume(userId, draft.draftId, "form");
    // 보관함에서 재개한 서버 초안과 같은 계정·번호의 입력값만 복구한다.
    if (!saved || typeof saved !== "object") return INITIAL_JAR_FORM;
    return Object.fromEntries(Object.entries(INITIAL_JAR_FORM).map(([key, fallback]) =>
      [key, key === "scenery" ? findJarScenery(saved.scenery)?.id ?? fallback : key === "maxMembers" && Number.isInteger(Number(saved[key])) && Number(saved[key]) >= 2 && Number(saved[key]) <= 50 ? Number(saved[key]) : typeof saved[key] === typeof fallback ? saved[key] : fallback]));
  });
  const [resumeError, setResumeError] = useState("");
  useEffect(() => {
    try { writeDesignResume(userId, draft.draftId, "form", form); setResumeError(""); }
    catch { setResumeError("이 브라우저에 이름과 날짜를 저장하지 못했어요. 화면을 떠나기 전에 내용을 확인해 주세요."); }
  }, [userId, draft.draftId, form]);
  const [finalizing, setFinalizing] = useState(false);
  const submitting = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [error, setError] = useState("");
  const [retryPreviewResult, setRetryPreviewResult] = useState({
    selectionKey: "",
    url: "",
    attempt: 0,
  });
  const [loadedImageKey, setLoadedImageKey] = useState("");
  const [failedImageKey, setFailedImageKey] = useState("");
  const [retryingPreview, setRetryingPreview] = useState(false);
  const isCustom = draft.selectedDesignType === "ORIGINAL" || draft.selectedDesignType === "AI";
  const bodyOnly = draft.selectedDesignType === "BODY_ONLY";
  const slot = storedSlot(draft);
  const cutoutMaskStyle = toCutoutMaskStyle(draft.cutoutRegions?.length ? draft.cutoutRegions : draft.cutoutPoints);
  const hasProcessing = (draft.generations || []).some((generation) => generation.status === "PROCESSING");
  const selectionKey = `${draft.selectedDesignType}:${draft.selectedGenerationId ?? ""}`;
  // 이전 선택에서 직접 재발급한 URL은 새 후보를 선택했을 때 사용하지 않는다.
  const retryUrl = retryPreviewResult.selectionKey === selectionKey
    ? retryPreviewResult.url
    : "";
  const imageUrl = retryUrl || previewUrl || "";
  // 재발급 API가 같은 URL을 돌려줘도 attempt가 달라져 img를 다시 마운트할 수 있다.
  const imageAttempt = retryPreviewResult.selectionKey === selectionKey
    ? retryPreviewResult.attempt
    : 0;
  const imageKey = createPreviewImageKey(selectionKey, imageUrl, imageAttempt);
  const previewState = resolvePreviewImageState({
    isCustom,
    imageUrl,
    imageKey,
    loadedImageKey,
    failedImageKey,
  });
  const previewReady = bodyOnly
    ? !draft.bodyArtworkAvailable || Boolean(draft.customBody?.artworkUrl)
    : !isCustom || (Boolean(imageUrl) && previewState === "ready");
  const blockedReason = getBlockedReason({ isCustom: isCustom || bodyOnly, slot, slotDirty, slotSaving, cutoutDirty, cutoutSaving, hasProcessing, previewReady });
  const formLocked = Boolean(disabled || finalizing);
  const submitLocked = Boolean(disabled || finalizing || blockedReason);

  /** Presigned URL이 만료됐을 때만 OWNER 전용 미리보기 URL을 새로 발급한다. */
  async function retryPreview() {
    if (!isCustom || retryingPreview) return;
    setRetryingPreview(true);
    setError("");
    try {
      const preview = draft.selectedDesignType === "ORIGINAL"
        ? await getJarDesignOriginalPreview(draft.draftId)
        : await getJarDesignGenerationPreview(draft.draftId, draft.selectedGenerationId);
      setRetryPreviewResult((current) => ({
        selectionKey,
        url: preview.previewUrl,
        attempt: current.selectionKey === selectionKey ? current.attempt + 1 : 1,
      }));
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      setRetryingPreview(false);
    }
  }

  /** HTML 기본 검증 외에도 서버 DTO 범위와 같은 핵심 값을 먼저 안내한다. */
  function validateForm() {
    if (!form.name.trim()) return "저금통 이름을 입력해 주세요.";
    if (form.name.trim().length > 40) return "저금통 이름은 40자 이하여야 해요.";
    if (form.description.length > 200) return "설명은 200자 이하여야 해요.";
    if (!Number.isInteger(Number(form.maxMembers)) || Number(form.maxMembers) < 2 || Number(form.maxMembers) > 50) {
      return "최대 인원은 2명에서 50명 사이로 정해 주세요.";
    }
    if (!form.openAt) return "저금통을 열 날짜와 시간을 정해 주세요.";
    if (!isFutureJarOpenTime(form.openAt)) return "한국 시간 기준으로 지금보다 나중인 오픈 시간을 정해 주세요.";
    return "";
  }

  /** 한 번의 Finalize 요청만 보내고, 성공한 Jar 상세 화면으로 이동한다. */
  async function handleSubmit(event) {
    event.preventDefault();
    if (submitLocked || submitting.current) return;
    const validationMessage = validateForm();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    submitting.current = true;
    setFinalizing(true);
    onBusyChange?.(true);
    setError("");
    try {
      const result = await presentCreation(() => finalizeJarDesignDraft(draft.draftId, {
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
        maxMembers: Number(form.maxMembers),
        scenery: form.scenery || null,
      }));
      try { writeDesignResume(userId, draft.draftId, "form", null); writeDesignResume(userId, draft.draftId, "selection", null); } catch { /* 완료된 초안은 서버 목록에서 제외된다. */ }
      if (mounted.current) navigate(`/jars/${result.jarId}`, { replace: true });
    } catch (requestError) {
      const failure = getJarDesignDraftError(requestError);
      if (["FINALIZE_TARGET_CHANGED", "DRAFT_SLOT_TARGET_CHANGED", "DRAFT_ALREADY_FINALIZED"].includes(failure.code)) {
        onRefresh?.();
      }
      setError(toFinalizeMessage(failure));
    } finally {
      submitting.current = false;
      setFinalizing(false);
      onBusyChange?.(false);
    }
  }

  if (draft.status === "FINALIZED") {
    return (
      <section className="mt-8 rounded-[24px] border border-emerald-200 bg-emerald-50 p-6" aria-label="저금통 완성">
        <h3 className="text-lg font-black text-emerald-900">이미 저금통을 만들었어요</h3>
        {draft.finalizedJarId && <Link to={`/jars/${draft.finalizedJarId}`} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 text-sm font-black text-white">만든 저금통 보기</Link>}
      </section>
    );
  }

  return (
    <section className="mt-8 border-t border-emerald-100 pt-8" aria-label="최종 미리보기와 저금통 만들기">
      {finalizing && <CreationExperience theme={form.theme} name={form.name} sceneryId={form.scenery}>
        {(bodyOnly || (isCustom && imageUrl)) && <div className="relative h-full w-full"><JarDesignImage bodyStyle={draft.bodyStyle} customBody={draft.customBody} photoFrame={draft.photoFrame} imageUrl={imageUrl} fillEmptyBody={bodyOnly} alt="만드는 중인 저금통" imageStyle={cutoutMaskStyle} imageRendering={draftImageRendering(draft)} slot={slot}/></div>}
      </CreationExperience>}
      <div>
        <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-black text-emerald-700">마지막 단계</div>
        <h3 className="mt-3 text-2xl font-black text-slate-800">이제 우리의 추억에 이름을 붙여요</h3>
        <p className="mt-2 text-sm leading-6 text-slate-500">저금통을 열 날짜와 함께 볼 풍경을 골라주세요. 완성 후에는 투입구를 바꿀 수 없어요.</p>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="self-start xl:sticky xl:top-24">
          <ThemePreviewStage theme={form.theme} name={form.name} sceneryId={form.scenery}>
          <JarSceneryPreview sceneryId={form.scenery}>
          <div className={`relative aspect-square overflow-hidden rounded-[24px] [&_[data-controls-outside=true]_[data-view-controls]]:[translate:-10px_10px] ${form.scenery ? "" : "bg-white/40"}`}>
            {isCustom && imageUrl && (
              <JarDesignImage key={imageKey} bodyStyle={draft.bodyStyle} customBody={draft.customBody} photoFrame={draft.photoFrame} imageUrl={imageUrl} alt="최종 저금통 디자인 미리보기"
                imageStyle={cutoutMaskStyle} imageRendering={draftImageRendering(draft)}
                allow3D {...draftTextureUrls(draft)} slot={previewState === "ready" ? slot : null} viewDisabled={previewState !== "ready" || formLocked}
                onImageLoad={(event) => {
                  if (event.currentTarget.naturalWidth === event.currentTarget.naturalHeight) {
                    setLoadedImageKey(imageKey);
                    setFailedImageKey("");
                  } else {
                    setFailedImageKey(imageKey);
                  }
                }}
                onImageError={() => setFailedImageKey(imageKey)} />
            )}
            {isCustom && previewState !== "ready" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-sm font-semibold leading-6 text-slate-500">
                {previewState === "loading" ? "최종 이미지를 불러오는 중이에요." : "최종 이미지를 불러오지 못했어요."}
              </div>
            )}
            {bodyOnly && (
              <JarDesignImage bodyStyle={draft.bodyStyle} customBody={draft.customBody} fillEmptyBody alt="모양만 사용한 저금통 최종 미리보기"
                allow3D {...draftTextureUrls(draft)} slot={slot} viewDisabled={formLocked} />
            )}
            {!isCustom && !bodyOnly && (
              <div className={`flex h-full flex-col items-center justify-center p-8 text-center ${form.scenery ? "" : "bg-gradient-to-br from-emerald-100 via-white to-pink-100"}`}>
                {getThemeIcon(form.theme, 112)}
                <p className="mt-4 text-lg font-black text-slate-800">기본 {THEME_LABELS[form.theme]} 저금통</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">커스텀 이미지 없이 기존 테마 저금통으로 만들어요.</p>
              </div>
            )}
          </div>
          </JarSceneryPreview>
          </ThemePreviewStage>
          {isCustom && <button type="button" onClick={() => void retryPreview()} disabled={retryingPreview || formLocked}
            className="mt-3 min-h-11 text-sm font-bold text-emerald-700 disabled:opacity-50">{retryingPreview ? "이미지 불러오는 중..." : "이미지 다시 불러오기"}</button>}
          <p className="mt-3 text-xs leading-5 text-slate-500">
            {bodyOnly ? "선택한 저금통 모양과 저장한 투입구 위치" : draft.selectedDesignType === "AI" ? "선택한 AI 그림과 저장한 투입구 위치" : draft.selectedDesignType === "ORIGINAL" ? "선택한 원본과 저장한 투입구 위치" : "클래식 저금통"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 sm:col-span-2">저금통 이름
              {resumeError && <p role="status" className="mb-2 text-sm text-amber-800">{resumeError}</p>}
              <input name="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                maxLength="40" required disabled={formLocked} placeholder="예: 우리의 2026 추억 저금통"
                className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 text-slate-800 outline-none focus:border-emerald-400 disabled:bg-slate-50" />
            </label>
            <label className="block text-sm font-bold text-slate-700 sm:col-span-2">설명
              <textarea name="description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                maxLength="200" rows="3" disabled={formLocked} placeholder="함께 담을 추억을 짧게 적어 주세요."
                className="mt-2 w-full resize-none rounded-xl border border-slate-200 px-3 py-3 text-slate-800 outline-none focus:border-emerald-400 disabled:bg-slate-50" />
            </label>
            {/* 기존 테마 분위기 선택은 이후 복구할 수 있도록 남겨둔다.
            <ThemeMoodPicker value={form.theme} onChange={(theme) => setForm((current) => ({ ...current, theme }))} disabled={formLocked} />
            */}
            <label className="block text-sm font-bold text-slate-700">최대 인원
              <input type="number" min="2" max="50" value={form.maxMembers} onChange={(event) => setForm((current) => ({ ...current, maxMembers: event.target.value }))}
                required disabled={formLocked} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 text-slate-800 outline-none focus:border-emerald-400 disabled:bg-slate-50" />
            </label>
            <label className="block text-sm font-bold text-slate-700 sm:col-span-2">오픈 날짜와 시간 (한국 시간)
              <input type="datetime-local" value={form.openAt} onChange={(event) => setForm((current) => ({ ...current, openAt: event.target.value }))}
                required disabled={formLocked} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-3 text-slate-800 outline-none focus:border-emerald-400 disabled:bg-slate-50" />
              <span className="mt-2 flex flex-wrap gap-2">{[[7, "일주일 뒤"], [30, "30일 뒤"], [100, "100일 뒤"]].map(([days, label]) => <button key={days} type="button" disabled={formLocked} onClick={() => setForm((current) => ({ ...current, openAt: jarOpenTimeAfterDays(days) }))} className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">{label}</button>)}</span>
            </label>
          </div>
          <JarSceneryPicker value={form.scenery} onChange={(scenery) => setForm((current) => ({ ...current, scenery }))} disabled={formLocked} />
          {blockedReason && <p role="status" className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{blockedReason}</p>}
          {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
          <button type="submit" disabled={submitLocked}
            className="mt-6 min-h-12 w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-black text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50">
            {finalizing ? "저금통을 확정하는 중..." : "이 디자인으로 저금통 만들기"}
          </button>
        </form>
      </div>
    </section>
  );
}

/** Finalize를 막는 이유를 API 호출 전에 구체적으로 안내한다. 서버도 같은 규칙을 최종 검증한다. */
function getBlockedReason({ isCustom, slot, slotDirty, slotSaving, cutoutDirty, cutoutSaving, hasProcessing, previewReady }) {
  if (hasProcessing) return "AI 그림을 만드는 중에는 완성할 수 없어요. 생성이 끝난 뒤 다시 시도해 주세요.";
  if (cutoutSaving) return "배경 제거 외곽선을 저장하는 중이에요. 저장이 끝난 뒤 완성할 수 있어요.";
  if (cutoutDirty) return "배경 제거 외곽선 편집 내용을 먼저 저장해 주세요.";
  if (slotSaving) return "투입구 위치를 저장하는 중이에요. 저장이 끝난 뒤 완성할 수 있어요.";
  if (slotDirty) return "투입구 편집 내용을 먼저 저장해 주세요.";
  if (isCustom && !slot) return "직접 만든 저금통은 투입구 위치와 크기를 먼저 저장해야 해요.";
  if (!previewReady) return "최종 이미지를 확인한 뒤 저금통을 만들 수 있어요.";
  return "";
}

// 저금통 생성 오류를 안내 문구로 바꾼다.
function toFinalizeMessage(failure) {
  if (failure.code === "DRAFT_SLOT_REQUIRED") return "투입구 위치와 크기를 먼저 저장해 주세요.";
  if (failure.code === "DRAFT_PROCESSING_FINALIZE_BLOCKED") return "AI 그림 생성이 끝난 뒤 다시 시도해 주세요.";
  if (failure.code === "FINALIZE_TARGET_CHANGED" || failure.code === "DRAFT_SLOT_TARGET_CHANGED") return "다른 화면에서 디자인이 바뀌었어요. 최신 상태를 확인한 뒤 다시 시도해 주세요.";
  if (failure.code === "DRAFT_ALREADY_FINALIZED") return "이미 이 Draft로 저금통을 만들었어요. 새로고침해 결과를 확인해 주세요.";
  return failure.message;
}
