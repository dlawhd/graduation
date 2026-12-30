// 로그인과 계정 복구 화면의 공통 제목 영역을 그린다.
import MemoryJarLogoIcon from "../icons/MemoryJarLogoIcon";

/** 가입과 계정 찾기의 브랜드 영역을 공유하고 재설정 단계는 자식으로 받는다. */
export default function AuthHeader({ title, children, steps }) {
  return (
    <div className="border-b border-slate-100 bg-gradient-to-br from-emerald-50 via-white to-violet-50 px-6 py-7 text-center sm:px-8 sm:py-8">

      {/* Memory Jar 아이콘 */}
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-white shadow-sm ring-1 ring-emerald-100">
        <MemoryJarLogoIcon className="h-12 w-12" />
      </div>

      <p className="mt-4 text-[11px] font-black uppercase tracking-[0.24em] text-emerald-600">
        Memory Jar
      </p>

      <h1 className="mt-2 text-2xl font-black tracking-[-0.04em] text-slate-900 sm:text-3xl">
        {title}
      </h1>

      <p className="mx-auto mt-3 max-w-md text-sm font-medium leading-6 text-slate-500">
        {children}
      </p>
      {steps}
    </div>
  );
}
