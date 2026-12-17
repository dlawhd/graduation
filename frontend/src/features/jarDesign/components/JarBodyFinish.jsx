import { useMemo, useState } from "react";
import JarDesignImage from "./JarDesignImage";

const FINISHES = [
  { mode: "OUTLINE", label: "테두리만", sample: "transparent" },
  { mode: "SOLID", label: "단색 채우기", sample: "#b2cbbb" },
  { mode: "GRADIENT", label: "그라데이션", sample: "linear-gradient(140deg, #aecbb8, #e9c1a7)" },
  { mode: "GLASS", label: "투명 유리", sample: "linear-gradient(140deg, #ecf9f5, #92bfac88)" },
];

/** 직접 그린 틀의 마감과 사진 추가 중 하나를 고르고 저장 전 결과를 보여준다. */
export default function JarBodyFinish({ body, disabled, onBack, onAddImage, onUseBody }) {
  const [mode, setMode] = useState(body.fill?.mode ?? "OUTLINE");
  const [color, setColor] = useState(body.fill?.color ?? body.color);
  const [endColor, setEndColor] = useState(body.fill?.endColor ?? "#e9c1a7");
  const preview = useMemo(() => ({
    ...body,
    fill: { mode, ...(mode !== "OUTLINE" && { color }), ...(mode === "GRADIENT" && { endColor }) },
  }), [body, mode, color, endColor]);

  return (
    <section aria-label="틀 사용 방식" className="mx-auto max-w-4xl rounded-[26px] border border-[#dce6dc] bg-[#fffefa] p-4 shadow-sm sm:p-6">
      <button type="button" autoFocus disabled={disabled} onClick={onBack} className="min-h-11 font-bold text-emerald-900">‹ 틀 수정하기</button>
      <div className="mt-3 grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-[20px] bg-[#eaf2eb] p-5" style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 24px, #fff7 24px 48px)" }}>
          <JarDesignImage bodyStyle="CUSTOM" customBody={preview} allow3D fillEmptyBody alt="마감을 적용한 틀 미리보기" viewDisabled={disabled} />
        </div>
        <div className="grid gap-4">
          <fieldset disabled={disabled}>
            <legend className="mb-2 text-lg font-black text-emerald-950">틀만 사용하기</legend>
            <div className="grid grid-cols-2 gap-2">
              {FINISHES.map(finish => (
                <label key={finish.mode} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-[#dce6dc] bg-white px-2 text-sm font-bold text-emerald-950 has-checked:border-emerald-700 has-checked:bg-emerald-50 sm:px-3">
                  <input type="radio" name="body-finish" checked={mode === finish.mode} onChange={() => setMode(finish.mode)} className="accent-emerald-800" />
                  <span aria-hidden="true" className="hidden size-4 shrink-0 rounded-md border border-emerald-700/40 sm:inline-block" style={{ background: finish.sample }} />
                  {finish.label}
                </label>
              ))}
            </div>
            {mode !== "OUTLINE" && <div className="mt-3 flex flex-wrap gap-4 text-sm font-bold text-emerald-950">
              <label className="flex items-center gap-2"><input type="color" value={color} onChange={event => setColor(event.target.value)} className="h-11 w-11 cursor-pointer" />{mode === "GLASS" ? "유리 색" : mode === "GRADIENT" ? "시작 색" : "내부 색"}</label>
              {mode === "GRADIENT" && <label className="flex items-center gap-2"><input type="color" value={endColor} onChange={event => setEndColor(event.target.value)} className="h-11 w-11 cursor-pointer" />끝 색</label>}
            </div>}
            <button type="button" onClick={() => onUseBody(preview)} className="mt-3 min-h-12 w-full rounded-xl bg-emerald-900 px-3 font-bold text-white disabled:opacity-60">
              {disabled ? "틀 저장 중…" : "이대로 투입구 설정"}
            </button>
          </fieldset>
          <button type="button" disabled={disabled} onClick={onAddImage} className="min-h-12 rounded-xl border border-emerald-700/40 bg-white px-3 font-bold text-emerald-900 disabled:opacity-60">
            사진·그림 추가하기 →
          </button>
        </div>
      </div>
    </section>
  );
}
