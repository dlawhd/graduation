// 저금통 안의 사진을 확대하거나 옮기고 구도를 저장한다.
import { useEffect, useRef, useState } from "react";
import { SELECTABLE_JAR_BODIES as JAR_BODIES, getJarBody } from "../jarBodies.mjs";
import { WHOLE_PHOTO, coverPhotoFrame, normalizePhotoFrame, resizePhotoFrame, photoFrameControls, samePhotoFrame } from "../photoFraming.mjs";
import { draftImageRendering } from "../imageRendering.mjs";
import { createPreviewImageKey, resolvePreviewImageState } from "../previewImageState.mjs";
import { updateJarDesignComposition, getJarDesignDraftError } from "../../../api/jarDesignDraftApi";
import JarDesignImage from "./JarDesignImage";
import { storedSlot } from "../slotGeometry.mjs";

/** 선택 사진의 표시 영역만 조절하는 단계다. 드래그는 로컬에서 처리하고 적용할 때 한 번 저장한다. */
export default function PhotoFrameEditor({ draft, previewUrl, disabled, onSaved, onCancel, onBusyChange, onDirtyChange, onRetry, onRefresh }) {
  const [bodyId, setBodyId] = useState(draft.bodyStyle || "CLASSIC");
  const body = getJarBody(bodyId, draft.customBody);
  const source = draft.selectedDesignType === "ORIGINAL" ? draft.originalContentFrame || WHOLE_PHOTO : WHOLE_PHOTO;

  // 예전 전체 보기 배치는 편집할 때만 현재 틀에 맞춘다. 적용 전에는 원본과 저장값을 유지한다.
  const [frame, setFrame] = useState(() => draft.photoFrame && draft.photoFrame.fit !== "CONTAIN" ? draft.photoFrame : coverPhotoFrame(body.window, source));
  const [loadedKey, setLoadedKey] = useState("");
  const [failedKey, setFailedKey] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const flight = useRef(false), drag = useRef(null);
  const imageKey = createPreviewImageKey(`${draft.selectedDesignType}:${draft.selectedGenerationId}`, previewUrl, retryAttempt);
  const imageState = resolvePreviewImageState({ isCustom:true, imageUrl:previewUrl, imageKey, loadedImageKey:loadedKey, failedImageKey:failedKey });
  const ready = imageState === "ready";
  const dirty = bodyId !== draft.bodyStyle || !samePhotoFrame(frame, draft.photoFrame);
  const controls = photoFrameControls(frame, body.window, source);
  const locked = Boolean(disabled || saving || retrying || !ready || blocked);
  useEffect(() => { onDirtyChange?.(dirty); return () => onDirtyChange?.(false); }, [dirty, onDirtyChange]);

  // 사진의 배율과 위치를 보정한다.
  function adjust(next) {
    const c = { ...controls, ...next };
    setFrame(coverPhotoFrame(body.window, source, c.zoom, c.x, c.y));
  }
  function changeBody(id) { setBodyId(id); setFrame(coverPhotoFrame(getJarBody(id, draft.customBody).window, source)); }
  // 사진 이동의 기준 위치를 저장한다.
  function startDrag(event) {
    if (locked || drag.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, frame, rect,
      corner: event.target.closest("[data-corner]")?.dataset.corner,
      source: event.currentTarget.dataset.photoDrag === "source" };
  }
  // 사진 이동을 종료한다.
  function endDrag(event) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }
  // 포인터를 따라 사진 위치를 갱신한다.
  function moveDrag(event) {
    const start = drag.current;
    if (locked || !start || event.pointerId !== start.id) return;
    if (start.corner) {
      setFrame(resizePhotoFrame(start.frame, body.window, source, start.corner,
        (event.clientX - start.x) / start.rect.width, (event.clientY - start.y) / start.rect.height));
      return;
    }
    // 사진을 끌어 움직이면 보이는 원본 영역은 반대 방향으로 이동한다. 모바일/키보드도 같은 경계 제한을 쓴다.
    setFrame(normalizePhotoFrame({ ...start.frame,
      x: start.frame.x + (start.source ? 1 : -start.frame.width)*(event.clientX-start.x)/start.rect.width,
      y: start.frame.y + (start.source ? 1 : -start.frame.height)*(event.clientY-start.y)/start.rect.height }, source));
  }
  // 키보드 입력으로 사진 배치를 바꾼다.
  function keyboard(event) {
    const offset = { ArrowLeft: [-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }[event.key];
    if (!offset || locked) return;
    event.preventDefault();
    const step = event.shiftKey ? .001 : .01;
    const direction = event.currentTarget.dataset.photoDrag === "source" ? 1 : -1;
    setFrame(normalizePhotoFrame({ ...frame, x: frame.x+direction*offset[0]*step, y: frame.y+direction*offset[1]*step }, source));
  }
  /** 같은 서명 URL이 반환되어도 기존 이미지 Key 방식으로 다시 로드하고 편집 중인 위치·배율은 유지한다. */
  async function retryPreview() {
    if (!onRetry || disabled || flight.current) return;
    flight.current = true; setRetrying(true);
    try { await onRetry(); setRetryAttempt((attempt) => attempt + 1); }
    catch (failure) { setError(getJarDesignDraftError(failure).message); }
    finally { flight.current = false; setRetrying(false); }
  }
  // 조정한 사진 구도를 저장한다.
  async function save() {
    if (locked || flight.current) return;
    flight.current = true; setSaving(true); onBusyChange?.(true); setError("");
    const composition = { bodyStyle: bodyId, photoFrame: frame };
    try {
      await updateJarDesignComposition(draft.draftId, { ...composition, expectedDesignType: draft.selectedDesignType,
        expectedGenerationId: draft.selectedGenerationId ?? null, expectedBodyStyle: draft.bodyStyle ?? null,
        expectedPhotoFrame: draft.photoFrame ?? null });
      onSaved(composition);
    } catch (failure) {
      const guidance = getJarDesignDraftError(failure);
      setError(guidance.message);
      // 변경된 Draft에는 같은 오래된 스냅샷을 반복 전송하지 않는다. 일시 장애는 편집을 보존한 채 재시도한다.
      setBlocked(["DRAFT_COMPOSITION_TARGET_CHANGED", "DRAFT_NOT_ACTIVE", "DRAFT_NOT_OWNER", "DRAFT_NOT_FOUND",
        "DRAFT_CUSTOM_SELECTION_REQUIRED"].includes(guidance.code));
    }
    finally { flight.current = false; setSaving(false); onBusyChange?.(false); }
  }

  return <section aria-label="사진 배치" className="rounded-[28px] border border-[#e7dece] bg-[#fffcf6] shadow-[0_12px_36px_#6b50300c] p-4 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-black text-emerald-800">사진 배치</span><h2 className="mt-4 text-2xl font-black text-stone-800">담고 싶은 순간을 골라요</h2></div>
      {onCancel && <button type="button" onClick={onCancel} disabled={saving} className="min-h-11 rounded-xl border border-stone-200 bg-white px-4 text-sm font-bold text-stone-600">편집 취소</button>}</div>
    <p className="mt-3 text-sm leading-6 text-[#776b59]">밝은 칸을 옮기고 모서리로 크기를 맞춰요.</p>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <label className="flex min-w-0 flex-1 items-center gap-2 font-bold text-[#42634e]"><span className="hidden sm:inline">저금통 모양</span><select aria-label="사진 배치 저금통 모양" value={bodyId} disabled={locked} onChange={e=>changeBody(e.target.value)} className="min-h-11 min-w-0 w-full rounded-full border border-[#e5dccd] bg-white px-3 sm:w-auto">
        {draft.customBody && <option value="CUSTOM">내가 만든 틀</option>}
        {bodyId !== "CUSTOM" && !JAR_BODIES.some(b=>b.id===bodyId) && <option value={bodyId}>{body.name}</option>}
        {JAR_BODIES.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
      </select></label>
      <button type="button" disabled={locked} onClick={()=>setFrame(coverPhotoFrame(body.window, source))} className="min-h-11 rounded-full border border-[#e5dccd] bg-white px-4 text-xs font-bold">처음 위치로</button>
    </div>
    <div data-photo-comparison className="mt-6 grid items-start gap-5 md:grid-cols-2">
      <div><p className="mb-3 text-xs font-bold text-stone-600">밝은 영역이 저금통에 담겨요</p>
        <div className="overflow-hidden rounded-2xl bg-[#faf6ee] p-5">
        <div data-photo-drag="source" role="group" aria-label="원본에서 사진 선택 영역 조절" tabIndex={locked ? -1 : 0}
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
          onPointerCancel={endDrag} onLostPointerCapture={endDrag} onKeyDown={keyboard}
          className={`relative aspect-square select-none bg-white outline-offset-4 focus-visible:outline-emerald-700 ${locked ? "" : "touch-none cursor-move"}`}>
          {previewUrl && <img key={imageKey} src={previewUrl} alt="사진 배치 원본" className="h-full w-full object-contain" draggable={false} style={{ imageRendering: draftImageRendering(draft) }} onLoad={() => setLoadedKey(imageKey)} onError={() => setFailedKey(imageKey)}/>}
          <div data-photo-selection className="absolute border-2 border-white/95" style={{ left:`${frame.x*100}%`,top:`${frame.y*100}%`,width:`${frame.width*100}%`,height:`${frame.height*100}%`,boxShadow:"0 0 0 800px rgb(48 59 49 / .38)" }}>
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-1/3 inset-y-0 border-x border-white/35"/>
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 inset-y-1/3 border-y border-white/35"/>
            {["nw","ne","sw","se"].map((corner,index)=><button key={corner} type="button" data-corner={corner}
              aria-label={["왼쪽 위","오른쪽 위","왼쪽 아래","오른쪽 아래"][index]+" 모서리 크기 조절"}
              disabled={locked} onKeyDown={event=>{
                if (!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key)) return;
                event.preventDefault();event.stopPropagation();
                adjust({zoom:controls.zoom+ (["ArrowUp","ArrowRight"].includes(event.key) ? .05 : -.05)});
              }} className="absolute z-10 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-emerald-900"
              style={{left:corner.includes("e")?"100%":"0%",top:corner.includes("s")?"100%":"0%",cursor:corner==="nw"||corner==="se"?"nwse-resize":"nesw-resize"}}>
              <span aria-hidden="true" className="size-4 rounded-full border-2 border-white bg-[#416a51] shadow"/>
            </button>)}
          </div>
        </div>
        </div>
        <p className="mt-2 text-center text-xs leading-5 text-stone-500">칸 밖의 사진도 원본에 그대로 남아요.</p>
      </div>
      <div className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-3"><p className="text-xs font-black tracking-wide text-emerald-900">적용하면 이렇게 보여요</p><span className="text-xs text-stone-600">{body.name}</span></div>
        <div data-photo-applied-stage className="grid aspect-square place-items-center rounded-2xl border border-stone-200 bg-[#faf6ee] p-4">
        <div className="relative mx-auto w-full max-w-[420px]">
          <JarDesignImage key={imageKey} bodyStyle={bodyId} customBody={draft.customBody} imageUrl={previewUrl} photoFrame={frame} alt="사진 배치 적용 미리보기" imageRendering={draftImageRendering(draft)} onImageError={() => setFailedKey(imageKey)} slot={bodyId === draft.bodyStyle ? storedSlot(draft) : null}/>
          <div role="application" aria-label="저금통 사진 위치 조절" aria-describedby="photo-drag-help" tabIndex={locked ? -1 : 0}
            className={`absolute rounded-xl outline-offset-4 focus-visible:outline-2 focus-visible:outline-emerald-700 ${locked ? "" : "cursor-grab touch-none active:cursor-grabbing"}`}
            style={{ left:`${body.window.x/4.8}%`,top:`${body.window.y/4.8}%`,width:`${body.window.width/4.8}%`,height:`${body.window.height/4.8}%` }}
            onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} onKeyDown={keyboard}/>
        </div>
        </div>
        <p id="photo-drag-help" className="mt-2 text-center text-xs leading-5 text-emerald-900">사진을 직접 끌어서도 위치를 조절할 수 있어요</p>
      </div>
    </div>
    {!ready && <div role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{imageState === "failed" ? "사진을 불러오지 못했어요." : "사진을 준비하고 있어요."}{onRetry && <button type="button" disabled={saving || retrying || disabled} onClick={() => void retryPreview()} className="ml-3 min-h-11 font-bold underline">이미지 다시 불러오기</button>}</div>}
    {error && <div role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700"><p>{error}</p>
      {blocked && onRefresh && <button type="button" disabled={saving || disabled} onClick={onRefresh} className="mt-2 min-h-11 font-bold underline">최신 상태 다시 불러오기</button>}</div>}
    <div className="mt-5 flex flex-col items-center gap-3 border-t border-[#eee4d4] pt-5 sm:flex-row sm:justify-between">
      <p className="text-xs leading-5 text-stone-600">배치를 바꿨다면 투입구 위치도 한 번 확인해 주세요.</p>
      <button type="button" disabled={locked} onClick={save}
        className="min-h-12 w-full rounded-2xl bg-[#315e49] px-8 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#254d3b] disabled:opacity-50 sm:w-auto">
        {saving ? "배치를 저장하고 있어요…" : "이 모습으로 계속하기 →"}
      </button>
    </div>
  </section>;
}
