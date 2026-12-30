// 배경 제거 경로를 그리며 확대와 화면 이동 입력을 받는다.
import {useEffect, useRef, useState} from "react";
import {cutoutPointAtPointer, shouldAppendCutoutPoint, CUTOUT_MAX_POINTS_PER_REGION} from "../cutoutGeometry.mjs";

const reset = {z:1,x:0,y:0};
const positions = points => points.map(p => p.x+","+p.y).join(" ");

// 화면의 기준점을 고정하고 이미지 바깥으로 이동하지 않도록 제한한다.
function zoom(view, factor, from={x:.5,y:.5}, to=from) {
  const z = Math.max(1,Math.min(6,view.z*factor));
  const offset = axis => Math.min(0,Math.max(1-z,to[axis]-(from[axis]-view[axis])*z/view.z));
  return {z,x:offset("x"),y:offset("y")};
}

// 두 손가락 사이의 거리에 맞춰 배율을 바꾼다.
function pinch(pointers) {
  const [a,b] = pointers.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(.001,Math.hypot(a.x-b.x,a.y-b.y))};
}

/** 확대된 원본에서만 좌표를 읽고, 두 손가락 제스처를 그리기 기록과 분리한다. */
export default function CutoutCanvas({children,enabled,tool,regions,points,onUndo,onPoint,onStroke,onLive}) {
  const frame = useRef(null);
  const layer = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const [view,setView] = useState(reset);
  const [pan,setPan] = useState(false);
  const moving = pan && view.z > 1;
  const free = tool === "FREEHAND";
  // wheel 이벤트에 맞춰 화면 상태를 갱신한다.
  useEffect(() => {
    if (!enabled) {
      pointers.current.clear();
      gesture.current = null;
      setView(reset);
      setPan(false);
      return;
    }
    const el = frame.current;
    // 마우스 휠로 확대하거나 축소한다.
    function wheel(event) {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (pointers.current.size) return;
      const anchor = cutoutPointAtPointer(event.clientX,event.clientY,el.getBoundingClientRect());
      setView(v => zoom(v,event.deltaY < 0 ? 1.15 : 1/1.15,anchor));
    }
    el.addEventListener("wheel",wheel,{passive:false});
    return () => el.removeEventListener("wheel",wheel);
  },[enabled]);

  // 화면에서 누른 지점을 편집 좌표로 바꾼다.
  function at(event,ref=frame) {
    return cutoutPointAtPointer(event.clientX,event.clientY,ref.current.getBoundingClientRect());
  }
  // 경로 입력 또는 화면 이동을 시작한다.
  function start(e) {
    if (!enabled || e.button !== 0 || pointers.current.size >= 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = at(e);
    pointers.current.set(e.pointerId,pos);
    if (pointers.current.size === 2) {
      onLive([]);
      gesture.current = {pinch:pinch(pointers.current),view};
    } else if (moving) gesture.current = {pan:pos,view};
    else if (free) {
      gesture.current = {stroke:[at(e,layer)]};
      onLive(gesture.current.stroke);
    } else gesture.current = {tap:true};
  }
  // 포인터를 따라 선택 경로나 화면 위치를 갱신한다.
  function move(e) {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    const pos = at(e);
    pointers.current.set(e.pointerId,pos);
    if (g.pinch) {
      const next = pinch(pointers.current);
      setView(zoom(g.view,next.distance/g.pinch.distance,g.pinch,next));
    } else if (g.pan) setView(zoom(g.view,1,g.pan,pos));
    else if (g.stroke) {
      const p = at(e,layer);
      if (!shouldAppendCutoutPoint(g.stroke,p,.006/view.z)) return;
      // 긴 획도 끝까지 받도록 이전 구간을 다시 샘플링한다.
      if (g.stroke.length >= CUTOUT_MAX_POINTS_PER_REGION) g.stroke = g.stroke.filter((_,i) => i%2===0);
      g.stroke = [...g.stroke,p];
      onLive(g.stroke);
    }
  }
  // 현재 포인터 조작을 끝낸다.
  function end(e) {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    gesture.current = null;
    if (g?.stroke) onLive([]);
    if (!enabled || e.type !== "pointerup") return;
    const p = at(e,layer);
    if (g?.stroke) onStroke([...g.stroke.slice(0,CUTOUT_MAX_POINTS_PER_REGION-1),p]);
    if (g?.tap) {
      const first = points[0];
      if (points.length >= 3 && Math.hypot(first.x-p.x,first.y-p.y)*layer.current.getBoundingClientRect().width < 15) onStroke(points);
      else onPoint(p);
    }
  }
  const [cursor, setCursor] = useState({ x: .5, y: .5 });
  const [keyboard, setKeyboard] = useState(false);
  // 키보드로 편집 위치를 옮긴다.
  function moveCursor(event) {
    if (!enabled || free || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Backspace") { event.preventDefault(); onUndo(); return; }
    const direction = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
    if (!direction && event.key !== "Enter") return;
    event.preventDefault();
    setKeyboard(true);
    if (!direction) {
      if (!event.repeat) onPoint(cursor);
      return;
    }
    const step = (event.shiftKey ? .05 : .01) / view.z;
    const next = (position, delta) => Math.max(0, Math.min(1, position + step * delta));
    setCursor(current => ({ x: next(current.x, direction[0]), y: next(current.y, direction[1]) }));
  }
  return <div className="cut-square">
    <div ref={frame} className="cut-frame" data-active={enabled} data-pan={moving}
      role="application" aria-label="저금통 본체 선택 영역" tabIndex={enabled && !free ? 0 : undefined}
      aria-description="방향키로 이동, Enter로 점 추가, Backspace로 취소, 영역 완성하기로 닫기" onKeyDown={moveCursor} onFocus={() => setKeyboard(true)} onBlur={() => setKeyboard(false)} onPointerDown={start} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <div ref={layer} style={{transform:`translate(${view.x*100}%,${view.y*100}%) scale(${view.z})`}}>
        {children}
        <svg viewBox="0 0 1 1" aria-hidden="true">
          {regions.map((r,i) => <polygon key={i} points={positions(r)}/>)}
          {points.length>1 && <polyline points={positions(points)}/>}
          {!free && points.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r={(i ? .009 : .016)/view.z}/>)}
        {keyboard && enabled && !free && <circle cx={cursor.x} cy={cursor.y} r={.015/view.z} style={{fill:"#fff",stroke:"#065f46",strokeWidth:.007/view.z}}/>}
        </svg>
      </div>
    </div>
    {enabled && <div className="cut-zoom">
      <button type="button" aria-label="축소" disabled={view.z===1} onClick={()=>setView(zoom(view,1/1.3))}>−</button>
      <button type="button" aria-label="원래 크기로" onClick={()=>{setView(reset);setPan(false)}}>{Math.round(view.z*100)}%</button>
      <button type="button" aria-label="확대" disabled={view.z===6} onClick={()=>setView(zoom(view,1.3))}>＋</button>
      {view.z>1 && <button type="button" aria-pressed={moving} onClick={()=>setPan(!moving)}>이동</button>}
    </div>}
  </div>;
}
