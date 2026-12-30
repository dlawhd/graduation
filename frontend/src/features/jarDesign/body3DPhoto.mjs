// 평면에서 정한 사진 배치를 입체 모형 위에 재현한다.
import {body3DContainWindow} from "./body3DGeometry.mjs";
import {coverPhotoFrame, photoFrameStyle} from "./photoFraming.mjs";

/** 기존 사진 배치 공식을 그대로 사용해 3D 곡면에 입힐 480px 텍스처의 이미지/클립 영역을 계산한다. */
export function body3DPhotoLayout(profile,frame) {
  const w=profile.window,scale=profile.photoScale||1,cx=w.x+w.width/2,cy=w.y+w.height/2;
  const unscaled={...w,x:cx-w.width/scale/2,y:cy-w.height/scale/2,width:w.width/scale,height:w.height/scale};
  const fitted=frame?.fit==="CONTAIN"?body3DContainWindow(profile,frame):unscaled;
  const clip={x:cx+(fitted.x-cx)*scale,y:cy+(fitted.y-cy)*scale,width:fitted.width*scale,height:fitted.height*scale};
  const style=photoFrameStyle(frame||coverPhotoFrame(unscaled),fitted);
  if(!style||![clip.x,clip.y,clip.width,clip.height].every(Number.isFinite)||clip.width<=0||clip.height<=0)
    throw new Error("Invalid photo placement");
  const image={x:clip.x+parseFloat(style.left)/100*clip.width,y:clip.y+parseFloat(style.top)/100*clip.height,
    width:parseFloat(style.width)/100*clip.width,height:parseFloat(style.height)/100*clip.height};
  return {clip,image};
}

/** 사진 배치와 픽셀 스타일을 유지하며 로컬 Canvas 텍스처에 합성한다. */
export function drawBody3DPhoto(context,image,profile,frame,pixelated=false,artwork=null) {
  const layout=body3DPhotoLayout(profile,frame);
  context.clearRect(0,0,480,480);context.fillStyle="#ffffff";context.fillRect(0,0,480,480);
  // 사진 창 바깥과 그림의 투명한 부분에서 기존 채움과 외곽선을 볼 수 있도록 바탕부터 그린다.
  if (artwork) context.drawImage(artwork,0,0,480,480);
  if (frame?.fit === "CONTAIN") {
    context.fillStyle = "#fffdf8";
    context.beginPath();
    for (const polygon of profile.photoContours || [profile.photoOutline]) {
      polygon.forEach(({x,y}, i) => i ? context.lineTo(x,y) : context.moveTo(x,y));
      context.closePath();
    }
    context.fill("evenodd");
  }
  context.save();context.imageSmoothingEnabled=!pixelated;
  const c=layout.clip,r=layout.image;
  context.beginPath();context.rect(c.x,c.y,c.width,c.height);context.clip();
  context.drawImage(image,r.x,r.y,r.width,r.height);context.restore();
}
