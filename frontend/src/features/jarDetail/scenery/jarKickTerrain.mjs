// 배경별 지면 위치를 화면 좌표로 바꿔 저금통이 닿을 곳을 찾는다.

/** 발차기의 이동 범위와 지면을 원본 풍경의 0~1 좌표로 기록한다. 앞에 놓인 영역부터 판정한다. */
export const KICK_TERRAIN = {
  REED_LAKE: {
    far: .11, near: .99, small: .1, large: 1.4, ground: "leaves",
    zones: [
      ["leaves", [[.51,.684],[.767,.684],[.783,.81],[.83,.89],[.91,1],[.207,1],[.34,.825],[.50,.79]]],
      ["water", [[.023,.526],[.489,.516],[.57,.496],[.832,.534],[.898,.615],[.806,.785],[.27,.855],[.11,.782]]],
    ],
  },
  MAPLE_HANOK: {
    far: .54, near: .99, small: .1, large: 1.4, ground: "leaves",
    zones: [["earth", [[.28,.622],[.83,.625],[.817,.749],[.257,.749]]]],
  },
  TEA_FIELDS: {
    far: .1, near: .949, small: .1, large: 1.4, ground: "tea",
    zones: [["earth", [[.38,.72],[.53,.682],[.797,.704],[.875,.763],[.799,.823],[.48,.822],[.338,.776]]]],
  },
  LAVENDER_HILL: {
    far: .555, near: .931, small: .1, large: 1.4, ground: "lavender",
    zones: [["earth", [[.373,.757],[.47,.713],[.768,.71],[.866,.775],[.855,.911],[.38,.916]]]],
  },
  COAST: {
    far: .494, near: .984, small: .1, large: 1.4, ground: "wetRock",
    zones: [
      ["earth", [[.35,.715],[.48,.655],[.665,.658],[.825,.72],[.826,.99],[.295,.99],[.304,.838]]],
      ["foam", [[0,.506],[.404,.494],[.637,.501],[.804,.55],[.804,.651],[.535,.646],[.357,.71],[.245,.739],[.295,.88],[.137,1],[0,1]]],
    ],
  },
  BAMBOO_GROVE: {
    far: .564, near: .988, small: .1, large: 1.4, ground: "earth",
    zones: [
      ["grass", [[0,.56],[.245,.635],[.42,.682],[.37,.765],[.413,.895],[.341,.983],[0,1]]],
      ["grass", [[.789,.56],[1,.548],[1,1],[.72,.964],[.781,.79]]],
    ],
    // 화면 오른쪽 앞의 대나무와 그에 붙은 잎을 원래 그림에서 가려 쓰는 경계.
    occluder: [[.886,.692],[.897,.613],[.918,.486],[.939,.324],[.956,.181],[.981,.104],
               [.998,.109],[.973,.302],[.956,.498],[.943,.709],[.925,.83],[.885,.882]],
  },
  HYDRANGEA_GREENHOUSE: {
    far: .61, near: .986, small: .1, large: 1.4, ground: "wetStone",
    zones: [["glass", [[.518,.598],[.834,.598],[.917,.627],[.926,.733],[.511,.733]]]],
  },
  AURORA_SNOWFIELD: {
    far: .621, near: .992, small: .1, large: 1.4, ground: "snow",
    zones: [["earth", [[.412,.747],[.474,.709],[.695,.711],[.742,.779],[.728,.872],[.418,.872]]]],
  },
  RED_DUNES: {
    far: .53, near: .99, small: .1, large: 1.4, ground: "sand",
    zones: [["rock", [[.213,.764],[.319,.716],[.377,.674],[.837,.662],[.997,.722],[.993,.808],
                      [.821,.857],[.385,.87],[.255,.851]]]],
  },
  RAINY_ALLEY: {
    far: .601, near: .955, small: .1, large: 1.4, ground: "wetStone",
    zones: [
      ["puddle", [[.297,.652],[.333,.62],[.386,.635],[.422,.654],[.389,.68],[.326,.684]]],
      ["rock", [[.267,.799],[.334,.72],[.824,.739],[.956,.781],[.943,.917],[.265,.915]]],
    ],
  },
};

// 화면 크기와 풍경 비율에 맞는 좌표 변환을 계산한다.
export function sceneryFraming(width, height, sourceWidth, sourceHeight, alignX, alignY) {
  const ratio = Math.max(width / sourceWidth, height / sourceHeight);
  const imageWidth = sourceWidth * ratio;
  const imageHeight = sourceHeight * ratio;
  return { imageWidth, imageHeight, offsetX: (imageWidth - width) * alignX, offsetY: (imageHeight - height) * alignY };
}

// 지면에 닿을 위치를 계산한다.
export function groundPoint(frame, x, y) {
  return [(x + frame.offsetX) / frame.imageWidth, (y + frame.offsetY) / frame.imageHeight];
}

// 화면의 점을 풍경 좌표로 바꾼다.
export function scenePoint(frame, x, y) {
  return [x * frame.imageWidth - frame.offsetX, y * frame.imageHeight - frame.offsetY];
}

// 좌표가 다각형 내부인지 확인한다.
export function inPolygon(x, y, polygon) {
  let inside = false;
  for (let j = polygon.length - 1, i = 0; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

// 주어진 위치에서 바닥의 높이를 구한다.
export function groundAt(terrain, x, y) {
  return terrain.zones.find(([, polygon]) => inPolygon(x,y,polygon))?.[0] ?? terrain.ground;
}

/** 원래 받침을 100%로 유지하면서 가까운 지면과 먼 지면 사이의 크기를 연속적으로 보간한다. */
export function groundScale(terrain, anchorY, y) {
  const far = y < anchorY;
  const limit = far ? terrain.far : terrain.near;
  const ratio = limit === anchorY ? 0 : Math.min(1, Math.max(0, (y - anchorY) / (limit - anchorY)));
  return 1 + ratio * ((far ? terrain.small : terrain.large) - 1);
}
