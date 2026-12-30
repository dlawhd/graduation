// 개봉 여행의 창밖 풍경을 계절과 열차 진행에 맞춰 그린다.
import valley from "./valley.webp";
import village from "./village.webp";
import station from "./station.webp";
import trees from "./trees.webp";
import { smooth } from "../utils/jarOpening.mjs";

/** 한 번 디코딩한 그림을 이동시킨다. 일부 파일이 실패해도 창가와 개봉 버튼은 유지한다. */
export async function loadLandscape(signal) {
  return Promise.all([valley, village, station, trees].map(async url => {
    const image = new Image();
    image.src = url;
    let timer;
    const cancel = () => { image.removeAttribute("src"); };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      timer = setTimeout(cancel, 8000);
      await image.decode();
      return image;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }));
}

// 마을이 지나가는 경계에서 지형이 끊기지 않도록 양 끝을 거울처럼 이어 붙인다.
function scrollVillage(ctx, image, distance) {
  if (!image) return;
  const width = 1170;
  for (let i = Math.floor(distance / width); i <= Math.floor((distance + 900) / width); i++) {
    ctx.save();
    ctx.translate(i * width - distance, 390);
    if (i % 2) { ctx.translate(width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(image, 0, 0, width + 1, 390);
    ctx.restore();
  }
}

/** 모든 레이어를 같은 900 단위 좌표에 두고 이동 거리만 달리해 원근감을 준다. */
export function paintJourney(ctx, assets, progress, weights, time, name) {
  const [sky, fields, platform, trees] = assets;
  const [spring, summer, autumn, winter] = weights;
  const p = smooth(progress);
  ctx.save();
  ctx.scale(ctx.canvas.width / 900, ctx.canvas.height / 900);
  ctx.fillStyle = "#464775";
  ctx.fillRect(0, 0, 900, 900);
  if (sky) ctx.drawImage(sky, -280 + p * 260, 0, 1480, 740);
  // 해 질 무렵 볕이 약해지고, 같은 날에도 시간의 흐름이 보인다.
  const light = ctx.createLinearGradient(0, 0, 0, 720);
  light.addColorStop(0, "rgba(19,20,66," + (.12 + p * .56) + ")");
  light.addColorStop(.72, "rgba(255,230,174," + (.36 * (1 - p)) + ")");
  light.addColorStop(1, "transparent");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 900, 720);
  for (let i = 0; i < 6; i++) {
    const x = ((i * 303 + p * 355 + time * 2) % 1500) - 260, y = 145 + i * 37;
    ctx.save();
    ctx.translate(0, y * .84);
    ctx.scale(1, .16);
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, 125);
    cloud.addColorStop(0, "#ffdaac55");
    cloud.addColorStop(1, "transparent");
    ctx.fillStyle = cloud;
    ctx.fillRect(x - 125, y - 125, 250, 250);
    ctx.restore();
  }
  scrollVillage(ctx, fields, 1560 * (1 - p));
  const ground = ctx.createLinearGradient(0, 375, 0, 700);
  ground.addColorStop(0, "transparent");
  ground.addColorStop(1, "rgba(" + [154 * spring + 55 * summer + 221 * autumn + 207 * winter,
    175 * spring + 142 * summer + 129 * autumn + 225 * winter, 70 + winter * 185].map(Math.round).join(",") +
    "," + (.58 - .51 * autumn + .26 * winter) + ")");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 375, 900, 380);
  if (trees) {
    const width = trees.width / 4;
    for (let i = 0; i < 9; i++) {
      const x = 3750 * p - i * 495;
      if (x < -550 || x > 900) continue;
      const size = i % 2 ? 352 : 505;
      weights.forEach((weight, index) => {
        if (!weight) return;
        ctx.globalAlpha = weight;
        ctx.drawImage(trees, index * width, 0, width, trees.height, x, 757 - size, size, size * 1.334);
      });
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 1; i <= 4; i++) {
    const x = 5400 * p - 1090 * i + 80;
    if (x < -110 || x > 1010) continue;
    ctx.fillStyle = "#362337bc";
    ctx.fillRect(x, 126, 16, 610);
    ctx.fillRect(x - 74, 162, 164, 9);
  }
  // 역 이름은 사용자 문자열을 HTML로 삽입하지 않고 표지판 너비에 맞춰 그린다.
  const x = 220 - (1 - p) * 4600;
  if (x > -780) {
    if (platform) ctx.drawImage(platform, x, 354, 760, 380);
    else { ctx.fillStyle = "#ffe7ba"; ctx.fillRect(x + 220, 490, 320, 48); }
    ctx.fillStyle = "#45220f";
    ctx.textAlign = "center";
    ctx.font = "800 25px Pretendard, sans-serif";
    ctx.fillText(name, x + 380, 523, 219);
  }
  // 같은 입자의 위치를 유지한 채 색과 투명도만 바꿔 계절 경계에서 튀지 않게 한다.
  for (let i = 0; i < 70; i++) {
    const speed = 26 + i % 9 * 6;
    const x = (i * 379 + time * 18 + p * 2800 + 30 * Math.sin(time + i)) % 960;
    const y = (i * 157 + time * speed) % 740;
    ctx.globalAlpha = .8 * (1 - summer);
    ctx.fillStyle = "rgb(255," + Math.round(255 - 102 * autumn - 43 * spring) + "," + Math.round(255 - 210 * autumn - 29 * spring) + ")";
    ctx.beginPath();
    ctx.ellipse(x, y, 1 + i % 3, 2 + (1 - winter) * 4, time + i, 0, Math.PI * 2);
    ctx.fill();
    if (summer) {
      ctx.globalAlpha = summer * (.5 + .47 * Math.sin(i + time * 2));
      ctx.fillStyle = "#fff6a1";
      ctx.beginPath();
      ctx.arc(x, 580 + 90 * Math.sin(i * 3 + time * .25), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
