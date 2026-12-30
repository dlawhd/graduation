// 선택한 동물 인형을 저금통 외형으로 표시한다.
import { useId } from "react";
import { CELL, INSET, SCALE } from "./friends.mjs";
import { gestures, portraits } from "./parts.mjs";
import "./friends.css";

const gifts = {
  cat:"🌙", bear:"🍯", rabbit:"🌸", dog:"🐾", panda:"🍃", otter:"🫧",
  fox:"🍁", penguin:"❄️", whale:"💙", squirrel:"🌰", unicorn:"✨",
};

/** 한 장의 원화에서 자세를 선택하고 관절을 분리한다. 사진은 바깥의 공통 사진 창에 남긴다. */
export default function PlushFriend({ thumbnail = false, friend, withPhoto, onError }) {
  const uid = useId().replace(/:/g, "");
  const key = friend.key;
  const parts = withPhoto ? [portraits[key]] : gestures[key];
  const cut = parts.filter(part => part.cut);
  const slot = friend.slots[Number(withPhoto)];
  const x = (slot.centerX * 480 - INSET) / SCALE;
  const y = (slot.centerY * 480 - INSET) / SCALE;
  const heartJet = key === "whale";
  const stars = key === "unicorn";
  return <svg aria-hidden="true" viewBox="0 0 480 480" data-friend={key} data-framed={withPhoto}
    className="plush-friend pointer-events-none absolute inset-0 h-full w-full"
    onAnimationStart={event => {
      // 쪽지가 도착하면 쉬는 구간에서도 각자의 몸짓을 처음부터 다시 보여 준다.
      if (event.animationName === "friend-thanks") {
        for (const part of event.currentTarget.querySelectorAll(".friend-part, .friend-star, .friend-jet")) {
          for (const motion of part.getAnimations()) motion.currentTime = 0;
        }
      }
    }}
    onAnimationEnd={event => {
      if (event.animationName === "friend-thanks") event.currentTarget.removeAttribute("data-reaction");
    }}>
    <defs>
      <svg id={uid+"-cell"} width={CELL} height={CELL} overflow="hidden">
        <image href={thumbnail ? new URL(`../thumbnails/${key}.webp`, import.meta.url).href : new URL(`./${key}.webp`, import.meta.url).href} x={withPhoto ? -CELL : 0}
          width={2*CELL} height={CELL} onError={onError}/>
      </svg>
      {cut.length > 0 && <mask id={uid+"-base"} maskUnits="userSpaceOnUse" x="0" y="0" width={CELL} height={CELL}>
        <rect width={CELL} height={CELL} fill="white"/>
        {cut.map(part => <path key={part.motion} d={part.path} fill="black" stroke="white" strokeWidth="4"/>)}
      </mask>}
      {parts.map((part,i) => <clipPath key={i} id={uid+i}><path d={part.path}/></clipPath>)}
    </defs>
    <g transform={`translate(${INSET} ${INSET}) scale(${SCALE})`}>
      <ellipse cx="444" cy="852" rx="290" ry="23" fill="#7b473c" opacity=".1"/>
      <g className="friend-body">
        <use href={"#"+uid+"-cell"} mask={cut.length ? `url(#${uid}-base)` : undefined}/>
        {parts.map((part,i) => <g key={part.motion+i} className="friend-part"
          style={{transformOrigin:`${part.x}px ${part.y}px`, animationName:"friend-"+part.motion}}>
          <use href={"#"+uid+"-cell"} clipPath={`url(#${uid+i})`}/>
        </g>)}
      </g>
      {heartJet && <g transform={`translate(${x} ${y-54})`}>
        <g className="friend-jet" fill="none" stroke="#60c5ef" strokeWidth="13" strokeLinecap="round">
          <path d="M0 0C-16 -65 -71 -77 -90 -38M0 0C16 -65 71 -77 90 -38"/>
          <path d="M0 -45C-100 -105 -18 -138 0 -104C18 -138 100 -105 0 -45" fill="#78d7fa" stroke="white" strokeWidth="4"/>
        </g>
      </g>}
      {stars && <g transform={`translate(${withPhoto ? 435 : 430} 45)`}>
        {[-1,1].map(side => <path key={side} className="friend-star" style={{transformOrigin:`${side*92}px 35px`}}
          transform={`translate(${side*92} 35)`} d="M0 -42 Q4 -3 32 0 Q4 3 0 42 Q-4 3 -32 0 Q-4 -3 0 -42" fill="#ffc339" stroke="white" strokeWidth="3"/>)}
      </g>}
      <g className="friend-celebrate">
        {[-1,1].map(side => <text key={side} x={444+side*326} y={228+side*44} fontSize="95" textAnchor="middle">{gifts[key]}</text>)}
        <path transform="translate(491 -3) scale(.68)" d="M444 200C278 97 399 52 444 119C489 52 610 97 444 200" stroke="white" strokeWidth="6" fill="#fa6384"/>
      </g>
    </g>
  </svg>;
}
