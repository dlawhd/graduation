// 서버 응답과 기본값을 안내 항목별 진행 상태로 정리한다.
import { ONBOARDING_TUTORIAL_KEY } from "../../api/onboardingApi";

/*
 * 아직 서버 응답을 받기 전 사용할 기본 온보딩 상태를 만든다.
 *
 * 각 Provider가 독립된 객체를 사용하도록
 * 함수가 호출될 때마다 새로운 객체를 반환한다.
 */
export function createEmptyProgressMap() {
  return Object.values(
    ONBOARDING_TUTORIAL_KEY
  ).reduce((progressMap, tutorialKey) => {
    progressMap[tutorialKey] = {
      tutorialKey,
      handled: false,
      status: null,
      finishedAt: null,
    };

    return progressMap;
  }, {});
}

/*
 * 백엔드가 반환한 온보딩 배열을
 * tutorialKey로 바로 찾을 수 있는 객체 형태로 바꾼다.
 *
 * 변환 전:
 * [
 *   { tutorialKey: "WELCOME", ... },
 *   { tutorialKey: "JAR_LIST", ... }
 * ]
 *
 * 변환 후:
 * {
 *   WELCOME: { tutorialKey: "WELCOME", ... },
 *   JAR_LIST: { tutorialKey: "JAR_LIST", ... }
 * }
 */
export function createProgressMap(items = []) {
  const progressMap = createEmptyProgressMap();

  items.forEach((item) => {
    if (!item?.tutorialKey) {
      return;
    }

    progressMap[item.tutorialKey] = item;
  });

  return progressMap;
}

/*
 * API 오류에서 사용자에게 보여줄 수 있는 문구를 꺼낸다.
 */
export function getOnboardingErrorMessage(error) {
  return (
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.message ||
    "이용 방법 정보를 불러오지 못했어요."
  );
}
