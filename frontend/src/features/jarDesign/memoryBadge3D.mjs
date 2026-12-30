// 입체 저금통 표면에 장식 배지를 맞춰 그린다.
import { CanvasTexture, Color, Mesh, MeshStandardMaterial, Raycaster, SRGBColorSpace, Vector3 } from "three";
import { bodyWorldPoint, BODY_3D_DEPTH } from "./body3DGeometry.mjs";
import { imageOnlyGeometry } from "./imageOnly3D.mjs";
import { slotDimensions } from "./slotGeometry.mjs";

// 앱의 배지 원화만 복제한다. 편지를 받을 때 잠깐 나타나는 그림과 불꽃은 제외한다.
async function badgeImage(svg) {
  const copy = svg.cloneNode(false);
  copy.setAttribute("width", "256");
  copy.setAttribute("height", "256");
  const body = svg.querySelector("[data-body]");
  copy.append(body.cloneNode(true));
  const actions = body.querySelectorAll("[data-act]");
  copy.querySelectorAll("[data-act]").forEach((part, i) => {
    const style = getComputedStyle(actions[i]);
    if (style.opacity === "0") part.remove();
    else if (style.transform !== "none") {
      part.style.transformBox = style.transformBox;
      part.style.transformOrigin = style.transformOrigin;
      part.style.transform = style.transform;
    }
  });
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await image.decode();
  return image;
}

// 이미지 전용 저금통의 윤곽 추출기를 재사용해 배지 안의 구멍과 분리된 장식도 보존한다.
function badgeMesh(image) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, 128, 128);
  const geometry = imageOnlyGeometry(ctx.getImageData(0, 0, 128, 128));
  const color = new Color().setRGB(...geometry.userData.sideColor, SRGBColorSpace);
  canvas.width = canvas.height = 256;
  ctx.fillStyle = color.getStyle();
  ctx.fillRect(0, 0, 256, 256);
  ctx.drawImage(image, 0, 0, 256, 256);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const face = new MeshStandardMaterial({ map, color: 0xc6c6c6, roughness: .62, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .32 });
  const rim = new MeshStandardMaterial({ color, roughness: .5 });
  return new Mesh(geometry, [face, rim]);
}

// 실제 표면에 수직으로 광선을 쏴서 이마와 사진 창처럼 높이가 다른 부분에도 배지를 밀착시킨다.
export function placeBadge(mesh, slot, body) {
  const { x, y } = bodyWorldPoint({ x: slot.centerX, y: slot.centerY });
  const { width } = slotDimensions(slot.sizeRatio, slot.slotStyle);
  // 회전 전 좌표로 측정한다. 기존 버퍼와 재질은 공유하고 측정용 객체는 장면에 추가하지 않는다.
  const surface = new Mesh(body.geometry, body.material);
  const ray = new Raycaster(new Vector3(x,y,2), new Vector3(0,0,-1));
  // 장식 표면의 입체 높이를 계산한다.
  const height = (dx,dy) => {
    ray.ray.origin.set(x+dx,y+dy,2);
    return ray.intersectObject(surface,false)[0]?.point.z;
  };
  const r = width * .62;
  const left=height(-r,0), right=height(r,0), top=height(0,r), bottom=height(0,-r);
  const nearby=[left,right,top,bottom].filter(Number.isFinite);
  const base=height(0,0) ?? (nearby.length ? Math.max(...nearby) : BODY_3D_DEPTH/2);
  const slope=(low,high)=>Math.max(-.85,Math.min(.85,((high??base)-(low??base))/(2*r)));
  const normal=new Vector3(-slope(left,right),-slope(bottom,top),1).normalize();
  mesh.quaternion.setFromUnitVectors(new Vector3(0,0,1),normal);
  mesh.scale.set(width,width,width*.36/mesh.geometry.userData.extrusionDepth);
  mesh.position.set(x,y,base+width*.11/normal.z);
}

/** 한 뷰어에서 선택한 배지 하나만 유지한다. 회전이나 위치 이동 때는 텍스처를 다시 만들지 않는다. */
export function createBadgeLayer(group, schedule) {
  let key, mesh, pending = false, version = 0, previousSlot, previousGeometry;
  // 이전에 그린 입체 장식을 정리한다.
  function clear() {
    version++;
    pending = false;
    if (!mesh) return;
    group.remove(mesh);
    mesh.geometry.dispose();
    mesh.material[0].map.dispose();
    mesh.material.forEach(material => material.dispose());
    mesh = null;
  }
  // 선택한 배지를 입체 저금통에 반영한다.
  function update(slot, body, element) {
    const geometry = body.geometry;
    if (!geometry.attributes.position) return;
    if (geometry === previousGeometry && key === slot?.slotStyle &&
        slot?.centerX === previousSlot?.centerX && slot?.centerY === previousSlot?.centerY &&
        slot?.sizeRatio === previousSlot?.sizeRatio) return;
    previousSlot = slot;
    previousGeometry = geometry;
    if (key !== slot?.slotStyle) {
      clear();
      key = slot?.slotStyle;
      const svg = element?.querySelector("svg[data-memory-badge]");
      if (svg) {
        pending = true;
        const request = version;
        badgeImage(svg).then(image => {
          if (request !== version) return;
          mesh = badgeMesh(image);
          group.add(mesh);
          previousGeometry = null;
        }).catch(() => {
          // SVG 디코딩을 지원하지 않는 환경에서는 기존 평면 배지를 유지한다.
        }).finally(() => {
          if (request !== version) return;
          pending = false;
          schedule();
        });
      }
    }
    if (mesh) placeBadge(mesh, slot, body);
  }
  return { update, dispose: clear, get pending() { return pending; }, get mesh() { return mesh; } };
}
