// 디자인 초안의 복원부터 외형 선택과 최종 생성까지 단계를 연결한다.
import { getDesignStepKey, getDesignIntro, getPageClass, getMainClass } from "../features/jarDesign/designPageView.mjs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useRequestGate } from "../api/useRequestGate";
import MemoryJarPageBackground from "../components/layout/MemoryJarPageBackground";
import JarDesignCanvas from "../features/jarDesign/components/JarDesignCanvas";
import AiCandidateGallery from "../features/jarDesign/components/AiCandidateGallery";
import DesignProgress from "../features/jarDesign/components/DesignProgress";
import JarBodyPicker from "../features/jarDesign/components/JarBodyPicker";
import JarDesignImage from "../features/jarDesign/components/JarDesignImage";
import { getJarBody, SELECTABLE_JAR_BODIES } from "../features/jarDesign/jarBodies.mjs";
import JarBodyWorkshop from "../features/jarDesign/components/JarBodyWorkshop";
import { readDesignResume, writeDesignResume } from "../features/jarDesign/designResume.mjs";
import DrawingScope, { useWholeDrawing } from "../features/jarDesign/components/DrawingScope";
import { earlyDesignId } from "../features/jarDesign/earlyDesignDraftStore.mjs";
import { useEarlyDesignDraft } from "../features/jarDesign/useEarlyDesignDraft";
import { prepareSourceImage, SOURCE_IMAGE_ACCEPT } from "../features/jarDesign/sourceImageFile.mjs";
import {
  createBodyOnlyDesignDraft,
  createJarDesignDraft,
  getJarDesignDraftError,
  selectJarDesign,
} from "../api/jarDesignDraftApi";

// 라우터의 원본은 그대로 두고 복사본만 정렬해 작업 ID와 제작 단계 등 모든 값을 비교한다.
function hasSameDesignParams(current, next) {
  const currentParams = new URLSearchParams(current);
  const nextParams = new URLSearchParams(next);
  currentParams.sort();
  nextParams.sort();
  return currentParams.toString() === nextParams.toString();
}

/** Canvas 또는 외부 원본으로 Draft를 만들고 AI 그림 보관함으로 이어지는 별도 사전 디자인 화면이다. */
export default function JarDesignNewPage({ userId }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const nextId = useRef(null);
  const serverId = parseDraftId(params.get("draft"));
  const localId = earlyDesignId(params.get("work"));
  useEffect(() => {
    if (serverId || params.has("work")) return;
    // 새 제작 링크마다 새 작업을 발급한다. 저장 초안은 명시적인 work 주소로만 복구한다.
    if (nextId.current?.key !== location.key) nextId.current = { key: location.key, id: crypto.randomUUID() };
    const id = nextId.current.id;
    setParams(current => { const next = new URLSearchParams(current); next.set("work", id); return next; },
      { replace: true, state: { ...location.state, earlyDesignNewId: id } });
  }, [serverId, localId, location.key]);
  return (
    <div className="relative min-h-[calc(100dvh-65px)] sm:min-h-[calc(100dvh-81px)]">
      <MemoryJarPageBackground />
      {serverId || localId ? (
        <JarDesignEditor key={`${userId}:${serverId ? `server:${serverId}` : localId}`} userId={userId} workId={serverId ? null : localId} allowMissing={location.state?.earlyDesignNewId === localId} />
      ) : (
        <main className="relative p-6">
          <p role="status">{params.has("work") ? "작업 주소가 올바르지 않아요." : "새 작업을 준비하고 있어요."}</p>
          <Link to="/jars/new">만들기 선택으로 돌아가기</Link>
        </main>
      )}
    </div>
  );
}

/** 저장 작업의 로딩이 끝난 뒤 그림판을 열어, 빈 캔버스가 복구한 그림을 덮어쓰지 않게 한다. */
function JarDesignEditor({ userId, workId, allowMissing }) {
  const [searchParams, setRawSearchParams] = useSearchParams();
  const location = useLocation();
  // 같은 주소로 사진 선택 상태만 저장하는 replace는 유효한 제작 요청을 취소하지 않는다.
  const requestGate = useRequestGate(location.pathname + location.search);
  const [inputMode, setInputMode] = useState("DRAW");
  const [sourceImage, setSourceImage] = useState(null);
  const [sourceMode, setSourceMode] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [customBody, setCustomBody] = useState(null);
  // URL에서 단계를 읽어 새로고침과 브라우저 뒤로 가기도 같은 선택으로 복원한다. 파일은 메모리에만 둔다.
  const draftId = parseDraftId(searchParams.get("draft"));
  const catalogOpen = searchParams.get("catalog") === "1";
  const requestedCatalogMode = searchParams.get("catalogMode");
  const catalogMode = catalogOpen && ["photo", "body-only"].includes(requestedCatalogMode) ? requestedCatalogMode : null;
  const classicTheme = catalogMode === "body-only" ? searchParams.get("classic") : null;
  const catalogBodyOnly = catalogMode === "body-only";
  const body = getJarBody(searchParams.get("body"), customBody);
  const imageOnly = searchParams.get("mode") === "image-only";
  const imageStep = Boolean((body || imageOnly) && searchParams.get("step") === "image");
  const [drawingScope, setDrawingScope] = useState("inside");
  const directDrawing = imageStep && !draftId && !catalogOpen && !imageOnly && body?.id === "CUSTOM";
  const reviewing = directDrawing && searchParams.get("review") === "1";
  const composite = useWholeDrawing(reviewing ? customBody : null, sourceImage, sourceMode);
  const hasInside = Boolean(sourceImage && (!composite || composite.inner));
  const scopeChoice = drawingScope === "inside" && !hasInside ? "whole" : drawingScope;
  const wholeDrawing = reviewing && scopeChoice === "whole";
  const draftSource = wholeDrawing ? composite?.file : sourceImage;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sourceDirty, setSourceDirty] = useState(false);
  const creatingDraft = useRef(false);
  const sourceSelection = useRef(0);
  const [readingSource, setReadingSource] = useState(false);
  const [loadedPreviewUrl, setLoadedPreviewUrl] = useState("");
  const [originalOnly] = useState(() => Boolean(draftId && (searchParams.get("original") === "1" || readDesignResume(userId, draftId, "originalOnly"))));
  const [galleryStep, setGalleryStep] = useState(3);
  const galleryNavigation = useRef(null);
  const [returningToStep, setReturningToStep] = useState(false);
  const [draftMode, setDraftMode] = useState(null);
  const bodyOnlyDraft = draftMode === "body";
  const [previewControlsTarget, setPreviewControlsTarget] = useState(null);
  const [initialBodyCanvas, setInitialBodyCanvas] = useState(null);
  const [initialImageCanvas, setInitialImageCanvas] = useState(null);
  const createdServerDraft = useRef(null);
  const early = useEarlyDesignDraft({ userId, id: workId, allowMissing,
    initial: { bodyStyle: body?.id, catalogOpen, catalogMode, imageOnly, step: imageStep ? 2 : 1 },
    onPromoted: id => setRawSearchParams({ draft: String(id) }, { replace: true }),
    // 복구한 디자인을 편집 화면에 적용한다.
    onRestore: value => {
      setDrawingScope(value.drawingScope ?? "inside");
      setCustomBody(value.customBody); setSourceImage(value.sourceImage); setInputMode(value.inputMode);
      setSourceMode(value.sourceMode ?? (value.sourceImage?.name === "jar-design-drawing.png" ? "DRAW" : "UPLOAD"));
      setSourceDirty(value.sourceDirty);
      setInitialBodyCanvas(value.bodyCanvas); setInitialImageCanvas(value.imageCanvas);
      const next = { work: workId };
      if (value.bodyStyle) next.body = value.bodyStyle;
      if (value.catalogOpen) {
        next.catalog = "1";
        if (value.catalogMode === "body-only" && classicTheme) next.classic = classicTheme;
        // 방식 선택이 없던 이전 초안은 사진을 담는 기존 경로의 저장 작업이다.
        if (value.catalogMode) next.catalogMode = value.catalogMode;
        else if (value.bodyStyle || value.step === 2) next.catalogMode = "photo";
      }
      if (value.imageOnly) next.mode = "image-only";
      if (value.step === 2) next.step = "image";
      if (value.reviewing && (!value.sourceDirty || value.inputMode === "UPLOAD" && value.sourceMode === "UPLOAD")) next.review = "1";
      setRawSearchParams(next, { replace: true, state: location.state });
    },
  });
  // 현재 작업 단계를 주소에 반영한다.
  function setSearchParams(value, options = {}) {
    const next = new URLSearchParams(value);
    if (!next.has("draft") && workId) {
      next.set("work", workId);
      // 준비된 모양의 사진 단계에서도 원래 모양 목록으로 돌아갈 수 있게 한다.
      if (catalogOpen) next.set("catalog", "1");
      if (catalogMode && !next.has("catalogMode")) next.set("catalogMode", catalogMode);
    }
    // 같은 작업에서 쿼리 순서만 바뀌면 주소를 교체하지 않는다. 교체하면 진행 중인 업로드가 무효화된다.
    if (options.replace && hasSameDesignParams(searchParams, next)) return;
    setRawSearchParams(next, { ...options, state: location.state });
  }

  useEffect(() => {
    if (!draftId && early.ready) early.patch({ bodyStyle: body?.id || null, imageOnly, step: imageStep ? 2 : 1, inputMode, catalogOpen, catalogMode, reviewing });
  }, [draftId, early.ready, body?.id, imageOnly, imageStep, inputMode, catalogOpen, catalogMode, reviewing]);
  const [previewFile, setPreviewFile] = useState(null);
  const previewReady = Boolean(sourceImage && previewFile === sourceImage && previewUrl && loadedPreviewUrl === previewUrl);
  const pendingDrawing = sourceDirty && (inputMode === "DRAW" || (directDrawing && sourceMode !== "UPLOAD"));
  const canContinue = (previewReady || (directDrawing && !sourceImage)) && !pendingDrawing;
  // 완성 전 디자인 확인 단계로 이동한다.
  function showReview(open) {
    setError("");
    setSearchParams({ body: "CUSTOM", step: "image", ...(open && { review: "1" }) }, { replace: true });
  }

  // 완전히 지운 그림은 이전에 확정한 원본이 다시 사용되지 않게 함께 비운다.
  function updateDrawing(dirty, drawn) {
    if (directDrawing && drawn === false) {
      if (sourceMode === "DRAW") {
        setSourceImage(null);
        setSourceMode(null);
        early.patch({sourceImage: null, sourceMode: null});
      }
      dirty = false;
    }
    setSourceDirty(dirty);
    early.patch({ sourceDirty: dirty });
  }
  useLayoutEffect(() => {
    // 같은 화면의 단계 이동도 이전 제작 요청을 끝낸 것으로 취급한다. 늦은 finally가 새 요청을 풀지 않는다.
    creatingDraft.current = false;
    setSaving(false);
    if (!imageStep) setReadingSource(false);
  }, [requestGate, imageStep]);
  const stepKey = getDesignStepKey({ draftId, reviewing, imageStep });
  // 같은 경로의 query만 바뀌어도 새 단계의 첫 제목부터 보여준다. 사진 교체·모양 탐색에는 이동하지 않는다.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const frame = requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [stepKey]);

  // 미리보기 주소를 만들고 더 이상 쓰지 않는 주소를 해제한다.
  useEffect(() => {
    setPreviewFile(sourceImage);
    if (!sourceImage) {
      setPreviewUrl("");
      return undefined;
    }
    const nextPreviewUrl = URL.createObjectURL(sourceImage);
    setPreviewUrl(nextPreviewUrl);
    return () => URL.revokeObjectURL(nextPreviewUrl);
  }, [sourceImage]);

  /** 라우터가 화면을 갱신하기 전 주소만 먼저 바뀐 순간에도 이전 응답의 이동을 차단한다. */
  function beginPageRequest(lane) {
    const isLatest = requestGate.begin(lane);
    const startedUrl = window.location.pathname + window.location.search;
    return () => isLatest() && window.location.pathname + window.location.search === startedUrl;
  }

  /** 새 원본을 고르면 이전 Draft로 이어지는 URL을 지워 잘못된 후보를 섞지 않는다. */
  function setDesignSource(imageFile, mode = "DRAW") {
    sourceSelection.current += 1;
    setReadingSource(false);
    setLoadedPreviewUrl("");
    setSourceImage(imageFile);
    setSourceMode(mode);
    early.patch({ sourceImage: imageFile, sourceMode: mode, sourceDirty: false });
    setSearchParams(body ? { body: body.id, step: "image" } : { mode: "image-only", step: "image" } , { replace: true });
    setError("");
    setSourceDirty(false);
  }

  /** 파일 선택은 사용성을 위한 사전 안내이며, 실제 PNG/JPEG/WebP·단일 프레임 검증은 서버가 책임진다. */
  async function handleExternalImageChange(event) {
    const imageFile = event.target.files?.[0];
    event.target.value = "";
    if (!imageFile) return;
    const selection = ++sourceSelection.current;
    const isCurrent = beginPageRequest("source");
    setReadingSource(true);
    setError("");
    try {
      const prepared = await prepareSourceImage(imageFile);
      // 연속 선택·입력 방식 전환 뒤 늦게 끝난 이전 파일이 최신 그림을 덮어쓰지 않는다.
      if (isCurrent() && selection === sourceSelection.current) setDesignSource(prepared, "UPLOAD");
    } catch (readError) {
      if (isCurrent() && selection === sourceSelection.current) setError(readError.message || "사진을 읽지 못했어요. 다시 선택해 주세요.");
    } finally {
      if (isCurrent() && selection === sourceSelection.current) setReadingSource(false);
    }
  }

  /** Draft가 성공적으로 저장된 뒤에만 URL에 ID를 남겨 새로고침 후에도 후보 보관함을 복원한다. */
  async function handleCreateDraft(bodyOnly = false, selectedBody = body, selectedArtwork = customBody) {
    if (readingSource || saving || creatingDraft.current) return;
    if (bodyOnly ? !selectedBody : ((!body && !imageOnly) || !canContinue)) return;
    if (reviewing && !composite?.file) return;
    const keepOriginal = reviewing && scopeChoice === "original";
    creatingDraft.current = true;
    const isCurrent = beginPageRequest("create");
    setSaving(true);
    setError("");
    try {
      // 전체 변환은 합성 PNG가 본체다. 기존 틀을 다시 적용하면 새 윤곽이 잘린다.
      const bodyStyle = wholeDrawing ? undefined : selectedBody?.id;
      const artwork = bodyStyle === "CUSTOM" ? selectedArtwork : undefined;
      const source = bodyOnly ? null : draftSource;
      const previous = createdServerDraft.current;
      // 업로드 방식이나 선택한 틀이 바뀌었다면 이전 요청의 서버 초안을 재사용하지 않는다.
      const draft = previous && previous.bodyStyle === bodyStyle && previous.artwork === artwork && previous.source === source
        ? previous.draft
        : await (bodyOnly
          ? createBodyOnlyDesignDraft(bodyStyle, artwork)
          : createJarDesignDraft(source, bodyStyle, artwork, wholeDrawing));
      createdServerDraft.current = { draft, bodyStyle, artwork, source };
      // 이미 생성된 서버 작업을 다시 만들지 않는다. 전환 실패 시 다음 시도도 같은 번호를 사용한다.
      // 원본 선택이 실패해도 편집 가능한 로컬 작업과 재시도할 서버 번호를 보존한다.
      if (keepOriginal) {
        if (!bodyOnly) await selectJarDesign(draft.draftId, "ORIGINAL");
        try {
          if (!bodyOnly) writeDesignResume(userId, draft.draftId, "selection", "ORIGINAL");
          writeDesignResume(userId, draft.draftId, "originalOnly", true);
        }
        catch { /* 저장소를 사용할 수 없어도 다음 주소에 선택이 유지된다. */ }
      }
      await early.finish(draft.draftId);
      if (!isCurrent()) return;
      // 본체를 쓸 때 먼저 원본으로 배치 화면을 연다. 배치는 비파괴 메타데이터이며 이후 AI 그림도 선택 가능하다.
      if (bodyStyle && !bodyOnly && !keepOriginal) {
        try { await selectJarDesign(draft.draftId, "ORIGINAL"); }
        catch (selectionError) { if (isCurrent()) setError(getJarDesignDraftError(selectionError).message); }
      }
      if (isCurrent()) setSearchParams({ draft: String(draft.draftId), ...(keepOriginal && { original: "1" }) });
    } catch (requestError) {
      if (isCurrent()) setError(getJarDesignDraftError(requestError).message);
    } finally {
      if (isCurrent()) {
        creatingDraft.current = false;
        setSaving(false);
      }
    }
  }

  if (!draftId && !early.ready) return <main className="relative mx-auto max-w-3xl p-6">
    <p role={early.error ? "alert" : "status"}>{early.error || "저장한 작업을 불러오는 중이에요."}</p>
    <Link to="/jars/new" className="mt-4 inline-flex min-h-11 items-center font-bold text-emerald-800 underline">만들기 선택으로 돌아가기</Link>
  </main>;

  // 그림판을 숨기기만 해 원본 입력 방식을 바꿔도 작성 중인 획을 보존한다.
  const sourceTabs = <div className="studio-source-tabs mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="디자인 원본 입력 방식">
    <button type="button" disabled={saving} role="tab" aria-selected={inputMode === "DRAW"} onClick={() => { sourceSelection.current += 1; setReadingSource(false); setInputMode("DRAW"); }} className={`min-h-12 rounded-xl px-2 text-xs font-bold ${inputMode === "DRAW" ? "bg-emerald-700 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>직접 그리기</button>
    <button type="button" disabled={saving} role="tab" aria-selected={inputMode === "UPLOAD"} onClick={() => setInputMode("UPLOAD")} className={`min-h-12 rounded-xl px-2 text-xs font-bold ${inputMode === "UPLOAD" ? "bg-emerald-700 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>이미지 불러오기</button>
  </div>;
  const previousDraftId = parseDraftId(location.state?.previousDesignDraftId);
  // 이전에 거친 단계로 돌아간다.
  function selectEarlierStep(step) {
    if (saving || returningToStep) return;
    if (draftId) {
      void galleryNavigation.current?.(originalOnly && bodyOnlyDraft && step === 3 ? 2 : step);
      return;
    }
    if (step === 1) setSearchParams(body ? { body: body.id } : {});
  }

  const aiPage = Boolean(draftId && !bodyOnlyDraft);
  const studioPage = !draftId && !catalogOpen;
  // 이전 목록 주소로 들어와도 미리보기와 다음 단계는 같은 선택 가능 모양을 사용한다.
  const catalogBody = SELECTABLE_JAR_BODIES.find(item => item.id === body?.id) || SELECTABLE_JAR_BODIES[0];
  // 제공된 모양을 저금통 외형으로 선택한다.
  function selectCatalogBody(id) {
    setError("");
    setSearchParams({ catalog: "1", catalogMode, body: id }, { replace: true });
  }
  const catalogSelection = !draftId && !imageStep && catalogOpen;
  const choosingMode = catalogSelection && !catalogMode;
  const stepIntro = getDesignIntro({ draftId, bodyOnlyDraft, imageStep, imageOnly });
  const pageClass = getPageClass({ reviewing, catalogSelection, aiPage });
  const mainClass = getMainClass({ studioPage, choosingMode, catalogSelection });

  return (
    <div style={{ overflowAnchor: "none" }} className={pageClass}>
      <main className={mainClass}>
        {reviewing ? <>
          <button type="button" className="scope-back" disabled={saving} onClick={() => showReview(false)}>← 그림 수정하기</button>
          <DesignProgress activeStep={2} onStepSelect={selectEarlierStep} busy={saving}/>
          <DrawingScope body={customBody} source={previewUrl} composite={composite} value={scopeChoice}
            saving={saving} error={error} onChange={choice => {
              setDrawingScope(choice);
              early.patch({drawingScope: choice});
              setError("");
            }}
            onContinue={() => void handleCreateDraft(scopeChoice === "original" && !sourceImage)}/>
        </> : <>
        <Link to="/jars/new" className={`inline-flex min-h-11 items-center rounded-xl text-sm font-bold text-emerald-900 hover:underline ${catalogSelection && !choosingMode && !previousDraftId ? "lg:absolute lg:top-6" : ""}`}>← 만들기 방식 다시 선택</Link>
        {!draftId && previousDraftId && (
          <Link to={`?draft=${previousDraftId}`} className="ml-4 text-sm font-bold text-emerald-800 underline">기존 초안으로 돌아가기</Link>
        )}
        {!catalogSelection && <section className={aiPage ? "ai-intro" : studioPage ? "studio-intro mt-4 py-3" : (bodyOnlyDraft ? "studio-intro " : "") + "mt-4 rounded-[28px] border border-white bg-gradient-to-br from-[#e7f2ec] via-[#fffdf7] to-[#f8e9dc] p-6 shadow-[0_12px_36px_rgba(42,74,57,0.06)] sm:p-8"}>
          {aiPage ? <h1 className="sr-only">저금통 디자인 편집</h1> : <><span className="inline-flex rounded-full bg-white/80 px-4 py-2 text-xs font-black tracking-wide text-emerald-800">Memory Jar의 작은 저금통 공방</span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-800 sm:text-4xl">{stepIntro[0]}</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">{stepIntro[1]}</p></>}
          <DesignProgress activeStep={draftId ? galleryStep : imageStep ? 2 : 1} bodyOnly={bodyOnlyDraft && !originalOnly} imageOnly={draftId ? draftMode === "image" : imageOnly} onStepSelect={selectEarlierStep} busy={saving || returningToStep} />
        </section>}
        </>}

        {!draftId && early.error && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-100 bg-white px-4 py-3 text-xs text-rose-700">
            {early.error} <button type="button" onClick={early.retry} className="min-h-8 underline">다시 저장</button>
          </p>
        )}
        {/* 선택 목록이나 그림 담기로 이동해도 틀 그림판을 유지해 미완성 획과 실행 취소 이력을 보존한다. */}
        {!draftId && <div hidden={imageStep || catalogOpen}><JarBodyWorkshop value={customBody} onChange={value => { setCustomBody(value); early.patch({ customBody: value }); }} initialCanvas={initialBodyCanvas} onSnapshot={value => early.patch({ bodyCanvas: value })} previewUrl={previewUrl} disabled={saving || imageStep || catalogOpen}
          onAddImage={() => {
            setDrawingScope("inside");
            const { fill, ...photoBody } = customBody;
            setCustomBody(photoBody);
            early.patch({ customBody: photoBody, drawingScope: "inside" });
            setError("");
            setSearchParams({ body: "CUSTOM", step: "image" });
          }}
          onUseBody={value => void handleCreateDraft(true, getJarBody("CUSTOM", value), value)}/></div>}
        {choosingMode && <>
          <div role="group" aria-label="저금통 사용 방식 선택" className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-5">
            {[
              { id: "photo", label: "사진이나 그림 함께 담기", detail: "사진 창이 있는 모양을 고르고 내 사진이나 그림을 담아요." },
              { id: "body-only", label: "저금통 모양만 사용하기", detail: "사진 창 없이 몸통의 색과 무늬가 이어지는 모양을 골라요." },
            ].map(({ id, label, detail }) => (
              <div key={id} className="relative rounded-[24px] border border-emerald-100 bg-white p-3 shadow-sm hover:border-emerald-600 focus-within:outline-2 focus-within:outline-emerald-700 sm:p-4">
                <div aria-hidden="true" className={`pointer-events-none grid place-items-center rounded-2xl py-2 ${id === "photo" ? "bg-[#f7eee6]" : "bg-[#edf4e8]"}`}>
                  <div className="size-[clamp(104px,18dvh,160px)] sm:size-[clamp(140px,29dvh,208px)]">
                    <JarDesignImage bodyStyle="PLUSH_DOG" alt="" previewEmptyFrame={id === "photo"} fillEmptyBody={id === "body-only"} />
                  </div>
                </div>
                <button type="button" data-hover-feedback="custom" disabled={saving} aria-describedby={`catalog-detail-${id}`}
                  className="mt-3 px-2 text-left text-xl font-black text-emerald-950 outline-none after:absolute after:inset-0 after:rounded-[24px] sm:text-2xl"
                  onClick={() => {
                    setError("");
                    setSearchParams({ catalog: "1", catalogMode: id, ...(body && { body: body.id }) });
                  }}>{label}</button>
                <p id={`catalog-detail-${id}`} className="mt-1 px-2 pb-2 text-sm leading-6 text-slate-600">{detail}</p>
              </div>
            ))}
          </div>
        </>}
        {catalogSelection && !choosingMode && <JarBodyPicker key={classicTheme ? "classic" : "animal"}
          classicTheme={classicTheme} value={catalogBody.id} previewUrl={previewUrl} bodyOnly={catalogBodyOnly}
          saving={saving} error={error} disabled={saving}
          onChange={selectCatalogBody}
          onContinue={() => {
            if (catalogBodyOnly) void handleCreateDraft(true, catalogBody);
            else setSearchParams({ catalog: "1", catalogMode: "photo", body: catalogBody.id, step: "image" });
          }} />}

        {/* 모양을 다시 고르는 동안에도 그림판을 숨겨 유지하여 작성 중인 그림을 잃지 않는다. */}
        {!draftId && (
          <section hidden={!imageStep || reviewing} className="image-input-studio mt-6">
            {sourceTabs}
            <div className="studio-workspace">
              <div hidden={inputMode !== "DRAW"} className="studio-editor min-w-0"><JarDesignCanvas workshopLayout transparentOutput={body?.id === "CUSTOM"} disabled={saving || reviewing || !imageStep || inputMode !== "DRAW"} onConfirm={setDesignSource} initialCanvas={initialImageCanvas} onSnapshot={value => early.patch({ imageCanvas: value })} onDirtyChange={updateDrawing} /></div>
              {inputMode === "UPLOAD" && (
                <div className="image-upload-studio min-w-0">
                  <label className="image-upload-paper relative flex min-h-96 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[18px] border-2 border-dashed border-emerald-200 bg-white p-6 text-center hover:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500">
                    {previewUrl ? <img key={previewUrl} src={previewUrl} alt="선택한 원본 사진" className="max-h-72 w-full rounded-xl object-contain" /> : <span className="text-4xl">🖼️</span>}
                    <span className="mt-3 font-black text-slate-800">{previewUrl ? "다른 사진 선택" : "외부 이미지 선택"}</span>
                    <span className="mt-2 text-xs leading-5 text-slate-500">PNG, JPEG, WebP 파일을 최대 10MB까지 올릴 수 있어요.<br />HEIC 사진은 JPEG로 변환해 주세요.</span>
                    {/* 모바일에서도 실제 파일 입력이 선택 영역 전체를 받도록 한다. */}
                    <input aria-label="외부 이미지 선택" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" type="file" accept={SOURCE_IMAGE_ACCEPT} disabled={saving} onChange={(event) => void handleExternalImageChange(event)} />
                  </label>
                  <p role="status" className="break-words text-xs leading-5 text-emerald-800">
                    {readingSource ? "선택한 사진을 확인하고 있어요…" : sourceImage ? <>
                      {previewReady
                        ? (sourceMode === "DRAW" ? "그린 그림을 사용할 수 있어요." : "선택한 사진을 사용할 수 있어요.")
                        : "미리보기를 확인하고 있어요."}
                      {sourceMode === "UPLOAD" && sourceImage.name && <span className="block break-all">{sourceImage.name}</span>}
                    </>
                      : "사진을 고르면 여기에서 바로 확인할 수 있어요."}
                  </p>
                  {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
                  <section aria-label="저작권과 AI 변환 안내" className="image-upload-notice rounded-2xl border border-stone-200/80 bg-[#faf8f4] p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-emerald-800" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></svg>
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-stone-800">저작권과 AI 변환 안내</h2>
                        <p className="mt-2 text-sm leading-6 text-stone-600">유명한 만화나 게임 캐릭터 이미지는 AI 제공자 정책에 따라 변환이 제한될 수 있어요.</p>
                        <p className="mt-2 text-xs leading-5 text-stone-500">직접 찍은 사진이나 직접 그린 그림 등 사용 권한이 있는 이미지를 준비해 주세요. AI 변환은 선택 사항이에요.</p>
                      </div>
                    </div>
                  </section>
                </div>
              )}
              <aside className={`${directDrawing ? "direct-preview " : ""}studio-preview h-fit rounded-[18px] border border-slate-200 bg-white p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-black text-slate-800">저금통에 담긴 모습</h2><div ref={setPreviewControlsTarget} data-studio-preview-controls /></div>
                <p className="mt-2 text-xs leading-5 text-slate-500">{directDrawing && !sourceImage ? "지금 그린 틀만으로도 변환할 수 있어요. 더 그렸다면 ‘미리보기 갱신’을 눌러 주세요." : "그림을 수정했다면 ‘미리보기 갱신’을 다시 눌러 미리보기에 반영해 주세요."}</p>
                <div className="studio-preview-stage mt-3 aspect-square rounded-2xl bg-[#f3f7f5]">{(body || previewUrl) && <JarDesignImage key={previewUrl} bodyStyle={body?.id} customBody={customBody} imageUrl={previewUrl} previewEmptyFrame alt="선택한 저금통과 그림 미리보기" allow3D viewControlsTarget={previewControlsTarget} viewDisabled={readingSource || saving}
                  onImageLoad={() => setLoadedPreviewUrl(previewUrl)} onImageError={() => { setLoadedPreviewUrl(""); setError("이 사진의 미리보기를 읽지 못했어요. JPEG 또는 PNG로 다시 저장한 사진을 선택해 주세요."); }} />}</div>
                {!previewUrl && !directDrawing && <p className="mt-2 text-center text-xs leading-5 text-slate-500">그림을 확정하거나 이미지를 골라<br />저금통 안을 채워주세요.</p>}
                {imageOnly && previewUrl && <p className="mt-2 text-xs leading-5 text-slate-500">3D는 이미지 윤곽에 두께를 더해 돌려보는 미리보기예요. 사진 속 대상을 입체 모델로 바꾸지는 않아요.</p>}
                {pendingDrawing && (sourceImage || directDrawing) && <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">그림이 바뀌었어요. ‘미리보기 갱신’을 눌러 최신 그림을 반영해 주세요.</p>}
                {inputMode === "DRAW" && sourceImage && previewReady && !sourceDirty && <p role="status" className="mt-3 text-xs leading-5 text-emerald-800">
                  {sourceMode === "DRAW" ? "그린 그림을 사용할 수 있어요." : "선택한 사진을 사용할 수 있어요."}
                  {sourceMode === "UPLOAD" && sourceImage?.name && <span className="block break-all">{sourceImage.name}</span>}
                </p>}
                <button type="button" disabled={!canContinue || readingSource || saving} onClick={() => directDrawing ? showReview(true) : void handleCreateDraft()}
                  className="mt-4 min-h-12 w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? "그림을 준비하고 있어요…" : directDrawing ? "그림 완성하기" : "이 그림으로 다음 단계 →"}</button>
                <p className="mt-3 text-xs leading-5 text-slate-500">{directDrawing ? "다음 화면에서 AI로 꾸밀 부분을 고르거나 지금 모습 그대로 사용할 수 있어요." : body ? "다음 화면에서 사진이 빈틈없이 들어가도록 위치와 확대 비율을 조절할 수 있어요. 모양을 바꾸거나 이미지만 사용하는 방식으로 돌아갈 수도 있어요." : "다음 화면에서 원본이나 AI 그림을 고른 뒤 이미지를 자르거나 배경을 지울 수 있어요."}</p>
              </aside>
            </div>
          </section>
        )}

        {error && !reviewing && !(imageStep && inputMode === "UPLOAD") && !(catalogOpen && !imageStep && catalogMode) && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{error}</p>}
        {draftId && <AiCandidateGallery key={`${userId}:${draftId}`} userId={userId} draftId={draftId}
          originalOnly={originalOnly} onStepChange={setGalleryStep} onDraftModeChange={setDraftMode}
          navigationRef={galleryNavigation} onReturningChange={setReturningToStep} />}
      </main>
    </div>
  );
}

// 주소에서 초안 번호를 읽고 유효성을 확인한다.
function parseDraftId(value) {
  const draftId = Number(value);
  return Number.isSafeInteger(draftId) && draftId > 0 ? draftId : null;
}
