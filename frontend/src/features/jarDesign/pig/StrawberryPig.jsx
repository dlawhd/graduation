// 딸기 장식이 있는 돼지 저금통을 그린다.
import { useId } from "react";
import smallFrame from "../thumbnails/pig-frame.webp";
import smallFriend from "../thumbnails/pig-friend.webp";
import PigParts from "./PigParts";
import { crownUrl, pigPose } from "./pigArtwork.mjs";
import "./pig.css";

/** 캐릭터와 왕관을 따로 움직이고 몸통과 배지의 이동은 바깥 무대에서 처리한다. */
export default function StrawberryPig({withPhoto,onError,thumbnail=false}) {
  const id = "pig-"+useId().replace(/:/g,"");
  const {src,rect:[x,y,w,h],cx,cy,size,angle}=pigPose(withPhoto);
  return <svg onAnimationEnd={event=>{
    if(event.target.classList.contains("pig-crown")) event.currentTarget.removeAttribute("data-reaction");
  }} className="strawberry-pig absolute inset-0 h-full w-full pointer-events-none" aria-hidden="true" viewBox="0 0 480 480">
    <ellipse cx="240" cy={withPhoto?425:447} rx="146" ry="10" fill="#844022" opacity=".13"/>
    <g transform={`translate(${x} ${y}) scale(${w/1254} ${h/1254})`}>
      <PigParts {...{id,withPhoto,onError}} src={thumbnail ? (withPhoto ? smallFrame : smallFriend) : src}/>
    </g>
    <g transform={`translate(${cx} ${cy}) rotate(${angle})`}>
      <g className="pig-crown">
        <image href={crownUrl} x={-size/2} y={-size/2} width={size} height={size} onError={onError}/>
        <path className="pig-glint" d="M-17 -23 Q-16 -9 -5 -8 Q-16 -7 -17 7 Q-18 -7 -29 -8 Q-18 -9 -17 -23" fill="#fffcef"/>
      </g>
      <path className="pig-rays" d="M40 -44 l4 -14 M55 -34 l12 -11 M65 -17 l14 -4" stroke="#e99047" strokeWidth="6" strokeLinecap="round"/>
    </g>
    <g className="pig-hearts" fill="#ed4f77" stroke="#fff3e7" strokeWidth="2">
      {[ [52,160,1.1],[426,198,.85],[95,88,.7] ].map(([hx,hy,k])=>
        <path key={hx} transform={`translate(${hx} ${hy}) scale(${k})`} d="M0 15C-38 -9 -10 -23 0 -9C10 -23 38 -9 0 15Z"/>)}
    </g>
  </svg>;
}
