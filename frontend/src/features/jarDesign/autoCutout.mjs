// 이미지 가장자리부터 배경을 찾아 외형 바깥 부분을 투명하게 만든다.
import { tracePixels } from "./tracePixels.mjs";
import { simplifyContour } from "./bodyContours.mjs";
import { CUTOUT_MAX_POINTS_PER_REGION, normalizeCutoutRegions } from "./cutoutGeometry.mjs";

/** 테두리와 연결된 비슷한 색만 지워 캐릭터 안쪽의 흰 눈이나 무늬를 남긴다. */
export function autoCutout({width, height, data}) {
  const size = width * height;
  if (!size || size > 480 * 480 || data.length !== size * 4) return [];
  // 가로·세로 사진에 붙은 투명 여백을 건너뛰고 실제 사진 테두리의 색을 조사한다.
  let left=width, top=height, right=-1, bottom=-1;
  for (let i=0;i<size;i++) {
    if (data[i*4+3]<24) continue;
    const x=i%width, y=Math.floor(i/width);
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  if (right<0) return [];
  const border = [];
  for (let x=left;x<=right;x++) border.push(top*width+x,bottom*width+x);
  for (let y=top+1;y<bottom;y++) border.push(y*width+left,y*width+right);
  const opaque = border.filter(i => data[i*4+3] >= 24);
  const color = [0,1,2].map(channel => opaque.map(i => data[i*4+channel]).sort((a,b) => a-b)[Math.floor(opaque.length/2)]);
  const matches = i => color.every((value,c) => Math.abs(data[i*4+c]-value) <= 34);
  // 배경색이 일정하지 않은 사진은 임의로 잘라내지 않는다.
  const paddedPhoto = (left===0 && right===width-1) || (top===0 && bottom===height-1);
  const solid = paddedPhoto && opaque.length > border.length * .9;
  if (solid && opaque.filter(matches).length < opaque.length * .7) return [];
  const pixels = data.slice();
  const queue = [];
  // 인접 픽셀이 제거 대상 배경과 이어지는지 검사한다.
  function visit(i) {
    if (pixels[i*4+3] >= 24 && matches(i)) {
      pixels[i*4+3] = 0;
      queue.push(i);
    }
  }
  if (solid) {
    border.forEach(visit);
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k];
      if (i >= width) visit(i-width);
      if (i < size-width) visit(i+width);
      if (i % width) visit(i-1);
      if (i % width < width-1) visit(i+1);
    }
  }
  if (!pixels.some((v,i) => i%4===3 && v>=24)) return [];
  const { paths } = tracePixels({width,height,data:pixels});
  const regions = [];
  for (const path of paths) {
    // 바깥쪽 경계만 저장한다. 서버의 여러 다각형은 합집합으로 처리된다.
    const area = path.reduce((sum,p,i) => {
      const q = path[(i+1)%path.length];
      return sum + p.x*q.y-p.y*q.x;
    },0)/2;
    if (area < size * .0004) continue;
    let tolerance = .95;
    let points = simplifyContour(path,tolerance);
    while (points.length > CUTOUT_MAX_POINTS_PER_REGION) points = simplifyContour(path,tolerance *= 1.5);
    if (points.length >= 3) regions.push(points.map(p => ({x:p.x/width,y:p.y/height})));
  }
  const normalized = normalizeCutoutRegions(regions);
  return normalized.length === regions.length ? normalized : [];
}

/** 편집기와 동일한 정사각형 좌표계에서 한 번만 분석한다. */
export function detectCutout(image) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 320;
  const ctx = canvas.getContext("2d");
  const scale = 320 / Math.max(image.naturalWidth,image.naturalHeight);
  const w = image.naturalWidth*scale, h = image.naturalHeight*scale;
  ctx.drawImage(image,(320-w)/2,(320-h)/2,w,h);
  return autoCutout(ctx.getImageData(0,0,320,320));
}
