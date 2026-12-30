/** 정사각형 원본·AI·PIXEL 이미지에 공통으로 쓰는 슬롯 렌더링 계약이다. */
import { getSlotAppearance } from "./slotCatalog.mjs";
export { SLOT_STYLES } from "./slotCatalog.mjs";
export const SLOT_MIN_WIDTH = 0.12;
export const SLOT_WIDTH_RANGE = 0.16;
export const SLOT_ASPECT_RATIO = 3.5;
export const DEFAULT_SLOT = { centerX: 0.5, centerY: 0.5, sizeRatio: 0.5 };
export const slotStyle = (value) => getSlotAppearance(value).id;

// 값이 허용 범위를 벗어나지 않도록 보정한다.
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value) => Number(value.toFixed(5));

/** 기존 0~1 저장 값은 12~28% 그대로다. V44의 -0.5~0 구간만 4~12% 작은 입구를 추가한다. */
export function slotDimensions(sizeRatio, style) {
  const width = (1200000 + 16 * Math.round(sizeRatio * 100000)) / 10000000;
  return { width, height: width / getSlotAppearance(style).aspectRatio };
}

/** DB 소수점 다섯 자리로 양자화한 뒤에도 슬롯이 경계 밖으로 나가지 않도록 안쪽으로 보정한다. */
export function normalizeSlot(slot) {
  const sizeRatio = round(clamp(slot.sizeRatio, -0.5, 1));
  // 정수 분수로 계산해 0.14가 부동소수 오차로 0.14001로 밀리지 않게 한다.
  const widthNumerator = 1200000 + 16 * Math.round(sizeRatio * 100000);
  const minX = Math.ceil(widthNumerator / 200) / 100000;
  // 이전 ID는 기존 700 분모 그대로, 자유형은 정사각 경계까지 검사한다.
  const minY = Math.ceil(widthNumerator / (200 * getSlotAppearance(slot.slotStyle).aspectRatio)) / 100000;
  return {
    ...(slot.slotStyle ? { slotStyle: slotStyle(slot.slotStyle) } : {}),
    centerX: round(clamp(slot.centerX, minX, 1 - minX)),
    centerY: round(clamp(slot.centerY, minY, 1 - minY)),
    sizeRatio,
  };
}

/** 화면의 위치·크기에 무관하게 실제 정사각형 이미지 영역을 기준으로 좌표를 계산한다. */
export function slotAtPointer(slot, clientX, clientY, bounds) {
  if (bounds.width <= 0 || bounds.height <= 0) return slot;
  return normalizeSlot({
    ...slot,
    centerX: (clientX - bounds.left) / bounds.width,
    centerY: (clientY - bounds.top) / bounds.height,
  });
}

// 투입구의 설정이 이전 값과 같은지 비교한다.
export function sameSlot(first, second) {
  return Boolean(first && second && first.centerX === second.centerX
    && first.centerY === second.centerY && first.sizeRatio === second.sizeRatio
    && slotStyle(first.slotStyle) === slotStyle(second.slotStyle));
}

/** 미저장 Draft의 NULL을 숫자 0으로 잘못 복원하지 않는다. */
export function storedSlot(draft) {
  const values = [draft.slotCenterX, draft.slotCenterY, draft.slotSizeRatio];
  if (values.some((value) => value == null || !Number.isFinite(Number(value)))) return null;
  return { centerX: Number(values[0]), centerY: Number(values[1]), sizeRatio: Number(values[2]),
    ...(draft.slotStyle ? { slotStyle: slotStyle(draft.slotStyle) } : {}) };
}
