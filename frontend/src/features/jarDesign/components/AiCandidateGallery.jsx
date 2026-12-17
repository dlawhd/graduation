import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getGenerationFailureGuidance } from "../generationFailure.mjs";
import { useStompClient } from "../../../realtime/StompClientProvider";
import { subscribeJarDesignGenerationSocket } from "../../../api/jarDesignGenerationSocketApi";
import { writeEarlyDesignDraft } from "../earlyDesignDraftStore.mjs";
import { readDesignResume, writeDesignResume } from "../designResume.mjs";
import SlotEditor from "./SlotEditor";
import CutoutEditor from "./CutoutEditor";
import JarDesignFinalizePanel from "./JarDesignFinalizePanel";
import CandidateComparison from "./CandidateComparison";
import { storedSlot } from "../slotGeometry.mjs";
import PhotoFrameEditor from "./PhotoFrameEditor";
import AiStudio from "./AiStudio";
import { AI_STYLE_PREVIEWS } from "../aiStylePreviews.mjs";
import { samePhotoFrame } from "../photoFraming.mjs";
import { getJarBody } from "../jarBodies.mjs";
import { designSelectionKey, canEditDesignDetails } from "../designWorkflow.mjs";
import { getDraftInquiries } from "../../../api/supportApi";
import { inquiryButtonLabel } from "../../support/supportView.mjs";
import SupportInquiryModal from "../../support/SupportInquiryModal";
import {
  createJarDesignGeneration,
  getJarDesignDraft,
  getJarDesignDraftError,
  getJarDesignEditableImage,
  getJarDesignGenerationPreview,
  getJarDesignOriginalPreview,
  selectJarDesign,
} from "../../../api/jarDesignDraftApi";

const AI_STYLES = AI_STYLE_PREVIEWS.map(({ id, title, description }) => [id, title, description]);
const CONNECTED_SAFETY_REFRESH_MS = 30_000;
const DISCONNECTED_FALLBACK_REFRESH_MS = 3_000;

/**
 * 하나의 Draft에 쌓인 AI 후보를 조회·생성·선택하는 보관함이다.
 * 이미지 URL은 DB 응답에 저장하지 않고, 성공 후보를 렌더링할 때만 별도 Presigned URL을 요청한다.
 */
export default function AiCandidateGallery({ draftId, userId, onStepChange, onBodyOnlyChange, navigationRef, onReturningChange }) {
  const navigate = useNavigate();
  const { connected, subscribe } = useStompClient();
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generatingStyle, setGeneratingStyle] = useState("");
  const [selectingGenerationId, setSelectingGenerationId] = useState(null);
  const [previewUrls, setPreviewUrls] = useState({});
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState("");
  const bodyArtworkUrlRef=useRef("");
  const [error, setError] = useState("");
  const [comparisonId, setComparisonId] = useState(null);
  const [inquiryGeneration, setInquiryGeneration] = useState(null);
  const [inquiries, setInquiries] = useState({});
  const failedCandidateIds = JSON.stringify((draft?.generations || []).filter((g) => g.status === "FAILED").map((g) => g.generationId));
  // 후보마다 조회하지 않고 실패 목록이 바뀔 때 한 번만 기존 접수를 읽는다. 중복 접수는 서버에서도 막는다.
  useEffect(() => {
    setInquiries({});
    if (failedCandidateIds === "[]") return;
    const controller = new AbortController();
    getDraftInquiries(draftId, { signal: controller.signal }).then((rows) => {
      if (!controller.signal.aborted) setInquiries(Object.fromEntries((rows || []).map((i) => [i.generationId, i])));
    }).catch(() => { /* 조회 실패로 AI 화면을 막지 않는다. 접수 시 서버가 중복 여부를 재검사한다. */ });
    return () => controller.abort();
  }, [draftId, failedCandidateIds]);
  const [finalizing, setFinalizing] = useState(false);
  const [editingComposition, setEditingComposition] = useState(false);
  const [compositionSaving, setCompositionSaving] = useState(false);
  const [compositionDirty, setCompositionDirty] = useState(false);
  const [confirmedSelectionKey, setConfirmedSelectionKey] = useState(null);
  const actionInFlight = useRef(false);
  const editorRef = useRef(null);
  const scrollToEditorRef = useRef(false);
  const resumePositioned = useRef(false);
  const [slotSaving, setSlotSaving] = useState(false);
  const [slotDirty, setSlotDirty] = useState(false);
  const [cutoutSaving, setCutoutSaving] = useState(false);
  const [cutoutDirty, setCutoutDirty] = useState(false);
  const [previewRefreshVersion, setPreviewRefreshVersion] = useState(0);
  const previewUrlsRef = useRef({});
  const originalPreviewUrlRef = useRef("");
  const wasDisconnectedRef = useRef(false);
  const retriedPreviewUrlsRef = useRef(new Set());
  // 슬롯 저장은 이미지 자체를 바꾸지 않으므로 같은 후보들의 URL을 반복 발급하지 않는다.
  const previewCandidateIds = JSON.stringify((draft?.generations || [])
    .filter((generation) => generation.status === "SUCCEEDED")
    .map((generation) => generation.generationId));
  const draftStatus = draft?.status;
  const bodyOnly = draft?.selectedDesignType === "BODY_ONLY";
  const bodyArtworkAvailable = draft?.bodyArtworkAvailable;
  const bodyArtworkMissing = bodyOnly && bodyArtworkAvailable && !draft?.customBody?.artworkUrl;
  const body = getJarBody(draft?.bodyStyle, draft?.customBody);
  useEffect(() => {
    if (!loading && scrollToEditorRef.current && draft?.selectedDesignType) {
      scrollToEditorRef.current = false;
      editorRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  }, [loading, draft, confirmedSelectionKey]);

  function confirmDiscardEdits() {
    if (!slotDirty && !cutoutDirty && !compositionDirty) return true;
    return window.confirm("아직 저장하지 않은 사진 배치, 투입구 또는 배경 편집이 있어요. 편집 내용을 버리고 계속할까요?");
  }

  const loadDraft = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) setLoading(true);
    try {
      const nextDraft = await getJarDesignDraft(draftId);
      setDraft(current => {
        const nextBody=nextDraft.customBody?{...nextDraft.customBody,artworkUrl:bodyArtworkUrlRef.current||undefined}:null;
        // 상태 폴링으로 같은 틀을 다시 받아도 큰 PNG/3D geometry를 새로 만들거나 회전을 초기화하지 않는다.
        const sameBody=current?.draftId===nextDraft.draftId && JSON.stringify(current?.customBody)===JSON.stringify(nextBody);
        return {...nextDraft,customBody:sameBody?current.customBody:nextBody};
      });
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [draftId]);

  useEffect(() => {
    setDraft(null);
    setConfirmedSelectionKey(readDesignResume(userId, draftId, "selection"));
    previewUrlsRef.current = {};
    originalPreviewUrlRef.current = "";
    bodyArtworkUrlRef.current="";
    retriedPreviewUrlsRef.current.clear();
    setPreviewUrls({});
    setOriginalPreviewUrl("");
    void loadDraft();
  }, [loadDraft]);

  /** 완료 이벤트는 갱신 신호로만 사용하고 실제 상태는 권한 검사가 적용된 REST 응답으로 다시 맞춘다. */
  useEffect(() => subscribeJarDesignGenerationSocket({
    subscribe,
    draftId,
    onGenerationChanged: (event) => {
      if (Number(event?.draftId) === Number(draftId)) {
        void loadDraft({ showLoading: false });
      }
    },
  }), [draftId, loadDraft, subscribe]);

  /** 연결 중 놓친 이벤트가 있을 수 있으므로 재연결 직후 한 번 서버 상태와 동기화한다. */
  useEffect(() => {
    if (!connected) {
      wasDisconnectedRef.current = true;
      return;
    }
    if (wasDisconnectedRef.current) {
      wasDisconnectedRef.current = false;
      void loadDraft({ showLoading: false });
    }
  }, [connected, loadDraft]);

  const processingGeneration = (draft?.generations || [])
    .find((generation) => generation.status === "PROCESSING");
  const hasProcessingGeneration = Boolean(processingGeneration);

  /** WebSocket이 끊기면 짧게, 연결 중이면 이벤트 유실 대비용으로만 낮은 빈도로 REST를 재확인한다. */
  useEffect(() => {
    if (!hasProcessingGeneration) return undefined;

    let cancelled = false;
    let timerId;
    const delay = connected
      ? CONNECTED_SAFETY_REFRESH_MS
      : DISCONNECTED_FALLBACK_REFRESH_MS;

    async function refreshUntilFinished() {
      await loadDraft({ showLoading: false });
      if (!cancelled) {
        timerId = window.setTimeout(refreshUntilFinished, delay);
      }
    }

    timerId = window.setTimeout(refreshUntilFinished, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [connected, hasProcessingGeneration, loadDraft]);

  useEffect(() => {
    let cancelled = false;
    if (Number(draft?.draftId) !== Number(draftId) || draftStatus !== "ACTIVE" || (bodyOnly && !bodyArtworkAvailable)) {
      originalPreviewUrlRef.current = "";
      previewUrlsRef.current = {};
      setOriginalPreviewUrl("");
      setPreviewUrls({});
      return () => {
        cancelled = true;
      };
    }
    const succeededCandidateIds = JSON.parse(previewCandidateIds);
    const missingCandidateIds = succeededCandidateIds
      .filter((generationId) => !previewUrlsRef.current[generationId]);
    const previewRequests = [
      ...(originalPreviewUrlRef.current || (bodyOnly && bodyArtworkUrlRef.current) ? [] : [
        getJarDesignOriginalPreview(draftId)
          .then((preview) => ["original", preview.previewUrl,preview.bodyArtworkUrl])
          .catch(() => ["original", null]),
      ]),
      ...missingCandidateIds.map(async (generationId) => {
        try {
          const preview = await getJarDesignGenerationPreview(draftId, generationId);
          return [generationId, preview.previewUrl];
        } catch {
          return [generationId, null];
        }
      }),
    ];

    if (previewRequests.length === 0) return undefined;

    Promise.all(previewRequests).then((entries) => {
      if (!cancelled) {
        const originalEntry = entries.find(([key]) => key === "original");
        if (originalEntry?.[1] || originalEntry?.[2]) {
          originalPreviewUrlRef.current = originalEntry[1] || "";
          setOriginalPreviewUrl(originalPreviewUrlRef.current);
          bodyArtworkUrlRef.current=originalEntry[2]||"";
          if(originalEntry[2]) setDraft(current=>current?.customBody?{...current,customBody:{...current.customBody,artworkUrl:originalEntry[2]}}:current);
        }

        const candidateEntries = entries.filter(([key, url]) => key !== "original" && Boolean(url));
        if (candidateEntries.length > 0) {
          const nextUrls = Object.fromEntries(candidateEntries);
          previewUrlsRef.current = { ...previewUrlsRef.current, ...nextUrls };
          setPreviewUrls((current) => ({ ...current, ...nextUrls }));
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [draft?.draftId, draftStatus, bodyOnly, bodyArtworkAvailable, previewCandidateIds, previewRefreshVersion, draftId]);

  /** 만료되거나 일시 실패한 원본 URL 하나만 다시 발급한다. */
  const refreshOriginalPreview = useCallback(async () => {
    try {
      const preview = await getJarDesignOriginalPreview(draftId);
      bodyArtworkUrlRef.current=preview.bodyArtworkUrl||"";
      setDraft(current=>Number(current?.draftId)===Number(draftId)&&current?.customBody
        ? {...current,customBody:{...current.customBody,artworkUrl:preview.bodyArtworkUrl||undefined}}:current);
      originalPreviewUrlRef.current = preview.previewUrl;
      setOriginalPreviewUrl(preview.previewUrl);
    } catch {
      originalPreviewUrlRef.current = "";
      setOriginalPreviewUrl("");
    }
  }, [draftId]);

  /** 새로 성공했거나 만료된 후보 하나만 다시 발급해 기존 후보 이미지의 재다운로드를 막는다. */
  const refreshCandidatePreview = useCallback(async (generationId) => {
    try {
      const preview = await getJarDesignGenerationPreview(draftId, generationId);
      bodyArtworkUrlRef.current = preview.bodyArtworkUrl || "";
      setDraft(current => Number(current?.draftId) === Number(draftId) && current?.customBody
        ? {...current, customBody: {...current.customBody, artworkUrl: preview.bodyArtworkUrl || undefined}} : current);
      previewUrlsRef.current = { ...previewUrlsRef.current, [generationId]: preview.previewUrl };
      setPreviewUrls((current) => ({ ...current, [generationId]: preview.previewUrl }));
    } catch {
      const nextUrls = { ...previewUrlsRef.current };
      delete nextUrls[generationId];
      previewUrlsRef.current = nextUrls;
      setPreviewUrls(nextUrls);
    }
  }, [draftId]);

  /** 같은 만료 URL에서 연속 error 이벤트가 발생해 Presign API가 반복 호출되는 것을 막는다. */
  function handlePreviewError(failedUrl, refreshPreview) {
    if (!failedUrl || retriedPreviewUrlsRef.current.has(failedUrl)) return;
    retriedPreviewUrlsRef.current.add(failedUrl);
    void refreshPreview();
  }

  /** 사용자가 누른 새로고침은 Draft와 현재 실패한 미리보기만 다시 요청한다. */
  async function handleManualRefresh() {
    if (!confirmDiscardEdits()) return;
    setError("");
    retriedPreviewUrlsRef.current.clear();
    setPreviewRefreshVersion((current) => current + 1);
    await loadDraft();
  }

  /** 같은 Draft의 PROCESSING 중복 규칙은 서버가 보장하며, 화면도 요청 중 버튼을 잠근다. */
  async function handleGenerate(style) {
    // 후보 추가는 현재 선택·배치·입구·배경을 바꾸지 않는다. 기존 편집을 버리거나 확인창을 띄울 이유가 없다.
    if (actionInFlight.current || finalizing || hasProcessingGeneration || generatingStyle || slotSaving || cutoutSaving || compositionSaving) return;
    actionInFlight.current = true;
    setGeneratingStyle(style);
    setError("");
    try {
      await createJarDesignGeneration(draftId, style);
      await loadDraft({ showLoading: false });
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      setGeneratingStyle("");
      actionInFlight.current = false;
    }
  }

  /** 성공·미정리 후보만 선택 API로 전달하며, 성공 뒤 서버 상태를 다시 읽는다. */
  async function handleSelect(generationId) {
    if (actionInFlight.current || finalizing || selectingGenerationId !== null || slotSaving || cutoutSaving || !confirmDiscardEdits()) return;
    actionInFlight.current = true;
    setSelectingGenerationId(generationId);
    setError("");
    try {
      await selectJarDesign(draftId, "AI", generationId);
      setConfirmedSelectionKey(`AI:${generationId}`);
      try { writeDesignResume(userId, draftId, "selection", `AI:${generationId}`); } catch { /* 서버 선택·현재 편집은 유지한다. */ }
      scrollToEditorRef.current = true;
      await loadDraft();
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      setSelectingGenerationId(null);
      actionInFlight.current = false;
    }
  }

  /** 정규화 원본도 AI 후보와 같은 Draft 선택 계약으로 저장한다. */
  async function handleSelectOriginal() {
    if (actionInFlight.current || finalizing || selectingGenerationId !== null || slotSaving || cutoutSaving || !confirmDiscardEdits()) return;
    actionInFlight.current = true;
    setSelectingGenerationId("original");
    setError("");
    try {
      // 사진 배치를 위해 자동 선택한 원본을 다시 PATCH하면 저장한 배치/입구를 불필요하게 초기화할 수 있다.
      if (draft?.selectedDesignType !== "ORIGINAL") await selectJarDesign(draftId, "ORIGINAL");
      setConfirmedSelectionKey("ORIGINAL");
      try { writeDesignResume(userId, draftId, "selection", "ORIGINAL"); } catch { /* 서버 선택·현재 편집은 유지한다. */ }
      scrollToEditorRef.current = true;
      await loadDraft();
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      setSelectingGenerationId(null);
      actionInFlight.current = false;
    }
  }

  /** 직접 디자인 대신 기존 기본 테마 선택 페이지로 돌아간다. Draft는 TTL 정리 정책을 유지한다. */
  async function handleSelectDefault() {
    if (actionInFlight.current || finalizing || selectingGenerationId !== null || slotSaving || cutoutSaving || !confirmDiscardEdits()) return;
    actionInFlight.current = true;
    setSelectingGenerationId("default");
    setError("");
    try {
      // 기본 테마의 8종 선택·미리보기·기존 생성 폼을 그대로 재사용한다. 임시 Draft는 기존 TTL로 정리된다.
      navigate("/jars/new?mode=default");
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      setSelectingGenerationId(null);
      actionInFlight.current = false;
    }
  }

  const customSelected = ["ORIGINAL", "AI"].includes(draft?.selectedDesignType);
  const detailsReady = canEditDesignDetails(draft, confirmedSelectionKey);
  const selectedPreview = draft?.selectedDesignType === "ORIGINAL" ? originalPreviewUrl : previewUrls[draft?.selectedGenerationId];
  const needsComposition = Boolean(draft?.status === "ACTIVE" && customSelected && (editingComposition || (body && !draft.photoFrame)));
  useEffect(() => {
    onBodyOnlyChange?.(bodyOnly);
  }, [bodyOnly, onBodyOnlyChange]);
  // 이전 단계로 돌아오거나 저장된 Draft를 이어갈 때도 실제 편집 단계와 상단 표시를 맞춘다.
  useEffect(() => {
    const step = readDesignResume(userId, draftId, "step");
    onStepChange?.(detailsReady && !needsComposition ? step === 5 ? 5 : 4 : 3);
  }, [detailsReady, needsComposition, onStepChange, userId, draftId]);
  useLayoutEffect(() => {
    if (loading || resumePositioned.current) return;
    resumePositioned.current = true;
    const step = readDesignResume(userId, draftId, "step");
    if (detailsReady && step === 5) document.querySelector('[data-design-step="5"]')?.scrollIntoView({ block:"start" });
  }, [loading, detailsReady, userId, draftId]);
  // 사진 배치 단계가 열리거나 적용되어 AI 단계로 돌아오면 아래 슬롯 편집기가 아닌 첫 제목부터 읽는다.
  useLayoutEffect(() => {
    if (loading) return;
    if (!needsComposition && scrollToEditorRef.current) return;
    scrollToEditorRef.current = false;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [needsComposition, loading]);
  function handleUsePreview(id) {
    if (id == null) return void handleSelectOriginal();
    // 다시 열어 본 후보를 그대로 사용할 때 저장된 입구와 배치를 초기화하지 않는다.
    if (draft.selectedDesignType === "AI" && draft.selectedGenerationId === id) {
      if (detailsReady) editorRef.current?.scrollIntoView({ block: "start" });
      else {
        setConfirmedSelectionKey(designSelectionKey(draft));
        scrollToEditorRef.current = true;
      }
    } else void handleSelect(id);
  }

  function compositionSaved(value) {
    setDraft((current) => samePhotoFrame(current.photoFrame ?? null, value.photoFrame) && current.bodyStyle === value.bodyStyle
      ? current : ({ ...current, ...value, aiInputPhotoFrame: value.bodyStyle == null ? null : current.selectedDesignType === "ORIGINAL" ? value.photoFrame : current.aiInputPhotoFrame,
        slotCenterX:null, slotCenterY:null, slotSizeRatio:null, slotStyle:"CAPSULE", cutoutRegions:[], cutoutPoints:[] }));
    setEditingComposition(false);
    setCompositionDirty(false);
    // 원본의 첫 배치는 AI 선택으로, 이미 확정한 후보의 배치는 다음 입구 단계로 이어진다.
    scrollToEditorRef.current = detailsReady;
  }
  useImperativeHandle(navigationRef, () => async (step) => {
    if (!draft || draft.status !== "ACTIVE" || loading || finalizing || actionInFlight.current ||
        slotSaving || cutoutSaving || compositionSaving || generatingStyle || selectingGenerationId !== null) return;
    if (step >= 3) {
      onStepChange?.(step);
      try { writeDesignResume(userId, draftId, "step", step); } catch { /* 현재 화면은 계속 사용할 수 있다. */ }
      if (step === 3) window.scrollTo({ top: 0, behavior: "instant" });
      else editorRef.current?.parentElement?.querySelector(`[data-design-step="${step}"]`)?.scrollIntoView({ block: "start" });
      return;
    }
    if (!confirmDiscardEdits()) return;

    // 이전 단계는 별도 편집을 준비한다. 기존 서버 초안의 후보·설정은 보존한다.
    actionInFlight.current = true;
    onReturningChange?.(true);
    setError("");
    const startedUrl = window.location.href;
    try {
      if (step === 1 && !body) {
        navigate("/jars/new");
        return;
      }
      const work = crypto.randomUUID();
      let customBody = draft.customBody;
      const needsArtwork = customBody && (bodyArtworkAvailable || customBody.artworkUrl) &&
        !customBody.artworkUrl?.startsWith("data:");
      // 서명된 미리보기 주소의 만료나 스토리지 CORS 설정에 편집 복귀가 의존하지 않게 한다.
      const [image, artwork] = await Promise.all([
        bodyOnly ? null : getJarDesignEditableImage(draftId),
        needsArtwork ? getJarDesignEditableImage(draftId, "BODY") : null,
      ]);
      const sourceImage = image ? new File([image], "memory-jar.png", { type: "image/png" }) : null;
      if (artwork) {
        const artworkUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error("저장된 틀 그림을 읽지 못했어요."));
          reader.readAsDataURL(artwork);
        });
        customBody = { ...customBody, artworkUrl };
      }
      const catalogOpen = Boolean(body && body.id !== "CUSTOM");
      const catalogMode = catalogOpen ? (bodyOnly ? "body-only" : "photo") : null;
      if (window.location.href !== startedUrl) return;
      await writeEarlyDesignDraft(userId, work, {
        bodyStyle: body?.id, customBody, imageOnly: !body, catalogOpen, catalogMode,
        step, sourceImage, inputMode: sourceImage ? "UPLOAD" : "DRAW", sourceMode: sourceImage ? "UPLOAD" : null,
      }, 0);
      if (window.location.href !== startedUrl) return;
      navigate(`?work=${work}`, {
        state: { previousDesignDraftId: draftId, returnDraftBodyOnly: bodyOnly },
      });
    } catch (failure) {
      if (window.location.href === startedUrl) setError(failure.response || failure.code
        ? "저장한 그림을 불러오지 못했어요. 잠시 뒤 이전 단계를 다시 눌러 주세요."
        : failure.message || "이전 단계를 열지 못했어요.");
    } finally {
      actionInFlight.current = false;
      if (window.location.href === startedUrl) onReturningChange?.(false);
    }
  });
  if (!loading && needsComposition) return <div className="mt-8" ref={editorRef}>
    {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
    <PhotoFrameEditor key={`${draft.draftId}:${draft.selectedDesignType}:${draft.selectedGenerationId}:${draft.bodyStyle}:${JSON.stringify(draft.photoFrame)}`}
      draft={draft} previewUrl={selectedPreview} disabled={finalizing || Boolean(generatingStyle) || selectingGenerationId !== null}
      onSaved={compositionSaved} onBusyChange={setCompositionSaving} onDirtyChange={setCompositionDirty}
      onRefresh={() => void handleManualRefresh()}
      onCancel={editingComposition ? () => { setEditingComposition(false); setCompositionDirty(false); } : null}
      onRetry={() => draft.selectedDesignType === "ORIGINAL" ? refreshOriginalPreview() : refreshCandidatePreview(draft.selectedGenerationId)}/>
  </div>;

  return (
    <section inert={finalizing || undefined} onFocusCapture={(event) => {
      const step = Number(event.target.closest("[data-design-step]")?.dataset.designStep || 3);
      onStepChange?.(step);
      try { writeDesignResume(userId, draftId, "step", step); } catch { /* 현재 단계 편집은 계속한다. */ }
    }} className="mt-3 rounded-[24px] border border-[#e4ddcc] bg-[#fffdf7] p-3 text-[#284735] shadow-[0_12px_32px_#4b392610] sm:p-5">
      {bodyOnly && draftStatus === "ACTIVE" && (
        <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
          <p>고른 저금통의 색과 무늬를 살렸어요. 투입구를 정한 뒤 이름과 열리는 날짜를 골라요.</p>
          {bodyArtworkMissing && (
            <button type="button" onClick={() => void refreshOriginalPreview()} className="mt-2 min-h-11 font-bold underline">
              저장한 테두리 그림 다시 불러오기
            </button>
          )}
        </div>
      )}
      {!bodyOnly && <>
      {inquiryGeneration && <SupportInquiryModal key={`${draftId}:${inquiryGeneration.generationId}`} draftId={draftId}
        generation={inquiryGeneration} existing={inquiries[inquiryGeneration.generationId]} originalUrl={originalPreviewUrl}
        onClose={() => setInquiryGeneration(null)}
        onSubmitted={(ticket) => setInquiries((current) => ({ ...current, [ticket.generationId]: ticket }))} />}
      {!draft && (loading ? <p role="status">그림을 불러오고 있어요.</p> : <p role="alert">{error} <button type="button" className="underline" onClick={handleManualRefresh}>다시 불러오기</button></p>)}
      {draftStatus === "ACTIVE" && <AiStudio
        draft={draft} body={body} originalUrl={originalPreviewUrl} urls={previewUrls}
        busy={loading || slotSaving || cutoutSaving || selectingGenerationId !== null || Boolean(generatingStyle)}
        processing={generatingStyle || processingGeneration?.style} connected={connected}
        selecting={selectingGenerationId !== null} error={error}
        onGenerate={handleGenerate} onCompare={setComparisonId} onRefresh={handleManualRefresh}
        onPreviewError={(url, id) => handlePreviewError(url, id == null ? refreshOriginalPreview : () => refreshCandidatePreview(id))}
        onUse={handleUsePreview}
      />}
      {draftStatus !== "ACTIVE" && draft && <p role="status">{error || (draftStatus === "FINALIZED" ? "완성한 디자인이에요." : "이 초안은 더 이상 편집할 수 없어요.")}</p>}
      {draft?.generations?.filter(g => g.status === "FAILED").map(generation => {
        const failure = getGenerationFailureGuidance(generation.errorCode);
        return <details key={generation.generationId} className="mt-3 rounded-xl bg-[#fff1e8] p-3 text-sm text-[#794532]">
          <summary className="cursor-pointer font-bold">{styleLabel(generation.style)} 생성 실패 — {failure.title}</summary>
          <p className="mt-2">{failure.message}</p>
          <p className="text-xs">후보 #{generation.generationId} 확인 코드 {failure.diagnosticCode}</p>
          <button type="button" onClick={() => setInquiryGeneration(generation)} className="min-h-11 font-bold underline">{inquiryButtonLabel(inquiries[generation.generationId])}</button>
          {failure.canRetry && <button type="button" onClick={() => void handleGenerate(generation.style)}
            disabled={loading || hasProcessingGeneration || selectingGenerationId !== null || slotSaving || cutoutSaving || Boolean(generatingStyle) || draftStatus !== "ACTIVE"}
            className="ml-3 min-h-11 font-bold underline disabled:opacity-50">이 스타일로 다시 시도</button>}
        </details>;
      })}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4"><p className="text-xs leading-5 text-slate-500">직접 그린 디자인 대신, 기본 테마 저금통을 써도 좋아요.</p><button type="button" onClick={() => void handleSelectDefault()} disabled={loading || draftStatus !== "ACTIVE" || hasProcessingGeneration || selectingGenerationId !== null || slotSaving || cutoutSaving || Boolean(generatingStyle) || draft?.selectedDesignType === "DEFAULT"} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 disabled:opacity-50">{draft?.selectedDesignType === "DEFAULT" ? "기본 저금통 선택됨 ✓" : "기본 저금통으로 계속하기 →"}</button></div>
      {comparisonId !== null && (() => { const candidate = draft?.generations?.find((g) => g.generationId === comparisonId); return candidate && <CandidateComparison slot={draft ? storedSlot(draft) : null} bodyStyle={draft?.bodyStyle} customBody={draft?.customBody} photoFit={draft?.photoFrame?.fit} originalContentFrame={draft?.originalContentFrame} originalPhotoFrame={draft?.aiInputPhotoFrame} originalUrl={originalPreviewUrl} candidateUrl={previewUrls[comparisonId]} title={styleLabel(candidate.style)} style={candidate.style} disabled={selectingGenerationId !== null || slotSaving || cutoutSaving || hasProcessingGeneration}
        onClose={() => setComparisonId(null)} onSelect={() => { setComparisonId(null); handleUsePreview(comparisonId); }} />; })()}
      </>}
      <div ref={editorRef} className="scroll-mt-24" />
      {!loading && draft?.status === "ACTIVE" && customSelected && !detailsReady && <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
        원본 또는 마음에 드는 AI 후보를 선택하면 다음으로 입구와 배경을 설정해요.
        {draft.selectedDesignType === "AI" && <button type="button" disabled={Boolean(generatingStyle) || hasProcessingGeneration || selectingGenerationId !== null}
          onClick={() => { setConfirmedSelectionKey(designSelectionKey(draft)); scrollToEditorRef.current = true; }}
          className="mt-3 block min-h-11 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white disabled:opacity-50">선택한 후보로 입구 설정하기 →</button>}
      </div>}
      {!loading && draft?.status === "ACTIVE" && customSelected && <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
        <p className="text-sm text-emerald-900">{body ? `${body.name}에 사진을 배치했어요. 투입구를 정하기 전에 사진 배치를 다시 조절할 수 있어요.` : "이미지만 사용하고 있어요. 아래에서 배경을 지우거나 외곽선을 잘라낼 수 있어요."}</p>
        <button type="button" disabled={slotSaving || cutoutSaving || compositionSaving || Boolean(generatingStyle) || selectingGenerationId !== null || hasProcessingGeneration}
          onClick={() => { if (confirmDiscardEdits()) setEditingComposition(true); }} className="min-h-11 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-900 disabled:opacity-50">{body ? "사진 배치와 저금통 모양 조절" : "저금통 모양을 사용하기"}</button>
      </div>}
      {!loading && detailsReady && (
        <div data-design-step="4">
        <SlotEditor
          key={`${draft.draftId}:${draft.selectedDesignType}:${draft.selectedGenerationId}:${draft.slotCenterX}:${draft.slotCenterY}:${draft.slotSizeRatio}:${draft.slotStyle}`}
          draft={draft}
          previewUrl={draft.selectedDesignType === "ORIGINAL" ? originalPreviewUrl : previewUrls[draft.selectedGenerationId]}
          cutoutRegions={draft.cutoutRegions?.length ? draft.cutoutRegions : draft.cutoutPoints}
          disabled={bodyArtworkMissing || Boolean(generatingStyle) || selectingGenerationId !== null || cutoutSaving || cutoutDirty}
          onBusyChange={setSlotSaving}
          onDirtyChange={setSlotDirty}
          onSaved={(slot) => setDraft((current) => ({ ...current,
            slotCenterX: slot.centerX, slotCenterY: slot.centerY, slotSizeRatio: slot.sizeRatio, slotStyle: slot.slotStyle || "CAPSULE" }))}
        />
        </div>
      )}
      {!loading && !body && detailsReady && (
        <div data-design-step="4">
        <CutoutEditor
          key={`${draft.draftId}:${draft.selectedDesignType}:${draft.selectedGenerationId}:${JSON.stringify(draft.cutoutRegions || draft.cutoutPoints || [])}`}
          draft={draft}
          previewUrl={draft.selectedDesignType === "ORIGINAL" ? originalPreviewUrl : previewUrls[draft.selectedGenerationId]}
          disabled={Boolean(generatingStyle) || selectingGenerationId !== null || slotSaving}
          onBusyChange={setCutoutSaving}
          onDirtyChange={setCutoutDirty}
          onSaved={(regions) => setDraft((current) => ({ ...current,
            cutoutRegions: regions, cutoutPoints: regions[0] || [] }))}
        />
        </div>
      )}
      {!loading && draft && (draft.status === "FINALIZED" || detailsReady || (draft.status === "ACTIVE" && draft.selectedDesignType === "DEFAULT")) && (
        <div data-design-step="5">
        <JarDesignFinalizePanel
          key={`${userId}:${draft.draftId}`}
          userId={userId}
          draft={draft}
          previewUrl={draft.selectedDesignType === "ORIGINAL" ? originalPreviewUrl : previewUrls[draft.selectedGenerationId]}
          slotDirty={slotDirty}
          slotSaving={slotSaving}
          cutoutDirty={cutoutDirty}
          cutoutSaving={cutoutSaving}
          disabled={Boolean(generatingStyle) || selectingGenerationId !== null}
          onRefresh={() => void loadDraft()}
          onBusyChange={setFinalizing}
        />
        </div>
      )}
    </section>
  );
}

function styleLabel(style) {
  return AI_STYLES.find(([value]) => value === style)?.[1] || style;
}
