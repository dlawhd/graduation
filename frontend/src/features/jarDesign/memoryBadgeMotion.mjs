// 각 부품의 시작 시각과 길이는 밀리초 단위다. 편지가 닿는 700ms 전후로 반응을 맞춘다.
const scale = n => "scale("+n+")";
const up = y => "translateY("+(-y)+"px)";
const tilt = n => "rotate("+n+"deg)";
const rest = "none";
const reveal = [0,1,1,1,0];
const appear = [scale(.1),scale(1.35),scale(.92),scale(1),scale(.1)];
// 위아래 턱을 같은 박자로 열고 편지가 입 안에 도착한 뒤 두 번 씹는다.
const jaw = [0,.25,.86,1,1,1,1,.04,.32,0,.16,0];
const parts = {
  tail:[370,1460,[0,19,-16,14,-8,0].map(tilt)],
  flipper:[690,1100,[0,-44,12,-36,0].map(tilt)],
  fountain:[900,1150,[scale(.1),scale(1.1),scale(.85),scale(1),up(7)],reveal],
  curl:[240,1070,[rest, "translate(-5px,-4px)", "translate(10px,-18px)", "translate(10px,-15px)",rest]],
  ink:[910,780,[scale(.1),"translateY(10px) scale(1.15)","translateY(19px) scale(1.32)","translateY(31px) scale(1.48)"],[0,1,.7,0]],
  fin:[320,1400,[0,-34,32,-28,27,-15,0].map(tilt)],
  spike:[790,1090,[0,6,5,6,0].map(up)],
  gulp:[330,740,[1,2.4,1.8,.5,1].map(scale)],
  upperJaw:[0,1430,jaw.map(n=>up(n*19))],
  lowerJaw:[0,1430,jaw.map(n=>up(-n*19))],
  gape:[0,1430,jaw.map(n=>"scaleY("+(1+n*3.6)+")")],
  blink:[800,500,[rest,"scaleY(.1)",rest,"scaleY(.12)",rest]],
  chew:[300,1250,[rest,"scaleY(3.4)","scaleY(3.4)",rest,"scaleY(2)",rest,"scaleY(1.7)",rest]],
  puff:[750,960,[rest,scale(1.42),rest,scale(1.26),rest]],
  hug:[400,1150,[rest,"translateX(15px)","translateX(10px)","translateX(16px)",rest]],
  wag:[480,1250,[0,-58,22,-52,21,-42,0].map(tilt)],
  flop:[400,1450,[0,-31,19,-18,12,0].map(tilt)],
  left:[780,800,[rest,scale(1.66),scale(.9),rest]],
  right:[1050,780,[rest,scale(1.66),scale(.9),rest]],
  bloom:[370,1290,[rest,"rotate(15deg) scale(.56)","rotate(47deg) scale(1.2)","rotate(60deg) scale(1)"]],
  lid:[270,1100,[rest,"translateY(-17px) rotate(-10deg)",up(18),up(-2),rest]],
  grow:[560,1280,[rest,"scale(1.1,.7)","scale(.98,1.28)","scale(1,.95)",rest]],
  bud:[840,1200,appear,reveal], bud2:[980,1100,appear,reveal], bud3:[1120,1000,appear,reveal],
  pearl:[710,1130,[0,19,5,13,0].map(up)],
  shell:[290,1540,[0,24,22,2,6,0].map(up)],
  rain:[840,950,[0,-18,0,-18,0].map(up),[1,0,1,0,1]],
  pop:[800,1250,appear,reveal],
  toast:[290,1530,[rest,up(-16),up(-16),"translateY(-22px) rotate(6deg)",up(4),rest]],
  lever:[300,1100,[0,-28,-28,3,0].map(up)],
  steam:[910,1040,[0,10,22,32].map(up),[0,1,.75,0]],
  jelly:[650,1300,[rest,"skewX(-15deg) scaleY(.64)","skewX(12deg) scaleY(1.24)","skewX(-9deg) scaleY(.85)","skewX(6deg)",rest]],
  cherry:[690,1280,[0,-8,20,0,9,0].map(up)],
  kernel:[710,780,[0,29,0,8,0].map(up)], kernel2:[860,830,[0,25,0,12,0].map(up)], kernel3:[1010,880,[0,32,0,9,0].map(up)],
  split:[380,1160,[rest,"translateX(-11px) rotate(-16deg)","translateX(-9px) rotate(-13deg)",rest]],
  flame:[820,1240,appear,reveal],
  lens:[340,1020,[rest,scale(1.38),scale(.68),scale(1.19),rest]],
  flash:[775,390,[scale(.2),scale(1.65),scale(1.5)],[0,1,0]],
  print:[980,1230,[up(27),up(0),"translateY(7px) rotate(9deg)",up(-15)],[0,1,1,0]],
  flag:[650,1260,["scaleY(.36)",tilt(15),tilt(-8),rest,rest,"scaleY(.36)"]],
  page:[420,1330,[1,-1,1,-1,1].map(n=>"scaleX("+n+")")],
  bow:[270,1300,[rest,scale(.1),scale(.1),scale(1.4),rest]],
  aerial:[520,1180,[0,-26,12,-12,0].map(tilt)],
  speaker:[740,1220,[1,1.48,.75,1.4,.88,1.32,1].map(scale)],
  glow:[710,1420,[rest,rest,rest,rest],[0,1,1,0]],
  door:[270,1260,[rest,"scaleX(.1)","scaleX(.1)",rest]],
  orbit:[530,1320,[0,125,270,360].map(tilt)],
  spiral:[530,1530,[rest,"rotate(330deg) scale(.55)","rotate(720deg) scale(1.12)","rotate(720deg)"]],
  wing:[510,1270,[0,-36,23,-34,19,0].map(tilt)],
  fire:[910,990,[scale(.3),"translateY(15px) scale(2.3)","translateY(33px) scale(1.4)"],[0,1,0]],
  flip:[370,1360,[rest,"rotate(185deg) translateY(-13px)","rotate(180deg) translateY(-14px)",rest]],
  ears:[770,1000,[0,39,33,40,0].map(up),reveal],
  liquid:[670,1310,[0,160,250,360].map(n=>"hue-rotate("+n+"deg)"),undefined,"filter"],
};

// 현재 배지의 움직임을 멈춘다.
export function stopBadge(svg) {
  svg?.getAnimations?.({subtree:true}).forEach(animation=>animation.cancel());
}

// 선택 카드와 실제 투입구가 이 타임라인을 공유한다. 재생 중 DOM 갱신이나 저장 요청은 없다.
export function playBadge(svg) {
  if (!svg?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // 이미 저장된 쪽지가 브라우저 애니메이션 오류 때문에 실패로 처리되지 않게 한다.
  try {
    startTimeline(svg);
  } catch (error) {
    console.warn("배지 효과를 재생하지 못했어요.", error);
  }
}

// 배지에 적용된 움직임을 순서대로 시작한다.
function startTimeline(svg) {
  stopBadge(svg);
  // 선택한 장식 효과를 재생한다.
  const run = (node, delay, duration, frames, opacity, property="transform") =>
    node.animate(frames.map((value,i)=>({
      [property]:value, ...(opacity && {opacity:opacity[i]}), easing:"cubic-bezier(.32,.06,.24,1)",
    })), {delay,duration});
  const key = svg.dataset.memoryBadge;
  const letter = svg.querySelector("[data-letter]");
  if (key === "crocodile") {
    run(letter,0,910,["translate(-18px,-78px) rotate(-20deg)",up(47),up(12),rest,rest,"scale(0.65,0.04)"],[0,1,1,1,1,0]);
  } else if (key === "octopus") {
    run(letter,0,920,[up(74),up(32),up(3),scale(.84),scale(.16)],[0,1,1,1,0]);
  } else run(letter,0,830,[
    "translate(-23px,-78px) rotate(-19deg) scale(1.5)",
    "translate(9px,-52px) rotate(13deg) scale(1.25)",up(24),scale(.12)
  ],[0,1,1,0]);
  const body = svg.querySelector("[data-body]");
  run(body,key==="crocodile" ? 910 : 730,1260,key==="puffer" ? [1,.88,1.42,1.34,1.4,.95,1].map(scale)
    : key==="whale" ? [0,-6,-10,-5,0].map(up)
    : key==="rabbit" ? [0,23,0,16,0].map(up)
    : ["dog","mailbox"].includes(key) ? [0,-19,16,-12,8,0].map(tilt)
    : [rest,"scale(1.12,.86)","translateY(-7px) scale(1.13)",scale(.96),rest]);
  for (const part of svg.querySelectorAll("[data-act]")) {
    const action = part.dataset.act;
    run(part, ...parts[action]);
  }
  svg.querySelectorAll("[data-spark]").forEach((spark,i)=>{
    const angle = Math.PI*i/4 + .25;
    const fly = r => "translate("+Math.cos(angle)*r+"px,"+Math.sin(angle)*r+"px)";
    run(spark,(key==="crocodile" ? 920 : 820)+i%3*75,800,[scale(.25),fly(48)+" scale(1.15)",fly(68)+" scale(.4)"],[0,1,0]);
  });
}
