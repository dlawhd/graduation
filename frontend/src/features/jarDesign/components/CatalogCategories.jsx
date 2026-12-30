// 모양 목록을 종류별로 좁히는 선택 메뉴를 표시한다.
import { Link, useLocation } from "react-router-dom";

/** 동물과 클래식은 저장하는 정보가 달라 각 제작 화면의 기존 주소를 유지한다. */
export default function CatalogCategories({ classic = false }) {
  const { pathname, search, state } = useLocation();
  const next = new URLSearchParams(search);
  if (classic) next.delete("classic");
  else next.set("classic", "SPRING");
  const target = pathname === "/jars/design/new" ? "?" + next : "/jars/design/new?catalog=1";
  return (
    <nav aria-label="준비된 모양 종류" className="my-6 flex w-fit gap-1 rounded-full bg-white/80 p-1 shadow-sm">
      {["동물", "클래식"].map((label, index) => {
        const active = classic === (index === 1);
        const style = "inline-flex min-h-11 items-center rounded-full px-7 font-bold ";
        return active
          ? <span key={label} aria-current="page" className={style + "bg-emerald-800 text-white"}>{label}</span>
          : <Link key={label} className={style + "text-emerald-900 hover:bg-emerald-50"}
              to={target} state={state}>{label}</Link>;
      })}
    </nav>
  );
}
