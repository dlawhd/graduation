// AI 이미지 생성에 사용할 스타일을 미리 보고 선택하게 한다.
import { useRef } from "react";
import { AI_STYLE_PREVIEWS } from "../aiStylePreviews.mjs";
import "../aiStudio.css";

/** 좁은 화면에서는 가로로 넘기고, 넓은 화면에서는 아홉 가지를 한눈에 비교한다. */
export default function AiStylePicker({ value, onChange, disabled = false }) {
  const strip = useRef(null);
  const current = AI_STYLE_PREVIEWS.find(style => style.id === value);
  // 키보드 입력에 따라 스타일 선택 위치를 바꾼다.
  function move(direction) {
    strip.current.scrollBy({ left: direction * strip.current.clientWidth * .8, behavior: "auto" });
  }
  return <div role="group" aria-label="AI 스타일 선택" className="ai-picker">
    <div className="flex items-center justify-between">
      <h3 className="font-black">스타일 선택</h3>
      <div className="ai-arrows">
        <button type="button" aria-label="앞 스타일 보기" onClick={() => move(-1)}>‹</button>
        <button type="button" aria-label="뒤 스타일 보기" onClick={() => move(1)}>›</button>
      </div>
    </div>
    <div className="ai-flowers" ref={strip}>
      {AI_STYLE_PREVIEWS.map(style => (
        <button type="button" key={style.id} aria-pressed={value === style.id} disabled={disabled}
          aria-label={style.title + " " + style.description} onClick={() => onChange(style.id)}>
          <span className="relative block overflow-hidden rounded-xl bg-[#fffaf1]">
            <img src={style.image} alt="" width="320" height="320" className="mx-auto aspect-square object-contain"/>
            {value === style.id && <span aria-hidden="true" className="ai-tick">✓</span>}
          </span>
          {style.title}
        </button>
      ))}
    </div>
    <p className="ai-description">{current?.description}</p>
  </div>;
}
