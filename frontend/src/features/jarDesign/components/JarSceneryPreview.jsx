// 선택한 풍경과 저금통을 함께 미리 보여 준다.
import { findJarScenery } from "../../jarDetail/scenery/jarScenery";

/** 제작 중에는 선택한 풍경의 정지 이미지 위에 기존 저금통 미리보기를 보여준다. */
export default function JarSceneryPreview({ sceneryId, children }) {
  const scenery = findJarScenery(sceneryId);

  return (
    <div className={scenery ? "relative isolate overflow-hidden rounded-[24px]" : "contents"} role={scenery ? "group" : undefined} aria-label={scenery ? `${scenery.label} 배경 미리보기` : undefined}>
      {scenery && <img
        src={scenery.image}
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover"
        style={{ objectPosition: `${scenery.phone * 100}% 66%` }}
        alt=""
      />}
      {children}
    </div>
  );
}
