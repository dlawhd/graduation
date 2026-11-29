import { formatJarOpenTime } from "../utils/jarOpenTime.mjs";

/** 저금통이 열리는 시간을 한국 시간으로 안내한다. */
export default function OpeningPromise({ jar }) {
  const time = formatJarOpenTime(jar.openAt);
  if (!time) return null;
  return <section className="mt-7 w-full max-w-xl rounded-[24px] border border-emerald-100 bg-white/85 p-5 text-left shadow-sm" aria-label="우리의 오픈 약속">
    <h2 className="text-lg font-extrabold text-emerald-950">우리의 오픈 약속</h2>
    <p className="mt-2 text-sm text-slate-600">모두가 같은 시간에 함께 열어요.</p>
    <p className="mt-2 text-sm font-semibold text-slate-700">{time.replace("T", " ")} (한국 시간)</p>
  </section>;
}
