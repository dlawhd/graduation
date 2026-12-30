// 저금통이 움직일 때 지면과 궤적에 맞춰 그림자와 효과를 그린다.

import { groundAt, groundPoint, scenePoint } from "./jarKickTerrain.mjs";

const SURFACES = {
  leaves: { color: "#dca05b", shape: "leaf", count: 9, lifetime: .85 },
  earth: { color: "#ddb495", shape: "earth", count: 12, lifetime: .75 },
  tea: { color: "#a1c45d", shape: "leaf", count: 10, lifetime: .76 },
  lavender: { color: "#e8bfff", shape: "petal", count: 15, lifetime: .91 },
  grass: { color: "#a9c479", shape: "leaf", count: 8, lifetime: .66 },
  rock: { color: "#d3a98d", shape: "dust", count: 5, lifetime: .36 },
  sand: { color: "#ed935b", shape: "sand", count: 17, lifetime: .94 },
  snow: { color: "#f2f8ff", shape: "snow", count: 19, lifetime: .82 },
  wetRock: { color: "#b5e1e4", shape: "drop", count: 6, lifetime: .54 },
  wetStone: { color: "#b8dcea", shape: "drop", count: 6, lifetime: .59 },
  water: { color: "#d7efff", shape: "drop", count: 19, lifetime: .93 },
  foam: { color: "#fcf9ec", shape: "drop", count: 22, lifetime: .88 },
  puddle: { color: "#f6d6a9", shape: "drop", count: 16, lifetime: .88 },
  glass: { color: "#cde9ff", shape: "drop", count: 6, lifetime: 1.02 },
};
const RIPPLE = new Set(["water", "foam", "puddle"]);

// 타원 모양의 효과를 그린다.
function ellipse(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
}

// 여러 점을 연결해 다각형 경로를 그린다.
function tracePolygon(ctx, frame, polygon) {
  polygon.forEach(([x,y], index) => {
    const [sx, sy] = scenePoint(frame, x, y);
    if (index === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
}

/** 물 영역에서 우선 판정되는 데크와 바위를 도려내 지면 위로 파문이 잘못 올라오지 않게 한다. */
function clipSurface(ctx, frame, terrain, type) {
  for (const [surface, polygon] of terrain.zones) {
    if (surface !== type) continue;
    ctx.beginPath();
    tracePolygon(ctx, frame, polygon);
    ctx.clip();
    break;
  }
  for (const [surface, polygon] of terrain.zones) {
    if (surface === type) break;
    ctx.beginPath();
    ctx.rect(-frame.offsetX,-frame.offsetY,frame.imageWidth,frame.imageHeight);
    tracePolygon(ctx,frame,polygon);
    ctx.clip("evenodd");
  }
}

// 이동 경로에서 현재 위치를 구한다.
function sampleRoute(points, time) {
  const index = points.findIndex(point => point.time >= time);
  if (index <= 0) return index === 0 ? points[0] : points.at(-1);
  const to = points[index];
  const from = points[index - 1];
  const mix = (time - from.time) / (to.time - from.time);
  return {
    x: from.x + (to.x - from.x) * mix,
    y: from.y + (to.y - from.y) * mix,
    scale: from.scale + (to.scale - from.scale) * mix,
  };
}

// 계산한 값을 지정 범위로 제한한다.
function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

// 저금통 아래 그림자를 그린다.
function shadow(ctx, point, size, scenery, time) {
  const cycle = time % 38;
  const t = clamp((cycle - 28) / 10);
  const dusk = Math.min(cycle / 20, 1) * (1 - t*t*(3 - 2*t));
  const desert = scenery.id === "RED_DUNES";
  ctx.save();
  ctx.translate(point.x, point.y);
  if (desert) {
    // 노을이 질수록 광원 반대쪽으로 드리우는 그림자가 길어지고 색이 차갑게 변한다.
    const length = size * (.34 + dusk*.85);
    ctx.rotate(.21);
    const cast = ctx.createLinearGradient(0,0,length,0);
    cast.addColorStop(0, dusk > .54 ? "#2b1e42b9" : "#4a2119b8");
    cast.addColorStop(.68, dusk > .54 ? "#30224277" : "#50262077");
    cast.addColorStop(1, "#39223100");
    ctx.fillStyle = cast;
    ellipse(ctx,length*.46,0,length*.55,size*(.10 - dusk*.025));
    ctx.fill();
    ctx.rotate(-.21);
  }
  const radius = size * .20;
  const gradient = ctx.createRadialGradient(0,0,0,0,0,radius);
  gradient.addColorStop(0, desert ? (dusk > .54 ? "#20203c85" : "#48271988") : "#141a2268");
  gradient.addColorStop(1, "#10162100");
  ctx.scale(1, .22);
  ctx.fillStyle = gradient;
  ellipse(ctx, 0, 0, radius, radius);
  ctx.fill();
  ctx.restore();
  return desert ? dusk : 0;
}

// 저금통이 바닥에 닿는 효과를 그린다.
function drawTerrainContact(ctx, type, x, y, size, progress, frame, terrain, backdrop) {
  if (RIPPLE.has(type)) {
    ctx.save();
    clipSurface(ctx,frame,terrain,type);
    // 파문을 물 영역에 잘라서 판자나 바위 쪽으로 넘어가지 않게 한다.
    ctx.strokeStyle = SURFACES[type].color;
    ctx.lineWidth = type === "foam" ? 2.6 : 1.8;
    if (type === "foam") ctx.setLineDash([5, 3, 2, 4]);
    for (let i = 0; i < 3; i++) {
      const wave = progress - i * .12;
      if (wave <= 0) continue;
      ctx.globalAlpha = (1 - progress) * (.68 - i*.13);
      const radius = (wave * (type === "puddle" ? .22 : .34) + .031) * size;
      ellipse(ctx,x,y,radius,radius * (type === "puddle" ? .29 : .41));
      ctx.stroke();
    }
    if (type === "puddle") {
      ctx.save();
      ellipse(ctx,x,y,size*.19,size*.07);
      ctx.clip();
      ctx.globalAlpha = Math.sin(progress*Math.PI) * .66;
      if (backdrop.naturalWidth) {
        // 웅덩이에 이미 그려진 창 불빛을 파문에 맞춰 움직인다.
        ctx.drawImage(backdrop,-frame.offsetX + Math.sin(progress*28)*size*.015,
          -frame.offsetY,frame.imageWidth,frame.imageHeight);
      }
      ctx.restore();
    }
    ctx.restore();
  } else if (type === "snow") {
    ctx.globalAlpha = .27 * (1 - progress);
    ctx.fillStyle = "#7a8da8";
    ellipse(ctx,x,y,size*.095,size*.021);
    ctx.fill();
  } else if (type === "glass") {
    ctx.globalAlpha = (1 - progress) * .7;
    ctx.strokeStyle = "#e5f8ff";
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      const dropX = x + side * (size*.07 + (1-progress)*Math.sin(progress*80)*3);
      const dropY = y - size*.22 + progress*progress*size*.36;
      ellipse(ctx,dropX,dropY,2,4);
      ctx.stroke();
    }
  } else if (type === "tea" || type === "lavender" || type === "grass") {
    const blades = type === "lavender" ? 5 : 3;
    // 원본 잎의 색과 윤곽을 활용해 접촉 주변의 좁은 영역만 바람에 밀리게 한다.
    if (backdrop.naturalWidth) {
      ctx.save();
      ellipse(ctx,x,y-size*.06,size*.11,size*.08);
      ctx.clip();
      ctx.globalAlpha = .56 * Math.sin(progress*Math.PI);
      ctx.drawImage(backdrop,-frame.offsetX + Math.sin(progress*19)*size*.016,
        -frame.offsetY,frame.imageWidth,frame.imageHeight);
      ctx.restore();
    }
    ctx.strokeStyle = type === "lavender" ? "#c4a5d9" : "#709753";
    ctx.lineWidth = 1.5;
    for (let index = 0; index < blades; index++) {
      const delay = index * .075;
      const bend = Math.sin(clamp((progress - delay)*1.4)*Math.PI) * size * .09;
      const px = x + index * size * .031;
      const length = size * (.08 + index * .009);
      ctx.globalAlpha = clamp((progress-delay)*12) * (1 - progress) * .8;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.quadraticCurveTo(px, y - length*.55, px + bend, y - length);
      ctx.stroke();
    }
  }
}

// 충돌 시 주변에 퍼지는 입자를 그린다.
function drawBurst(ctx, event, time, size, frame, terrain, backdrop) {
  const style = SURFACES[event.type];
  const progress = (time - event.time) / style.lifetime;
  if (progress < 0 || progress >= 1) return;
  const { x, y } = event;
  size *= event.scale;
  ctx.save();
  drawTerrainContact(ctx, event.type, x, y, size, progress, frame, terrain, backdrop);
  ctx.fillStyle = style.color;
  ctx.strokeStyle = style.color;
  const count = event.step ? Math.ceil(style.count*.38) : event.strong ? style.count : Math.ceil(style.count*.74);
  const force = event.step ? .65 : event.strong ? 1.18 : 1;
  for (let i = 0; i < count; i++) {
    const noise = ((i * 13) % 19) / 19;
    const side = i % 2 ? -1 : 1;
    const fly = Math.sin(progress*Math.PI);
    const radius = Math.max(1, size*(.008 + noise*.018));
    if (style.shape === "earth" || style.shape === "sand" || style.shape === "snow") {
      const sand = style.shape === "sand";
      const snow = style.shape === "snow";
      const spread = (snow ? .39 : .30) * side + (sand ? -event.direction*.66 : -event.direction*.08);
      const px = x + spread * noise * progress * size * force;
      const py = y - (snow ? .065 : sand ? .13 : .21) * size * force * fly * (.35 + noise);
      const puff = radius * (1.4 + progress * (snow ? 3 : 4.7));
      const haze = ctx.createRadialGradient(px,py,0,px,py,puff);
      haze.addColorStop(0,style.color);
      haze.addColorStop(1,style.color + "00");
      ctx.fillStyle = haze;
      ctx.globalAlpha = (1-progress) * (snow ? .72 : .61);
      ellipse(ctx,px,py,puff,puff*(snow ? .42 : .63));
      ctx.fill();
      if (i % 3 === 0) {
        ctx.fillStyle = style.color;
        ellipse(ctx,px,py - puff*.42,Math.max(1,radius*.28),Math.max(1,radius*.21));
        ctx.fill();
      }
    } else if (style.shape === "drop") {
      const lake = event.type === "water";
      const coast = event.type === "foam";
      const fan = event.type === "wetStone" ? -.28*event.direction + side*.13 : side*(.11 + noise*.28);
      const lift = lake ? .34 : coast ? .22 : event.type === "puddle" ? .19 : .105;
      const f = event.type === "wetStone" ? progress*.7 : progress;
      const px = x + f*fan*size*force;
      const py = y - fly*(.40 + noise*.64)*lift*size*force;
      ctx.globalAlpha = (1-progress) * .93;
      ellipse(ctx,px,py,radius*(coast ? .64 : .44),radius*(lake ? 1.45 : .84),side*progress);
      if (coast && i % 2 === 0) ctx.stroke();
      else ctx.fill();
      if (lake && i % 4 === 0 && progress < .46) {
        ctx.lineWidth = radius*.43;
        ctx.beginPath();
        ctx.moveTo(px,py);
        ctx.quadraticCurveTo(px-side*radius*2,py+radius,px-side*radius*3.5,py+radius*2.7);
        ctx.stroke();
      }
    } else if (style.shape === "leaf" || style.shape === "petal") {
      const petal = style.shape === "petal";
      const px = x + (side*noise*.29 + event.direction*.17) * progress * size * force;
      const py = y - fly * (petal ? .25 : .17) * (.35+noise) * size * force;
      ctx.fillStyle = petal && i % 3 === 0 ? "#9267bd" : style.color;
      ctx.globalAlpha = (1-progress) * .94;
      ellipse(ctx,px,py,radius*(petal ? 1.08 : 1.55),radius*(petal ? .69 : .42),progress*9*side + noise);
      ctx.fill();
    } else {
      ctx.fillStyle = style.color;
      ctx.globalAlpha = (1-progress) * .43;
      ellipse(ctx,x + side*progress*noise*size*.23,y - fly*size*.10,radius,radius*.68);
      ctx.fill();
    }
  }
  ctx.restore();
}

// 저금통보다 앞에 보일 풍경을 그린다.
function paintForeground(ctx, backdrop, frame, terrain, point, size, surface, imageY) {
  if (!backdrop.naturalWidth) return;
  if (terrain.occluder && imageY < .78) {
    ctx.save();
    ctx.beginPath();
    tracePolygon(ctx, frame, terrain.occluder);
    ctx.clip();
    ctx.beginPath();
    ctx.rect(point.x - size*.49,point.y - size*.91,size*.98,size*1.05);
    ctx.clip();
    ctx.drawImage(backdrop,-frame.offsetX,-frame.offsetY,frame.imageWidth,frame.imageHeight);
    ctx.restore();
  }
  if (surface === "foam" || surface === "water") {
    ctx.save();
    clipSurface(ctx,frame,terrain,surface);
    ellipse(ctx,point.x,point.y + size*.04,size*.26,size*.095);
    ctx.clip();
    ctx.globalAlpha = surface === "foam" ? .77 : .56;
    ctx.drawImage(backdrop,-frame.offsetX,-frame.offsetY,frame.imageWidth,frame.imageHeight);
    ctx.restore();
  }
}

/** 발차기 중에만 경로 시간에 맞춰 그림자, 지면 충돌, 전경 가림을 한 캔버스에 그린다. */
export function playKickTerrain({ canvas, stage, element, jarWidth, route, scenery, terrain, frame, projection, roll }) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !frame) return { walk() {}, stop() {} };

  const density = Math.min(window.devicePixelRatio || 1, 1.5, 1360 / stage.width, 900 / stage.height);
  canvas.width = Math.max(1, Math.round(stage.width*density));
  canvas.height = Math.max(1, Math.round(stage.height*density));
  ctx.setTransform(density,0,0,density,0,0);
  canvas.hidden = false;
  let walking;
  let rollEndedAt;
  let request;
  let eventIndex = 0;
  let stepIndex = 0;
  let active = [];

  // 현재 위치의 움직임 효과를 그린다.
  function draw(now) {
    const time = Math.min(route.rollMs, Number(roll.currentTime) || 0) / 1000;
    const walkTime = walking ? (Number(walking.currentTime) || 0)/1000 : 0;
    const point = walking ? sampleRoute(route.walkPoints, walkTime) : sampleRoute(route.points, time);
    const size = jarWidth*point.scale;
    const scene = projection();
    if (!scene) return;
    const { backdrop, elapsed } = scene;
    const dusk = shadow(ctx, point, size, scenery, elapsed);
    const [imageX, imageY] = groundPoint(frame, point.x, point.y);
    const surface = groundAt(terrain,imageX,imageY);
    paintForeground(ctx, backdrop, frame, terrain, point, size, surface, imageY);
    if (scenery.id === "RED_DUNES") {
      element.style.filter = "brightness(" + (1 - dusk*.27) + ") sepia(" + ((1-dusk)*.16) + ")";
    }
    if (roll.playState === "finished") rollEndedAt ??= now;
    const effectTime = time + (rollEndedAt === undefined ? 0 : (now - rollEndedAt)/1000);
    while (eventIndex < route.effects.length && route.effects[eventIndex].time <= time) {
      active.push(route.effects[eventIndex++]);
    }
    while (walking && stepIndex < route.footsteps.length && route.footsteps[stepIndex].time <= walkTime) {
      const hit = route.footsteps[stepIndex++];
      active.push({ ...hit, time: effectTime - (walkTime - hit.time) });
    }
    active = active.filter(event => effectTime - event.time < SURFACES[event.type].lifetime);
    for (const event of active) drawBurst(ctx,event,effectTime,jarWidth,frame,terrain,backdrop);
    request = requestAnimationFrame(render);
  }

  // 한 프레임에 필요한 효과를 합친다.
  function render(now) {
    ctx.clearRect(0,0,stage.width,stage.height);
    draw(now);
  }

  render(performance.now());
  return {
    walk(animation) { walking = animation; },
    // 효과 재생을 멈춘다.
    stop() {
      cancelAnimationFrame(request);
      canvas.hidden = true;
      ctx.clearRect(0,0,stage.width,stage.height);
      element.style.removeProperty("filter");
    },
  };
}
