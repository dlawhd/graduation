// 저금통 뒤에 보일 풍경을 선택하게 한다.
import { JAR_SCENERY } from "../../jarDetail/scenery/jarScenery";

const BACKGROUNDS = [
  // 테마 기본 배경 선택지를 다시 열 때 이 항목을 복구한다.
  // { id: "", label: "테마 기본 배경" },
  ...JAR_SCENERY,
];

/** 저금통 만들기의 마지막 입력에서 상세 화면 배경을 고른다. */
export default function JarSceneryPicker({ value, onChange, disabled }) {
  return (
    <fieldset className="mt-6 min-w-0" disabled={disabled}>
      <legend className="text-sm font-black text-slate-700">저금통 배경</legend>
      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3">
        {BACKGROUNDS.map(({ id, label, preview }) => (
          <label
            key={id}
            className="relative grid min-w-0 cursor-pointer gap-2 rounded-xl border border-slate-200 bg-white p-2 text-sm font-bold text-slate-700 has-checked:border-emerald-700 has-checked:bg-emerald-50 has-focus-visible:outline-2 has-focus-visible:outline-emerald-700 has-disabled:cursor-default has-disabled:opacity-70"
          >
            <input
              className="sr-only"
              type="radio"
              name="scenery"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
            />
            {preview ? (
              <img className="aspect-[2/1] w-full rounded-lg object-cover object-[center_65%]" src={preview} alt="" loading="lazy" />
            ) : (
              <span className="aspect-[2/1] w-full rounded-lg bg-gradient-to-br from-rose-100 via-violet-50 to-emerald-100" aria-hidden="true" />
            )}
            <span className="flex flex-wrap items-center justify-between gap-x-2 px-1 pb-1">
              {label}
              {value === id && <span aria-hidden="true" className="text-xs text-emerald-800">선택됨</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
