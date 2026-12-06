
import { groundAt, groundPoint, scenePoint } from "./jarKickTerrain.mjs";

const SURFACES = {
  leaves: { color: "#dca05b", shape: "leaf", count: 9, lifetime: .85 },
  earth: { color: "#ceb198", shape: "dust", count: 8, lifetime: .52 },
  tea: { color: "#b8e3ad", shape: "leaf", count: 7, lifetime: .68 },
  lavender: { color: "#cfafe5", shape: "leaf", count: 11, lifetime: .8 },
  grass: { color: "#a9c479", shape: "leaf", count: 8, lifetime: .66 },
  rock: { color: "#d3a98d", shape: "dust", count: 5, lifetime: .36 },
  sand: { color: "#ea995f", shape: "dust", count: 15, lifetime: .79 },
  snow: { color: "#e5edff", shape: "dust", count: 15, lifetime: .75 },
  wetRock: { color: "#b5e1e4", shape: "drop", count: 6, lifetime: .54 },
  wetStone: { color: "#b8dcea", shape: "drop", count: 6, lifetime: .59 },
  water: { color: "#d7efff", shape: "drop", count: 19, lifetime: .93 },
  foam: { color: "#fcf9ec", shape: "drop", count: 22, lifetime: .88 },
  puddle: { color: "#f6d6a9", shape: "drop", count: 16, lifetime: .88 },
  glass: { color: "#cde9ff", shape: "drop", count: 6, lifetime: 1.02 },
};
const RIPPLE = new Set(["water", "foam", "puddle"]);

function ellipse(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
}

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

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function shadow(ctx, point, size, scenery, time) {
  const cycle = time % 38;
  const t = clamp((cycle - 28) / 10);
  const dusk = Math.min(cycle / 20, 1) * (1 - t*t*(3 - 2*t));
  const desert = scenery.id === "RED_DUNES";
  const aurora = scenery.id === "AURORA_SNOWFIELD";
  ctx.save();
  ctx.translate(point.x, point.y);
  const radius = size * (desert ? .19 + dusk * .18 : .20);
  const gradient = ctx.createRadialGradient(0,0,0,0,0,radius);
  gradient.addColorStop(0, desert ? (dusk > .54 ? "#20203c85" : "#48271988") : "#141a2268");
  gradient.addColorStop(1, "#10162100");
  ctx.scale(1, .22);
  ctx.fillStyle = gradient;
  ellipse(ctx, 0, 0, radius, radius);
  ctx.fill();
  ctx.restore();
  return { dusk: desert ? dusk : 0, glow: aurora ? .55 + .45*Math.sin(time*.61-.85) : 0 };
}

function drawTerrainContact(ctx, type, x, y, size, progress, frame, terrain, backdrop) {
  if (RIPPLE.has(type)) {
    ctx.save();
    clipSurface(ctx,frame,terrain,type);
    // 파문을 물 영역에 잘라서 판자나 바위 쪽으로 넘어가지 않게 한다.
    ctx.strokeStyle = SURFACES[type].color;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const wave = progress - i * .12;
      if (wave <= 0) continue;
      ctx.globalAlpha = (1 - progress) * (.68 - i*.13);
      const radius = (wave * .26 + .028) * size;
      ellipse(ctx,x,y,radius,radius * .37);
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
  const count = event.strong ? style.count : Math.ceil(style.count*.6);
  for (let i = 0; i < count; i++) {
    const noise = ((i * 13) % 19) / 19;
    const side = i % 2 ? -1 : 1;
    const reach = (.12 + noise*.38) * size;
    const lift = (.10 + noise*.20) * size;
    const drift = style.shape === "drop" ? 0 : event.direction * progress*size*.19;
    const fly = Math.sin(progress*Math.PI);
    const px = x + side*progress*reach + drift;
    const py = y - fly*lift + (style.shape === "dust" ? 0 : side*progress*size*.04);
    const radius = Math.max(1, size*(.008 + noise*.018));
    ctx.globalAlpha = (1-progress) * (style.shape === "dust" ? .34 : .84);
    if (style.shape === "drop") {
      ellipse(ctx,px,py,radius*.42,radius*1.24,side*progress);
      if (event.type === "foam") ctx.stroke();
      else ctx.fill();
    } else if (style.shape === "leaf") {
      ellipse(ctx,px,py,radius*1.3,radius*.52,progress*10*side + noise);
      ctx.fill();
      if (event.type === "tea" && i % 2 === 0) {
        ctx.fillStyle = "#e7f9fc";
        ellipse(ctx,px - side*radius,py - radius,radius*.37,radius*.57);
        ctx.fill();
        ctx.fillStyle = style.color;
      }
    } else {
      const puff = radius*(1 + progress*2.3);
      ellipse(ctx,px,py,puff,puff*.64);
      ctx.fill();
    }
  }
  ctx.restore();
}

function paintForeground(ctx, backdrop, frame, terrain, sceneId, point, size, surface, imageY) {
  if (sceneId === "TEA_FIELDS" && imageY < .67) {
    const opacity = clamp((.67-imageY)*9);
    const mist = ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,size*.51);
    mist.addColorStop(0, "#dce6e998");
    mist.addColorStop(1, "#dce6e900");
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = mist;
    ellipse(ctx,point.x,point.y,size*.51,size*.15);
    ctx.fill();
    ctx.restore();
  }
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
  let active = [];

  function draw(now) {
    const time = Math.min(route.rollMs, Number(roll.currentTime) || 0) / 1000;
    const walkTime = walking ? (Number(walking.currentTime) || 0)/1000 : 0;
    const point = walking ? sampleRoute(route.walkPoints, walkTime) : sampleRoute(route.points, time);
    const size = jarWidth*point.scale;
    const scene = projection();
    if (!scene) return;
    const { backdrop, elapsed } = scene;
    const ambient = shadow(ctx, point, size, scenery, elapsed);
    const [imageX, imageY] = groundPoint(frame, point.x, point.y);
    const surface = groundAt(terrain,imageX,imageY);
    paintForeground(ctx, backdrop, frame, terrain, scenery.id, point, size, surface, imageY);
    if (scenery.id === "AURORA_SNOWFIELD") {
      element.style.filter = "sepia(.24) hue-rotate(104deg) brightness(" + (1 + ambient.glow*.16) + ")";
    } else if (scenery.id === "RED_DUNES") {
      element.style.filter = "brightness(" + (1 - ambient.dusk*.27) + ") sepia(" + ((1-ambient.dusk)*.16) + ")";
    }
    if (roll.playState === "finished") rollEndedAt ??= now;
    const effectTime = time + (rollEndedAt === undefined ? 0 : (now - rollEndedAt)/1000);
    while (eventIndex < route.effects.length && route.effects[eventIndex].time <= time) {
      active.push(route.effects[eventIndex++]);
    }
    active = active.filter(event => effectTime - event.time < SURFACES[event.type].lifetime);
    for (const event of active) drawBurst(ctx,event,effectTime,jarWidth,frame,terrain,backdrop);
    request = requestAnimationFrame(render);
  }

  function render(now) {
    ctx.clearRect(0,0,stage.width,stage.height);
    draw(now);
  }

  render(performance.now());
  return {
    walk(animation) { walking = animation; },
    stop() {
      cancelAnimationFrame(request);
      canvas.hidden = true;
      ctx.clearRect(0,0,stage.width,stage.height);
      element.style.removeProperty("filter");
    },
  };
}
