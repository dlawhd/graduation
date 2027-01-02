// 기존 디자인에서 다시 시작할 작업 단계를 저장하고 불러온다.
import { deviceStorage } from "../../browserStorage.mjs";
/** 서버 초안에 딸린 입력 중 아직 제출하지 않은 이름, 날짜와 확정 단계를 계정별로 보관한다. */
export function designResumeKey(userId, draftId, part) {
  return /^[1-9]\d*$/.test(String(userId)) && /^[1-9]\d*$/.test(String(draftId))
    ? `memoryjar:design-resume:v1:${userId}:${draftId}:${part}` : null;
}
// 작업을 이어갈 지점을 읽는다.
export function readDesignResume(userId, draftId, part) {
  try {
    const key = designResumeKey(userId, draftId, part);
    return key ? JSON.parse(deviceStorage.getItem(key) || "null") : null;
  } catch { return null; }
}
// 다음에 복원할 작업 위치를 기록한다.
export function writeDesignResume(userId, draftId, part, value) {
  const key = designResumeKey(userId, draftId, part);
  if (!key) return;
  const saved = value == null ? deviceStorage.removeItem(key) : deviceStorage.setItem(key, JSON.stringify(value));
  // 이름 입력 화면이 자동 저장 실패를 사용자에게 알릴 수 있도록 전달한다.
  if (!saved) throw new Error("이 기기에 작업을 저장하지 못했어요.");
}
