// 사용자가 완성한 디자인을 불러와 표시하고 실패 시 다시 읽는다.
import { useEffect, useMemo, useState } from "react";
import { designImageRendering } from "../../jarDesign/imageRendering.mjs";
import { storedSlot } from "../../jarDesign/slotGeometry.mjs";
import JarDesignImage from "../../jarDesign/components/JarDesignImage";

/**
 * 최종 Jar의 커스텀 이미지와 저장된 투입구 위치를 모든 Jar 화면에서 똑같이 그린다.
 * 이미지 URL이 없거나 만료되면 기존 Theme Jar로 속이지 않고 명확한 오류 상태를 보여준다.
 */
export default function JarCustomDesignVisual({
  design,
  alt = "커스텀 저금통 디자인",
  className = "",
  imageClassName = "h-full w-full object-contain",
  onReload = null,
  allow3D = false,
  compact = false,
  centerCustomBody = false,
  viewControlsTarget = null,
  uprightRequest = null,
  frontViewRequest = 0,
  onImageLoad = null,
  onImageError = null,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [reloadError, setReloadError] = useState("");
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const slot = useMemo(() => storedSlot(design ?? {}), [design]);
  const bodyOnly = design?.designType === "BODY_ONLY";
  const customBody=useMemo(()=>design?.customBody?{...design.customBody,artworkUrl:design.bodyArtworkUrl||undefined}:null,[design?.customBody,design?.bodyArtworkUrl]);

  useEffect(() => {
    setImageFailed(false);
    setReloadError("");
  }, [design?.imageUrl, design?.bodyArtworkUrl]);

  /**
   * 만료된 Presigned URL은 Jar 상세를 조용히 다시 조회해 새 URL로 교체한다.
   * 성공해도 URL 문자열이 우연히 같을 수 있으므로 img key도 함께 바꿔
   * 브라우저가 이미지 요청을 다시 수행하도록 한다.
   */
  async function handleReload() {
    if (!onReload || isReloading) return;

    setIsReloading(true);
    setReloadError("");

    try {
      const reloaded = await onReload();

      if (!reloaded) {
        setReloadError("이미지를 다시 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }

      setImageFailed(false);
      setReloadAttempt((previous) => previous + 1);
    } catch {
      // 부모의 재조회 구현이 예외를 던져도 이미지 영역 안에서만 안내한다.
      setReloadError("이미지를 다시 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsReloading(false);
    }
  }

  if ((!design?.imageUrl && !bodyOnly) || imageFailed) {
    if (compact) {
      return <span className="grid aspect-square place-items-center text-center text-xs text-slate-600">미리보기 없음</span>;
    }

    return (
      <div className={`flex aspect-square flex-col items-center justify-center rounded-[28px] border border-dashed border-slate-300 bg-white/75 px-4 text-center text-xs font-bold leading-5 text-slate-500 ${className}`}>
        <p>
          디자인 이미지를 불러오지 못했어요.
          {!onReload && <><br />화면을 새로고침해 주세요.</>}
        </p>
        {onReload && (
          <>
            <button
              type="button"
              onClick={handleReload}
              disabled={isReloading}
              className="mt-3 rounded-full bg-violet-600 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-violet-700 disabled:cursor-wait disabled:bg-violet-300"
            >
              {isReloading ? "새 이미지 불러오는 중..." : "이미지 다시 불러오기"}
            </button>
            {reloadError && (
              <p className="mt-2 text-[11px] leading-4 text-rose-500" role="status">
                {reloadError}
              </p>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className={`relative aspect-square overflow-visible bg-transparent ${className}`}>
      <JarDesignImage
        key={`${design.imageTextureUrl || design.imageUrl}-${reloadAttempt}`}
        imageUrl={design.imageUrl}
        fillEmptyBody={bodyOnly}
        imageTextureUrl={design.imageTextureUrl}
        bodyArtworkTextureUrl={design.bodyArtworkTextureUrl}
        bodyStyle={design.bodyStyle}
        customBody={customBody}
        photoFrame={design.photoFrame}
        alt={alt}
        className={imageClassName}
        imageRendering={designImageRendering(design.aiStyle)}
        onImageLoad={onImageLoad}
        onImageError={() => { setImageFailed(true); onImageError?.(); }}
        allow3D={allow3D}
        centerCustomBody={centerCustomBody}
        viewControlsTarget={viewControlsTarget}
        uprightRequest={uprightRequest}
        slot={slot}
        frontViewRequest={frontViewRequest}
      />
    </div>
  );
}
