import { useId, useMemo } from "react";
import { customJarBody, customContainWindow } from "../customJarBody.mjs";
import { photoFrameStyle, coverPhotoFrame } from "../photoFraming.mjs";
import JarSlotOverlay from "./JarSlotOverlay";
import { BODY_3D_PHOTO_SCALE, body3DContainWindow } from "../body3DGeometry.mjs";

/** 직접 만든 외곽선 안에 사진을 표시한다. 장식 없는 틀이며 모든 화면에서 같은 좌표를 사용한다. */
export default function CustomJarBodyArtwork({ customBody, imageUrl, photoFrame, className="h-full w-full", alt="내가 만든 저금통", imageRendering, imageStyle, onImageLoad, onImageError, showDefaultSlot, outlineOnly = false, suppressShadow = false, photoOnly = false, renderProfile }) {
  const body=useMemo(()=>customJarBody(customBody),[customBody]);
  const clipId="body-photo-"+useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const whole=photoFrame?.fit === "CONTAIN";
  const fitted=useMemo(()=>body && whole
    ? (photoOnly && renderProfile?.photoSafe ? body3DContainWindow(renderProfile,photoFrame) : customContainWindow(body,photoFrame))
    : null,[body,whole,photoFrame,photoOnly,renderProfile]);
  if (!body) return null;
  // 3D의 몸통은 WebGL 곡면이 그린다. 평평한 SVG가 그 위를 덮지 않도록 사진 합성만 재사용한다.
  if (photoOnly && outlineOnly && !imageUrl) return null;
  const finish = imageUrl ? null : customBody.fill;
  const interiorPath = body.photoContours.map(poly =>
    "M" + poly.map(p => `${p.x / 480} ${p.y / 480}`).join("L") + "Z"
  ).join("");
  const rimId = clipId + "-rim";
  const rimClip = finish ? <svg width="0" height="0" aria-hidden="true" className="absolute">
    <defs><clipPath id={rimId} clipPathUnits="objectBoundingBox">
      <path clipRule="evenodd" d={"M0 0H1V1H0Z" + interiorPath} />
    </clipPath></defs>
  </svg> : null;
  const rimStyle = finish ? { clipPath: "url(#" + rimId + ")" } : undefined;
  // 틀을 만드는 동안에는 내부 채움/그림자를 생략한다. 사진이 들어오면 기존 사진 합성을 그대로 사용한다.
  if (outlineOnly && !imageUrl) return <div role="img" aria-label={alt} data-jar-body="CUSTOM" className={`relative isolate aspect-square ${className}`}>
    {rimClip}
    {customBody.artworkUrl?<img style={rimStyle} src={customBody.artworkUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full" onError={onImageError}/>:<svg viewBox="0 0 480 480" aria-hidden="true" className="absolute inset-0 h-full w-full">
      {/* 흰색이나 밝은 틀도 배경에서 구분되도록 색상 테두리 양쪽에 얇은 경계를 남긴다. */}
      <path d={body.path} fill="none" stroke="#5d7367" strokeWidth="10" strokeLinejoin="round"/>
      <path d={body.path} fill="none" stroke={customBody.color} strokeWidth="8" strokeLinejoin="round"/>
    </svg>}
  </div>;
  const gradientId = clipId + "-fill";
  const w=body.window;
  const photoWindow=fitted || w;
  // 3D 사진 판과 같은 경계로 자른다. 깊은 굴곡에서도 흰 사진 창이 몸통 밖으로 튀어나오지 않는다.
  const contours=photoOnly && renderProfile?.photoSafe?renderProfile.photoContours:body.photoContours;
  const clipPath=contours.map(poly=>"M"+poly.map(p=>`${p.x/480} ${p.y/480}`).join("L")+"Z").join("");
  return <div role="img" aria-label={alt} data-jar-body="CUSTOM" className={`relative isolate aspect-square ${className}`}>
    <svg width="0" height="0" aria-hidden="true" className="absolute"><defs><clipPath id={clipId} clipPathUnits="objectBoundingBox"><path d={clipPath}/></clipPath></defs></svg>
    {rimClip}
    {!photoOnly && (finish || !customBody.artworkUrl) && (
      <svg viewBox="0 0 480 480" aria-hidden="true" className="absolute inset-0 h-full w-full">
        {finish?.mode === "GRADIENT" && <defs><linearGradient id={gradientId} x2="0%" y2="100%">
          <stop offset="0%" stopColor={finish.color} />
          <stop offset="100%" stopColor={finish.endColor} />
        </linearGradient></defs>}
        {finish?.mode === "GLASS" && <defs><linearGradient id={gradientId} x2="68%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity=".7" />
          <stop offset="40%" stopColor={finish.color} stopOpacity=".27" />
          <stop offset="100%" stopColor={finish.color} stopOpacity=".62" />
        </linearGradient></defs>}
        {!suppressShadow && finish?.mode !== "GLASS" && <path d={body.path} fill="#334b3c" opacity=".08" transform="translate(0 5)" />}
        <path d={body.path}
          fill={finish?.mode === "SOLID" ? finish.color : finish ? "url(#" + gradientId + ")" : customBody.color}
          stroke={customBody.artworkUrl ? "none" : "#5d7367"} strokeWidth="2" strokeLinejoin="round" />
      </svg>
    )}
    {/* 원본 틀과 채운 색은 바탕에 놓고, 나중에 넣은 사진이나 그림을 위에 표시한다. */}
    {!photoOnly && customBody.artworkUrl && <img style={rimStyle} src={customBody.artworkUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full"
      onLoad={!imageUrl ? onImageLoad : undefined} onError={onImageError}/>}
    {imageUrl && <div className="absolute inset-0" style={{clipPath:`url(#${clipId})`, backgroundColor: whole ? "#fffdf8" : undefined}}><div className={`absolute overflow-hidden ${!whole && !customBody.artworkUrl ? "bg-white" : ""}`} style={{left:`${w.x/4.8}%`,top:`${w.y/4.8}%`,width:`${w.width/4.8}%`,height:`${w.height/4.8}%`,
      // 몸통 곡면에 맞춰 3D 사진 창만 같은 비율로 줄인다. 내부 사진의 위치/확대/전체 보기는 바꾸지 않는다.
      ...(photoOnly?{transform:`scale(${renderProfile?.photoScale||BODY_3D_PHOTO_SCALE})`,transformOrigin:"50% 50%"}:{})}}>
      <div className="absolute" style={{left:`${(photoWindow.x-w.x)/w.width*100}%`,top:`${(photoWindow.y-w.y)/w.height*100}%`,width:`${photoWindow.width/w.width*100}%`,height:`${photoWindow.height/w.height*100}%`}}>
        <img src={imageUrl} alt="" draggable={false} style={{...photoFrameStyle(photoFrame || coverPhotoFrame(w),photoWindow),...imageStyle,imageRendering}} onLoad={onImageLoad} onError={onImageError}/>
      </div>
    </div></div>}
    {showDefaultSlot && <JarSlotOverlay slot={body.slot}/>}
  </div>;
}
