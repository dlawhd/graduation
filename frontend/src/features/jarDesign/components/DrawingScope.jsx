import { useEffect, useState } from "react";
import { customJarBody } from "../customJarBody.mjs";
import { coverPhotoFrame } from "../photoFraming.mjs";

const choices = [
  ["whole", "저금통 전체 변환", "테두리와 그림을 한 캐릭터로 만들어요."],
  ["inside", "안쪽 그림만 변환", "직접 그린 틀은 그대로 남겨요."],
];

/** 그림판과 동일한 480 좌표계에서 사진 창만 자르고 직접 그린 선은 맨 위에 남긴다. */
export async function composeDrawing(customBody, source, sourceMode) {
  const body = customJarBody(customBody);
  if (!body) throw new Error("틀을 확인해 주세요.");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const outline = new Path2D(body.path);
  const art = customBody.artworkUrl ? new Image() : null;
  if (art) {
    art.src = customBody.artworkUrl;
    await art.decode();
    // 채색된 틀 위에 추가 획을 얹고, 사진은 손그림 장식을 가리지 않도록 아래에 놓는다.
    if (sourceMode === "DRAW") ctx.drawImage(art, 0, 0, 480, 480);
  }
  if (source) {
    const photo = await createImageBitmap(source);
    try {
      const clip = new Path2D();
      for (const contour of body.photoContours) {
        contour.forEach(({x, y}, index) => index ? clip.lineTo(x, y) : clip.moveTo(x, y));
        clip.closePath();
      }
      ctx.save();
      ctx.clip(clip);
      const w = body.window;
      const frame = coverPhotoFrame(w);
      const side = Math.max(photo.width, photo.height);
      const scaleX = w.width / frame.width;
      const scaleY = w.height / frame.height;
      // 서버에서 정사각형으로 정규화할 때와 같은 위치에 가로/세로 사진을 놓는다.
      ctx.drawImage(photo, w.x + ((1 - photo.width / side) / 2 - frame.x) * scaleX,
        w.y + ((1 - photo.height / side) / 2 - frame.y) * scaleY,
        photo.width / side * scaleX, photo.height / side * scaleY);
      ctx.restore();
    } finally { photo.close(); }
  }
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff";
  ctx.fill(outline);
  ctx.globalCompositeOperation = "source-over";
  if (art) {
    if (sourceMode !== "DRAW") ctx.drawImage(art, 0, 0, 480, 480);
  } else {
    ctx.strokeStyle = customBody.color;
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.stroke(outline);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("합성 실패");
  return new File([blob], "whole-drawing.png", {type:"image/png"});
}

/** 늦게 끝난 이전 합성이 새 사진을 덮지 않도록 입력이 일치하는 미리보기만 사용한다. */
export function useWholeDrawing(body, source, sourceMode) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!body) { setResult(null); return; }
    let cancelled = false;
    composeDrawing(body, source, sourceMode).then(file => {
      if (!cancelled) setResult({ body, source, file });
    }).catch(() => {
      if (!cancelled) setResult({ body, source, error: true });
    });
    return () => { cancelled = true; };
  }, [body, source, sourceMode]);
  return body && result?.body === body && result.source === source ? result : null;
}

/** 두 그림의 어느 부분까지 AI가 바꿀지 선택하는 직접 만들기 전용 도구다. */
export default function DrawingScope({ value, onChange, disabled }) {
  return <fieldset disabled={disabled} className="mt-4 min-w-0 space-y-2">
    <legend className="mb-2 text-sm font-black text-[#214c3a]">AI 변환 범위</legend>
    {choices.map(([id, title, detail]) => (
      <label key={id} className={`flex cursor-pointer items-center gap-2 rounded-2xl border p-3 transition focus-within:ring-2 focus-within:ring-emerald-600 ${value === id ? "border-emerald-700 bg-emerald-50" : "border-stone-200 bg-[#fffdf8] hover:border-emerald-400"}`}>
        <svg viewBox="0 0 44 44" className="w-10 shrink-0" aria-hidden="true">
          <rect width="44" height="44" rx="14" fill={id === "whole" ? "#ffead8" : "#e4eaf9"}/>
          <path d="M22 35C-9 15 15 3 22 15C29 3 53 15 22 35Z" stroke={id === "whole" ? "#ad6041" : "#52698c"} fill={id === "whole" ? "#ffa77f" : "white"} strokeWidth="2"/>
          <path d="M22 15L24 21L30 23L24 25L22 31L20 25L14 23L20 21Z" fill={id === "whole" ? "#fff6cc" : "#728dd3"}/>
        </svg>
        <span className="flex-1 break-keep"><strong className="block text-sm text-emerald-950">{title}</strong>
          <span className="block text-xs leading-5 text-slate-600">{detail}</span></span>
        <input type="radio" name="drawingScope" aria-label={title} checked={value === id} onChange={() => onChange(id)} className="h-4 w-4 accent-emerald-800"/>
      </label>
    ))}
  </fieldset>;
}
