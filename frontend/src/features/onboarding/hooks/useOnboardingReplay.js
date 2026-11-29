import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ONBOARDING_REPLAY_STATE_KEY } from "../constants/onboardingReplay";
import useOnboarding from "./useOnboarding";

/** 이용 방법에서 넘긴 다시 보기 요청을 대상 화면이 준비된 뒤 한 번만 실행한다. */
export default function useOnboardingReplay(tutorialKey, ready = true) {
  const location = useLocation();
  const navigate = useNavigate();
  const { openTutorial, closeTutorial } = useOnboarding();
  const replayKey = location.state?.[ONBOARDING_REPLAY_STATE_KEY];
  const pathname = location.pathname;

  useEffect(() => {
    if (!ready || replayKey !== tutorialKey) return;

    openTutorial(tutorialKey, { force: true });
    const state = { ...location.state };
    delete state[ONBOARDING_REPLAY_STATE_KEY];
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state, preventScrollReset: true }
    );
  }, [ready, replayKey, tutorialKey, location, navigate, openTutorial]);

  // 다른 저금통으로 바로 이동하는 경우에도 이전 화면의 안내를 닫는다.
  useEffect(() => () => closeTutorial(tutorialKey), [closeTutorial, pathname, tutorialKey]);
}
