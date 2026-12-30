// 저금통에 붙일 장식 배지를 종류별로 그린다.
import "./MemoryBadge.css";

const ink = "#472f30", cream = "#fff1cf", gold = "#ffbb48", coral = "#ed7057", leaf = "#509478", blue = "#4e7893";
const oval = (cx,cy,rx,ry,fill) => <ellipse {...{cx,cy,rx,ry,fill}}/>;
const box = (x,y,width,height,rx,fill) => <rect {...{x,y,width,height,rx,fill}}/>;
const path = (d,fill="none",stroke="none",strokeWidth=2) => <path {...{d,fill,stroke,strokeWidth}}/>;
const line = (d,color=ink,width=3) => path(d,"none",color,width);
const hole = (x,y,w=25) => box(x-w/2,y-3,w,6,3,ink);
const heart = "M0 6 Q-13 -3 -6 -7 Q-2 -9 0 -5 Q4 -10 8 -6 Q12 -2 0 6";
const star = "M0 -9 Q1 -1 8 0 Q1 1 0 9 Q-1 1 -8 0 Q-1 -1 0 -9";
const pair = draw => <>{draw}<g transform="translate(100 0) scale(-1 1)">{draw}</g></>;
const move = (name,children) => <g data-act={name}>{children}</g>;
const pop = children => move("pop",children);
function face(y=45, distance=15) {
  return pair(<>
    {move("blink",<>{oval(50-distance,y,3.4,4.3,ink)}{oval(49-distance,y-1,1,1,"white")}</>)}
    {oval(45-distance,y+8,5,2.8,"#ef927c")}
  </>);
}

function Bear(){
  return <>
    {pair(<>{oval(24,25,14,14,"#bb764c")}{oval(24,25,8,8,"#f9caa0")}</>)}
    {oval(50,54,40,36,"#cd8c57")}
    <ellipse cx="50" cy="54" rx="36" ry="32" stroke="#ffe1ae" strokeDasharray="2 4" fill="none"/>
    {oval(50,61,20,16,cream)}{face(41,17)}{oval(50,51,5,3,ink)}
    {move("chew",<>{oval(50,60,11,3.5,ink)}{oval(50,61,6,1.6,"#f0847c")}</>)}
    {pair(move("puff",oval(24,65,8,6,"#e69d74")))}
  </>;
}
function Cat(){
  return <>
    {path("M13 52 L15 10 Q18 5 38 23 Q50 20 62 23 Q84 5 85 12 L88 55 Q90 88 50 89 Q9 88 13 52",cream)}
    {path("M14 42 L15 10 Q20 5 39 23 Q33 45 14 42",coral)}
    {path("M62 23 Q84 5 85 12 L87 39 Q67 40 62 23","#695052")}
    {face(44)}{line("M46 53 Q50 60 54 53")}
    {pair(line("M7 53 l14 2 M8 62 l14 -3",ink,2))}
    {pair(move("hug",oval(27,74,11,13,"#ffd7a3")))}
  </>;
}
function Dog(){
  return <>
    {move("wag",line("M66 79 Q95 85 90 60","#b86c3a",10))}
    {oval(50,49,35,36,"#f0b668")}
    {pair(move("flop",path("M31 17 Q8 8 5 51 Q9 71 23 55 Z","#945136")))}
    {oval(50,57,20,15,cream)}{face(40)}{oval(50,49,6,4,ink)}
    {move("chew",hole(50,57))}{pop(box(44,59,12,19,6,"#fa807e"))}
  </>;
}
function Rabbit(){
  return <>
    {pair(move("flop",<>{oval(35,26,11,24,cream)}{oval(35,24,5,16,"#ffad9f")}</>))}
    {oval(50,60,35,30,cream)}{face(49,13)}{oval(50,57,4,2,coral)}
    {oval(50,73,18,11,"#ffb5b5")}{pair(move("hug",oval(30,71,9,11,"#fff9ed")))}
  </>;
}
function Hamster(){
  return <>
    {pair(oval(26,23,12,12,"#df9449"))}{oval(50,52,39,37,"#efa651")}
    {oval(50,63,33,25,cream)}{face(39,16)}
    {move("left",oval(26,61,14,14,"#ffc29e"))}{move("right",oval(74,61,14,14,"#ffc29e"))}
    {move("chew",hole(50,54,14))}{box(46,57,8,6,1,"white")}
  </>;
}
function Crocodile(){
  return <>
    {move("gape",oval(50,55,39,6,"#662f37"))}
    {move("lowerJaw",<>
      {oval(50,60,25,6,"#f58680")}
      {pair(path("M22 63 L27 51 L33 63 M35 64 L40 54 L45 64",cream))}
      {path("M10 56 Q50 65 90 56 Q89 85 50 85 Q11 85 10 56",leaf)}
      {path("M16 61 Q50 69 84 61 Q76 80 50 80 Q24 80 16 61","#d6e88e")}
    </>)}
    {move("upperJaw",<>
      {pair(<>{oval(32,32,17,17,leaf)}{oval(32,31,12,12,cream)}
        {move("blink",<>{oval(34,32,5,7,ink)}{oval(32,29,2,2,"white")}</>)}</>)}
      {pair(path("M16 51 L22 64 L28 51 M30 52 L35 61 L40 52",cream))}
      {path("M8 48 Q8 35 25 36 H75 Q92 35 92 48 Q92 54 83 54 Q50 58 17 54 Q8 54 8 48","#88c66a")}
      {pair(<>{oval(40,44,3,2.5,"#31684a")}{oval(20,46,6,3,"#f8a589")}</>)}
    </>)}
  </>;
}
function Whale(){
  return <>
    {move("tail",path("M68 61 Q81 56 79 41 Q68 37 69 22 Q81 22 85 33 Q91 23 98 26 Q98 40 88 44 Q89 68 69 77","#468cb2"))}
    {path("M6 57 Q6 23 38 23 Q64 22 71 48 Q75 58 84 54 Q80 85 42 86 Q6 87 6 57","#64b6db")}
    {path("M9 62 Q37 68 74 65 Q62 87 36 84 Q14 82 9 62","#fff5dc")}
    {move("blink",<>{oval(24,47,3.6,4.4,ink)}{oval(53,47,4,4.6,ink)}</>)}{oval(52,46,1.5,1.5,"white")}{oval(23,46,1.5,1.5,"white")}
    {oval(18,55,6,3,pink)}{oval(58,55,6,3,pink)}
    {move("chew",oval(37,61,10,3,ink))}
    {move("flipper",path("M54 65 Q54 87 72 82 Q74 68 54 65","#418bb4"))}
    {move("fountain",<>
      {pair(line("M50 26 Q50 3 29 10","#50bce6",5))}
      {oval(24,12,3,5,"#75cbef")}{oval(76,12,3,5,"#75cbef")}
      {charm(50,8)}
    </>)}
  </>;
}

function Octopus(){
  const red = "#db5c67";
  return <>
    {pair(<>
      {line("M34 56 Q18 84 10 64",red,10)}
      {line("M38 56 Q28 94 18 80","#f0807d",10)}
      {line("M44 60 Q44 92 34 88",red,10)}
    </>)}
    {oval(50,41,35,34,"#fb8680")}
    {line("M26 29 Q29 22 36 20","#ffc3a7",4)}{face(40,14)}
    {oval(50,55,12,10,"#ffbe95")}{oval(50,55,7,5,"#893a47")}
    {pair(move("curl",<>
      {line("M26 63 Q24 83 36 79 Q43 77 39 70","#ff9990",12)}
      {oval(29,74,2,2,cream)}{oval(35,78,2,2,cream)}
    </>))}
    {move("ink",<>{oval(50,60,18,13,"#493951")}{oval(32,54,8,7,"#493951")}{oval(69,67,7,6,"#493951")}</>)}
  </>;
}

function Puffer(){
  return <>
    {pair(move("fin",path("M21 48 Q-2 32 9 63 Q13 69 24 56","#f39841")))}
    {Array.from({length:12},(_,i)=><g key={i} transform={`rotate(${i*30} 50 51)`}>
      {move("spike",path("M44 20 L50 9 L56 20","#e59036"))}
    </g>)}
    {oval(50,51,36,36,"#ffca5f")}
    {oval(50,63,30,23,cream)}
    {pair(<>{oval(32,29,3,3,"#e38e34")}{oval(42,24,3,3,"#e38e34")}</>)}
    {face(43,16)}{oval(50,55,9,7,coral)}
    {move("gulp",oval(50,55,5,4,ink))}
    {pair(oval(40,70,2,2,"#efc995"))}
  </>;
}

function Sunflower(){
  return <>
    {line("M50 50 V91",leaf,7)}{pair(path("M50 89 Q25 88 20 68 Q46 68 50 89",leaf))}
    {move("bloom",Array.from({length:12},(_,i)=><g key={i} transform={`rotate(${30*i} 50 41)`}>{oval(50,19,9,17,i%2?gold:"#ffdb60")}</g>))}
    {oval(50,41,20,20,"#995337")}{face(36,9)}{hole(50,44,17)}
  </>;
}
function Mushroom(){
  return <>
    {box(29,42,42,48,17,cream)}{face(66,10)}{hole(50,50)}
    {move("lid",<>{path("M6 44 Q14 7 50 7 Q86 7 94 44 Q96 57 50 54 Q4 57 6 44",coral)}
    {oval(45,25,11,10,cream)}{pair(oval(21,41,6,6,cream))}{oval(70,32,7,7,cream)}</>)}
  </>;
}
function Cactus(){
  return <>
    {move("grow",<>{line("M50 65 V24 M50 47 Q20 53 20 32 M50 56 Q80 60 80 40",leaf,18)}
    {line("M47 55 V23","#a4d877",4)}
    {[20,50,80].map((x,i)=><g key={x} transform={`translate(${x} ${[22,12,30][i]})`}>{move(["bud","bud2","bud3"][i],<>{path(heart,"#ff7195")}{oval(0,0,3,3,gold)}</>)}</g>)}</>)}
    {path("M23 61 H77 L70 91 H30", "#d5784e")}{box(19,57,62,10,4,"#f5a273")}{hole(50,61)}
    {line("M35 77 l7 5 8 -5 8 5 7 -5",cream)}
  </>;
}
function Shell(){
  return <>
    {path("M10 56 Q50 42 90 56 Q83 90 50 87 Q17 90 10 56","#d67b91")}
    {oval(50,58,39,10,"#964163")}
    {move("pearl",<>{oval(50,52,14,14,"#fff2db")}{oval(46,46,5,4,"white")}</>)}
    {move("shell",<>{path("M8 55 Q1 34 18 33 Q18 15 35 20 Q50 3 65 20 Q82 15 82 33 Q99 34 92 55 Q50 63 8 55","#f8b6ba")}
    {pair(line("M19 34 L33 52 M35 21 L43 50","#fff1db",4))}</>)}
  </>;
}
function Tree(){
  return <>
    {box(36,32,28,60,6,"#995b3c")}{line("M42 78 v9 M58 72 v8","#d49561")}
    {move("grow",<>{pair(oval(32,39,24,22,leaf))}{oval(50,28,25,22,"#78ae58")}
    {pair(oval(26,42,5,5,coral))}{pop(<>{pair(oval(42,25,6,6,coral))}{oval(58,46,5,5,gold)}</>)}</>)}
    {oval(50,65,9,12,"#512f26")}
  </>;
}
function Cloud(){
  return <>
    {pop(["#ed7772",gold,leaf,blue].map((color,i)=><g key={color} transform={`translate(0 ${i*5})`}>{line("M18 44 Q50 -20 82 44",color,5)}</g>))}
    {move("puff",<>{oval(50,44,25,25,"#e2f3ff")}{box(6,40,88,35,17,"#e2f3ff")}{face(48,14)}{hole(50,56,12)}</>)}
    {move("rain",pair(line("M26 78 l-5 9 M43 79 l-4 12","#76b9e6",5)))}
  </>;
}

const pink="#fc97a3", violet="#78589e", mint="#86ceba";
const charm=(x,y,d=heart,color=coral)=><g transform={`translate(${x} ${y})`}>{path(d,color)}</g>;
const steam=()=>move("steam",line("M34 26 q-7 -7 0 -17 M49 24 q-6 -8 1 -19 M62 27 q-5 -6 1 -15","#c28766",4));
function Toaster(){
  return <>
    {pair(box(22,75,13,13,4,ink))}
    {box(8,26,78,55,15,coral)}{hole(48,31,56)}
    {move("toast",pair(<>{box(23,13,26,21,5,cream)}{oval(36,15,15,8,cream)}{charm(36,20)}</>))}
    {box(9,34,76,45,12,"#ffa385")}{face(53)}{line("M44 61 q6 8 12 0")}
    {move("lever",box(81,35,15,8,4,ink))}{steam()}
  </>;
}
function Pudding(){
  return <>
    {oval(50,77,45,13,mint)}{oval(50,75,38,9,cream)}
    {move("jelly",<>{path("M24 31 H76 L85 71 Q50 87 15 71Z","#ffce66")}
    {line("M28 44 l-4 21",cream,5)}
    {path("M24 31 Q50 13 76 31 L78 43 Q66 39 64 49 Q59 55 56 43 Q35 47 22 39","#ad5731")}
    {face(55,12)}{hole(50,62,9)}</>)}
    {move("cherry",<>{line("M50 21 Q52 10 64 6",leaf)}{oval(50,21,10,10,"#d93f45")}{oval(46,17,3,2,pink)}</>)}
  </>;
}
function Popcorn(){
  return <>
    {[21,36,52,68,79,44,60].map((x,i)=><g key={x} transform={`translate(${x} ${[35,23,29,23,36,40,40][i]})`}>
      {move(["kernel","kernel2","kernel3"][i%3],<>{oval(0,0,12,11,gold)}{oval(-4,-4,10,10,cream)}{oval(5,-3,8,8,cream)}</>)}</g>)}
    {path("M13 39 H87 L76 91 H24Z",coral)}
    {pair(path("M25 39 H36 L41 91 H32Z",cream))}
    {box(12,38,76,7,3,"#be4839")}{oval(50,64,18,15,cream)}{charm(50,65)}
  </>;
}
function Croissant(){
  return <>
    {pair(move("split",<>{path("M50 18 Q4 16 6 64 Q9 84 24 86 Q19 59 50 59Z","#c56832")}
    {path("M7 53 Q12 26 29 28 L38 59 Q29 70 7 53",gold)}
    {path("M20 25 Q28 13 49 17 V59 L35 65Z","#eb9035")}
    {line("M14 45 l5 -8 M29 28 l6 -3",cream,4)}</>))}
    {move("lid",<>{path("M33 19 Q50 9 67 19 L61 55 Q50 62 39 55",gold)}
    {face(36,8)}{line("M46 46 q4 4 8 0")}</>)}{steam()}
  </>;
}
function Cocoa(){
  return <>
    {line("M73 42 C104 34 98 78 69 72","#bc634d",10)}
    {box(9,33,68,56,20,coral)}{oval(43,34,34,11,cream)}{oval(43,35,29,8,"#804131")}
    {move("cherry",<>{box(22,23,15,14,4,cream)}{box(48,26,16,13,4,pink)}</>)}
    {charm(44,65,heart,cream)}{steam()}{pop(charm(44,15))}
  </>;
}
function Cake(){
  return <>
    {box(10,52,80,36,8,"#dfa16b")}{box(10,67,80,9,3,cream)}{hole(50,56)}
    {move("lid",<>{box(10,31,80,25,7,pink)}
    {path("M9 40 Q9 25 50 26 Q91 25 91 40 Q86 54 74 42 Q63 58 51 42 Q36 56 26 42 Q12 55 9 40",cream)}
    {[30,50,70].map(x=><g key={x}>{box(x-3,16,6,17,2,leaf)}{move("flame",oval(x,11,4,6,gold))}</g>)}</>)}
    {charm(50,73)}
  </>;
}
function Camera(){
  return <>
    {box(18,14,20,14,5,coral)}{box(6,21,88,62,14,"#38615c")}
    {box(6,21,88,34,11,"#ffdc99")}{box(65,26,20,10,3,cream)}{oval(18,33,5,5,coral)}
    {hole(52,77,45)}{move("print",<>{box(35,76,34,31,1,"white")}{box(38,79,28,21,1,mint)}{charm(52,90)}</>)}
    {move("lens",<>{oval(52,51,24,24,cream)}{oval(52,51,20,20,blue)}{oval(52,51,14,14,"#242945")}
    {oval(46,45,5,5,"white")}{oval(57,57,3,3,mint)}</>)}
    {move("flash",<>{oval(74,31,25,25,"#fffcdb")}{line("M74 0 V64 M41 31 H105 M51 9 L96 53 M51 53 L96 9","white",5)}</>)}
  </>;
}
function Mailbox(){
  return <>
    {box(42,59,15,36,3,"#955839")}{box(12,17,75,59,12,"#b9413a")}
    {box(12,12,65,61,14,coral)}{hole(48,48,43)}
    {move("lid",box(23,38,49,10,4,"#ffc190"))}{charm(47,62,heart,cream)}
    {move("flag",<>{line("M81 56 V13",ink,5)}{box(79,9,17,14,3,gold)}</>)}{oval(81,56,5,5,cream)}
  </>;
}
function Book(){
  return <>
    {box(5,18,90,67,6,leaf)}{pair(path("M50 23 Q33 10 10 16 V75 Q32 69 50 81",cream))}
    {pair(line("M17 33 l22 3 M17 44 l22 3 M17 55 l22 3","#dbb482",2))}
    {path("M60 20 h10 v71 l-5 -6 -5 6",coral)}
    {move("page",path("M50 23 Q66 9 90 16 V75 Q70 69 50 81","#ffdfaa"))}
    {charm(70,46)}{line("M50 24 V79","#947050",2)}
  </>;
}
function Gift(){
  return <>
    {box(15,37,70,52,6,coral)}{box(43,42,14,47,1,cream)}{hole(50,45,41)}
    {move("lid",<>{box(9,28,82,17,5,"#fd9375")}{box(43,28,14,17,2,cream)}
    {move("bow",pair(line("M50 29 C16 32 26 -6 50 29",gold,7)))}</>)}
    {pop(charm(50,42))}
  </>;
}
function Radio(){
  return <>
    {move("aerial",<>{line("M25 35 L79 9",ink)}{oval(79,9,5,5,coral)}</>)}
    {box(6,29,88,58,11,"#347577")}{box(6,26,88,57,12,mint)}
    {box(17,35,65,10,4,cream)}{line("M59 35 v10",coral)}
    {move("speaker",<>{oval(31,63,16,16,blue)}{oval(31,63,10,10,ink)}{oval(31,63,6,6,cream)}</>)}
    {hole(65,57)}{oval(60,71,6,6,cream)}{oval(76,71,6,6,gold)}
  </>;
}
function House(){
  return <>
    {box(66,12,12,30,2,"#a55039")}{box(15,40,70,50,4,"#ffcd89")}
    {path("M5 44 L50 6 L95 44 L90 50 L50 20 L10 50",coral)}
    {pair(<>{box(21,53,13,19,3,blue)}{move("glow",box(21,53,13,19,3,cream))}{line("M21 62 h13 M27 53 v19","#a96444",2)}</>)}
    {box(39,50,22,40,10,ink)}{move("door",<>{box(39,50,22,40,9,leaf)}{oval(54,71,2,2,gold)}</>)}
    {charm(50,36)}{move("steam",oval(74,6,7,7,"#cdb7a9"))}
  </>;
}

function Planet(){
  return <>
    {oval(50,50,34,35,violet)}{oval(47,45,30,30,"#bc97db")}
    {line("M28 30 Q34 21 46 21",cream,4)}{face(39,12)}
    {move("orbit",<>{line("M15 52 C-35 113 145 20 84 41",gold,7)}{charm(84,37,star,cream)}</>)}
  </>;
}
function Orb(){
  return <>
    {box(22,74,56,17,7,violet)}{box(18,84,64,8,4,gold)}
    {oval(50,43,37,37,"#98c5df")}{oval(50,45,32,31,"#716db4")}
    {move("spiral",<>{line("M50 45 C65 19 83 54 56 62 Q32 69 24 43","#d596eb",5)}
    {charm(37,36,star,cream)}{charm(66,54,star,gold)}{charm(51,46,star,cream)}</>)}
    {line("M21 34 Q27 18 42 15","white",5)}
  </>;
}
function Dragon(){
  return <>
    {pair(move("wing",path("M28 54 L4 28 L7 77 Q14 66 30 79",leaf)))}
    {pair(path("M21 32 L22 7 L40 26",gold))}
    {box(18,19,64,69,29,mint)}{face(40,13)}{oval(50,63,25,19,cream)}
    {pair(oval(44,52,2,2,leaf))}{move("chew",hole(50,61,19))}
    {move("fire",<>{charm(50,66,heart,coral)}{charm(50,64,star,gold)}</>)}
  </>;
}
function Hat(){
  return <>
    {move("flip",<>{path("M19 70 Q29 3 65 8 L82 25 Q60 16 81 69",violet)}
    {box(23,51,55,14,4,gold)}{oval(50,70,45,14,"#503c7d")}{charm(43,37,star,cream)}{charm(52,58,star,coral)}</>)}
    {pair(move("ears",<>{oval(38,55,8,24,cream)}{oval(38,55,4,18,pink)}</>))}
  </>;
}
function Moon(){
  return <>
    {move("glow",oval(50,50,41,41,"#ffe799"))}
    {path("M63 9 A42 42 0 1 0 92 62 Q61 79 45 53 Q31 31 63 9",gold)}
    {line("M16 45 Q17 29 32 22",cream,4)}{line("M21 57 Q26 64 31 57")}
    {move("orbit",<>{charm(65,36,star,"#ec984e")}{charm(82,17,star,violet)}</>)}
  </>;
}
function Potion(){
  return <>
    {box(35,20,30,30,4,mint)}{oval(50,61,35,33,mint)}
    {move("liquid",path("M21 55 Q36 43 52 53 T79 53 A30 30 0 1 1 21 55",violet))}
    {box(29,19,42,10,5,leaf)}{move("lid",box(36,6,28,16,4,"#b87344"))}
    {line("M25 51 Q28 43 37 40",cream,5)}{charm(50,66,heart,pink)}
  </>;
}

const artwork = {
  bear: Bear,
  cat: Cat,
  dog: Dog,
  rabbit: Rabbit,
  hamster: Hamster,
  crocodile: Crocodile,
  whale: Whale,
  octopus: Octopus,
  puffer: Puffer,
  sunflower: Sunflower,
  mushroom: Mushroom,
  cactus: Cactus,
  shell: Shell,
  tree: Tree,
  cloud: Cloud,
  toaster: Toaster,
  pudding: Pudding,
  popcorn: Popcorn,
  croissant: Croissant,
  cocoa: Cocoa,
  cake: Cake,
  camera: Camera,
  mailbox: Mailbox,
  book: Book,
  gift: Gift,
  radio: Radio,
  house: House,
  planet: Planet,
  orb: Orb,
  dragon: Dragon,
  hat: Hat,
  moon: Moon,
  potion: Potion
};

// 편지와 장식은 배지와 같은 좌표계를 써서 크기를 바꿔도 입구에 도착한다.
export default function MemoryBadge({ entry }) {
  const Art = artwork[entry.badge];
  const {x,y} = entry.target;
  return <svg data-memory-badge={entry.badge} viewBox="0 0 100 100" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
    <g data-body=""><Art/></g>
    <g transform={`translate(${100*x} ${100*y})`}>
      <g data-letter="">
        {box(-22,-15,44,30,4,"#fffbeb")}{line("M-21 -12 L0 3 L21 -12","#cd9068",2)}{path(heart,coral)}
      </g>
    </g>
    {Array.from({length:8},(_,i)=><g key={i} data-spark="">
      {entry.badge==="radio" ? <text x="44" y="55" fill={violet} fontSize="22">♪</text>
        : entry.badge==="potion" ? oval(50,50,6,6,mint)
        : charm(50,50,entry.collection==="동물" ? heart : star,
          [gold,coral,pink,gold][i%4])}
    </g>)}
  </svg>;
}
