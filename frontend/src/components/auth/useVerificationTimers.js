// 인증번호 만료와 재발송 대기 시간을 같은 시계로 계산한다.
import { useRequestGate } from "../../api/useRequestGate";
import { useEffect, useState } from "react";
import { remainingSeconds } from "./verification.mjs";

const RESEND_DELAY_MS = 60_000;

// 두 타이머가 하나의 시계를 공유한다. 탭이 숨겨져도 실제 경과 시간 기준으로 복원한다.
export function useVerificationTimers() {
  // 발송과 확인은 서로 다른 요청으로 관리해 타이머와 결과를 보호한다.
  const checks = useRequestGate("verification");
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const running = Math.max(expiresAt, resendAt) > now;

  // visibilitychange 이벤트에 맞춰 화면 상태를 갱신한다.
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

  // 인증번호 확인과 재전송 대기 시간을 시작한다.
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
    checks,
    verificationRemainingSeconds: remainingSeconds(expiresAt, now),
    resendRemainingSeconds: remainingSeconds(resendAt, now),
    startVerification,
    clearVerification: () => setExpiresAt(0),
    resetTimers,
  };
}
