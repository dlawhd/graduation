// 두 원화의 1254px 좌표에서 봉제선과 관절 위치를 따라 각 부위의 경계를 잡는다.
// 원본 한 장을 SVG use로 공유한다. 움직이는 부위 뒤에는 털 색을 이어서 빈틈을 메운다.
const friend = {
  left:[400,366,18], right:[758,472,18], mouth:[531,578,14],
  tail:[1004,865,"M972 784 L989 820 L1001 840 L1014 902 H1240 V703 H1020 L976 750Z"],
  ear:[480,102,"M208 339 Q304 232 471 163 L576 116 V-15 H90 V288Z"],
  other:[885,250,"M848 192 Q888 214 886 332 L1022 558 H1195 V83 H848Z"],
  paw:[797,756,"M757 703 Q839 628 896 402 C904 372 944 292 969 337 C1008 309 1034 388 1020 533 Q1016 660 939 784 Q865 856 764 797Z"],
  ribbon:[503,804,"M348 774 Q378 723 483 788 L526 790 Q632 740 661 792 L645 866 L605 866 L656 957 L605 989 L559 918 L543 977 L499 993 L448 947 L440 902 L388 982 L341 951 L422 845 L355 856Z"],
  nose:[543,467,"M429 467 C431 365 576 347 642 426 Q710 529 608 557 Q419 532 429 467"],
};
const framed = {
  left:[460,266,12], right:[791,304,9], mouth:[609,447,6],
  tail:[1046,966,"M1050 908 L1064 1008 H1245 V796 H1100 L1050 876Z"],
  ear:[449,95,"M251 293 Q358 197 427 105 L514 78 V-15 H134 V293Z"],
  other:[846,175,"M777 100 C895 158 805 304 973 385 H1133 V15 H777Z"],
  ribbon:[600,616,"M500 596 Q525 566 579 597 H625 Q688 565 705 606 L692 647 L671 647 L711 693 L678 713 L638 675 L600 717 L559 674 L528 709 L496 690 L535 647 H505Z"],
  nose:[610,336,"M509 334 C526 227 702 238 715 340 Q723 428 604 400 Q508 404 509 334"],
};

// 윙크한 눈이 열릴 때 같은 원화의 눈동자를 사용해 시선과 반사광을 맞춘다.
function Eye({id,point,source,closed}) {
  const [x,y,angle]=point;
  const [sx,sy,sa]=source;
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <ellipse className={closed ? "pig-peek" : "pig-happy"} rx="104" ry="90" fill={`url(#${id}-lid)`}/>
    {closed && <g className="pig-peek">
      <g transform={`rotate(${-sa}) translate(${-sx} ${-sy})`}>
        <use href={`#${id}-base`} clipPath={`url(#${id}-eye)`}/>
      </g>
    </g>}
    {!closed && <g className="pig-happy">
      <path d="M-63 19 Q-11 -38 65 10 M-62 18 Q6 -16 70 42" stroke="#64271e" strokeWidth="16" fill="none" strokeLinecap="round"/>
      <path d="M-46 6 Q-4 -26 55 6" stroke="#914236" strokeWidth="5" fill="none" strokeLinecap="round"/>
    </g>}
  </g>;
}

export default function PigParts({id,src,withPhoto,onError}) {
  const pose=withPhoto ? framed : friend;
  const {left,right,mouth,...joints}=pose;
  const cutouts=["ear","other","tail",...(withPhoto ? [] : ["paw"])];
  // 돼지 저금통의 한 부분을 그린다.
  const piece=name=>{
    const [x,y]=joints[name];
    return <g className={"pig-"+name} style={{transformOrigin:x+"px "+y+"px"}}>
      <use href={"#"+id+"-base"} clipPath={"url(#"+id+"-"+name+")"}/>
    </g>;
  };
  return <>
    <defs>
      <image id={id+"-base"} href={src} width="1254" height="1254" onError={onError}/>
      <radialGradient id={id+"-lid"}>
        <stop stopColor="#ffb4b2"/><stop offset=".82" stopColor="#ffb1ae"/><stop offset="1" stopColor="#ffb1ae" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+"-blush"}>
        <stop stopColor="#fc3e5d" stopOpacity=".66"/><stop offset="1" stopColor="#fc3e5d" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id={id+"-fur"} x2=".3" y2="1">
        <stop stopColor="#ffc0ba"/><stop offset="1" stopColor="#e57978"/>
      </linearGradient>
      {Object.entries(joints).map(([name,[,,d]])=><clipPath key={name} id={id+"-"+name}><path d={d}/></clipPath>)}
      <clipPath id={id+"-eye"}><ellipse cx={left[0]} cy={left[1]} rx={withPhoto?69:80} ry={withPhoto?61:73}/></clipPath>
      <mask id={id+"-body"} maskUnits="userSpaceOnUse" x="0" y="0" width="1254" height="1254">
        <rect width="1254" height="1254" fill="white"/>
        {!withPhoto && <path fill="black" d="M954 538H1050V710L942 787Z"/>}
        {cutouts.map(name=><path key={name} d={joints[name][2]} fill="black"/>)}
      </mask>
    </defs>
    {!withPhoto && <path fill={"url(#"+id+"-fur)"} d="M871 261Q1097 372 1040 542L944 570Z M758 697Q930 608 955 780L844 878L740 792Z"/>}
    {piece("tail")}
    <path fill={"url(#"+id+"-fur)"} d={withPhoto
      ? "M240 345 Q325 74 590 89 Q919 75 968 434 L264 415Z"
      : "M190 428 Q273 101 608 126 Q1051 174 965 612 Q948 722 949 785 L839 851 L757 777 L719 509Z"}/>
    <use href={"#"+id+"-base"} mask={"url(#"+id+"-body)"}/>
    {piece("ear")}{piece("other")}
    <g className="pig-surprise" transform={`translate(${mouth[0]} ${mouth[1]}) rotate(${mouth[2]})`}>
      <ellipse rx="142" ry="117" fill={"url(#"+id+"-lid)"}/>
      <ellipse rx="48" ry="62" fill="#872329"/><ellipse cy="34" rx="32" ry="22" fill="#f56870"/>
    </g>
    <Eye id={id} point={left} source={left}/>
    <Eye id={id} point={right} source={left} closed/>
    <g className="pig-cheeks">
      { (withPhoto ? [[372,351],[822,404]] : [[277,446],[758,572]]).map(([cx,cy])=>
        <ellipse key={cx} cx={cx} cy={cy} rx="105" ry="70" fill={"url(#"+id+"-blush)"}/>) }
    </g>
    {piece("nose")}{piece("ribbon")}{!withPhoto && piece("paw")}
  </>;
}
