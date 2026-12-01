/** 로그인, 저금통 목록, 제작 화면에 같은 배경과 빛 번짐을 표시한다. */
export default function MemoryJarPageBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-[#eef8f5]">
      {/* 배경 장식 1: 왼쪽 위 큰 민트 블러 */}
      <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-emerald-200/50 blur-3xl" />

      {/* 배경 장식 2: 오른쪽 위 하늘색 블러 */}
      <div className="absolute right-0 top-0 h-80 w-80 rounded-full bg-cyan-200/40 blur-3xl" />

      {/* 배경 장식 3: 아래쪽 노란빛 블러 */}
      <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-amber-100/60 blur-3xl" />
    </div>
  );
}
