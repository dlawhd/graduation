import { REED_LAKE, reedLakeUrl } from "../../jarDetail/scenery/jarScenery";

const BACKGROUNDS = [
  { id: "", label: "테마 기본 배경" },
  { id: REED_LAKE, label: "갈대 호수", image: reedLakeUrl },
];

/** 저금통 만들기의 마지막 입력에서 상세 화면 배경을 고른다. */
export default function JarSceneryPicker({ value, onChange, disabled }) {
  return (
    <fieldset className="mt-6 min-w-0" disabled={disabled}>
      <legend className="text-sm font-black text-slate-700">저금통 배경</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {BACKGROUNDS.map(({ id, label, image }) => (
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
            {image ? (
              <img className="aspect-[2/1] w-full rounded-lg object-cover object-[center_65%]" src={image} alt="" loading="lazy" />
            ) : (
              <span className="aspect-[2/1] w-full rounded-lg bg-gradient-to-br from-rose-100 via-violet-50 to-emerald-100" aria-hidden="true" />
            )}
            <span className="px-1 pb-1">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
