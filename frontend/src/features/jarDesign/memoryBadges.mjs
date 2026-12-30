// 그림의 100 단위 도면에서 편지가 도착할 지점을 지정한다.
export const badgeGroups = {
  전체: [],
  동물: [
    ["bear", "곰돌이", 50, 58],
    ["cat", "고양이", 50, 66],
    ["dog", "강아지", 50, 56],
    ["rabbit", "토끼", 50, 69],
    ["hamster", "햄스터", 50, 54],
    ["crocodile", "악어", 50, 55],
    ["whale", "고래", 37, 61],
    ["octopus", "문어", 50, 57],
    ["puffer", "복어", 50, 55],
  ],
  자연: [
    ["sunflower", "해바라기", 50, 42],
    ["mushroom", "버섯", 50, 49],
    ["cactus", "선인장", 50, 61],
    ["shell", "조개", 50, 57],
    ["tree", "작은나무", 50, 63],
    ["cloud", "구름", 50, 54],
  ],
  음식: [
    ["toaster", "토스터", 50, 31],
    ["pudding", "푸딩", 50, 32],
    ["popcorn", "팝콘", 50, 42],
    ["croissant", "크루아상", 50, 54],
    ["cocoa", "코코아", 44, 36],
    ["cake", "케이크", 50, 56],
  ],
  소품: [
    ["camera", "즉석카메라", 52, 51],
    ["mailbox", "우체통", 48, 48],
    ["book", "다이어리", 50, 50],
    ["gift", "선물상자", 50, 44],
    ["radio", "라디오", 50, 62],
    ["house", "작은집", 50, 67],
  ],
};

// 배지 종류별 표시 설정을 목록으로 구성한다.
function makeBadges(category, rows) {
  return rows.map(([badge, name, x, y]) => ({
    id: "MJ_" + badge.toUpperCase() + "_GATE", badge, name, collection: category,
    aspectRatio: 1, freeform: true,
    target: { x: x / 100, y: y / 100, width: .25, height: .08 },
  }));
}

for (const [category, rows] of Object.entries(badgeGroups)) {
  if (category === "전체") continue;
  badgeGroups[category] = makeBadges(category, rows);
  badgeGroups.전체.push(...badgeGroups[category]);
}

// 기존 저금통의 판타지 배지는 그대로 표시하되 새로 선택할 수 없게 한다.
export const retiredBadges = [
  ...makeBadges("판타지", [
    ["planet", "작은행성", 50, 50],
    ["orb", "수정구슬", 50, 44],
    ["dragon", "아기용", 50, 56],
    ["hat", "마법모자", 50, 66],
    ["moon", "초승달", 54, 58],
    ["potion", "마법물약", 50, 26],
  ]),
  { ...badgeGroups.동물.find(entry => entry.badge === "crocodile"), id: "MJ_PENGUIN_GATE" },
];
