// 서버 스타일 식별자는 유지하고, 선택 화면의 설명과 예시 자산만 관리한다.
export const AI_STYLE_PREVIEWS = [
  {
    "id": "CUTE_2D",
    "title": "귀여움",
    "description": "또렷한 선과 둥근 색면으로 사랑스러운 일러스트를 만들어요.",
    "image": "/images/ai-styles/cute-2d.webp",
    "background": "#fff1f2",
    "border": "#f9a8d4",
    "color": "#be185d",
    "icon": "✿"
  },
  {
    "id": "SOFT_25D",
    "title": "3D",
    "description": "말랑한 점토 같은 볼륨과 은은한 그림자를 더해요.",
    "image": "/images/ai-styles/soft-3d.webp",
    "background": "#ede9fe",
    "border": "#c4b5fd",
    "color": "#6d28d9",
    "icon": "◉"
  },
  {
    "id": "HAND_DRAWN",
    "title": "손그림",
    "description": "연필과 펜의 편안한 선, 색연필의 포근한 질감을 담아요.",
    "image": "/images/ai-styles/hand-drawn.webp",
    "background": "#fffbeb",
    "border": "#fcd34d",
    "color": "#92400e",
    "icon": "✎"
  },
  {
    "id": "WEIRDO",
    "title": "기괴",
    "description": "원래 모습을 알아볼 수 있게, 형태를 뒤틀어 낯선 상상을 더해요.",
    "image": "/images/ai-styles/weirdo.webp",
    "background": "#ecfccb",
    "border": "#bef264",
    "color": "#4d7c0f",
    "icon": "✦"
  },
  {
    "id": "PIXEL",
    "title": "픽셀",
    "description": "작은 네모와 제한된 색으로 레트로 게임 같은 분위기를 만들어요.",
    "image": "/images/ai-styles/pixel.webp",
    "background": "#e0e7ff",
    "border": "#a5b4fc",
    "color": "#4338ca",
    "icon": "▦"
  },
  {
    "id": "DORAEMON",
    "title": "도라에몽",
    "description": "인물은 닮은 도라에몽 친구로, 사물은 미래의 비밀 도구로 그려요.",
    "image": "/images/ai-styles/doraemon.svg",
    "background": "#ecfeff",
    "border": "#67e8f9",
    "color": "#155e75",
    "icon": "ϟ"
  },
  {
    "id": "SHIN_CHAN",
    "title": "짱구",
    "description": "둥근 볼과 익살스러운 표정으로 평범한 하루를 유쾌하게 그려요.",
    "image": "/images/ai-styles/shin-chan.svg",
    "background": "#fff4cf",
    "border": "#f8cd73",
    "color": "#9c3b23",
    "icon": "☀"
  },
  {
    "id": "GHIBLI",
    "title": "지브리",
    "description": "하울의 황동 장치와 모노노케 히메의 깊은 숲을 한 장면에 담아요.",
    "image": "/images/ai-styles/ghibli.svg",
    "background": "#edf3dc",
    "border": "#b7cd98",
    "color": "#355736",
    "icon": "❧"
  },
  {
    "id": "YOUR_NAME",
    "title": "너의 이름은",
    "description": "빛이 스치는 머리카락과 섬세한 반사광으로 그날의 분위기를 살려요.",
    "image": "/images/ai-styles/your-name.svg",
    "background": "#eaf1ff",
    "border": "#b2c6f7",
    "color": "#414e89",
    "icon": "✧"
  }
];

// 이전에 만든 후보와 문의 내역에는 당시 스타일 이름을 계속 표시한다.
export const AI_STYLE_LABELS = {
  ...Object.fromEntries(AI_STYLE_PREVIEWS.map(({ id, title }) => [id, title])),
  NEON_DRAWING: "네온 드로잉", WATERCOLOR: "수채화", CHROME_MIRROR: "크롬 미러", RISO_PRINT: "리소 프린트",
};

// 현재 선택할 수 있는 생성 스타일인지 확인한다.
export function isSelectableStyle(id) {
  return AI_STYLE_PREVIEWS.some(style => style.id === id);
}
