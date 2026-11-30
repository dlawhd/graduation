import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { designImageRendering } from "../imageRendering.mjs";
import { getGenerationFailureGuidance } from "../generationFailure.mjs";
import { useStompClient } from "../../../realtime/StompClientProvider";
import { subscribeJarDesignGenerationSocket } from "../../../api/jarDesignGenerationSocketApi";
import { writeEarlyDesignDraft } from "../earlyDesignDraftStore.mjs";
import { readDesignResume, writeDesignResume } from "../designResume.mjs";
import SlotEditor from "./SlotEditor";
import CutoutEditor from "./CutoutEditor";
import JarDesignFinalizePanel from "./JarDesignFinalizePanel";
import CandidateComparison from "./CandidateComparison";
import JarDesignImage from "./JarDesignImage";
import { storedSlot } from "../slotGeometry.mjs";
import PhotoFrameEditor from "./PhotoFrameEditor";
import AiStylePicker from "./AiStylePicker";
import { AI_STYLE_PREVIEWS } from "../aiStylePreviews.mjs";
import { coverPhotoFrame, WHOLE_PHOTO, samePhotoFrame } from "../photoFraming.mjs";
import { getJarBody } from "../jarBodies.mjs";
import { designSelectionKey, canEditDesignDetails } from "../designWorkflow.mjs";
import { getDraftInquiries } from "../../../api/supportApi";
import { inquiryButtonLabel } from "../../support/supportView.mjs";
import SupportInquiryModal from "../../support/SupportInquiryModal";
import {
  createJarDesignGeneration,
  getJarDesignDraft,
  getJarDesignDraftError,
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
  const [chosenStyle, setChosenStyle] = useState("CUTE_2D");
  const [styleFilter, setStyleFilter] = useState("ALL");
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
      const needsArtworkUrl = draft.customBody && bodyArtworkAvailable && !draft.customBody.artworkUrl;
      const restoredPreview = ((!bodyOnly && !originalPreviewUrl) || needsArtworkUrl)
        ? await getJarDesignOriginalPreview(draftId) : null;
      let sourceImage = null;
      if (!bodyOnly) {
        const previewUrl = originalPreviewUrl || restoredPreview?.previewUrl;
        if (!previewUrl) throw new Error("저장된 그림을 불러오지 못했어요.");
        const response = await fetch(previewUrl);
        if (!response.ok) throw new Error("저장된 그림을 불러오지 못했어요.");
        const image = await response.blob();
        const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[image.type];
        if (!extension) throw new Error("저장된 그림 형식을 확인해 주세요.");
        sourceImage = new File([image], `memory-jar.${extension}`, { type: image.type });
      }
      let customBody = draft.customBody;
      const storedArtwork = customBody?.artworkUrl || restoredPreview?.bodyArtworkUrl;
      if (needsArtworkUrl && !storedArtwork) throw new Error("저장된 틀 그림을 불러오지 못했어요.");
      if (storedArtwork && !storedArtwork.startsWith("data:")) {
        const response = await fetch(storedArtwork);
        if (!response.ok) throw new Error("저장된 틀 그림을 불러오지 못했어요.");
        const artwork = await response.blob();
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
      if (window.location.href === startedUrl) setError(failure.message || "이전 단계를 열지 못했어요.");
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
    }} className="mt-8 rounded-[28px] border border-violet-100 bg-white p-4 shadow-[0_12px_32px_rgba(76,29,149,0.08)] sm:p-8">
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="inline-flex rounded-full bg-violet-100 px-3 py-1.5 text-xs font-black text-violet-700">{body ? "03" : "01"} AI 꾸미기</div>
          <h2 className="mt-3 text-2xl font-black text-slate-800">원본을 어떤 분위기로 바꿔볼까요?</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">마음에 드는 스타일을 고르고 한 장씩 만들어보세요. 원본과 비교하고 가장 마음에 드는 그림으로 계속할 수 있어요.</p>
        </div>
        <button type="button" onClick={() => void handleManualRefresh()} disabled={loading || Boolean(generatingStyle) || slotSaving || cutoutSaving || selectingGenerationId !== null}
          className="shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-black text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
          새로고침
        </button>
      </div>

      {body && <p className="mt-5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900"><strong>{body.name}</strong> 안에 담을 그림을 골라요. AI는 원본에서 저장한 사진 선택 영역을 꾸미고 저금통 모양은 유지해요. AI 후보의 사진 배치는 선택하고 조절할 수 있어요.</p>}
      <AiStylePicker value={chosenStyle} onChange={setChosenStyle}
        processingStyle={generatingStyle || processingGeneration?.style || ""}
        disabled={Boolean(generatingStyle) || hasProcessingGeneration || loading || slotSaving || cutoutSaving || selectingGenerationId !== null} />
      <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-violet-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600"><strong className="text-violet-800">{styleLabel(chosenStyle)}</strong>로 나만의 그림을 꾸며요.<br /><span className="text-xs text-slate-500">한 번에 한 장씩 생성해요. 완료되면 아래에 나타나요.</span></p>
        <button type="button" disabled={Boolean(generatingStyle) || hasProcessingGeneration || loading || slotSaving || cutoutSaving || selectingGenerationId !== null || draft?.status !== "ACTIVE"}
          onClick={() => void handleGenerate(chosenStyle)} className="min-h-12 shrink-0 rounded-xl bg-violet-600 px-5 py-3 text-sm font-black text-white shadow-sm disabled:opacity-50">{generatingStyle || hasProcessingGeneration ? "그림을 만드는 중…" : "선택한 스타일로 한 장 만들기 ✦"}</button>
      </div>

      {hasProcessingGeneration && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-700">
          {connected
            ? "디자인을 만들고 있어요~ 완료되면 이 화면이 자동으로 갱신됩니다."
            : "AI 디자인은 계속 생성 중이에요. 실시간 연결을 복구하는 동안 상태를 자동으로 확인합니다."}
        </p>
      )}

      {error && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{error}</p>}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><h3 className="font-black text-slate-800">내 디자인 보관함 <span className="text-violet-500">{(draft?.generations || []).filter((g) => g.status === "SUCCEEDED").length + 1}</span></h3>
        <label className="text-xs font-bold text-slate-500">후보 필터 <select value={styleFilter} onChange={(e) => setStyleFilter(e.target.value)} className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-2"><option value="ALL">모든 스타일</option>{AI_STYLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      </div>

      {loading ? (
        <p className="mt-6 text-sm font-semibold text-slate-500">후보 보관함을 불러오는 중이에요...</p>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <article className={`overflow-hidden rounded-[22px] border bg-white ${draft?.selectedDesignType === "ORIGINAL" ? "border-violet-500 ring-2 ring-violet-100" : "border-slate-200"}`}>
            <div className="aspect-square bg-slate-100">
              {originalPreviewUrl ? (
                <JarDesignImage bodyStyle={draft?.bodyStyle} customBody={draft?.customBody} photoFrame={body ? (draft.aiInputPhotoFrame || (draft.selectedDesignType === "ORIGINAL" ? draft.photoFrame : null) || coverPhotoFrame(body.window, draft.originalContentFrame || WHOLE_PHOTO)) : null} imageUrl={originalPreviewUrl} alt="정규화한 원본 디자인" slot={draft ? storedSlot(draft) : null}
                  onImageError={() => handlePreviewError(originalPreviewUrl, refreshOriginalPreview)} />
              ) : (
                <div className="flex h-full items-center justify-center px-6 text-center text-sm font-semibold leading-6 text-slate-500">
                  원본 미리보기를 준비하는 중이에요.
                </div>
              )}
            </div>
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-black text-slate-800">내 원본 그대로</p>
                <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-black text-sky-700">ORIGINAL</span>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">서버에서 480×480 PNG로 정규화한 원본이에요.</p>
              <button type="button" onClick={() => void handleSelectOriginal()}
                disabled={selectingGenerationId !== null || slotSaving || cutoutSaving || Boolean(generatingStyle) || hasProcessingGeneration || (draft?.selectedDesignType === "ORIGINAL" && detailsReady)}
                className="mt-4 w-full rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-black text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45">
                {draft?.selectedDesignType === "ORIGINAL" && detailsReady ? "선택됨" : selectingGenerationId === "original" ? "선택 저장 중..." : "원본 그대로 선택"}
              </button>
            </div>
          </article>
          {!(draft?.generations || []).some((generation) => styleFilter === "ALL" || generation.style === styleFilter) && <div className="flex min-h-48 flex-col items-center justify-center rounded-[22px] border border-dashed border-violet-200 bg-violet-50/40 p-6 text-center sm:col-span-1 xl:col-span-2"><span className="text-3xl text-violet-300" aria-hidden="true">✦</span><p className="mt-3 font-bold text-slate-700">{styleFilter === "ALL" ? "어떤 모습이 될지 궁금한가요?" : "이 스타일의 후보가 아직 없어요"}</p><p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">위에서 스타일을 골라 첫 후보를 만들어보세요. AI 없이 원본을 그대로 선택해도 좋아요.</p></div>}
          {(draft?.generations || []).filter((generation) => styleFilter === "ALL" || generation.style === styleFilter).map((generation) => {
            const isSucceeded = generation.status === "SUCCEEDED";
            const isFailed = generation.status === "FAILED";
            const failure = isFailed ? getGenerationFailureGuidance(generation.errorCode) : null;
            const isSelected = draft.selectedDesignType === "AI" && draft.selectedGenerationId === generation.generationId;
            const previewUrl = previewUrls[generation.generationId];
            return (
              <article key={generation.generationId}
                className={`overflow-hidden rounded-[22px] border bg-white ${isSelected ? "border-violet-500 ring-2 ring-violet-100" : "border-slate-200"}`}>
                <div className="aspect-square bg-slate-100">
                  {isSucceeded && previewUrl ? (
                    <JarDesignImage bodyStyle={draft?.bodyStyle} customBody={draft?.customBody} photoFrame={body ? (isSelected && draft.photoFrame ? draft.photoFrame : coverPhotoFrame(body.window)) : null} imageUrl={previewUrl} alt={`${styleLabel(generation.style)} AI 후보`} slot={draft ? storedSlot(draft) : null}
                      imageRendering={designImageRendering(generation.style)}
                      onImageError={() => handlePreviewError(
                        previewUrl,
                        () => refreshCandidatePreview(generation.generationId),
                      )} />
                  ) : (
                    <div className="flex h-full items-center justify-center px-6 text-center text-sm font-semibold leading-6 text-slate-500">
                      {isSucceeded ? "미리보기를 준비하는 중이에요." : generation.status === "PROCESSING" ? "AI가 디자인을 만드는 중이에요." : failure?.title || "후보 상태를 확인하고 있어요."}
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-black text-slate-800">{styleLabel(generation.style)}</p>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${isSucceeded ? "bg-emerald-50 text-emerald-700" : generation.status === "FAILED" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-700"}`}>
                      {isSucceeded ? "완성" : generation.status === "PROCESSING" ? "만드는 중" : failure?.badge || "상태 확인"}
                    </span>
                  </div>
                  {failure && <div className="mt-3 rounded-xl bg-rose-50 p-3" role="status">
                    <p className="text-xs font-semibold leading-5 text-rose-700">{failure.message}</p>
                    <p className="mt-2 break-words text-[11px] leading-4 text-slate-500">후보 #{generation.generationId}의 확인 코드<br />{failure.diagnosticCode}</p>
                  </div>}
                  {isFailed && <button type="button" onClick={() => setInquiryGeneration(generation)} className="mt-3 min-h-11 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800">{inquiryButtonLabel(inquiries[generation.generationId])}</button>}
                  {isSucceeded && previewUrl && originalPreviewUrl && <button type="button" onClick={() => setComparisonId(generation.generationId)} className="mt-3 w-full rounded-xl border border-violet-200 px-3 py-2.5 text-sm font-bold text-violet-700">확대해서 원본과 비교</button>}
                  {failure?.canRetry ? <button type="button" onClick={() => void handleGenerate(generation.style)}
                    disabled={loading || hasProcessingGeneration || selectingGenerationId !== null || slotSaving || cutoutSaving || Boolean(generatingStyle) || draft?.status !== "ACTIVE"}
                    className="mt-4 min-h-11 w-full rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-black text-violet-700 disabled:cursor-not-allowed disabled:opacity-45">
                    이 스타일로 다시 시도
                  </button> : <button type="button" onClick={() => void handleSelect(generation.generationId)}
                    disabled={!isSucceeded || selectingGenerationId !== null || slotSaving || cutoutSaving || Boolean(generatingStyle) || isSelected}
                    className="mt-4 w-full rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-black text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45">
                    {isSelected ? "선택됨" : selectingGenerationId === generation.generationId ? "선택 저장 중..." : isFailed ? "선택할 수 없는 후보" : "이 후보 선택"}
                  </button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4"><p className="text-xs leading-5 text-slate-500">직접 그린 디자인 대신, 기본 테마 저금통을 써도 좋아요.</p><button type="button" onClick={() => void handleSelectDefault()} disabled={loading || selectingGenerationId !== null || slotSaving || cutoutSaving || Boolean(generatingStyle) || draft?.selectedDesignType === "DEFAULT"} className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 disabled:opacity-50">{draft?.selectedDesignType === "DEFAULT" ? "기본 저금통 선택됨 ✓" : "기본 저금통으로 계속하기 →"}</button></div>
      {comparisonId !== null && (() => { const candidate = draft?.generations?.find((g) => g.generationId === comparisonId); return candidate && <CandidateComparison slot={draft ? storedSlot(draft) : null} bodyStyle={draft?.bodyStyle} customBody={draft?.customBody} photoFit={draft?.photoFrame?.fit} originalContentFrame={draft?.originalContentFrame} originalPhotoFrame={draft?.aiInputPhotoFrame} originalUrl={originalPreviewUrl} candidateUrl={previewUrls[comparisonId]} title={styleLabel(candidate.style)} style={candidate.style} disabled={selectingGenerationId !== null || slotSaving || cutoutSaving || hasProcessingGeneration}
        onClose={() => setComparisonId(null)} onSelect={() => { setComparisonId(null); void handleSelect(comparisonId); }} />; })()}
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
