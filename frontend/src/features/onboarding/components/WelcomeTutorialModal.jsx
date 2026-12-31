// 처음 온 사용자에게 추억을 모으고 다시 여는 과정을 소개한다.
import { useEffect, useRef } from "react";
import { ONBOARDING_TUTORIAL_KEY } from "../../../api/onboardingApi";
import useOnboarding from "../hooks/useOnboarding";
import "./onboarding.css";

/** 첫 편지에서 실제 저금통 목록으로 이어진다. 닫을 때 원래 키보드 위치를 돌려준다. */
export default function WelcomeTutorialModal({ onStart }) {
  const { activeTutorialKey, savingTutorialKey, error, completeActiveTutorial, skipActiveTutorial } = useOnboarding();
  const dialog = useRef(null);
  const open = activeTutorialKey === ONBOARDING_TUTORIAL_KEY.WELCOME;
  const busy = Boolean(savingTutorialKey);

  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = previous;
    };
  }, [open]);

  // 첫 방문 안내를 마무리한다.
  async function finish(start) {
    if (busy) return;
    try {
      if (!start) await skipActiveTutorial();
      else if (await completeActiveTutorial()) onStart();
    } catch {
      // 저장에 실패하면 편지를 유지하고 Provider의 오류를 표시한다.
    }
  }

  if (!open) return null;
  return (
    <dialog ref={dialog} className="guide-paper welcome-letter" aria-labelledby="welcome-title"
      onCancel={event => { event.preventDefault(); void finish(false); }}>
      <div className="letter-kicker">MEMORY JAR</div>
      <img src="/images/memory-draw-letter.webp" alt="" />
      <h2 id="welcome-title">우리의 오늘을 담아 볼까요?</h2>
      <p>함께 열어 볼 날을 정하고 쪽지와 사진을 모아요.<br />약속한 날에 그때의 우리를 다시 만나요.</p>
      {error && <p role="alert" className="guide-error">{error}</p>}
      <div className="guide-actions">
        <button type="button" className="guide-text-button" disabled={busy} onClick={() => finish(false)}>건너뛰기</button>
        <button type="button" autoFocus className="guide-primary" disabled={busy} onClick={() => finish(true)}>시작하기 <span aria-hidden="true">→</span></button>
      </div>
    </dialog>
  );
}
