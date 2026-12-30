// 이미지를 바꿀 스타일과 생성 요청, 결과 확인 단계를 연결한다.
import { useState } from "react";
import { AI_STYLE_PREVIEWS, AI_STYLE_LABELS, isSelectableStyle } from "../aiStylePreviews.mjs";
import { designImageRendering } from "../imageRendering.mjs";
import { coverPhotoFrame, WHOLE_PHOTO } from "../photoFraming.mjs";
import { storedSlot } from "../slotGeometry.mjs";
import AiStylePicker from "./AiStylePicker";
import JarDesignImage from "./JarDesignImage";

const title = id => AI_STYLE_LABELS[id] || id;

/** 미리보기 전환은 로컬에서만 처리한다. 사용 버튼을 눌러야 실제 편집 대상이 바뀐다. */
export default function AiStudio({ draft, body, originalUrl, urls, busy, processing, connected, selecting,
  onGenerate, onUse, onCompare, onRefresh, onPreviewError, renderFailure, error }) {
  const history = (draft?.generations || []).filter(item => item.status === "SUCCEEDED" || item.status === "FAILED")
    .sort((a, b) => b.generationId - a.generationId);
  const results = history.filter(item => item.status === "SUCCEEDED");
  const newest = history[0]?.generationId;
  const [style, setStyle] = useState(() => {
    const previous = processing || results.find(g => g.generationId === draft?.selectedGenerationId)?.style || results[0]?.style;
    return isSelectableStyle(previous) ? previous : "CUTE_2D";
  });
  const [view, setView] = useState({ newest, id: draft?.selectedGenerationId, original: draft?.selectedDesignType === "ORIGINAL", filter: "ALL" });
  // 새 결과가 도착하면 이전 필터에 가려지지 않게 한다. 단순 URL 갱신 때는 보고 있던 그림을 유지한다.
  if (newest !== view.newest) setView({ newest, id: newest, original: false, filter: "ALL" });
  const filtered = view.filter === "ALL" ? history : history.filter(g => g.style === view.filter);
  const candidate = filtered.find(g => g.generationId === view.id) || filtered[0];
  const active = view.original ? null : candidate;
  const failed = active?.status === "FAILED";
  const url = failed ? null : active ? urls[active.generationId] : originalUrl;
  const isSelected = active && draft?.selectedGenerationId === active.generationId;
  const locked = busy || Boolean(processing) || draft?.status !== "ACTIVE";
  const photoFrame = !body ? null : active
    ? (isSelected && draft.photoFrame ? draft.photoFrame : coverPhotoFrame(body.window))
    : draft.aiInputPhotoFrame || (draft.selectedDesignType === "ORIGINAL" && draft.photoFrame)
      || coverPhotoFrame(body.window, draft.originalContentFrame || WHOLE_PHOTO);

  return <>
    <header className="ai-heading">
      <h2><span aria-hidden="true">✿</span> AI로 꾸미기 <span aria-hidden="true">✿</span></h2>
      <button type="button" onClick={onRefresh} disabled={busy} aria-label="새로고침" title="새로고침">↻</button>
    </header>
    <div className="ai-workbench">
      <AiStylePicker value={processing || style} onChange={setStyle} disabled={locked}/>
      <div className="ai-view">
        <div role="group" aria-label="미리보기 전환" className="ai-switch">
          <button type="button" aria-pressed={!active} onClick={() => setView({...view, original:true})}>원본</button>
          <button type="button" disabled={!candidate} aria-pressed={Boolean(active)} onClick={() => setView({...view, original:false})}>변환 결과</button>
        </div>
        <div className="ai-stage" aria-busy={Boolean(processing)}>
          {failed ? (
            <div key={active.generationId} role="alert" className="ai-failure" tabIndex={0}>
              {renderFailure(active)}
            </div>
          ) : url ? <div className="ai-artwork aspect-square h-full max-w-full">
            <JarDesignImage bodyStyle={draft.bodyStyle} customBody={draft.customBody} photoFrame={photoFrame}
              imageUrl={url} alt={active ? title(active.style) + " 변환 결과" : "정규화한 원본 디자인"}
              slot={storedSlot(draft)} imageRendering={active ? designImageRendering(active.style) : undefined}
              onImageError={() => onPreviewError(url, active?.generationId)}/>
          </div> : <p className="p-4 text-center text-sm">{busy ? "그림을 불러오고 있어요." : "미리보기가 보이지 않으면 새로고침을 눌러 주세요."}</p>}
          {!failed && <span aria-live="polite" className="absolute left-2 top-2 rounded-full bg-[#fffdf5]/95 px-3 py-1 text-xs font-bold">{active ? title(active.style) : "원본"}</span>}
          {active && !processing && url && originalUrl && <button type="button" className="ai-compare" aria-label="확대해서 원본과 비교"
            disabled={locked} onClick={() => onCompare(active.generationId)}>⤢ 원본과 비교</button>}
          {processing && <div className="ai-progress" role="status">
            <span className="motion-safe:animate-pulse">✦</span> {title(processing)} 그림을 만들고 있어요
            {!connected && <small className="block">연결을 복구하며 진행 상태를 확인하고 있어요.</small>}
          </div>}
        </div>
      </div>
      <div className="ai-history">
        <div className="flex items-center justify-between gap-2 text-xs">
          <h3 className="font-black">만든 그림 {results.length}장{history.length > results.length && ` / 실패 ${history.length - results.length}건`}</h3>
          <select aria-label="만든 그림 필터" value={view.filter} onChange={e => setView({...view, filter:e.target.value, original:false})}>
            <option value="ALL">모든 스타일</option>
            {AI_STYLE_PREVIEWS.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </div>
        <div key={newest} className="ai-thumbnails">
          {!filtered.length && <p>{history.length ? "이 스타일로 만든 그림이 없어요." : "완성된 그림을 여기서 다시 볼 수 있어요."}</p>}
          {filtered.map((item, index) => (
            <button key={item.generationId} type="button" className={item.status === "FAILED" ? "ai-failed-thumb" : undefined}
              aria-label={title(item.style) + (item.status === "FAILED" ? " 생성 실패 사유 " : " 그림 ") + (index + 1)}
              aria-pressed={active?.generationId === item.generationId}
              onClick={() => setView({...view, original:false, id:item.generationId})}>
              {item.status === "FAILED" ? <b aria-hidden="true">×</b> : urls[item.generationId] && <img alt="" src={urls[item.generationId]} loading="lazy" className="size-full object-contain"
                onError={() => onPreviewError(urls[item.generationId], item.generationId)}/>}
              <span>{title(item.style)}</span>
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="ai-make" disabled={locked} onClick={() => onGenerate(style)}>
        {processing ? "만드는 중…" : history.some(g => g.style === style) ? "↻ 다시 만들기" : "✦ 한 장 만들기"}
      </button>
      <button type="button" className="ai-use" disabled={locked || !url} onClick={() => onUse(active?.generationId)}>
        {selecting ? "저장 중…" : failed ? "사용할 그림을 선택하세요" : active ? "이 그림 사용하기 →" : "원본 사용하기 →"}
      </button>
    </div>
    {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <details className="mt-3 text-xs leading-6 text-[#606e61]">
      <summary className="cursor-pointer font-bold">AI 변환 안내</summary>
      꽃은 스타일 예시예요. 사진에 따라 결과가 달라질 수 있어요. 3D는 입체감 있는 그림으로 만들어져요.
      {body && <p>{body.name}의 모양은 유지하고 저장한 사진 영역을 꾸며요. 결과를 선택한 뒤 사진 배치를 조절할 수 있어요.</p>}
    </details>
  </>;
}
