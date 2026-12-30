// 도움말에서 고른 안내를 실제 화면이 준비되면 다시 시작한다.
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ONBOARDING_REPLAY_STATE_KEY } from "../constants/onboardingReplay";
import useOnboarding from "./useOnboarding";

/** 이용 방법에서 넘긴 다시 보기 요청을 대상 화면이 준비된 뒤 한 번만 실행한다. */
export default function useOnboardingReplay(tutorialKey, ready = true, onReplay) {
  const location = useLocation();
  const navigate = useNavigate();
  const { openTutorial, closeTutorial } = useOnboarding();
  const replayKey = location.state?.[ONBOARDING_REPLAY_STATE_KEY];
  const pathname = location.pathname;

  useEffect(() => {
    if (!ready || replayKey !== tutorialKey) return;

    // 채팅처럼 서버 진행 상태가 없거나 먼저 모달을 열어야 하는 안내는 해당 화면에서 시작한다.
    if (onReplay) onReplay();
    else openTutorial(tutorialKey, { force: true });
    const state = { ...location.state };
    delete state[ONBOARDING_REPLAY_STATE_KEY];
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state, preventScrollReset: true }
    );
  }, [ready, replayKey, tutorialKey, location, navigate, openTutorial, onReplay]);

  // 다른 저금통으로 바로 이동하는 경우에도 이전 화면의 안내를 닫는다.
  useEffect(() => () => closeTutorial(tutorialKey), [closeTutorial, pathname, tutorialKey]);
}
