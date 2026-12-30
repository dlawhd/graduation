// 남길 영역의 윤곽을 지정하고 배경 제거 결과를 확인해 저장한다.
import FieldLetter from "../../onboarding/components/FieldLetter";
import { useEffect, useMemo, useRef, useState } from "react";
import { draftImageRendering } from "../imageRendering.mjs";
import { CUTOUT_MAX_TOTAL_POINTS, CUTOUT_MAX_POINTS_PER_REGION, CUTOUT_MAX_REGIONS, normalizeCutoutRegions, sameCutoutRegions, toCutoutMaskStyle } from "../cutoutGeometry.mjs";
import apiClient from "../../../api/apiClient";
import { draftTextureUrls, openTextureSource } from "../textureSource.mjs";
import { detectCutout } from "../autoCutout.mjs";
import CutoutCanvas from "./CutoutCanvas";
import JarDesignImage from "./JarDesignImage";
import {
  getJarDesignDraftError, getJarDesignGenerationPreview, getJarDesignOriginalPreview, updateJarDesignCutout,
} from "../../../api/jarDesignDraftApi";
import "../cutout.css";

const options = [["keep","그대로 사용하기"],["auto","자동으로 배경 지우기"],["manual","직접 오려내기"]];
const empty = [];
const total = regions => regions.reduce((sum,r) => sum+r.length,0);

// 선택 영역 도구의 아이콘을 그린다.
function ToolIcon({free}) {
  return <svg viewBox="0 0 40 30" aria-hidden="true">
    <path d={free ? "M6 21 C-1 9 20 1 30 7 S34 29 18 25 Q9 25 6 21Z" : "M6 22 L15 5 L34 12 L28 25 Z"} pathLength="100"/>
    {!free && [[6,22],[15,5],[34,12],[28,25]].map(([x,y])=><circle key={x} cx={x} cy={y} r="2.6"/>)}
  </svg>;
}

/** 선택 방식별 작업을 따로 유지하고, 적용할 때만 기존 외곽선 API에 저장한다. */
export default function CutoutEditor({draft,previewUrl,disabled,onContinue,onSaved,onBusyChange,onDirtyChange,practice=false}) {
  const [saved] = useState(()=>normalizeCutoutRegions(draft.cutoutRegions?.length ? draft.cutoutRegions : draft.cutoutPoints));
  const [showResult, setShowResult] = useState(false);
  const [choice,setChoice] = useState(practice || saved.length ? "manual" : "keep");
  const [manual,setManual] = useState({regions:saved,points:[],tool:"POINT"});
  const [automatic,setAutomatic] = useState(null);
  const [live,setLive] = useState([]);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [retryUrl,setRetryUrl] = useState("");
  const [retrying,setRetrying] = useState(false);
  const [loadedUrl,setLoadedUrl] = useState("");
  const [failedUrl,setFailedUrl] = useState("");
  const history = useRef({undo:[],redo:[]});
  const [detecting,setDetecting] = useState(false);
  const detection = useRef(null);
  useEffect(()=>()=>detection.current?.abort(),[]);
  // 연습에서는 예시 파일만 읽고 사용자의 작업 중인 저금통에 접근하지 않는다.
  const imageTextureUrl = practice ? undefined : draftTextureUrls(draft).imageTextureUrl;

  const requestInFlightRef = useRef(false);
  const url = retryUrl || previewUrl || "";
  const imageReady = Boolean(url && loadedUrl === url && failedUrl !== url);
  const editing = choice==="manual";
  const regions = editing ? manual.regions : choice==="auto" ? automatic || empty : empty;
  const points = editing ? live.length ? live : manual.points : empty;
  const pending = points.length>0;
  const dirty = detecting || pending || !sameCutoutRegions(regions,saved);
  const locked = detecting || disabled || saving || retrying || !imageReady;
  const drawing = live.length>0;
  const full = regions.length>=CUTOUT_MAX_REGIONS || total(regions)+3>CUTOUT_MAX_TOTAL_POINTS;
  const valid = choice==="keep" || regions.length>0;
  const rendering = draftImageRendering(draft);
  const mask = useMemo(()=>toCutoutMaskStyle(points.length>=3 ? [...regions,points] : regions),[regions,points]);
  const [controls,setControls] = useState(null);

  useEffect(()=>{
    if (practice) return;
    onDirtyChange(dirty);
    return ()=>onDirtyChange(false);
  },[dirty,onDirtyChange,practice]);

  // 한 획을 여러 번 저장하지 않고 끝난 시점에만 실행 취소 기록을 남긴다.
  function change(next) {
    const {undo,redo} = history.current;
    undo.push(manual);
    if (undo.length>100) undo.shift();
    redo.length=0;
    setManual({...manual,...next});
    setError("");
  }
  // 기존에 저장한 선택 영역을 복원한다.
  function restore(from,to) {
    if (!from.length) return;
    to.push(manual);
    setManual(from.pop());
    setError("");
  }
  // 배경에서 남길 윤곽에 점을 추가한다.
  function addPoint(p) {
    if (points.length>=CUTOUT_MAX_POINTS_PER_REGION || total(regions)+points.length>=CUTOUT_MAX_TOTAL_POINTS) {
      setError("점 개수 한도에 도달했어요. 영역을 완성하거나 점을 줄여 주세요.");
      return;
    }
    change({points:[...points,p]});
  }
  // 선택 영역의 윤곽을 완성한다.
  function finish(path) {
    const second = path.find(p=>p.x!==path[0].x || p.y!==path[0].y);
    if (path.length<3 || !second || !path.some(p => Math.abs((p.x-path[0].x)*(second.y-path[0].y)-(p.y-path[0].y)*(second.x-path[0].x))>1e-7)) {
      setError("조금 더 넓게 둘러 주세요. 한 줄로는 영역을 만들 수 없어요.");
      return;
    }
    if (full || total(regions)+path.length>CUTOUT_MAX_TOTAL_POINTS) {
      setError("선택 영역이 너무 복잡해요. 영역이나 점을 줄여 주세요.");
      return;
    }
    change({regions:[...regions,path],points:[]});
  }
  // 영역을 지정할 도구를 선택한다.
  async function choose(id) {
    if (detection.current) return;
    setError("");
    setShowResult(false);
    setChoice(id);
    if (id!=="auto" || automatic) return;
    // 서명된 미리보기 주소는 픽셀 읽기가 제한될 수 있어 3D와 같은 인증 경로를 사용한다.
    const controller = new AbortController();
    detection.current = controller;
    setDetecting(true);
    let source;
    try {
      source = await openTextureSource(url,imageTextureUrl,{
        signal:controller.signal,
        fetchBlob:async(path,signal)=>(await apiClient.get(path,{responseType:"blob",signal,timeout:15000})).data,
      });
      const image = new Image();
      image.src = source.url;
      await image.decode();
      if (controller.signal.aborted) return;
      const result = detectCutout(image);
      if (result.length) setAutomatic(result);
      else setError("배경과 그림을 구분하기 어려워요. 직접 오려내기를 선택해 주세요.");
    } catch {
      if (!controller.signal.aborted) setError("이 이미지의 배경을 자동으로 읽지 못했어요. 직접 오려낼 수 있어요.");
    } finally {
      source?.dispose();
      detection.current = null;
      if (!controller.signal.aborted) setDetecting(false);
    }
  }
  // 배경 제거 결과를 다시 불러온다.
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

  // 선택한 영역을 초안에 저장한다.
  async function saveCutout(nextRegions = regions) {
    if (practice || locked || requestInFlightRef.current) return;
    if (pending) {
      setError("그리고 있는 영역을 먼저 닫거나 되돌려 주세요.");
      return;
    }

    const normalized = normalizeCutoutRegions(nextRegions);
    requestInFlightRef.current = true;
    setSaving(true);
    onBusyChange(true);
    setError("");
    try {
      await updateJarDesignCutout(draft.draftId, {
        regions: normalized,
        expectedDesignType: draft.selectedDesignType,
        expectedGenerationId: draft.selectedGenerationId,
      });
      onSaved(normalized);
      onContinue();
    } catch (requestError) {
      setError(getJarDesignDraftError(requestError).message);
    } finally {
      requestInFlightRef.current = false;
      setSaving(false);
      onBusyChange(false);
    }
  }


  const {undo,redo} = history.current;
  const help = choice==="keep" ? "배경까지 지금 보이는 모습으로 담아요."
    : choice==="auto" ? "단색 배경에서 잘 작동해요. 가장자리까지 확인해 주세요."
    : full ? "더 추가하려면 기존 영역을 지워 주세요."
    : manual.tool==="POINT" ? "테두리를 따라 점을 찍고, 첫 점을 다시 눌러 닫아 주세요."
    : "남길 부분을 한 바퀴 둘러 그린 뒤 손을 떼세요.";
  const label = saving ? "저장 중…" : pending ? "영역 완성하기" : !valid ? "남길 부분을 선택해 주세요"
    : choice==="keep" ? "이 모습으로 계속하기" : regions.length>1 ? "선택한 "+regions.length+"개 영역 적용하기" : "이 모양으로 계속하기";

  return <section className="cut-editor" aria-label="배경 지우기">
    {!practice && <h3>어떤 모습으로 담을까요?</h3>}
    {!editing && <FieldLetter topic="cut" />}
    <div className="cut-options">
      {options.map(([id,title])=><button key={id} type="button" disabled={locked || drawing} aria-pressed={choice===id}
        onClick={()=>choose(id)}>{title}{id==="auto" && <small className="block">단색 배경에 추천</small>}</button>)}
    </div>
    <p className="cut-guide" role="status">{practice && failedUrl ? "예시 그림을 불러오지 못했어요." : detecting ? "배경을 살펴보고 있어요…" : help}</p>
    <div className="cut-compare" role="group" aria-label="배경 제거 비교">
      <button type="button" aria-pressed={!showResult} onClick={() => setShowResult(false)}>내 그림</button>
      <button type="button" aria-pressed={showResult} onClick={() => setShowResult(true)} disabled={drawing}>완성될 모습</button>
    </div>
    <div className="cut-pair" data-result={showResult}>
      <div className="cut-column">
        <div className="cut-heading"><h4>내 그림</h4>
        </div>
        <CutoutCanvas enabled={editing&&!locked&&!full} regions={regions} points={points} tool={manual.tool}
          onUndo={() => undo.length && restore(undo,redo)} onPoint={addPoint} onStroke={finish} onLive={setLive}>
          {url && <img key={url+retrying} src={url} draggable={false} alt="배경을 지울 선택 디자인"
            style={{imageRendering:rendering,opacity:mask?.maskImage ? .32 : 1}}
            onLoad={()=>{setFailedUrl("");setLoadedUrl(url)}} onError={()=>setFailedUrl(url)}/>}
          {mask && <><span className="cut-shade"/><img src={url} alt="" draggable={false} style={{...mask,imageRendering:rendering}}/></>}
        </CutoutCanvas>
        {editing && <div className="cut-tools">
          {["POINT","FREEHAND"].map(tool=><button type="button" key={tool} aria-pressed={manual.tool===tool}
            disabled={locked||drawing} onClick={()=>{if (manual.tool!==tool) change({tool,points:[]})}}>
            <ToolIcon free={tool==="FREEHAND"}/>{tool==="POINT"?"점 잇기":"자유 선택"}
          </button>)}
        </div>}
          {editing && <div className="cut-history">
            <button type="button" disabled={locked||drawing||!undo.length} onClick={()=>restore(undo,redo)} aria-label="실행 취소">↶</button>
            <button type="button" disabled={locked||drawing||!redo.length} onClick={()=>restore(redo,undo)} aria-label="다시 실행">↷</button>
            <button type="button" disabled={locked||drawing||(!pending&&!regions.length)} onClick={()=>change({regions:[],points:[]})}>모두 지우기</button>
          </div>}
        {editing && regions.length>0 && <div className="cut-regions">
          <span>영역 {regions.length} / {CUTOUT_MAX_REGIONS}</span>
          {regions.map((_,i)=><button key={i} type="button" aria-label={"영역 "+(i+1)+" 삭제"} disabled={locked||drawing}
            onClick={()=>change({regions:regions.filter((_,index)=>index!==i)})}>{i+1} ×</button>)}
        </div>}
      </div>
      <div className="cut-column">
        <div className="cut-heading"><h4>완성될 모습</h4><div ref={setControls}/></div>
        <div className="cut-square cut-result">
          {imageReady ? <JarDesignImage imageTextureUrl={imageTextureUrl} imageUrl={url} alt="선택한 본체 미리보기" imageRendering={rendering}
            imageStyle={mask} allow3D viewControlsTarget={controls} viewDisabled={pending||locked}/>
            : <p role="status">{failedUrl===url && url ? "이미지를 불러오지 못했어요." : "그림을 준비하고 있어요…"}</p>}
        </div>
        {error && <p className="cut-error" role="alert">{error}{choice==="auto" && <button type="button" className="stage-back" onClick={()=>choose("manual")}>직접 오려내기로 전환</button>}</p>}
        {failedUrl===url && url ? !practice && <button className="cut-go" type="button" onClick={retryPreview} disabled={retrying||disabled}>이미지 다시 불러오기</button>
        : (!practice || pending) && <button className="cut-go" type="button" disabled={locked||drawing||(pending ? points.length<3 : !valid)}
          onClick={()=>pending ? finish(points) : dirty ? saveCutout() : onContinue()}>{label}</button>}
        {editing && <p className="cut-tip">{pending ? "현재 "+points.length+"개 점을 이었어요." : "떨어진 부분은 새로 둘러 그리면 추가돼요."}</p>}
      </div>
    </div>
  </section>;
}
