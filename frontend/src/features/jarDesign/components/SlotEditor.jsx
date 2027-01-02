// 쪽지 투입구의 위치와 크기를 조절하고 저장한다.
import FieldLetter from "../../onboarding/components/FieldLetter";
import { recommendedSlot } from "../pig/pigArtwork.mjs";
import { useEffect, useRef, useState } from "react";
import { draftImageRendering } from "../imageRendering.mjs";
import { getJarDesignDraftError, getJarDesignOriginalPreview, getJarDesignGenerationPreview,
  updateJarDesignSlot } from "../../../api/jarDesignDraftApi";
import { DEFAULT_SLOT, SLOT_MIN_WIDTH, SLOT_WIDTH_RANGE, normalizeSlot, sameSlot, slotAtPointer, storedSlot } from "../slotGeometry.mjs";
import { getSlotAppearance } from "../slotCatalog.mjs";
import JarSlotOverlay, { SlotSwatch } from "./JarSlotOverlay";
import { toCutoutMaskStyle } from "../cutoutGeometry.mjs";
import JarDesignImage from "./JarDesignImage";
import { getJarBody } from "../jarBodies.mjs";
import { hasSlotEdits } from "../designWorkflow.mjs";
import { badgeGroups as groups } from "../memoryBadges.mjs";
import { playBadge, stopBadge } from "../memoryBadgeMotion.mjs";

const all = groups.전체;
const desktop = "(min-width: 768px)";

// 한 번에 한 카드만 재생하고 탭 전환이나 화면 이탈 시 반복을 중단한다.
function BadgeChoice({entry, selected, onChoose}) {
  const timer = useRef();
  // 진행 중인 투입구 조작을 멈춘다.
  function stop() {
    clearInterval(timer.current);
    timer.current = null;
  }
  useEffect(() => () => clearInterval(timer.current), []);
  // 조절한 투입구의 모습을 미리 보여 준다.
  function preview(event) {
    const svg = event.currentTarget.querySelector("svg");
    if (!svg || timer.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    playBadge(svg);
    timer.current = setInterval(() => {
      if (!document.hidden) playBadge(svg);
    }, 4250);
  }
  // 투입구 편집 상태를 정리하고 돌아간다.
  function leave(event) {
    if (!timer.current) return;
    stop();
    stopBadge(event.currentTarget.querySelector("svg"));
  }
  return (
    <button type="button" aria-label={entry.name} aria-pressed={selected}
      onPointerEnter={event => { if (event.pointerType === "mouse") preview(event); }}
      onPointerLeave={leave}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) preview(event); }}
      onBlur={leave}
      onClick={event => {
        if (!timer.current) playBadge(event.currentTarget.querySelector("svg"));
        onChoose();
      }}
      className="badge-choice relative flex min-w-0 flex-col items-center justify-center rounded-2xl border-2 border-[#eee7da] bg-[#fffcf6] px-1 pb-1 pt-2 text-[#273e32] hover:bg-[#fff6e4] aria-pressed:border-[#54805c] aria-pressed:bg-[#e5f2d6]">
      <span className="grid aspect-square w-full max-w-[108px] place-items-center">
        <SlotSwatch value={entry.id} size="100%"/>
      </span>
      <span className="flex min-h-8 items-center justify-center text-balance break-keep text-xs font-bold">{entry.name}</span>
      {selected && <span aria-hidden="true" className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-[#388552] text-xs font-black text-white">✓</span>}
    </button>
  );
}

/** 선택한 원본/AI 이미지 위에 투입구를 배치하고 Draft에 위치, 크기, 모양을 저장하는 편집기다. */
export default function SlotEditor({ draft, previewUrl, cutoutRegions, disabled, onContinue, onSaved, onBusyChange, onDirtyChange, practice = false }) {
  const [savedSlot, setSavedSlot] = useState(() => storedSlot(draft));
  const body = getJarBody(draft.bodyStyle, draft.customBody);
  const [initialSlot] = useState(() => {
    if (savedSlot) return normalizeSlot(savedSlot);
    const position = recommendedSlot(body, draft.selectedDesignType !== "BODY_ONLY") || DEFAULT_SLOT;
    // 작은 틀에서도 배지가 사진을 덮지 않도록 짧은 변에 맞춘다.
    const span = body ? Math.min(body.window.width, body.window.height) / 480 : 1;
    const sizeRatio = (Math.min(.248, span * .32) - SLOT_MIN_WIDTH) / SLOT_WIDTH_RANGE;
    const centerY = draft.bodyStyle === "CUSTOM" && body
      ? Math.max(position.centerY, (body.window.y + body.window.height * .24) / 480)
      : position.centerY;
    return normalizeSlot({ ...position, centerY, slotStyle: all[0].id, sizeRatio });
  });
  const [slot, setSlot] = useState(initialSlot);
  const selected = getSlotAppearance(slot.slotStyle);
  const [collection, setCollection] = useState("전체");
  const [wide, setWide] = useState(() => window.matchMedia(desktop).matches);
  const perPage = wide ? 10 : 6;
  const [offset, setOffset] = useState(() => Math.max(0, all.indexOf(selected)));
  const page = Math.floor(offset / perPage) + 1;
  const pages = Math.ceil(groups[collection].length / perPage);
  const entries = groups[collection].slice((page - 1) * perPage, page * perPage);
  // change 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(() => {
    const media = window.matchMedia(desktop);
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const resize = sizeRatio => setSlot(current => normalizeSlot({ ...current, sizeRatio }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [retryUrl, setRetryUrl] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState("");
  const [failedUrl, setFailedUrl] = useState("");
  const requestInFlight = useRef(false);
  const pointerId = useRef(null);
  const url = retryUrl || previewUrl || "";
  const bodyOnly = draft.selectedDesignType === "BODY_ONLY";
  const designReady = bodyOnly ? Boolean(body) : Boolean(url && loadedUrl === url && failedUrl !== url);
  // 저장 필요 여부와 사용자가 실제로 수정했는지는 다르다. 기본 입구도 한 번 저장해야 확정된다.
  const needsSave = !sameSlot(slot, savedSlot);
  const dirty = hasSlotEdits(slot, savedSlot, initialSlot);
  const cutoutMaskStyle = toCutoutMaskStyle(cutoutRegions);
  const locked = disabled || saving || blocked || !designReady;

  useEffect(() => {
    if (practice) return;
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange, practice]);

  /** 마우스, 터치 모두 같은 좌표 변환을 사용하며 드래그 중에는 서버에 요청하지 않는다. */
  function movePointer(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setSlot((current) => slotAtPointer(current, event.clientX, event.clientY, bounds));
  }

  // 키보드로 투입구 위치를 조절한다.
  function moveWithKeyboard(event) {
    const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (locked || !offsets[event.key]) return;
    event.preventDefault();
    const [x, y] = offsets[event.key];
    const step = event.shiftKey ? 0.001 : 0.01;
    setSlot((current) => normalizeSlot({ ...current, centerX: current.centerX + x * step, centerY: current.centerY + y * step }));
  }

  /** 만료, 로드 실패 때만 URL을 다시 발급하며 사용자가 편집한 좌표는 유지한다. */
  async function retryPreview() {
    if (retrying) return;
    setRetrying(true);
    setError("");
    try {
      const preview = draft.selectedDesignType === "ORIGINAL"
        ? await getJarDesignOriginalPreview(draft.draftId)
        : await getJarDesignGenerationPreview(draft.draftId, draft.selectedGenerationId);
      setLoadedUrl("");
      setFailedUrl("");
      setRetryUrl(preview.previewUrl);
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      setRetrying(false);
    }
  }

  /** 현재 선택 Snapshot을 함께 전송해 다른 후보로 바뀐 Draft에 잘못 저장하는 것을 막는다. */
  async function saveSlot() {
    if (practice || locked || !needsSave || requestInFlight.current) return;
    requestInFlight.current = true;
    setSaving(true);
    onBusyChange(true);
    setError("");
    const snapshot = normalizeSlot(slot);
    try {
      await updateJarDesignSlot(draft.draftId, { ...snapshot,
        expectedDesignType: draft.selectedDesignType, expectedGenerationId: draft.selectedGenerationId });
      setSavedSlot(snapshot);
      onSaved(snapshot);
      onContinue();
    } catch (requestError) {
      const failure = getJarDesignDraftError(requestError);
      if (["DRAFT_SLOT_TARGET_CHANGED", "DRAFT_NOT_ACTIVE", "DRAFT_NOT_OWNER", "DRAFT_NOT_FOUND",
        "DRAFT_CUSTOM_SELECTION_REQUIRED"].includes(failure.code)) {
        setBlocked(true);
      }
      setError(failure.code === "DRAFT_SLOT_TARGET_CHANGED"
        ? "다른 화면에서 디자인이 바뀌었어요. 보관함을 새로고침한 뒤 다시 편집해 주세요."
        : failure.message);
    } finally {
      requestInFlight.current = false;
      setSaving(false);
      onBusyChange(false);
    }
  }

  return (
    <section aria-label="동전 투입구 편집" className="slot-editor mt-6 rounded-[28px] border border-[#e7dece] bg-[#fffcf6] p-4 text-[#233b30] shadow-[0_12px_36px_#6b50300c] sm:p-7">
      <div className="grid items-start gap-5 md:grid-cols-[.94fr_1fr] lg:gap-9">
        <div className="min-w-0">
          {!practice && <>
          <h3 className="text-2xl font-black tracking-tight sm:text-3xl">투입구 꾸미기</h3>
          <div aria-hidden="true" className="my-3 w-28 border-t-[3px] border-dashed border-[#d5b996]"/>
          <p id="slot-editor-help" className="mb-4 text-sm leading-6 text-[#645f51]">배지를 끌어 원하는 곳에 놓아 보세요.<span className="sr-only">방향키로도 움직일 수 있어요.</span></p>
          <FieldLetter topic="slot" />
          </>}
          <div role="group" aria-label="투입구 위치 편집 영역" aria-describedby={practice ? "practice-tip" : "slot-editor-help"} tabIndex={locked ? -1 : 0}
            className="relative mx-auto aspect-square w-full max-w-[min(35dvh,320px)] touch-none overflow-hidden rounded-3xl bg-[#f3eee5] outline-offset-4 focus-visible:outline-emerald-700 md:max-w-[480px] cursor-move"
            onKeyDown={moveWithKeyboard}
            onPointerDown={(event) => {
              if (locked || event.button !== 0 || pointerId.current !== null) return;
              pointerId.current = event.pointerId;
              event.currentTarget.setPointerCapture(event.pointerId);
              movePointer(event);
            }}
            onPointerMove={(event) => { if (!locked && pointerId.current === event.pointerId) movePointer(event); }}
            onPointerUp={(event) => { if (pointerId.current === event.pointerId) pointerId.current = null; }}
            onPointerCancel={() => { pointerId.current = null; }}
            onLostPointerCapture={() => { pointerId.current = null; }}>
            {(bodyOnly || url) && <JarDesignImage key={`${url}-${retrying}`} bodyStyle={draft.bodyStyle} customBody={draft.customBody} photoFrame={draft.photoFrame} imageUrl={url} fillEmptyBody={bodyOnly} slot={bodyOnly && designReady ? slot : null} alt="투입구를 배치할 선택 디자인"
              className="h-full w-full select-none object-contain"
              imageStyle={cutoutMaskStyle} imageRendering={draftImageRendering(draft)}
              onImageLoad={(event) => {
                // 잘못된 이미지 비율 위에서 좌표를 저장하지 않는다. 서버 결과는 모두 정사각형이다.
                if (event.currentTarget.naturalWidth === event.currentTarget.naturalHeight) setLoadedUrl(url);
                else setFailedUrl(url);
              }} onImageError={() => setFailedUrl(url)} />}
            {!bodyOnly && designReady && <JarSlotOverlay slot={slot} />}
            {!designReady && <div className="absolute inset-0 flex items-center justify-center bg-slate-100 p-6 text-center text-sm text-slate-500">
              {failedUrl === url && url ? "이미지를 불러오지 못했어요. 아래에서 다시 불러와 주세요." : "이미지를 불러오는 중이에요."}
            </div>}
          </div>
          {!practice && !bodyOnly && failedUrl && <button type="button" onClick={() => void retryPreview()} disabled={saving || retrying || disabled}
            className="mt-3 min-h-11 text-sm font-bold text-emerald-800 disabled:opacity-50">{retrying ? "불러오는 중..." : "이미지 다시 불러오기"}</button>}
        </div>
        <fieldset disabled={locked} className="min-w-0 self-center disabled:opacity-60">
          <legend className="sr-only">투입구 배지 선택</legend>
          <div role="group" aria-label="투입구 컬렉션" className="grid grid-cols-5 gap-1 sm:gap-1.5">
            {Object.keys(groups).map(label => (
              <button key={label} type="button" aria-pressed={collection === label}
                onClick={() => { setCollection(label); setOffset(0); }}
                className="min-h-11 flex-1 rounded-xl bg-[#edf2e9] text-xs font-bold text-[#345442] transition-colors hover:bg-[#dfeadc] aria-pressed:bg-[#315e49] aria-pressed:text-white">
                {label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-[#6a604f]"><span className="md:hidden">배지를 눌러 쪽지가 들어가는 모습을 확인해요.</span><span className="hidden md:inline">배지에 마우스를 올리거나 눌러서 쪽지가 들어가는 모습을 미리 보세요.</span></p>
          <div className={pages > 1 ? "mt-3 grid grid-cols-3 gap-2 md:grid-cols-5" : "my-3 grid grid-cols-3 gap-2"}>
            {entries.map(entry => (
              <BadgeChoice key={entry.id} entry={entry} selected={entry.id === selected.id}
                onChoose={() => setSlot(current => normalizeSlot({ ...current, slotStyle: entry.id }))}/>
            ))}
          </div>
          {pages > 1 && <nav aria-label="투입구 페이지" className="mt-1 flex items-center justify-center gap-4 text-sm font-bold text-[#486551]">
            <button type="button" aria-label="이전 투입구 페이지" disabled={page === 1} onClick={() => setOffset((page - 2) * perPage)} className="size-11 rounded-full text-xl enabled:hover:bg-[#edf2e9] disabled:opacity-30">‹</button>
            <span role="status">{page} / {pages}</span>
            <button type="button" aria-label="다음 투입구 페이지" disabled={page === pages} onClick={() => setOffset(page * perPage)} className="size-11 rounded-full text-xl enabled:hover:bg-[#edf2e9] disabled:opacity-30">›</button>
          </nav>}
          <div className="slot-size flex items-center gap-2 font-bold sm:gap-4">
            <span>크기</span>
            <button type="button" aria-label="배지 작게" disabled={slot.sizeRatio <= -.5} onClick={() => resize(slot.sizeRatio - .05)} className="size-11 rounded-xl bg-[#edf2e9] text-xl disabled:opacity-40">−</button>
            <input aria-label="투입구 크기" type="range" min="-50" max="100" step="1" value={slot.sizeRatio * 100}
              onChange={event => resize(Number(event.target.value) / 100)}
              className="min-h-11 min-w-0 flex-1 accent-[#46795b]" />
            <button type="button" aria-label="배지 크게" disabled={slot.sizeRatio >= 1} onClick={() => resize(slot.sizeRatio + .05)} className="size-11 rounded-xl bg-[#edf2e9] text-xl disabled:opacity-40">+</button>
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2 text-sm font-bold">
            <button type="button" onClick={() => setSlot(current => normalizeSlot({ ...current, centerX: initialSlot.centerX, centerY: initialSlot.centerY }))}
              className="min-h-12 flex-auto rounded-2xl border border-[#cdd8cb] px-2 sm:flex-none sm:px-6">처음 위치로</button>
            {!practice && <button type="button" onClick={needsSave ? saveSlot : onContinue} disabled={locked}
              className="min-h-12 flex-auto rounded-2xl bg-[#315e49] px-3 text-white shadow-sm enabled:hover:bg-[#254d3b] disabled:opacity-60 sm:flex-none sm:px-7">
              {saving ? "저장 중..." : needsSave ? "투입구 저장" : "이름 붙이기 →"}
            </button>}
          </div>
        </fieldset>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    </section>
  );
}
