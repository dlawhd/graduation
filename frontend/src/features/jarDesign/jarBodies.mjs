// 모양 선택 화면에서 사용할 저금통 도면과 검색 조건을 관리한다.
import { PLUSH_FRIENDS } from "./plush/friends.mjs";
import { ANIMAL_BODY_CATALOG } from "./animalBodyCatalog.mjs";
import { customJarBody } from "./customJarBody.mjs";

/** 저금통의 고정 ID와 480×480 도면이다. 사진과 AI 이미지는 도면 안의 창에만 표시한다. */
const palettes = {
  mint: ["#fbfffd", "#d5eee4", "#72b5a0", "#b9904d"],
  blush: ["#fff8f6", "#f7d4d5", "#cf919e", "#b98856"],
  lilac: ["#faf8ff", "#ddd4f3", "#a692d4", "#b4925b"],
  sky: ["#f6fcff", "#cde7f4", "#80b3cd", "#c49b5d"],
  cream: ["#fffdf6", "#f4e6c8", "#cbb58c", "#a87741"],
  amber: ["#fff6dc", "#edc483", "#bc874f", "#865634"],
  peach: ["#fff8ee", "#f2d4b3", "#d4a278", "#9f7754"],
  ocean: ["#ecfbff", "#b8dbdf", "#649ba7", "#b59566"],
};

// 형태, 사진 창, 입구는 저장 데이터의 좌표 계약이다. 외형 취향은 별도로 관리해 기존 저금통도 안전하게 꾸민다.
// 배열 순서: 밝은 면, 본체, 그늘, 장식, 전시장 밝은 색, 전시장 그늘, 디테일 설명, 소재 설명.
const finishes = {
  CLASSIC: ["#ccebdd", "#438c77", "#174e43", "#bd9757", "#e9f0e6", "#ceded2", "황동 테두리 · 식물 음각", "에메랄드 유리 · 브러시드 황동"],
  BELLO: ["#f8e0db", "#d28786", "#8f455b", "#c39c6d", "#f7e9e5", "#e9d2d3", "로즈 유약 · 물결 세공", "로즈 유광 도자기"],
  APOTHECARY: ["#b8d9bb", "#4e7d59", "#244b38", "#b69058", "#e9ede1", "#cdd8bc", "허브 각인 · 빈티지 코르크", "포레스트 유리 · 천연 코르크"],
  MILK: ["#fff8e6", "#e9dcc2", "#a49a81", "#477b9e", "#f7f0de", "#dde7e7", "코발트 꽃 · 밀크 글라스", "아이보리 글라스 · 코발트 핸드페인팅"],
  FACET: ["#d9f7ee", "#74bbbf", "#376c89", "#b7a983", "#e7f3ee", "#c5dfe7", "빛의 프리즘 · 팔각 컷", "아쿠아 프리즘 · 샴페인 금속"],
  PERFUME: ["#ebc2d3", "#a4557f", "#542847", "#c9a255", "#f4e5ec", "#e0c9de", "아르데코 · 자수정 마개", "플럼 크리스털 · 골드 필리그리"],
  DOME: ["#e4f3f7", "#9dbdce", "#536f97", "#9f794c", "#eef2f9", "#d0dcee", "겨울 정원 · 월넛 받침", "서리 유리 · 월넛 목재"],
  HEART: ["#ffd1c4", "#e27b82", "#9c374e", "#c89a59", "#fbe8e3", "#edc9cf", "리본 · 장미빛 로켓", "코랄 에나멜 · 앤티크 골드"],
  STAR: ["#fff0b6", "#d5ae59", "#96723c", "#7c6848", "#faf1d8", "#e6d6ae", "별자리 나침반 · 별빛 세공", "샴페인 에나멜 · 브론즈"],
  MOON: ["#ebdaba", "#b8a283", "#635671", "#c6a769", "#eae7f1", "#c9c1da", "새벽 초승달 · 금빛 별", "문스톤 도자기 · 별빛 금박"],
  CLOUD: ["#f1e9ff", "#c7b8e4", "#857eaf", "#c6a779", "#eeeafa", "#d4daef", "비 오는 구름 · 작은 참", "라벤더 도자기 · 황동 빗방울"],
  SHELL: ["#ffe0c9", "#dca4ae", "#9a769d", "#b49c72", "#f8eade", "#e8d3e4", "진주 · 오팔빛 부채살", "피치 진주 유약 · 오팔 세공"],
  PEARL: ["#e1f6ed", "#bdcce0", "#8277a8", "#bda46d", "#e8f2ef", "#dbd5ed", "오로라 · 보석 받침", "오팔 유리 · 골드 크래들"],
  CRYSTAL: ["#dbc8f6", "#9a72b9", "#503d7c", "#c4a268", "#f0e8f7", "#d6c6e9", "보랏빛 수정 · 골드 와이어", "자수정 크리스털 · 황동 세공"],
  PLANET: ["#f3d4ad", "#c0879c", "#695783", "#c6a262", "#f0e8ee", "#d9c9df", "토성의 고리 · 우주 항해", "오로라 에나멜 · 황동 궤도"],
  ROCKET: ["#bae2db", "#598e91", "#2b506d", "#c16d50", "#e4efea", "#c8d8df", "레트로 우주선 · 탐험 배지", "페트롤 에나멜 · 코퍼 핀"],
  HOUSE: ["#ffedce", "#ebc29a", "#b98568", "#b95b49", "#f8ede0", "#ecd7c4", "테라코타 기와 · 담쟁이", "크림 도자기 · 구운 테라코타"],
  CASTLE: ["#e5d5ee", "#b7a4cf", "#726486", "#866992", "#efebf5", "#d5c8e5", "자줏빛 첨탑 · 동화 속 성", "라일락 석기 · 플럼 지붕"],
  TEAPOT: ["#d6ebd1", "#8bae90", "#4a7564", "#b79762", "#edf0e1", "#d1dfcc", "꽃무늬 셀라돈 · 오후의 차", "셀라돈 도자기 · 금빛 꽃무늬"],
  LANTERN: ["#ffe3a5", "#d4a553", "#785a3b", "#4e6960", "#e8ede6", "#c6d4c7", "숲의 등불 · 브론즈 프레임", "호박 유리 · 포레스트 브론즈"],
  PIG: ["#ffe0d5", "#e9a49d", "#b9747f", "#bf934e", "#fae9e0", "#edceca", "딸기 리본과 행운의 왕관", "복숭아빛 봉제 인형"],
  CAT: ["#8c9aa6", "#3e536a", "#26384d", "#d0aa65", "#e5e9ef", "#c7d1de", "밤하늘 망토 · 초승달 목걸이", "미드나이트 도자기 · 금빛 별자리"],
  BEAR: ["#f3cf9d", "#c99662", "#956a4e", "#8b6450", "#f7eddf", "#e6d6c0", "캐러멜 곰 · 체크 머플러", "허니 도자기 · 코지 체크"],
  RABBIT: ["#f2ddea", "#c9a6c5", "#916a98", "#c8a55f", "#f5e9f1", "#e1d0e5", "달빛 토끼 · 라일락 리본", "모브 도자기 · 달빛 브로치"],
  PANDA: ["#fff6df", "#e7e2cf", "#a39d87", "#557760", "#ebeee2", "#d6dfcb", "대나무 스카프 · 느긋한 표정", "크림 도자기 · 차콜과 대나무"],
  PENGUIN: ["#91b3c8", "#496b8a", "#2d425d", "#c98754", "#e8eff4", "#c8d8e6", "겨울 친구 · 니트 머플러", "네이비 도자기 · 테라코타 니트"],
  WHALE: ["#93c6ce", "#50879c", "#2e566f", "#c8b579", "#e4eff0", "#c3dbe1", "깊은 바다 · 별자리 고래", "오션 글레이즈 · 별빛 금박"],
  MUSHROOM: ["#fff1cf", "#e3d0ae", "#a99873", "#98474d", "#f1eddf", "#dce0ca", "와인빛 버섯 · 이끼 정원", "밀크 도자기 · 와인 레드 지붕"],
  ACORN: ["#f3d18b", "#c79b59", "#876344", "#654a36", "#f3ead8", "#ddd4b9", "월넛 모자 · 가을 잎", "꿀빛 도자기 · 월넛 나뭇결"],
  FLOWER: ["#f9c8ce", "#d77e99", "#9b4b78", "#be9c60", "#f8e6ed", "#e5cbdc", "겹겹의 피오니 · 잎사귀 받침", "피오니 에나멜 · 골드 꽃술"],
};

// 선택 목록에 쓸 저금통 외형 설정을 구성한다.
function body(id, name, description, collection, palette, path, window, slotY, extra = {}) {
  const [light, base, shade, accent, stageLight, stageShade, detail, material] = extra.finish || finishes[id] || palettes[palette];
  return Object.freeze({ id, name, description, collection, colors: Object.freeze({ light, base, shade, accent }), path,
    window: { x: window[0], y: window[1], width: window[2], height: window[3], radius: window[4] },
    slot: { centerX: 0.5, centerY: slotY / 480, sizeRatio: 0.22, slotStyle: "CAPSULE" }, ...extra,
    material: material || extra.material, detail,
    stage: Object.freeze({ light: stageLight, shade: stageShade }) });
}

export const JAR_BODY_COLLECTIONS = ["다정한 친구", "숲속의 선물"];

/** 저장된 ID의 의미가 바뀌지 않도록 순서와 무관하게 ID로 조회한다. 각 창은 몸통 안의 안전 영역이다. */
export const JAR_BODIES = Object.freeze([
  body("CLASSIC", "클래식 메모리", "황동 뚜껑 아래, 가장 오래 간직할 마음", "유리와 도자기", "mint",
    "M156 116H324V139C324 158 374 172 377 220L382 336Q382 416 305 421H175Q98 416 98 336L103 220C106 172 156 158 156 139Z", [131, 192, 218, 193, 43], 127, { material: "민트 유리 · 황동" }),
  body("BELLO", "벨로 세라믹", "조약돌처럼 둥글고 매끄러운 작은 도자기", "유리와 도자기", "blush",
    "M185 101Q240 78 295 101L311 134C371 158 409 226 399 305Q390 424 240 429Q90 424 81 305C71 226 109 158 169 134Z", [124, 194, 232, 190, 67], 133, { material: "유광 세라믹" }),
  body("APOTHECARY", "보타니컬 보틀", "허브 향이 날 것 같은 빈티지 유리병", "유리와 도자기", "mint",
    "M192 80H288V128Q288 144 315 153Q348 164 350 199V393Q350 416 327 420H153Q130 416 130 393V199Q132 164 165 153Q192 144 192 128Z", [155, 216, 170, 165, 17], 179, { material: "빈티지 유리 · 코르크" }),
  body("MILK", "밀크 보틀", "아침 식탁의 따뜻함을 담은 우윳병", "유리와 도자기", "cream",
    "M193 75H287L299 144Q303 170 326 194Q340 211 340 240V392Q340 421 312 425H168Q140 421 140 392V240Q140 211 154 194Q177 170 181 144Z", [163, 234, 154, 153, 20], 196, { material: "밀크 글라스" }),
  body("FACET", "옥타곤 글라스", "각도마다 빛이 달라지는 여덟 면의 유리", "유리와 도자기", "sky",
    "M167 114H313L373 178V357L317 419H163L107 357V178Z", [139, 191, 202, 173, 17], 147, { material: "프리즘 유리" }),
  body("PERFUME", "마음의 향수", "기억의 향을 한 방울씩 모으는 향수병", "유리와 도자기", "lilac",
    "M195 110H285V150H344Q371 150 371 180V378Q371 414 340 421H140Q109 414 109 378V180Q109 150 136 150H195Z", [139, 222, 202, 153, 19], 184, { material: "라일락 크리스털" }),
  body("DOME", "스노우 돔", "눈부신 순간을 작은 유리 정원에", "유리와 도자기", "sky",
    "M93 355V231C93 142 151 80 240 80C329 80 387 142 387 231V355Z", [131, 176, 218, 178, 72], 132, { material: "유리 돔 · 오크 받침" }),
  body("HEART", "러브 레터", "두 사람의 마음이 만나는 하트 한 조각", "작은 보석", "blush",
    "M240 126C148 28 45 117 67 222C81 294 149 363 240 426C331 363 399 294 413 222C435 117 332 28 240 126Z", [136, 191, 208, 155, 46], 155, { material: "로즈 세라믹" }),
  body("STAR", "별의 조각", "오늘의 반짝임이 내일의 별이 되도록", "작은 보석", "cream",
    "M226 74Q240 46 254 74L296 158L389 171Q420 176 397 199L331 264L347 357Q352 388 324 373L240 330L156 373Q128 388 133 357L149 264L83 199Q60 176 91 171L184 158Z", [173, 199, 134, 113, 24], 174, { material: "샴페인 포슬린" }),
  body("MOON", "달의 안부", "잠들기 전 떠오르는 소중한 얼굴", "작은 보석", "cream",
    "M332 71C190 39 77 126 80 266C82 372 173 438 280 411C328 399 369 367 389 323C309 344 249 315 221 263C185 195 224 118 332 71Z", [104, 209, 91, 115, 33], 157, { material: "아이보리 세라믹", slot: { centerX: 0.34, centerY: 0.328, sizeRatio: 0.04, slotStyle: "CAPSULE" } }),
  body("CLOUD", "구름 산책", "폭신한 하늘 위에 띄워 두는 이야기", "작은 보석", "sky",
    "M111 199C74 119 176 90 211 129C243 50 348 89 347 158C424 131 470 227 416 278Q437 358 351 374H134Q52 374 58 304C3 271 44 191 111 199Z", [124, 213, 232, 121, 48], 175, { material: "스카이 세라믹" }),
  body("SHELL", "진주빛 조개", "바다에서 주워 온 듯한 영롱한 보물함", "작은 보석", "blush",
    "M162 410L74 259C31 166 95 131 123 157C110 85 180 60 202 112C218 50 279 50 286 112C321 61 377 94 363 157C403 124 449 173 406 259L318 410Z", [140, 213, 200, 153, 68], 175, { material: "진주 유약 세라믹" }),
  body("PEARL", "오로라 펄", "은은한 빛으로 감싸는 둥근 추억", "작은 보석", "lilac",
    "M410 246C410 343 341 411 240 411S70 343 70 246S139 78 240 78S410 149 410 246Z", [131, 174, 218, 181, 85], 132, { material: "오팔 글라스" }),
  body("CRYSTAL", "비밀의 수정", "반짝이는 모서리마다 한 가지 기억", "작은 보석", "lilac",
    "M181 67H299L383 175L342 380L240 429L138 380L97 175Z", [158, 196, 164, 168, 14], 153, { material: "라벤더 크리스털" }),
  body("PLANET", "우리의 행성", "수많은 별 사이, 우리만 아는 작은 행성", "꿈꾸는 오브제", "peach",
    "M389 244C389 331 322 398 240 398S91 331 91 244S158 91 240 91S389 157 389 244Z", [148, 194, 184, 146, 66], 146, { material: "살구 세라믹 · 황동 고리" }),
  body("ROCKET", "메모리 로켓", "우리의 다음 여행을 기다리는 우주선", "꿈꾸는 오브제", "sky",
    "M171 337L118 398L108 318L164 260V214C164 141 196 98 240 55C284 98 316 141 316 214V260L372 318L362 398L309 337L294 397H186Z", [184, 192, 112, 142, 53], 167, { material: "스틸 블루 세라믹" }),
  body("HOUSE", "기억의 집", "좋아하는 사람과 살고 싶은 작은 집", "꿈꾸는 오브제", "peach",
    "M103 206L240 85L377 206V404Q377 424 353 424H127Q103 424 103 404Z", [145, 234, 190, 150, 14], 200, { material: "테라코타 · 크림 도자기" }),
  body("CASTLE", "비밀의 성", "동화 속 한 페이지를 보관하는 성", "꿈꾸는 오브제", "lilac",
    "M80 424V178H149V240H195V137H285V240H331V178H400V424Z", [166, 283, 148, 110, 38], 246, { material: "라일락 포슬린" }),
  body("TEAPOT", "티타임", "따뜻한 차 한 잔처럼 오래 남는 순간", "꿈꾸는 오브제", "mint",
    "M176 153H295C343 171 359 205 353 276C347 363 309 411 219 411C152 411 110 375 100 327L54 210L101 220L147 260C136 212 148 174 176 153Z", [151, 228, 158, 141, 49], 186, { material: "셀라돈 도자기", slot: { centerX: 0.475, centerY: 0.384, sizeRatio: 0.12, slotStyle: "CAPSULE" } }),
  body("LANTERN", "밤의 등불", "어두운 밤에도 꺼지지 않을 작은 빛", "꿈꾸는 오브제", "amber",
    "M151 151H329L350 362H365V404H115V362H130Z", [160, 204, 160, 141, 13], 166, { material: "호박 유리 · 브론즈" }),
  body("PIG", "왕관을 든 돼지", "통통한 배에 차곡차곡 모으는 행복", "다정한 친구", "blush",
    "M142 153L130 96Q129 78 150 92L193 117Q240 99 287 117L330 92Q351 78 350 96L338 153C379 181 399 225 399 284C399 354 359 394 333 402L329 432H277L274 415H206L203 432H151L147 402C121 394 81 354 81 284C81 225 101 181 142 153Z", [128, 249, 224, 133, 48], 137, { material: "로즈핑크 도자기", keywords: "복을 담은 돼지" }),
  body("CAT", "고양이의 오후", "별빛 망토를 두르고 당신의 마음을 지키는 고양이", "다정한 친구", "cream",
    "M133 182L122 71Q121 49 143 65L195 111Q240 98 285 111L337 65Q359 49 358 71L347 182C365 220 377 270 370 330Q360 421 240 425Q120 421 110 330C103 270 115 220 133 182Z", [143, 251, 194, 139, 52], 141, { material: "바닐라 세라믹" }),
  body("BEAR", "허그 베어", "말없이 안아 주는 든든한 곰 친구", "다정한 친구", "peach",
    "M143 138C89 108 109 51 152 60Q194 66 190 113Q240 100 290 113C286 66 328 48 354 73Q389 112 337 138C365 176 376 238 374 296Q374 426 240 428Q106 426 106 296C104 238 115 176 143 138Z", [141, 252, 198, 133, 55], 151, { material: "카라멜 도자기" }),
  body("RABBIT", "달토끼", "긴 귀로 당신의 이야기를 듣는 토끼", "다정한 친구", "blush",
    "M171 162C139 107 150 31 177 31Q204 31 210 146H270Q276 31 303 31C330 31 341 107 309 162C353 201 369 258 364 316Q357 425 240 428Q123 425 116 316C111 258 127 201 171 162Z", [150, 267, 180, 114, 43], 178, { material: "벚꽃 세라믹" }),
  body("PANDA", "느긋한 판다", "서두르지 않고 함께 모으는 하루", "다정한 친구", "mint",
    "M142 133C101 134 83 98 112 72Q145 41 181 105Q240 85 299 105C335 41 368 72 378 95Q393 130 338 133C379 172 383 237 381 303Q376 427 240 430Q104 427 99 303C97 237 101 172 142 133Z", [141, 259, 198, 128, 52], 141, { material: "크림 도자기 · 차콜" }),
  body("PENGUIN", "포근한 펭귄", "차가운 날에도 따뜻하게 지켜 줄 친구", "다정한 친구", "ocean",
    "M144 217C128 140 164 79 240 78C316 79 352 140 336 217L379 326Q389 356 358 349L344 337Q349 416 240 424Q131 416 136 337L122 349Q91 356 101 326Z", [158, 257, 164, 133, 52], 131, { material: "딥블루 도자기" }),
  body("WHALE", "파란 고래", "넓은 바다만큼 커다란 마음", "다정한 친구", "sky",
    "M379 269Q411 216 448 229L427 280L464 304Q425 335 384 310C362 374 277 411 190 393Q65 389 52 299C39 213 119 152 222 156C304 158 354 193 379 269Z", [103, 236, 214, 117, 44], 202, { material: "블루 글레이즈", slot: { centerX: 0.4375, centerY: 0.422, sizeRatio: 0.15, slotStyle: "CAPSULE" } }),
  body("MUSHROOM", "작은 버섯집", "비 온 뒤 숲속에서 발견한 비밀 장소", "숲속의 선물", "cream",
    "M154 202H326L350 385Q356 424 321 429H159Q124 424 130 385Z", [164, 277, 152, 111, 29], 241, { material: "테라코타 · 밀크 도자기" }),
  body("ACORN", "도토리 한 알", "작은 시작에서 자라날 커다란 이야기", "숲속의 선물", "amber",
    "M104 192H376V278C376 359 319 394 240 436C161 394 104 359 104 278Z", [143, 235, 194, 123, 40], 178, { material: "월넛 · 꿀빛 도자기" }),
  body("FLOWER", "피어나는 마음", "매일 조금씩 더 아름답게 피어나는 꽃", "숲속의 선물", "blush",
    "M174 147C146 74 226 34 264 95C309 31 382 85 352 148C431 121 455 216 390 249C457 284 416 363 351 343C358 416 271 444 242 376C204 447 125 409 140 347C64 378 22 293 91 253C23 214 75 132 140 156Z", [148, 181, 184, 158, 76], 148, { material: "피오니 세라믹" }),
  ...ANIMAL_BODY_CATALOG.map(({ id, name, description, finish, path, window, slotY, emblem, keywords }) =>
    body(id, name, description, "다정한 친구", null, path, window, slotY, { finish, emblem, keywords, newAnimal:true })),
  ...PLUSH_FRIENDS.map(friend => {
    // 원화를 읽지 못해도 액자와 사용자 사진은 남긴다. 실제 3D 윤곽은 원화에서 추출한다.
    const [x, y, width, height] = friend.frame;
    const fallback = jarBodyWindowPath({ x:x-17, y:y-17, width:width+34, height:height+34, radius:20 });
    return body(friend.id, friend.name, friend.description, "다정한 친구", null, fallback,
      friend.frame, 0, { friend, finish:friend.finish, slot:friend.slots[0], keywords: friend.keywords });
  }),
]);

const byId = new Map(JAR_BODIES.map((entry) => [entry.id, entry]));
export function getJarBody(id, customBody) { return id === "CUSTOM" ? customJarBody(customBody) : byId.get(id) || null; }

// 삭제 요청은 새 선택 목록에만 적용한다. 저장된 저금통의 ID/도면은 호환용으로 보존한다.
const galleryOrder = body => body.friend || body.id === "PIG" ? 0 : 1;
export const PREPARED_JAR_BODIES = Object.freeze(JAR_BODIES
  .filter(b => JAR_BODY_COLLECTIONS.includes(b.collection) && !["MUSHROOM","FLOWER"].includes(b.id))
  .sort((a,b) => galleryOrder(a) - galleryOrder(b)));

// 새 제작 화면에는 두 페이지의 동물만 표시한다. 기존 저금통의 3D 도면 목록은 그대로 둔다.
export const SELECTABLE_JAR_BODIES = Object.freeze([
  getJarBody("PIG"), ...PLUSH_FRIENDS.map(friend => getJarBody(friend.id)),
]);

/** 검색은 로컬 도면만 필터링한다. 선택한 본체는 검색 결과에서 숨겨져도 그대로 유지한다. */
export function filterJarBodies(collection = "전체", query = "") {
  const needle = query.trim().replace(/\s+/g, "").toLocaleLowerCase();
  return SELECTABLE_JAR_BODIES.filter((body) =>
    (collection === "전체" || (collection === "새 동물 친구" ? body.newAnimal : body.collection === collection)) &&
    (!needle || [body.name, body.description, body.detail, body.material, body.keywords, body.id].join("").replace(/\s+/g, "").toLocaleLowerCase().includes(needle)));
}

/** SVG와 HTML 사진 창에서 같은 둥근 사각형 경계를 사용한다. */
export function jarBodyWindowPath({ x, y, width, height, radius }) {
  const r = Math.min(radius, width / 2, height / 2);
  return `M${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height - r}Q${x + width} ${y + height} ${x + width - r} ${y + height}H${x + r}Q${x} ${y + height} ${x} ${y + height - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}
