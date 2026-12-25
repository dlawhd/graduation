import { useId, useMemo, useState } from "react";
import JarDesignImage from "./JarDesignImage";

const FINISHES = [
  { mode: "OUTLINE", label: "테두리만", detail: "그리지 않은 곳으로 뒤의 풍경이 보여요." },
  { mode: "SOLID", label: "단색 채우기", detail: "고른 색 하나로 틀 안을 빈틈없이 채워요." },
  { mode: "GRADIENT", label: "그라데이션", detail: "위에서 아래로 두 가지 색이 부드럽게 이어져요." },
];

const panel = "mx-auto rounded-[30px] border border-[#e9ddcd] bg-[#fffcf6] p-4 text-[#354d3e] shadow-[0_14px_42px_#6347270d] sm:p-7";
const backStyle = "flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-bold hover:bg-[#f5efe5] focus-visible:outline-emerald-800";
const choiceStyle = "group flex items-center gap-3 rounded-[22px] border p-4 text-left transition hover:shadow-md focus-visible:outline-emerald-800 disabled:opacity-60 sm:flex-col sm:gap-4 sm:p-7 sm:text-center";

/** 틀 편집을 마친 뒤 사진을 담을지, 색만 입힐지 먼저 선택한다. */
function BodyChoice({ disabled, onBack, onFinish, onAddImage }) {
  return (
    <section aria-label="틀 사용 방식" className={panel + " max-w-2xl"}>
      <button type="button" autoFocus disabled={disabled} onClick={onBack} className={backStyle}>
        <span aria-hidden="true">←</span> 틀 수정하기
      </button>
      <h3 className="mb-6 mt-3 text-center text-xl font-black tracking-tight sm:text-2xl">틀을 어떻게 꾸밀까요?</h3>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
        <button type="button" aria-label="틀만 사용하기" className={choiceStyle + " border-[#d5dfce] bg-[#eff4e9] hover:border-[#749477]"} disabled={disabled} onClick={onFinish}>
          <svg aria-hidden="true" viewBox="0 0 120 100" className="w-16 shrink-0 sm:w-32">
            <ellipse cx="58" cy="88" rx="41" ry="5" fill="#d5e1cc"/>
            <path d="M54 84C23 84 7 58 21 34S73 7 92 26C108 41 98 55 84 55S67 61 74 70Q82 85 54 84Z" fill="#f6d7a9" stroke="#a97b52" strokeWidth="2"/>
            <circle cx="35" cy="38" r="8" fill="#de8774"/><circle cx="56" cy="28" r="8" fill="#f4ae43"/>
            <circle cx="77" cy="34" r="8" fill="#77997f"/><circle cx="34" cy="60" r="8" fill="#89acbd"/>
            <circle cx="56" cy="67" r="7" fill="#eff4e9" stroke="#bd9168" strokeWidth="2"/>
            <path d="M78 66 104 13Q109 7 111 14L86 70Z" fill="#74977d" stroke="#486d53" strokeWidth="2"/>
            <path d="M78 64Q67 64 66 85Q85 81 85 69Z" fill="#bc7956"/><path d="m78 63 9 5" stroke="#fff8e8" strokeWidth="6"/>
          </svg>
          <span><strong className="block text-base sm:text-lg">틀만 사용하기</strong>
            <span className="mt-1 block break-keep text-sm leading-relaxed text-[#526454]">테두리를 살리거나 좋아하는 색으로 채워요.</span>
          </span>
        </button>
        <button type="button" aria-label="사진 및 그림 추가하기" className={choiceStyle + " border-[#efdbc9] bg-[#fcf0e4] hover:border-[#c79168]"} disabled={disabled} onClick={() => onAddImage()}>
          <svg aria-hidden="true" viewBox="0 0 120 100" className="w-16 shrink-0 sm:w-32">
            <ellipse cx="60" cy="90" rx="42" ry="5" fill="#eedac4"/>
            <rect x="19" y="19" width="65" height="68" rx="5" transform="rotate(-13 50 53)" fill="#e7a388" stroke="#b97258" strokeWidth="2"/>
            <g transform="rotate(9 67 49)">
              <rect x="33" y="12" width="69" height="75" rx="5" fill="#fffdf6" stroke="#b18b69" strokeWidth="2"/>
              <rect x="39" y="18" width="57" height="52" rx="2" fill="#c6e0df"/>
              <circle cx="78" cy="33" r="9" fill="#ffca6a"/>
              <path d="M39 62Q53 29 77 59L96 70H39Z" fill="#95b692"/>
              <path d="M50 70Q78 48 96 50V70Z" fill="#517966"/>
              <path d="M54 7h27v12H54Z" fill="#f5d087" opacity=".85"/>
            </g>
          </svg>
          <span><strong className="block text-base sm:text-lg">사진 및 그림 추가하기</strong>
            <span className="mt-1 block break-keep text-sm leading-relaxed text-[#745e4e]">추억이 담긴 사진이나 직접 그린 그림을 넣어요.</span>
          </span>
        </button>
      </div>
      <button type="button" disabled={disabled} onClick={() => onAddImage("whole")}
        className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm font-bold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-emerald-800">
        <span aria-hidden="true" className="text-lg text-amber-600">✦</span> 그린 틀 전체를 AI로 꾸미기
      </button>
    </section>
  );
}

function ColorButton({ label, value, onChange }) {
  return (
    <label className="relative flex min-h-11 items-center gap-2 rounded-full border border-[#e9dfce] bg-white px-3 text-sm font-bold has-focus-visible:outline-2">
      <span className="size-6 rounded-full border border-black/10" style={{ backgroundColor: value }} />
      {label}
      <input type="color" value={value} onChange={event => onChange(event.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0"/>
    </label>
  );
}

/** 색을 고르는 중에는 원본 틀을 유지하고 투입구 설정으로 넘어갈 때만 마감을 전달한다. */
export default function JarBodyFinish({ body, disabled, onBack, onAddImage, onUseBody }) {
  const [editing, setEditing] = useState(false);
  const [mode, setMode] = useState(FINISHES.find(item => item.mode === body.fill?.mode)?.mode ?? "OUTLINE");
  const [color, setColor] = useState(body.fill?.color ?? "#f5b494");
  const [endColor, setEndColor] = useState(body.fill?.endColor ?? "#c291bc");
  const gradientId = useId();
  const preview = useMemo(() => ({
    ...body,
    fill: { mode, ...(mode !== "OUTLINE" && { color }), ...(mode === "GRADIENT" && { endColor }) },
  }), [body, mode, color, endColor]);

  if (!editing) {
    return <BodyChoice disabled={disabled} onBack={onBack} onFinish={() => setEditing(true)} onAddImage={onAddImage} />;
  }

  return (
    <section aria-label="틀 마감" className={panel + " max-w-4xl"}>
      <button type="button" autoFocus disabled={disabled} onClick={() => setEditing(false)} className={backStyle}>
        <span aria-hidden="true">←</span> 꾸미기 방식 다시 고르기
      </button>
      <div className="mt-3 grid items-center gap-5 md:grid-cols-2 md:gap-8">
        <div className="grid min-w-0 place-items-center overflow-hidden rounded-[24px] border border-[#eee6dc] bg-white">
          <div className="relative aspect-square w-full max-w-[min(100%,32svh)] p-2 md:max-w-none md:p-4">
            <JarDesignImage bodyStyle="CUSTOM" customBody={preview} allow3D centerCustomBody fillEmptyBody alt="마감을 적용한 틀 미리보기" viewDisabled={disabled} />
          </div>
        </div>
        <fieldset disabled={disabled} className="min-w-0">
          <legend className="text-xl font-black tracking-tight sm:text-2xl">틀 안을 어떻게 채울까요?</legend>
          <p className="mb-4 mt-1 text-sm text-[#766958]">직접 그린 선과 색은 그대로 두고 빈 곳만 채워요.</p>
          <div className="grid gap-2.5">
            {FINISHES.map(({ mode: id, label, detail }) => (
              <label key={id} className="flex cursor-pointer items-center gap-3 rounded-[19px] border border-[#e9dfce] bg-white p-3 transition hover:bg-[#fff7eb] has-checked:border-[#57806a] has-checked:bg-[#eff5e9] has-checked:shadow-[inset_0_0_0_1px_#57806a] has-focus-visible:outline-2 sm:px-4">
                <input type="radio" aria-label={label} aria-describedby={gradientId + id} name="body-finish" value={id} checked={mode === id} onChange={() => setMode(id)} className="sr-only" />
                <svg aria-hidden="true" viewBox="0 0 64 64" className="size-12 shrink-0 sm:size-14">
                  {id === "GRADIENT" && <linearGradient id={gradientId} x2="0%" y2="100%"><stop stopColor={color}/><stop offset="1" stopColor={endColor}/></linearGradient>}
                  <rect width="64" height="64" rx="16" fill="#f6e9d6"/>
                  <circle cx="42" cy="21" r="8" fill="#f3be62"/>
                  <path d="M0 40Q17 20 36 40L64 47Q64 64 48 64H16Q0 64 0 48Z" fill="#afc3a3"/>
                  <path d="M5 60Q32 30 64 34V48Q64 64 48 64H16Q9 64 5 60" fill="#7fa18c"/>
                  <path d="M32 52C25 46 10 36 10 24C10 12 25 10 32 20C39 10 54 12 54 24C54 36 39 46 32 52Z" fill={id === "OUTLINE" ? "none" : id === "SOLID" ? color : "url(#" + gradientId + ")"} stroke="#775947" strokeWidth="3"/>
                </svg>
                <span className="flex-1">
                  <strong className="block">{label}</strong>
                  <span id={gradientId + id} className="mt-1 block break-keep text-[13px] leading-5 text-[#716354]">{detail}</span>
                </span>
                <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border text-xs font-bold ${mode === id ? "border-[#42664e] bg-[#42664e] text-white" : "border-[#d8d1c6]"}`}>{mode === id && "✓"}</span>
              </label>
            ))}
          </div>
          {mode !== "OUTLINE" && <div className="mt-4 flex flex-wrap gap-3">
            <ColorButton label={mode === "GRADIENT" ? "위쪽 색" : "내부 색"} value={color} onChange={setColor}/>
            {mode === "GRADIENT" && <ColorButton label="아래쪽 색" value={endColor} onChange={setEndColor}/>}
          </div>}
          <button type="button" onClick={() => onUseBody(preview)} className="mt-5 min-h-12 w-full rounded-2xl bg-[#315e49] px-3 font-bold text-white shadow-sm hover:bg-[#234b38] disabled:opacity-60">
            {disabled ? "틀 저장 중…" : "투입구 설정하기 →"}
          </button>
        </fieldset>
      </div>
    </section>
  );
}
