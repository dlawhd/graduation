import friend from "./friend.webp";
import frame from "./frame.webp";
import crown from "./crown.webp";
import { preparedPhotoContour } from "../preparedBody3D.mjs";

// 앱의 480 좌표계를 그대로 쓴다. 왕관은 중심과 각도를 공유해 2D와 3D에서 같은 곳에 놓인다.
export function pigPose(withPhoto) {
  return withPhoto
    ? { src:frame, rect:[54,9,378,425], cx:314, cy:49, size:82, angle:17, nose:[237,123,30,22,14] }
    : { src:friend, rect:[22,30,430,430], cx:351, cy:103, size:104, angle:24, nose:[210,190,36,26,16] };
}

export const crownUrl = crown;
export function recommendedSlot(body, withPhoto) {
  if (body?.id !== "PIG") return body?.slot;
  return { ...body.slot, centerX:withPhoto ? .477 : .473, centerY:withPhoto ? .132 : .192, pigSlot:withPhoto ? "frame" : "friend" };
}

// 투명한 털 끝의 작은 틈과 그림자는 건너뛰고 중심에서 각 방향의 외곽을 찾는다.
function silhouette(pixels) {
  const radii = Array.from({length:384}, (_,i)=>{
    const angle = i * Math.PI / 192;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let r=338;r>0;r--) {
      const x=Math.round(240+r*dx), y=Math.round(240+r*dy);
      if (x>=0 && y>=0 && x<480 && y<480 && pixels[(480*y+x)*4+3]>105)
        return r;
    }
    throw Error("Empty pig texture");
  });
  // 왕관 끝처럼 가느다란 장식도 인접한 두 꼭짓점 사이에서 잘리지 않게 한다.
  return Array.from({length:96},(_,i)=>{
    const angle=i*Math.PI/48;
    const radius=Math.max(...[-2,-1,0,1,2].map(delta=>radii[(4*i+delta+384)%384]))+1;
    return {x:.5+radius*Math.cos(angle)/480,y:.5+radius*Math.sin(angle)/480};
  });
}

// 사진은 기존 뷰어에서 별도 재질로 처리한다. 공유 캐시에는 공개된 본체 두 종류만 담는다.
const textures = new Map();
function pigTexture(withPhoto) {
  if (!textures.has(withPhoto)) {
    textures.set(withPhoto, composePig(withPhoto).catch(error=>{
      textures.delete(withPhoto);
      throw error;
    }));
  }
  return textures.get(withPhoto);
}

async function composePig(withPhoto) {
  const {src,rect,cx,cy,size,angle,nose}=pigPose(withPhoto);
  const [pig,hat]=await Promise.all([src,crown].map(async url=>{
    const image=new Image();
    image.src=url;
    await image.decode();
    return image;
  }));
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=480;
  const ctx=canvas.getContext("2d");
  ctx.drawImage(pig,...rect);
  ctx.translate(cx,cy);
  ctx.rotate(angle*Math.PI/180);
  ctx.drawImage(hat,-size/2,-size/2,size,size);
  const points=silhouette(ctx.getImageData(0,0,480,480).data);
  // 회전 시 윤곽 안의 빈 픽셀이 검게 보이지 않도록 옆면 색으로 받친다.
  ctx.resetTransform();
  ctx.globalCompositeOperation="destination-over";
  ctx.fillStyle="#ee9c9e";
  ctx.fillRect(0,0,480,480);
  return {points,artworkUrl:canvas.toDataURL("image/webp",.94),nose};
}

export async function preparePig(body,bodyOnly) {
  const {nose,points,artworkUrl}=await pigTexture(!bodyOnly);
  const window=bodyOnly ? {x:180,y:183,width:120,height:100,radius:35} : body.window;
  return {body:{...body,window,bodyOnly,nose}, customBody:{
    color:body.colors.base,points,artworkUrl,photoContours:[preparedPhotoContour(window)]
  }};
}
