// 돼지 저금통의 외형과 인형 표면을 그릴 이미지를 준비한다.
import { CELL, INSET } from "../plush/friends.mjs";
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
// 선택한 모양에 맞는 투입구 위치를 추천한다.
export function recommendedSlot(body, withPhoto) {
  if (body?.friend) return body.friend.slots[Number(withPhoto)];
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

// 사진은 뷰어에서 별도 재질로 처리한다. 공통 원화만 캐싱하고 실패한 작업은 재시도를 허용한다.
const textures = new Map();
// 인형 표면을 표현할 그림을 준비한다.
function plushTexture(body, withPhoto) {
  const key = body.id + ":" + withPhoto;
  if (!textures.has(key)) {
    textures.set(key, composePlush(body, withPhoto).catch(error => {
      textures.delete(key);
      throw error;
    }));
  }
  return textures.get(key);
}

// 원본 그림을 그리기에 사용할 수 있도록 읽는다.
async function decode(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

// 캔버스의 그리기 영역을 준비하고 화면에 표시할 그림을 구성한다.
async function composePlush(body, withPhoto) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=480;
  const ctx=canvas.getContext("2d");
  let nose;
  if (body.friend) {
    const pose = Number(withPhoto);
    const sheet = await decode(new URL(`../plush/${body.friend.key}.webp`, import.meta.url).href);
    const size = 480 - 2 * INSET;
    ctx.drawImage(sheet, pose*CELL, 0, CELL, CELL, INSET, INSET, size, size);
    nose = body.friend.noses[pose];
  } else {
    const pose = pigPose(withPhoto);
    const [pig,hat] = await Promise.all([pose.src,crown].map(decode));
    ctx.drawImage(pig,...pose.rect);
    ctx.translate(pose.cx,pose.cy);
    ctx.rotate(pose.angle*Math.PI/180);
    ctx.drawImage(hat,-pose.size/2,-pose.size/2,pose.size,pose.size);
    nose = pose.nose;
  }
  const points=silhouette(ctx.getImageData(0,0,480,480).data);
  // 회전 시 윤곽 안의 빈 픽셀이 검게 보이지 않도록 옆면 색으로 받친다.
  ctx.resetTransform();
  ctx.globalCompositeOperation="destination-over";
  ctx.fillStyle=body.friend ? body.colors.base : "#ee9c9e";
  ctx.fillRect(0,0,480,480);
  return {points,artworkUrl:canvas.toDataURL("image/webp",.94),nose};
}

// 인형 외형을 미리보기에 사용할 수 있도록 준비한다.
export async function preparePlush(body,bodyOnly,framed = !bodyOnly) {
  // 빈 액자도 액자 원화를 사용한다. 사진이 없으면 3D 사진 돔은 계속 생략한다.
  const {nose,points,artworkUrl}=await plushTexture(body,framed);
  const window=!framed ? {x:180,y:183,width:120,height:100,radius:35} : body.window;
  return {body:{...body,window,bodyOnly,framed,nose}, customBody:{
    color:body.colors.base,points,artworkUrl,photoContours:[preparedPhotoContour(window)]
  }};
}
