// 저장한 디자인 그림을 화면에 표시한다.
import { recommendedSlot } from "../pig/pigArtwork.mjs";
import { useMemo } from "react";
import JarBodyArtwork from "./JarBodyArtwork";
import { getJarBody } from "../jarBodies.mjs";
import CustomJarBodyArtwork from "./CustomJarBodyArtwork";
import CustomJarBodyViewer from "./CustomJarBodyViewer";
import JarSlotOverlay from "./JarSlotOverlay";
import PreparedJarBodyViewer from "./PreparedJarBodyViewer";
import { supportsPrepared3D } from "../preparedBody3D.mjs";

/** 선택한 본체 안에 그림을 담고, 본체가 없는 이전 디자인은 원래 이미지 그대로 표시한다. */
export default function JarDesignImage({ bodyStyle, customBody, imageUrl, photoFrame, fillEmptyBody = false, previewEmptyFrame = false, alt, className = "h-full w-full", imageRendering = "auto", imageStyle, onImageLoad, onImageError, showDefaultSlot = false, allow3D = false, centerCustomBody = false, slot = null, frontViewRequest = 0, viewDisabled = false, viewerStageStyle, viewControlsTarget = null, uprightRequest = null, imageTextureUrl, bodyArtworkTextureUrl }) {
  const body = useMemo(() => getJarBody(bodyStyle, customBody), [bodyStyle, customBody]);
  const bodyOnly = fillEmptyBody && !imageUrl;
  const outlineOnly = !imageUrl && customBody?.fill?.mode === "OUTLINE";
  if (bodyStyle === "CUSTOM" && allow3D) {
    const savedSlot=slot || (showDefaultSlot ? body?.slot : null);
    // 직접 그린 틀의 좌우 여백이 달라도 저장된 그림과 투입구 좌표는 그대로 둔다.
    const offsetX = centerCustomBody && body ? 0.5 - body.slot.centerX : 0;
    return <CustomJarBodyViewer outlineOnly={outlineOnly} offsetX={offsetX} {...{customBody,imageUrl,photoFrame,imageStyle,imageRendering,className,frontViewRequest,imageTextureUrl,bodyArtworkTextureUrl,viewerStageStyle,viewControlsTarget,uprightRequest}} slot={savedSlot} disabled={viewDisabled}>
      <CustomJarBodyArtwork outlineOnly={outlineOnly} {...{customBody,imageUrl,photoFrame,alt,imageRendering,imageStyle,onImageLoad,onImageError}}/>
      {savedSlot && <JarSlotOverlay slot={savedSlot}/>}
    </CustomJarBodyViewer>;
  }
  if (bodyStyle === "CUSTOM" || body) {
    // 선택 전에는 입구를 만들지 않는다. 저장된 입구가 전달되면 기본 위치 대신 실제 좌표로 표시한다.
    const artworkProps={outlineOnly,customBody,bodyStyle,imageUrl,photoFrame,alt,className:slot ? "h-full w-full" : className,imageRendering,imageStyle,onImageLoad,onImageError,showDefaultSlot:!slot && showDefaultSlot};
    const artwork=bodyStyle === "CUSTOM" ? <CustomJarBodyArtwork {...artworkProps}/> : <JarBodyArtwork {...artworkProps} bodyOnly={bodyOnly} previewEmptyFrame={previewEmptyFrame} slot={slot}/>;
    const result=slot ? <div className={`relative ${className}`}>{artwork}{bodyStyle === "CUSTOM" && <JarSlotOverlay slot={slot}/>}</div> : artwork;
    if(allow3D && supportsPrepared3D(bodyStyle)) {
      return <PreparedJarBodyViewer {...{body,bodyOnly,previewEmptyFrame,imageUrl,photoFrame,imageStyle,imageRendering,className,frontViewRequest,viewerStageStyle,viewControlsTarget,uprightRequest,imageTextureUrl}} disabled={viewDisabled} slot={slot || (showDefaultSlot ? recommendedSlot(body,Boolean(imageUrl) || previewEmptyFrame) : null)}>{result}</PreparedJarBodyViewer>;
    }
    return result;
  }
  const image=<img src={imageUrl} alt={alt} draggable={false} className={`${slot?"h-full w-full":className} select-none object-contain`}
    style={{ ...imageStyle, imageRendering }} onLoad={onImageLoad} onError={onImageError} />;
  // 이미지 단독/이전 디자인도 이 컴포넌트가 입구를 한 번만 그린다. 부모는 중복 오버레이를 붙이지 않는다.
  const result=slot ? <div className={`relative ${className}`}>{image}<JarSlotOverlay slot={slot}/></div> : image;
  if(allow3D && imageUrl)return <CustomJarBodyViewer imageOnly {...{imageUrl,imageStyle,imageRendering,className,frontViewRequest,imageTextureUrl,viewerStageStyle,viewControlsTarget,uprightRequest,slot}} disabled={viewDisabled}>{result}</CustomJarBodyViewer>;
  return result;
}
