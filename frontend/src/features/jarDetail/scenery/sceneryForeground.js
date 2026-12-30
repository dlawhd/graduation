// 저금통보다 앞에 보이는 낙엽과 물방울 등의 풍경 요소를 그린다.

/** 창틀 앞의 물방울, 낙엽, 나비처럼 그림과 별개로 움직이는 부분만 그린다. */
export function drawSceneryForeground(id, ctx, frame, time, backdrop) {
  if (id === "MAPLE_HANOK") drawMapleLeaf(ctx, frame, time);
  if (id === "LAVENDER_HILL") drawButterfly(ctx, frame, time);
  if (id === "HYDRANGEA_GREENHOUSE") drawGlass(ctx, frame, time, backdrop);
  if (id === "RAINY_ALLEY") drawAlleyDrip(ctx, frame, time);
}

// 풍경의 기준점을 화면 위치로 변환한다.
function locate(frame, x, y) {
  return [x * frame.imageWidth - frame.offsetX, y * frame.imageHeight - frame.offsetY];
}

// 가을 풍경에 단풍잎을 그린다.
function drawMapleLeaf(ctx, frame, time) {
  const age = (time + 1.8) % 13.0;
  if (age > 8.0) return;
  const fall = Math.min(1, age / 5.8);
  const sway = Math.sin(fall * 14.0) * Math.sin(fall * Math.PI);
  const [x, y] = locate(frame, .61 - fall*.18 + sway*.065, .335 + .563 * fall);
  const size = .022 * frame.imageWidth * (.68 + .32 * fall);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.1 + 2.2 * fall + .58 * sway);
  const side = fall < 1 ? Math.cos(fall * 19.0) : 1;
  ctx.scale(size, size * (.35 + .65 * Math.abs(side)));
  ctx.globalAlpha = Math.min(1, age * 2, (8-age)/1.4);
  ctx.fillStyle = side > 0 ? "#a4452e" : "#c06d3b";
  const vertices = [
    [0,-.57],[.11,-.29],[.22,-.35],[.22,-.14],[.51,-.20],[.40,.055],[.48,.09],
    [.23,.16],[.25,.30],[.04,.25],[.02,.43],[-.036,.44],[-.055,.25],
    [-.26,.29],[-.21,.16],[-.50,.09],[-.40,.02],[-.48,-.23],[-.23,-.15],[-.20,-.35],[-.095,-.28],
  ];
  ctx.beginPath();
  for (const [vx,vy] of vertices) ctx.lineTo(vx,vy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#612d25a0";
  ctx.lineWidth = .031;
  ctx.beginPath();
  ctx.moveTo(0,.34);
  ctx.lineTo(0,-.36);
  ctx.stroke();
  ctx.restore();
}

// 풍경 앞쪽에 나비를 그린다.
function drawButterfly(ctx, frame, time) {
  const age = (time + .65) % 16;
  if (age > 6.0) return;
  const progress = age / 6;
  const [x, y] = locate(frame,
    .21 + .72*progress + .024*Math.sin(progress*21),
    .675 - .135*progress + .037*Math.sin(progress*28) + .014*Math.sin(progress*53),
  );
  const size = .013*frame.imageWidth;
  ctx.save();
  ctx.globalAlpha = .85 * Math.min(1, age * 2, (6-age) * 2);
  ctx.translate(x,y);
  ctx.rotate(-.26 + .42*Math.sin(progress*28));
  ctx.scale(size*(.12+.88*Math.abs(Math.sin(time*27))),size);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side,1);
    ctx.beginPath();
    ctx.moveTo(0,.27);
    ctx.bezierCurveTo(.1,-.58,.69,-.63,.65,-.06);
    ctx.quadraticCurveTo(.66,.23,.35,.22);
    ctx.quadraticCurveTo(.60,.51,.29,.56);
    ctx.quadraticCurveTo(.12,.51,0,.27);
    ctx.fillStyle = side < 0 ? "#dfa357" : "#efc27c";
    ctx.fill();
    ctx.strokeStyle = "#674839";
    ctx.lineWidth = .062;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// 유리창의 나무틀과 꽃을 넘지 않도록 유리판마다 이동 범위를 제한한다.
const DROPS = [
  { x:.553, start:.448, end:.687, phase:.4, interval:6.7 },
  { x:.608, start:.428, end:.687, phase:2.5, interval:8.2 },
  { x:.699, start:.417, end:.696, phase:1.3, interval:7.4 },
  { x:.758, start:.254, end:.375, phase:2.2, interval:6.1 },
  { x:.781, start:.426, end:.525, phase:.15, interval:5.8 },
  { x:.882, start:.255, end:.363, phase:3.5, interval:7.8 },
];

// 창문 위에 보이는 효과를 그린다.
function drawGlass(ctx, frame, time, backdrop) {
  for (const drop of DROPS) {
    const age = ((time + drop.phase) % drop.interval) / drop.interval;
    const progress = Math.max(0, (age-.33)/.67);
    const run = progress * progress;
    const x = drop.x + .003 * Math.sin(run * 12.5) * progress;
    const y = drop.start + (drop.end-drop.start)*run;
    const scale = Math.min(1, age * 12, (1-age)*13);
    const [baseX,baseY] = locate(frame,drop.x,drop.start);
    const [px,py] = locate(frame,x,y);
    const r = frame.imageWidth * .0038 * scale;
    if (r <= 0) continue;
    if (progress > 0) {
      const trail = ctx.createLinearGradient(baseX,baseY,px,py);
      trail.addColorStop(0,"#e5f9ff00");
      trail.addColorStop(.78,"#e5f9ff27");
      trail.addColorStop(1,"#e5f9ffb0");
      ctx.strokeStyle=trail;
      ctx.lineWidth=r*.39;
      ctx.beginPath();
      ctx.moveTo(baseX,baseY);
      ctx.bezierCurveTo(baseX-r,baseY+(py-baseY)*.4,px+r,py-r*5,px,py);
      ctx.stroke();
    } else {
      const separation = 1.0-age/.33;
      glassDrop(ctx,frame,backdrop,drop.x-.006*separation,drop.start-.015*separation,r*.60,1.1);
    }
    glassDrop(ctx,frame,backdrop,x,y,r,1.02+.87*progress);
  }
}

// 창문을 따라 움직이는 물방울을 표현한다.
function glassDrop(ctx, frame, backdrop, x, y, radius, stretch) {
  const [px,py] = locate(frame,x,y);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(px,py,radius,radius*stretch,-.08,0,Math.PI*2);
  ctx.clip();
  // 작은 볼록 렌즈처럼 물방울 뒤 그림의 다른 위치를 확대해 넣는다.
  const width = backdrop.naturalWidth;
  const height = backdrop.naturalHeight;
  ctx.drawImage(backdrop,(x-.0037)*width,(y-.0045)*height,width*.0041,height*.0063,
    px-radius,py-radius*stretch,radius*2,radius*stretch*2);
  const shine = ctx.createLinearGradient(px,py-radius,px,py+radius*stretch);
  shine.addColorStop(0,"#30495195");
  shine.addColorStop(.55,"#d7ecf61b");
  shine.addColorStop(1,"#f1fbffd7");
  ctx.fillStyle=shine;
  ctx.fillRect(px-radius,py-radius*stretch,radius*2,radius*stretch*2);
  ctx.restore();
}

// 골목 풍경에 떨어지는 물방울을 그린다.
function drawAlleyDrip(ctx, frame, time) {
  const age = (time % 4.7) / 4.7;
  if (age < .79) return;
  const speed = (age - .79) / .21;
  const [x,y] = locate(frame,.350,.547 + .104*speed*speed);
  const size = frame.imageWidth*.0032;
  ctx.globalAlpha = .64*Math.sin(Math.PI*speed);
  ctx.strokeStyle = "#d9dbc6";
  ctx.lineWidth = size*.24;
  ctx.beginPath();
  ctx.moveTo(x-size*.15,y-size*(1.3+speed));
  ctx.lineTo(x,y);
  ctx.stroke();
  ctx.globalAlpha=1;
}
