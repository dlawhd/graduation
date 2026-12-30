// 그림의 어느 부분을 변환할지 고르고 결과를 비교하게 한다.
import FieldLetter from "../../onboarding/components/FieldLetter";
import { useEffect, useState } from "react";
import { customJarBody } from "../customJarBody.mjs";
import { coverPhotoFrame } from "../photoFraming.mjs";

import CustomJarBodyArtwork from "./CustomJarBodyArtwork";
import "../drawingScope.css";

const choices = [
  ["whole", "저금통 전체 변환", "테두리와 안쪽 그림을 함께 꾸며요."],
  ["inside", "안쪽 그림만 변환", "내가 그린 테두리는 그대로 남겨요."],
  ["original", "지금 모습 그대로", "AI 없이 내가 만든 그림을 사용해요."],
];

/** 그림판과 동일한 480 좌표계에서 사진 창만 자르고 추가한 획과 틀 장식을 합성한다. */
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
  }
  let inner;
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
      // 안쪽에 실제로 그려진 픽셀만 빛나도록 배경과 틀을 합치기 전에 마스크를 만든다.
      if (ctx.getImageData(0, 0, 480, 480).data.some((v, i) => i % 4 === 3 && v > 0)) inner = canvas.toDataURL();
    } finally { photo.close(); }
  }
  // 추가한 획은 기존 채색 위에, 업로드한 사진은 장식 아래에 놓는다.
  ctx.globalCompositeOperation = "destination-over";
  if (art && sourceMode === "DRAW") ctx.drawImage(art, 0, 0, 480, 480);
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
  return { file: new File([blob], "whole-drawing.png", {type:"image/png"}), inner, path: body.path };
}

/** 늦게 끝난 이전 합성이 새 사진을 덮지 않도록 입력이 일치하는 미리보기만 사용한다. */
export function useWholeDrawing(body, source, sourceMode) {
  const [result, setResult] = useState(null);
  // 미리보기 주소를 만들고 더 이상 쓰지 않는 주소를 해제한다.
  useEffect(() => {
    if (!body) { setResult(null); return; }
    let cancelled = false;
    let url;
    composeDrawing(body, source, sourceMode).then(image => {
      if (cancelled) return;
      url = URL.createObjectURL(image.file);
      setResult({ body, source, sourceMode, ...image, url });
    }).catch(() => {
      if (!cancelled) setResult({ body, source, sourceMode, error: true });
    });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [body, source, sourceMode]);
  return body && result?.body === body && result.source === source && result.sourceMode === sourceMode ? result : null;
}

/** 큰 미리보기와 카드에서 같은 그림과 영역 마스크를 사용한다. */
function Artwork({ body, source, composite, mode, large = false }) {
  const whole = mode === "whole";
  const mask = whole ? composite.url : composite.inner;
  return <div className="scope-art" data-mode={mode} aria-hidden="true">
    {whole ? <img src={composite.url} alt="" /> :
      <CustomJarBodyArtwork customBody={body} imageUrl={source} suppressShadow />}
    {mode !== "original" && mask && <span className="scope-light" style={{maskImage: 'url("' + mask + '")'}}/>}
    {whole && <svg viewBox="0 0 480 480" className="scope-trace">
      <path d={composite.path} pathLength="100" fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </svg>}
    {whole && <span className="scope-stars">{[0,1,2,3].map(i => <span key={i}>✦</span>)}</span>}
    {!large && mode === "original" && <span className="scope-pencil">✎</span>}
  </div>;
}

/** 선택은 클릭 또는 키보드로 확정한다. 마우스 미리보기는 저장할 범위를 바꾸지 않는다. */
export default function DrawingScope({ body, source, composite, value, onChange, saving, error, onContinue, practice = false }) {
  const [hover, setHover] = useState(null);
  const [play, setPlay] = useState(0);
  const mode = hover || value;
  const ready = Boolean(composite?.url && (!composite.inner || source));
  const art = { body, source, composite };
  const message = {
    whole: "내가 그린 작품이 새로운 모습으로 변신해요.",
    inside: "테두리는 그대로, 안쪽 그림만 바뀌어요.",
    original: "지금 이 모습도 충분히 사랑스러워요.",
  };
  return <section className="scope-review" aria-labelledby={practice ? "practice-tip" : "scope-title"}>
    {!practice && <header>
      <h1 id="scope-title">어디까지 꾸며볼까요?</h1>
      {ready && <FieldLetter topic="scope">{source && composite.inner ? null : "테두리까지 꾸미려면 전체 변환을, 원본을 쓰려면 ‘지금 모습 그대로’를 골라요."}</FieldLetter>}
    </header>}
    <div className="scope-layout">
      <figure>
        <figcaption>{practice ? "예시 저금통" : "내가 만든 저금통"}</figcaption>
        <div className="scope-stage" role="img" aria-label={message[mode]}>
          {ready ? <Artwork {...art} large mode={mode} key={mode + play}/> :
            <span role="status">{composite?.error ? "미리보기를 만들지 못했어요. 그림 수정하기에서 다시 확인해 주세요." : "그림을 준비하고 있어요…"}</span>}
        </div>
        <p>{message[mode]}</p>
      </figure>
      <div className="scope-actions">
        <fieldset disabled={saving} onMouseLeave={() => setHover(null)}>
          <legend className="sr-only">AI 변환 범위</legend>
          {choices.filter(([id]) => id !== "inside" || (source && composite?.inner)).map(([id, title, detail], i) =>
            <label key={id} style={{"--order": i}} data-current={value === id}
              onPointerEnter={event => { if (event.pointerType === "mouse" && !saving) setHover(id); }}
              onPointerLeave={() => setHover(null)}>
              <input type="radio" name={practice ? "practiceScope" : "drawingScope"} aria-label={title} checked={value === id}
                onKeyDown={() => setHover(null)} onChange={() => onChange(id)}
                onClick={() => setPlay(n => n + 1)}/>
              <span className="scope-thumb">{ready && <Artwork {...art} mode={id}/>}</span>
              <span className="scope-text"><strong>{title}</strong><span>{detail}</span></span>
              <span className="scope-mark" aria-hidden="true">{value === id && "✓"}</span>
            </label>)}
        </fieldset>
        <p className="scope-hint" aria-live="polite">{value === "original" ? "AI 변환 없이 투입구를 꾸며요." : value === "whole" ? "빛나는 영역을 한 장으로 합쳐요. 실제 결과는 스타일에 따라 달라져요." : "빛나는 부분만 변환해요. 실제 결과는 스타일에 따라 달라져요."}</p>
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
        {!practice && <button type="button" disabled={!ready || saving} onClick={onContinue}>
          {saving ? "그림을 저장하고 있어요…" : value === "original" ? "투입구 꾸미기" : "AI 스타일 고르기"} <span aria-hidden="true">→</span>
        </button>}
      </div>
    </div>
  </section>;
}
