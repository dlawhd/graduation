// 저금통이 튀어 오르고 떨어지는 움직임을 시간에 따라 계산한다.
import { groundAt, groundPoint, groundScale, scenePoint } from "./jarKickTerrain.mjs";

/** 화면 경계에서 반사하며 느려지는 저금통의 위치와 회전을 계산한다. */
export function createJarKickPath(stage, jar, direction, random = Math.random, landscape) {
  const half = Math.hypot(jar.width, jar.height) * .37;
  const groundOffset = jar.height * .39;
  const centerX = jar.left + jar.width / 2;
  const centerY = jar.top + jar.height / 2;
  // 원래 자리는 항상 경계 안에 포함한다. 좁은 화면에서도 시작 위치가 튀지 않는다.
  const { frame, terrain } = landscape ?? {};
  const groundX = centerX - stage.left;
  const groundY = centerY - stage.top + groundOffset;
  const map = (x, y) => groundPoint(frame, groundX + x, groundY + y);
  const anchorY = terrain ? map(0, 0)[1] : 0;
  const top = Math.min(0, terrain ? Math.max(groundOffset + half * .66 - groundY,
    scenePoint(frame, 0, terrain.far)[1] - groundY) : stage.top + half - centerY);
  const bottom = Math.max(0, terrain ? Math.min(stage.bottom - stage.top - jar.height * .08,
    scenePoint(frame, 0, terrain.near)[1]) - groundY : stage.bottom - half - centerY);
  // 잘린 화면에서도 실제로 도달하는 가장 가까운 지점에 해당 풍경의 최대 크기를 부여한다.
  const depth = terrain ? { ...terrain, far: map(0, top)[1], near: map(0, bottom)[1] } : null;
  const scaleAt = (x, y) => depth ? groundScale(depth, anchorY, map(x, y)[1]) : 1;
  const leftAt = (scale) => Math.min(0, half * scale - groundX);
  const rightAt = (scale) => Math.max(0, stage.right - stage.left - half * scale - groundX);
  const duration = 3.9 + random() * .7;
  const steps = Math.ceil(duration * 40);
  const step = duration / steps;
  const width = rightAt(1) - leftAt(1);
  const height = bottom - top;
  let x = 0, y = 0, angle = 0;
  let vx = direction * width * (2.65 + random() * .7);
  let vy = -height * (1.15 + random() * .75);
  let spin = direction * (500 + random() * 150);
  const keyframes = [];
  const points = [];
  const effects = [];
  const walkPoints = [];
  const footsteps = [];
  let lastImpact = -.32;
  let lastSplash = -.5;
  let previousGround = terrain ? groundAt(terrain, ...map(0, 0)) : null;

  // 움직임의 기준이 될 현재 상태를 저장한다.
  function capture(frames, samples, x, y, rotation, time, lift = 0, offset, sway = 0) {
    const scale = scaleAt(x,y);
    const transformY = y + (terrain ? groundOffset * (1 - scale) : 0) - lift;
    // 작은 좌우 기울기는 몸통 중앙 대신 밑면을 축으로 삼아 발 위치를 고정한다.
    const radians = sway * Math.PI / 180;
    const pivot = terrain ? groundOffset * scale : 0;
    frames.push({ transform: pose(x + pivot * Math.sin(radians),
      transformY + pivot * (1 - Math.cos(radians)), rotation, scale), ...(offset === undefined ? {} : { offset }) });
    samples.push({ x: groundX + x, y: groundY + y, scale, time });
  }

  capture(keyframes, points, 0, 0, 0, 0);
  let hop = 0;

  for (let i = 1; i <= steps; i += 1) {
    x += vx * step;
    y += vy * step;
    const scale = scaleAt(x, Math.min(bottom, Math.max(top, y)));
    const left = leftAt(scale);
    const right = rightAt(scale);
    let impact = null;
    if (x < left || x > right) {
      x = Math.max(left, Math.min(right, x));
      impact = "side";
      vx *= -.77;
      // 벽에 닿을 때 진행 각도도 조금 달라져 같은 대각선을 반복하지 않는다.
      vy *= .9 + random() * .25;
      spin *= -.88;
    }
    if (y < top || y > bottom) {
      impact = y < top ? "top" : "front";
      y = Math.max(top, Math.min(bottom, y));
      vy *= -.77;
      vx *= .9 + random() * .25;
      spin *= .91;
    }
    const time = i * step;
    if (terrain) {
      const ground = groundAt(terrain, ...map(x, y));
      const effect = ground;
      const entered = ground !== previousGround;
      const skim = (ground === "wetRock" || ground === "wetStone") && time - lastImpact > .8;
      const splash = effect === "water" || effect === "foam" || effect === "puddle";
      const priority = (splash && entered && time - lastSplash > .37) || effect === "glass" && time - lastImpact > .12;
      if (priority || (time - lastImpact >= .28 && (impact || entered || skim || i === 1))) {
        effects.push({ type: effect, time, x: groundX + x, y: groundY + y,
          scale, strong: entered || impact === "top",
          direction: Math.sign(vx) || direction });
        lastImpact = time;
        if (splash) lastSplash = time;
      }
      if (entered && (ground === "earth" || ground === "rock")) hop = 1;
      previousGround = ground;
      // 젖은 바위와 돌길에서는 마찰과 회전량을 줄여 잠깐 미끄러지는 모습을 만든다.
      if (ground === "wetRock" || ground === "wetStone") spin *= .986;
    }
    angle += spin * step;
    // 초반에는 속도를 유지하고 마지막 구간에서 구르는 속도가 부드럽게 줄어든다.
    const slowdown = Math.max(0, (i / steps - .54) / .46);
    const drag = .994 - .108 * slowdown ** 2;
    vx *= drag;
    vy *= drag;
    spin *= drag;
    capture(keyframes, points, x, y, angle, time, Math.sin(hop * Math.PI) * 12);
    hop = Math.max(0, hop - step * 3.8);
  }

  // 멈춘 자리에서 먼저 몸을 세우고 원래 자리로 한 발씩 이동한다.
  const upright = angle > 0 ? Math.round(angle / 360) * 360 : -Math.round(-angle / 360) * 360;
  const stepsHome = Math.max(4, Math.min(14, Math.ceil(Math.hypot(x, y) / 34)));
  const walk = [];
  const walkMs = 420 + stepsHome * 154;
  capture(walk, walkPoints, x, y, angle, 0, 0, 0);
  capture(walk, walkPoints, x, y, upright, walkMs * .00011, 0, .11);
  const swayByStep = [0, 9, 0, -9];
  for (let i = 1; i <= stepsHome * 2; i += 1) {
    const fraction = i / (stepsHome * 2);
    const remaining = 1 - fraction;
    const bounce = i % 2 ? 7 : 0;
    const sway = swayByStep[i % swayByStep.length];
    const offset = .11 + .89 * fraction;
    capture(walk, walkPoints, x * remaining, terrain ? y * remaining : Math.max(top, y * remaining - bounce),
      upright + sway, offset * walkMs / 1000, terrain ? bounce : 0, offset, sway);
    // 홀수 프레임에서 발을 들고, 짝수 프레임에서 실제 지면을 밟는다.
    if (terrain && !bounce) {
      const step = walkPoints.at(-1);
      const side = i % 4 ? -1 : 1;
      const stepX = Math.min(stage.right-stage.left, Math.max(0, step.x + side*jar.width*step.scale*.075));
      const type = groundAt(terrain, ...groundPoint(frame, stepX, step.y));
      footsteps.push({ ...step, x: stepX, type, direction: Math.sign(-x) || direction, step: true });
    }
  }
  return { keyframes, rollMs: duration * 1000, walk, walkMs, points, walkPoints, effects, footsteps };
}

// 진행 시점에 맞는 저금통의 위치와 자세를 계산한다.
function pose(x, y, angle, scale) {
  return `translate3d(${x}px,${y}px,0) rotate(${angle}deg) scale(${scale})`;
}
