import { useEffect, useState } from "react";
import { remainingSeconds } from "./verification.mjs";

const RESEND_DELAY_MS = 60_000;

// 두 타이머가 하나의 시계를 공유한다. 탭이 숨겨져도 실제 경과 시간 기준으로 복원한다.
export function useVerificationTimers() {
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const running = Math.max(expiresAt, resendAt) > now;

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  function startVerification(deadline) {
    const sentAt = Date.now();
    setNow(sentAt);
    setExpiresAt(deadline);
    setResendAt(sentAt + RESEND_DELAY_MS);
  }

  // 인증 완료와 이메일 변경을 구분해 같은 주소의 재전송 제한을 유지한다.
  function resetTimers() {
    setExpiresAt(0);
    setResendAt(0);
  }

  return {
    verificationRemainingSeconds: remainingSeconds(expiresAt, now),
    resendRemainingSeconds: remainingSeconds(resendAt, now),
    startVerification,
    clearVerification: () => setExpiresAt(0),
    resetTimers,
  };
}
