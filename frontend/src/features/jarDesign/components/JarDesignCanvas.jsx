// 그림판에 사용자 입력을 그리며 선택 영역과 실행 취소 기록을 관리한다.
import { askUser } from "../../../components/userFeedback";
import { bodyRasterBounds } from "../bodyDrawingBounds.mjs";
import { useEffect, useRef, useState } from "react";
import { BRUSHES, BODY_BRUSHES, BRUSH_DESCRIPTIONS, SHAPES, constrainShape, drawBrushStroke, drawingPoint, drawShape, floodFill, hasDrawingPixels, sampledColor } from "../drawingTools.mjs";
import { CHARACTER_SHAPES } from "../characterShapes.mjs";
import BrushSwatch from "./BrushSwatch";
import StudioIcon from "./StudioIcon";
import StudioPickerDialog from "./StudioPickerDialog";
import ShapeSelectionDialog from "./ShapeSelectionDialog";
import StudioColorDialog from "./StudioColorDialog";
import { fillPaintedBody, paintedBodyOutline } from "../bodyPainting.mjs";
import { basicBodyOutline, customJarBody } from "../customJarBody.mjs";
import { insetBodyContours } from "../bodyContours.mjs";

const CANVAS_SIZE = 480;
const BODY_BOUNDS = bodyRasterBounds(CANVAS_SIZE);
const HISTORY_LIMIT = 25;
const BODY_TEMPLATES = [["ROUND", "둥근 틀"], ["JAR", "병 모양 틀"], ["SQUARE", "네모 틀"]];
const ALL_SHAPES = [...SHAPES, ...CHARACTER_SHAPES];
const TOOLS = [["pen", "펜"], ["eraser", "지우개"], ["shapes", "도형"], ["fill", "채우기"], ["eyedropper", "스포이드"], ["text", "텍스트"], ["select", "선택"]];
const COLORS = ["#1e293b", "#64748b", "#ffffff", "#ef4444", "#fb7185", "#f97316", "#fbbf24", "#a3e635", "#22c55e", "#14b8a6", "#38bdf8", "#3b82f6", "#8b5cf6", "#d946ef", "#f9a8d4", "#92400e"];
const controlClass = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-emerald-50 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40";

/**
 * 사용자가 Jar 원본을 직접 그리는 480×480 Canvas다.
 * 완료 버튼을 누를 때만 PNG Blob을 부모에게 전달해 불필요한 변환·업로드를 막는다.
 * 도형은 드래그 중 미리보기하고 완료된 작업만 최대 25단계로 보관한다.
 * BODY 모드는 닫힌 테두리 안쪽을 사진 공간으로 읽고 완료된 작업만 기존 좌표 계약으로 변환한다.
 */
export default function JarDesignCanvas({ disabled, onConfirm, onDirtyChange, purpose = "IMAGE", bodyValue, bodyStatus, onBodyChange, onWorkingChange, workshopLayout = false, initialCanvas = null, onSnapshot, transparentOutput = false }) {
  const snapshotCallback = useRef(onSnapshot);
  snapshotCallback.current = onSnapshot;
  const isBody = purpose === "BODY";
  const studioLayout = workshopLayout;
  const availableTools = isBody ? TOOLS.slice(0, 4) : TOOLS;
  const availableBrushes = isBody ? BODY_BRUSHES : BRUSHES;
  const basicShapes = isBody ? SHAPES.filter(([id]) => id !== "line") : SHAPES;
  const canvasRef = useRef(null), gestureRef = useRef(null), historyRef = useRef([]), indexRef = useRef(0);
  const exportingRef = useRef(false), selectionRef = useRef(null);
  const restoringBody = useRef(false);
  const publishedBody = useRef(bodyValue);
  const [historyState, setHistoryState] = useState({ index: 0, count: 1 });
  const [tool, setTool] = useState("pen"), [brush, setBrush] = useState("pen"), [shape, setShape] = useState(isBody ? "characterCat" : "rectangle");
  const [picker, setPicker] = useState("");
  // 작은 화면에서는 그림 공간을 우선하고, 글자·선택 도구의 필수 설정은 바로 펼친다.
  const [brushSize, setBrushSize] = useState(isBody ? 24 : 8), [brushColor, setBrushColor] = useState(isBody ? bodyValue?.color || "#d7e9df" : "#334155");
  const [fillColor, setFillColor] = useState("#f9a8d4"), [opacity, setOpacity] = useState(100), [fill, setFill] = useState(false);
  const [textValue, setTextValue] = useState(""), [fontSize, setFontSize] = useState(32), [fontBold, setFontBold] = useState(true);
  const [zoom, setZoom] = useState(1), [grid, setGrid] = useState(false), [selection, setSelection] = useState(null);
  const [hasDrawing, setHasDrawing] = useState(false), [drawing, setDrawing] = useState(false);
  const [exporting, setExporting] = useState(false), [error, setError] = useState("");
  const [restoring, setRestoring] = useState(Boolean(initialCanvas));
  const locked = disabled || drawing || exporting || restoring;

  // 이전 그림을 지우고 현재 설정으로 캔버스를 다시 그린다.
  useEffect(() => {
    const context = canvasRef.current.getContext("2d", { willReadFrequently: true });
    if (initialCanvas) {
      // 미완성 틀도 좌표로 다시 해석하지 않고 원래 픽셀부터 복구한다. 초기 빈 그림은 저장하지 않는다.
      let cancelled = false;
      restoringBody.current = true;
      const image = new Image();
      image.onload = () => {
        if (cancelled) return;
        context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE); context.drawImage(image, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        const snapshot = context.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        historyRef.current = [snapshot]; indexRef.current = 0;
        setHistoryState({ index: 0, count: 1 });
        setHasDrawing(isBody ? snapshot.data.some((n, i) => i % 4 === 3 && n >= 48) : hasDrawingPixels(snapshot.data, transparentOutput));
        restoringBody.current = false; setRestoring(false);
      };
      image.onerror = () => { if (!cancelled) setError("저장한 그림판을 복구하지 못했어요. 새로고침 후 다시 확인해 주세요."); };
      image.src = initialCanvas;
      return () => { cancelled = true; };
    }
    if (isBody) renderBody(context, bodyValue);
    historyRef.current = [context.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE)];
    if (isBody) setHasDrawing(Boolean(bodyValue?.points?.length));
  }, []);

  // 기본 틀 선택과 점 편집만 Canvas로 가져온다. 자신의 좌표 갱신을 다시 그려 이력을 잃지 않는다.
  // 점 편집 화면에서 움직이는 동안에는 숨긴 Canvas를 매번 복사하지 않고 돌아올 때 반영한다.
  useEffect(() => {
    if (!isBody || disabled || bodyValue === publishedBody.current || gestureRef.current) return;
    publishedBody.current = bodyValue;
    renderBody(canvasRef.current.getContext("2d"), bodyValue);
    setBrushColor(bodyValue?.color || "#d7e9df"); setError(""); saveHistory(false);
  }, [bodyValue, disabled]);

  useEffect(() => () => onWorkingChange?.(false), [onWorkingChange]);

  /** 저장된 기본 틀도 테두리만 그려 사용자가 원할 때 내부를 채울 수 있게 한다. */
  function renderBody(context, value) {
    restoringBody.current = false;
    setRestoring(false);
    context.clearRect(0, 0, 480, 480);
    if (!value?.points?.length) return;
    if(value.artworkUrl) {
      restoringBody.current = true;
      setRestoring(true);
      const image=new Image();image.crossOrigin="anonymous";
      image.onload=()=>{
        if(publishedBody.current!==value || gestureRef.current) return;
        try {
          context.clearRect(0,0,480,480);context.drawImage(image,0,0,480,480);
          historyRef.current=[context.getImageData(0,0,480,480)];indexRef.current=0;syncHistory(false);
          restoringBody.current = false;
          setRestoring(false);
        } catch { setError("저장한 테두리를 편집할 수 없어요. 새로고침 후 다시 확인해 주세요. 기존 테두리는 유지돼요."); }
      };
      image.onerror=()=>{
        if(publishedBody.current === value) setError("저장한 테두리를 불러오지 못했어요. 새로고침 후 다시 확인해 주세요. 기존 테두리는 유지돼요.");
      };
      image.src=value.artworkUrl;return;
    }
    context.beginPath(); value.points.forEach((p, i) => i ? context.lineTo(p.x * 480, p.y * 480) : context.moveTo(p.x * 480, p.y * 480));
    context.closePath(); context.strokeStyle = value.color; context.lineWidth = 8;
    context.lineJoin = "round"; context.stroke();
  }

  function publishBody(value) { publishedBody.current = value; onBodyChange?.(value); }

  // 실행 취소와 다시 실행 가능 여부를 맞춘다.
  function syncHistory(publish = true) {
    const snapshot = historyRef.current[indexRef.current];
    setHistoryState({ index: indexRef.current, count: historyRef.current.length });
    const drawn = isBody ? snapshot.data.some((n, i) => i % 4 === 3 && n >= 48) : hasDrawingPixels(snapshot.data, transparentOutput);
    // 포인터 이동마다 변환하지 않는다. 완료한 획·실행 취소·지우기에서 현재 한 장만 저장한다.
    const savedCanvas = snapshotCallback.current && drawn ? canvasRef.current.toDataURL("image/png") : null;
    if (isBody) {
      setHasDrawing(drawn);
      // 외곽선 계산은 완료한 획/실행 취소에서만 한다. 움직이는 동안에는 픽셀 미리보기만 갱신한다.
      if (publish) {
        const result=paintedBodyOutline(snapshot,brushColor,{encloseInterior:true});
        if(!result.error) {
          // 내부에 떠 있는 꾸밈은 사진 창의 구멍이 아니다. 원본 PNG에 함께 보존한다.
          const paintedContours=insetBodyContours(result.value.points,snapshot.data);
          const contours=paintedContours.length?paintedContours:insetBodyContours(result.value.points);
          if(contours.length) {
            result.value.photoContours=contours;
            // 획이 끝난 뒤에만 PNG를 만든다. 사진 원본과 별도로 보관해 색/굵기/질감을 다음 단계에 전달한다.
            result.value.artworkUrl=savedCanvas || canvasRef.current.toDataURL("image/png");
          } else {
            // 픽셀 경계를 안전하게 표현할 수 없으면 다른 구멍으로 바꾸지 않는다. 그림/실행 취소 이력은 유지한다.
            result.error="사진을 담을 안쪽 공간을 계산하지 못했어요. 너무 좁은 부분을 넓히거나 내부 선을 줄여주세요.";
            result.value.points=[];
          }
        }
        setError(result.error);publishBody(result.value);
      }
      snapshotCallback.current?.(savedCanvas);
      return;
    }
    setHasDrawing(drawn);
    onDirtyChange?.(true, drawn);
    snapshotCallback.current?.(savedCanvas);
  }

  /** 실행 취소 뒤 새로 그리면 이전 분기의 이력을 버리고 이미지 메모리도 제한한다. */
  function saveHistory(publish = true) {
    if (isBody) clearBodyMargins();
    const snapshot = canvasRef.current.getContext("2d").getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const previous = historyRef.current[indexRef.current];
    if (snapshot.data.every((value, index) => value === previous.data[index])) { if (isBody) syncHistory(publish); return; }
    historyRef.current = historyRef.current.slice(0, indexRef.current + 1);
    historyRef.current.push(snapshot);
    if (historyRef.current.length > HISTORY_LIMIT + 1) historyRef.current.shift();
    indexRef.current = historyRef.current.length - 1; syncHistory(publish);
  }

  /** SVG 좌표 계약과 같은 1% 여백을 유지한다. putImageData는 clip을 무시하므로 마지막에 정리한다. */
  function clearBodyMargins() {
    const ctx = canvasRef.current.getContext("2d");
    const { left, top, right, bottom } = BODY_BOUNDS;
    ctx.clearRect(0, 0, CANVAS_SIZE, top); ctx.clearRect(0, bottom, CANVAS_SIZE, CANVAS_SIZE - bottom);
    ctx.clearRect(0, top, left, bottom - top); ctx.clearRect(right, top, CANVAS_SIZE - right, bottom - top);
  }

  /** 도구 색 선택은 다음 획에만 적용한다. 기존 픽셀/대표 틀 색/실행 취소 이력은 변경하지 않는다. */
  function chooseColor(color) {
    setBrushColor(color);
  }

  function clearSelection() { selectionRef.current = null; setSelection(null); }
  // 저장한 작업 기록에서 이전 또는 다음 상태를 불러온다.
  function moveHistory(delta) {
    if (locked) return;
    const index = indexRef.current + delta;
    if (index < 0 || index >= historyRef.current.length) return;
    clearSelection(); indexRef.current = index;
    canvasRef.current.getContext("2d").putImageData(historyRef.current[index], 0, 0); syncHistory();
  }

  /** 포인터 좌표를 CSS 크기와 무관한 실제 480×480 좌표로 바꾼다. */
  function getCanvasPoint(event) {
    const p = drawingPoint(event.clientX, event.clientY, canvasRef.current.getBoundingClientRect(), CANVAS_SIZE);
    return isBody ? { x: Math.max(BODY_BOUNDS.left, Math.min(BODY_BOUNDS.right - 1, p.x)), y: Math.max(BODY_BOUNDS.top, Math.min(BODY_BOUNDS.bottom - 1, p.y)) } : p;
  }

  // 입력에 사용할 그리기 도구를 전환한다.
  function chooseTool(value) {
    clearSelection(); setTool(value); setError("");
    setPicker(value === "pen" || value === "shapes" ? (picker === value ? "" : value) : "");
  }

  /** 터치·펜·마우스를 하나의 Pointer Event 경로로 처리한다. */
  function startDrawing(event) {
    if (disabled || restoringBody.current || exportingRef.current || gestureRef.current || event.button !== 0 || !event.isPrimary) return;
    // 드래그 도중 도구 패널 높이가 바뀌면 Canvas 위치가 움직여 좌표가 튄다. 패널은 유지한다.
    event.preventDefault(); canvasRef.current.focus({ preventScroll: true }); setError("");
    const point = getCanvasPoint(event), context = canvasRef.current.getContext("2d");
    if (tool === "eyedropper") { setBrushColor(sampledColor(context, point)); setTool("pen"); return; }
    if (tool === "fill") {
      const image = context.getImageData(0, 0, 480, 480);
      if ((isBody ? fillPaintedBody : floodFill)(image, point.x, point.y, brushColor)) { context.putImageData(image, 0, 0); saveHistory(); }
      return;
    }
    if (tool === "text") {
      if (!textValue.trim()) { setError("위 입력란에 글자를 적은 뒤 캔버스에서 놓을 곳을 눌러주세요."); return; }
      context.save(); context.fillStyle = brushColor; context.globalAlpha = opacity / 100;
      context.font = (fontBold ? "700 " : "400 ") + fontSize + "px sans-serif"; context.textBaseline = "top";
      context.fillText(textValue, Math.min(point.x, Math.max(0, 480 - context.measureText(textValue).width)), Math.min(point.y, 480 - fontSize), 480);
      context.restore(); saveHistory(); return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const selected = selectionRef.current;
    const moving = tool === "select" && selected && point.x >= selected.x && point.x <= selected.x + selected.w && point.y >= selected.y && point.y <= selected.y + selected.h;
    if (!moving) clearSelection();
    const initial = context.getImageData(0, 0, 480, 480);
    gestureRef.current = { pointerId: event.pointerId, start: point, last: point, points: [point],
      base: initial, initial, moving, selected };
    if (moving) {
      const selectionCanvas = document.createElement("canvas");
      selectionCanvas.width = selected.w;
      selectionCanvas.height = selected.h;
      selectionCanvas.getContext("2d").putImageData(selected.image, 0, 0);
      gestureRef.current.selectionCanvas = selectionCanvas;
    }
    setDrawing(true); onWorkingChange?.(true);
    // 클릭만 해도 점을 찍는다. 지우개는 픽셀을 지워 아래 레이어가 보이게 한다.
    if (tool === "pen" || tool === "eraser") paintStroke(context, gestureRef.current);
  }

  // 현재 펜의 색과 굵기로 획을 그린다.
  function paintStroke(context, gesture) {
    context.putImageData(gesture.base, 0, 0);
    context.save();
    if (tool === "eraser") context.globalCompositeOperation = "destination-out";
    drawBrushStroke(context, gesture.points, { brush: tool === "eraser" ? "pen" : brush,
      color: tool === "eraser" ? "#ffffff" : brushColor, size: brushSize, opacity: isBody || tool === "eraser" ? 1 : opacity / 100, silhouette: isBody });
    context.restore(); if (isBody) clearBodyMargins();
  }

  // 포인터 위치에 맞춰 선택한 도구를 적용한다.
  function draw(event) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const context = canvasRef.current.getContext("2d"), point = getCanvasPoint(event);
    if (tool === "pen" || tool === "eraser") {
      if (Math.hypot(point.x - gesture.last.x, point.y - gesture.last.y) > .5) {
        // 획이 길어져도 질감 도구의 재그리기 비용에 상한을 둔다.
        if (gesture.points.length >= 2048) { gesture.base = context.getImageData(0, 0, 480, 480); gesture.points = [gesture.last]; }
        gesture.points.push(point);
      }
      paintStroke(context, gesture);
    } else if (tool === "shapes") {
      // 매번 시작 이미지를 복원해 도형 미리보기의 잔상이 남지 않게 한다.
      context.putImageData(gesture.base, 0, 0); context.save();
      context.strokeStyle = brushColor; context.fillStyle = isBody ? brushColor : fillColor; context.lineWidth = brushSize;
      context.lineCap = "round"; context.lineJoin = "round"; context.globalAlpha = isBody ? 1 : opacity / 100;
      drawShape(context, shape, gesture.start, event.shiftKey ? constrainShape(gesture.start, point) : point, !isBody && fill); context.restore();
      if (isBody) clearBodyMargins();
    } else if (tool === "select") {
      if (gesture.moving) {
        const s = gesture.selected;
        const next = { ...s, x: Math.round(Math.max(0, Math.min(480 - s.w, s.x + point.x - gesture.start.x))),
          y: Math.round(Math.max(0, Math.min(480 - s.h, s.y + point.y - gesture.start.y))) };
        context.putImageData(gesture.base, 0, 0); context.clearRect(s.x, s.y, s.w, s.h);
        context.drawImage(gesture.selectionCanvas, next.x, next.y); setSelection(next); gesture.nextSelection = next;
      } else setSelection(selectionBounds(gesture.start, point));
    }
    gesture.last = point;
  }

  // 선택된 부분을 감싸는 사각형을 계산한다.
  function selectionBounds(start, end) {
    return { x: Math.floor(Math.min(start.x, end.x)), y: Math.floor(Math.min(start.y, end.y)),
      w: Math.floor(Math.abs(end.x - start.x)), h: Math.floor(Math.abs(end.y - start.y)) };
  }

  // 입력 중인 획을 마무리한다.
  function stopDrawing(event, cancel = false) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const context = canvasRef.current.getContext("2d");
    if (cancel) { context.putImageData(gesture.initial, 0, 0); clearSelection(); }
    else {
      draw(event);
      if (tool === "select") {
        const s = gesture.moving ? gesture.nextSelection : selectionBounds(gesture.start, gesture.last);
        if (s?.w > 0 && s?.h > 0) { const next = { ...s, image: context.getImageData(s.x, s.y, s.w, s.h) }; selectionRef.current = next; setSelection(next); }
        else clearSelection();
      }
      saveHistory();
    }
    gestureRef.current = null; setDrawing(false); onWorkingChange?.(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  // 현재 선택한 부분을 그림에서 지운다.
  function deleteSelection() {
    if (locked || !selectionRef.current) return;
    const { x, y, w, h } = selectionRef.current, ctx = canvasRef.current.getContext("2d");
    ctx.clearRect(x, y, w, h); clearSelection(); saveHistory();
  }

  /** 사용자의 그림을 모두 지운다. 실행 취소로 복구할 수 있다. */
  async function clearCanvas() {
    if (locked || !await askUser("그림 전체를 지울까요? 실행 취소로 되돌릴 수 있어요.")) return;
    clearSelection(); const context = canvasRef.current.getContext("2d");
    context.clearRect(0, 0, 480, 480);
    saveHistory();
  }

  /** 회전과 반전은 복사본을 그려 원본 픽셀 손실 없이 한 번의 실행 취소로 복구한다. */
  function transformCanvas(kind) {
    if (locked) return;
    clearSelection(); const copy = document.createElement("canvas"); copy.width = 480; copy.height = 480;
    copy.getContext("2d").drawImage(canvasRef.current, 0, 0);
    const ctx = canvasRef.current.getContext("2d");
    ctx.clearRect(0, 0, 480, 480);
    ctx.save(); ctx.translate(240, 240);
    if (kind === "rotate") ctx.rotate(Math.PI / 2); else ctx.scale(-1, 1);
    ctx.drawImage(copy, -240, -240); ctx.restore(); saveHistory();
  }

  // 편집 단축키를 해당 도구 동작에 연결한다.
  function handleKey(event) {
    if (locked || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && ["z", "y"].includes(key)) { event.preventDefault(); moveHistory(key === "y" || event.shiftKey ? 1 : -1); }
    else if (key === "delete" || key === "backspace") { event.preventDefault(); deleteSelection(); }
    else if (key === "escape") { clearSelection(); setPicker(""); }
    else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      const shortcuts = { b: "pen", e: "eraser", g: "fill", i: "eyedropper", t: "text", s: "select" };
      if (shortcuts[key] && availableTools.some(([id]) => id === shortcuts[key])) chooseTool(shortcuts[key]);
    }
  }

  /** Canvas 내용을 서버가 받는 실제 PNG Blob으로 변환한다. */
  function exportDrawing(download = false) {
    if (!hasDrawing || locked || exportingRef.current) return;
    exportingRef.current = true; setExporting(true); setError("");
    let output = canvasRef.current;
    // 편집 중에는 빈 부분을 투명하게 유지한다. 틀이 없는 그림과 기존 준비된 모양은 흰 종이로 내보낸다.
    if (!transparentOutput) {
      output = document.createElement("canvas");
      output.width = output.height = CANVAS_SIZE;
      const context = output.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      context.drawImage(canvasRef.current, 0, 0);
    }
    output.toBlob((blob) => {
      exportingRef.current = false; setExporting(false);
      if (!blob) { setError("그림을 변환하지 못했어요. 다시 시도해 주세요."); return; }
      if (download) {
        const url = URL.createObjectURL(blob), anchor = document.createElement("a");
        anchor.href = url; anchor.download = "memory-jar-drawing.png"; anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else { onConfirm(new File([blob], "jar-design-drawing.png", { type: "image/png" })); onDirtyChange?.(false); }
    }, "image/png");
  }

  const help = isBody ? { pen: "펜으로 닫힌 테두리를 그려주세요. 색을 바꿔도 이미 그린 부분은 그대로예요.", eraser: "드래그해서 외형을 다듬어요. 테두리가 끊어지면 펜으로 다시 이어주세요.", shapes: "캐릭터나 기본 도형을 고르고 드래그하세요. 속이 빈 테두리로 만들며, 원하면 채우기로 색을 넣을 수 있어요.", fill: "선택한 색으로 누른 공간만 채워요. 이미 칠한 곳도 같은 색의 연결된 부분만 바뀌어요." }[tool]
    : { pen: `자유롭게 그려보세요. 펜 버튼을 누르면 ${BRUSHES.length}가지 질감을 고를 수 있어요.`, eraser: "드래그해서 지워요. 굵기로 지우개 크기를 조절하세요.", shapes: "누른 채로 드래그해서 그려요. Shift를 누른 채 그리면 가로와 세로 길이가 같아져요.", fill: "색칠할 닫힌 영역을 누르세요. 현재 펜 색으로 채워요.", eyedropper: "그림에서 가져올 색을 누르세요. 펜으로 자동 전환돼요.", text: "글자를 입력하고 그림 위에서 놓을 곳을 누르세요.", select: "영역을 선택하고 안쪽을 끌어 이동해요. Delete로 삭제, Esc로 선택 해제." }[tool];
  const helpId = isBody ? "body-drawing-help" : "drawing-help";
  const [showBrush, setShowBrush] = useState(false);
  const bodyToolboxHelp = isBody && studioLayout;
  const errorMessage = error && <p role="alert" className={`studio-canvas-error text-rose-600 ${bodyToolboxHelp ? "text-xs leading-5" : "px-4 pb-4 text-sm"}`}>{error}</p>;
  const toolHelp = <details className={bodyToolboxHelp ? "text-xs text-slate-600" : "max-w-sm text-sm text-slate-600"}>
    <summary className="min-h-11 cursor-pointer py-3 font-bold">선택한 도구 사용법</summary>
    <p id={helpId} className="leading-6">{help}</p>
    {!studioLayout && !isBody && <p className="mt-1 text-xs text-slate-500">480 × 480px PNG로 저장할 수 있어요. Ctrl+Z로 최대 25단계까지 되돌리고 Ctrl+Shift+Z로 다시 실행할 수 있어요.</p>}
  </details>;
  return (
    <section onKeyDown={handleKey} className={studioLayout ? "body-studio-canvas" : "overflow-hidden rounded-[24px] border border-emerald-100 bg-white shadow-sm"} aria-label={isBody ? "저금통 틀 그림판" : "그림판"}>
      <div className="studio-canvas-heading flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50 to-pink-50 p-4">
        <div><p className="text-[10px] font-black tracking-[.2em] text-emerald-500">MEMORY ATELIER</p><h3 className="mt-1 font-black text-slate-800">{studioLayout ? "그림판" : isBody ? "내 손으로 만드는 틀 그림판" : "작은 상상이 시작되는 그림판"}</h3></div>
        <div className="flex gap-1.5">
          <button type="button" className={controlClass} title="실행 취소 (Ctrl+Z)" aria-label="실행 취소" disabled={locked || historyState.index === 0} onClick={() => moveHistory(-1)}><StudioIcon name="undo" size={18} /></button>
          <button type="button" className={controlClass} title="다시 실행 (Ctrl+Shift+Z)" aria-label="다시 실행" disabled={locked || historyState.index === historyState.count - 1} onClick={() => moveHistory(1)}><StudioIcon name="redo" size={18} /></button>
          {!isBody && <button type="button" className={controlClass} title="PNG 저장" aria-label="PNG 내려받기" disabled={locked || !hasDrawing} onClick={() => exportDrawing(true)}><StudioIcon name="download" size={18} /></button>}
          <button type="button" className={controlClass} title="전체 지우기" aria-label="전체 지우기" disabled={locked || !hasDrawing} onClick={clearCanvas}><StudioIcon name="trash" size={18} /></button>
        </div>
      </div>
      <fieldset disabled={locked} className="studio-tools border-b border-slate-100 p-3 sm:p-4">
        <legend className="sr-only">그리기 도구</legend>
        {studioLayout && <>
          <h4 className="mb-3 text-sm font-black text-slate-800">그리기 도구</h4>
        </>}
        <div className={"studio-quick-tools grid gap-1.5 " + (studioLayout && !isBody ? "grid-cols-3" : "grid-cols-4 " + (isBody ? "" : "sm:grid-cols-7"))}>
          {availableTools.map(([value, label]) => <button key={value} type="button" aria-pressed={tool === value} aria-expanded={["pen", "shapes"].includes(value) ? picker === value : undefined} onClick={() => chooseTool(value)} className={"flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold transition " + (tool === value ? "bg-emerald-600 text-white shadow-md shadow-emerald-200" : "bg-slate-50 text-slate-600 hover:bg-emerald-50")}><StudioIcon name={value} />{label}{["pen", "shapes"].includes(value) ? " ⌄" : ""}</button>)}
        </div>
        {picker === "pen" && <StudioPickerDialog title="어떤 펜으로 그릴까요?" description="펜을 고르면 선택 창이 닫혀요." onClose={() => setPicker("")}><div className="grid grid-cols-2 gap-3" role="group" aria-label="전체 펜 종류">{availableBrushes.map(([value, label]) => <button key={value} type="button" disabled={locked} aria-label={label} aria-pressed={brush === value} onClick={() => { if (locked) return; setBrush(value); setPicker(""); }} className={controlClass + " min-h-28 flex-col px-2 " + (brush === value ? "ring-2 ring-emerald-500" : "")}><BrushSwatch brush={value} color={brushColor} silhouette={isBody}/>{label}<span className="text-[11px] font-normal leading-5 text-slate-500">{BRUSH_DESCRIPTIONS[value]}</span></button>)}</div></StudioPickerDialog>}
        {picker === "shapes" && <ShapeSelectionDialog basicShapes={basicShapes} characters={CHARACTER_SHAPES} templates={isBody ? BODY_TEMPLATES : undefined} selectedShape={tool === "shapes" ? shape : ""} disabled={locked} tone={studioLayout ? "mint" : "violet"} onClose={() => setPicker("")} onSelect={value => {
          if (locked) return;
          if (isBody && BODY_TEMPLATES.some(([kind]) => kind === value)) {
            // 기본 틀은 기존 외곽선 변경 경로를 써서 실행 취소 이력에도 남긴다.
            onBodyChange(basicBodyOutline(value, bodyValue?.color));
          } else {
            clearSelection();
            setShape(value);
          }
          setError("");
          setPicker("");
        }}/>}
        <div className="studio-tool-options">
        <button type="button" className="brush-options-toggle" aria-expanded={showBrush} onClick={() => setShowBrush(!showBrush)}><span aria-hidden="true" className="mr-2 inline-block size-4 rounded-full border align-middle" style={{ background: brushColor }} />색상 · 굵기 {brushSize}px{!isBody && " · 불투명도 " + opacity + "%"} {showBrush ? "−" : "+"}</button>
        <div data-brush-open={showBrush} className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-600">{isBody ? "도구 색" : "펜 색"}</span><button type="button" aria-label="사용자 지정 색상" aria-haspopup="dialog" aria-expanded={picker === "color"} onClick={() => setPicker("color")} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold text-slate-600"><span aria-hidden="true" className="h-8 w-10 rounded-lg border border-slate-300" style={{background:brushColor}}/>크게 선택</button>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="색상 팔레트">{COLORS.slice(0, 6).map((color) => <button key={color} type="button" aria-label={"색상 " + color} aria-pressed={brushColor === color} onClick={() => chooseColor(color)} className={"h-7 w-7 rounded-full border border-slate-300 " + (brushColor === color ? "ring-2 ring-emerald-500 ring-offset-2" : "")} style={{ backgroundColor: color }} />)}</div>
        </div>
        {picker === "color" && <StudioColorDialog color={brushColor} disabled={locked} onClose={() => setPicker("")} onSelect={color => { if (locked) return; chooseColor(color); setPicker(""); }}/>}
          <div data-brush-open={showBrush} className={"mt-4 grid gap-3 " + (studioLayout ? "" : "sm:grid-cols-2")}>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-600">굵기<input aria-label="도구 굵기" type="range" min="1" max="64" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} className="min-w-12 flex-1 accent-emerald-600" /><span className="w-9 tabular-nums">{brushSize}px</span></label>
          {!isBody && <label className="flex items-center gap-2 text-xs font-bold text-slate-600">불투명도<input aria-label="불투명도" type="range" min="10" max="100" value={opacity} disabled={tool === "eraser" || tool === "fill"} onChange={(event) => setOpacity(Number(event.target.value))} className="min-w-12 flex-1 accent-emerald-600" /><span className="w-9 tabular-nums">{opacity}%</span></label>}
        </div>
        {tool === "shapes" && !isBody && <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600"><span>{ALL_SHAPES.find(([v]) => v === shape)?.[1]}</span><label className="flex items-center gap-2"><input type="checkbox" checked={fill} onChange={(event) => setFill(event.target.checked)} disabled={shape === "line"} className="accent-emerald-600" />내부 채우기</label><label className="flex items-center gap-2">채움 색<input type="color" value={fillColor} onChange={(event) => setFillColor(event.target.value)} aria-label="도형 채움 색" className="h-8 w-9" /></label></div>}
        {tool === "text" && <div className="mt-3 flex flex-wrap gap-2"><input aria-label="그림에 넣을 글자" placeholder="여기에 글자를 입력하세요" maxLength={60} value={textValue} onChange={(e) => setTextValue(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-emerald-200 px-3 py-2 text-sm" /><select aria-label="글자 크기" value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className={controlClass}>{[16, 24, 32, 48, 64, 80].map((s) => <option key={s} value={s}>{s}px</option>)}</select><button type="button" aria-pressed={fontBold} onClick={() => setFontBold(!fontBold)} className={controlClass}>굵게 {fontBold ? "✓" : ""}</button></div>}
        {tool === "select" && <button type="button" disabled={locked || !selection} onClick={deleteSelection} className={controlClass + " mt-3"}>선택 영역 삭제</button>}
        </div>
        {studioLayout && <div className="studio-tool-help mt-4 border-t border-slate-200 pt-4">
          {isBody && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold leading-5 text-emerald-800">{bodyStatus}</p>}
          {isBody && errorMessage && <div className="mt-2">{errorMessage}</div>}
          {toolHelp}
        </div>}
      </fieldset>
      <div className="studio-canvas-toolbar flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2">
        <span className="text-xs font-bold text-emerald-700">{tool === "pen" ? BRUSHES.find(([v]) => v === brush)?.[1] : tool === "shapes" ? ALL_SHAPES.find(([v]) => v === shape)?.[1] : TOOLS.find(([v]) => v === tool)?.[1]}</span>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={controlClass} aria-label="오른쪽으로 90도 회전" disabled={locked || !hasDrawing} onClick={() => transformCanvas("rotate")}><StudioIcon name="rotate" size={16} /></button>
          <button type="button" className={controlClass} aria-label="좌우 반전" disabled={locked || !hasDrawing} onClick={() => transformCanvas("flip")}><StudioIcon name="flip" size={16} /></button>
          <button type="button" className={controlClass} aria-label="격자 표시" aria-pressed={grid} onClick={() => setGrid(!grid)}><StudioIcon name="grid" size={16} /></button>
          <select aria-label="캔버스 확대" disabled={locked} className={controlClass} value={zoom} onChange={(e) => setZoom(Number(e.target.value))}><option value="1">화면 맞춤</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select>
        </div>
      </div>
      <div className="studio-canvas-paper max-h-[650px] overflow-auto bg-[#edeaf3] p-3 sm:p-5">
        <div className="relative mx-auto shadow-md" style={{ width: (zoom * 100) + "%", maxWidth: zoom === 1 ? 560 : undefined, aspectRatio: "1" }}>
          <canvas ref={canvasRef} width={480} height={480} tabIndex={0} onPointerDown={startDrawing} onPointerMove={draw} onPointerUp={(event) => stopDrawing(event)} onPointerCancel={(event) => stopDrawing(event, true)} onLostPointerCapture={(event) => stopDrawing(event, true)}
            className="block h-full w-full touch-none bg-white focus-visible:outline-2 focus-visible:outline-emerald-400" style={{ cursor: disabled ? "not-allowed" : tool === "select" ? "move" : "crosshair" }} aria-label={isBody ? "저금통 틀 캔버스" : "저금통 디자인 캔버스"} aria-describedby={helpId} />
          {grid && <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ backgroundImage: "linear-gradient(#7c3aed18 1px,transparent 1px),linear-gradient(90deg,#7c3aed18 1px,transparent 1px)", backgroundSize: "5% 5%" }} />}
          {selection && <div aria-hidden="true" className="pointer-events-none absolute border-2 border-dashed border-emerald-600 bg-emerald-200/10" style={{ left: (selection.x / 4.8) + "%", top: (selection.y / 4.8) + "%", width: (selection.w / 4.8) + "%", height: (selection.h / 4.8) + "%" }} />}
        </div>
      </div>
      {!bodyToolboxHelp && <div className="studio-canvas-footer flex flex-wrap items-center justify-between gap-3 p-4 [&>button]:ml-auto">
        {isBody && errorMessage}
        {!studioLayout && toolHelp}
        <button type="button" onClick={() => isBody ? onConfirm() : exportDrawing()} disabled={locked || !hasDrawing || (isBody && !customJarBody(bodyValue))} className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-black text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40">{isBody ? "이 틀 사용하기 →" : exporting ? "그림 변환 중..." : "미리보기 갱신 →"}</button>
      </div>}
      {!isBody && errorMessage}
    </section>
  );
}
