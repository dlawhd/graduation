// 계정 인증 수단과 남은 시간을 화면용 값으로 변환한다.
const methods = new Set(["LOCAL", "NAVER", "GOOGLE", "KAKAO"]);

// 사용 가능한 로그인 수단을 공통 형식으로 정리한다.
export function normalizeLoginMethods(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(value => String(value).trim().toUpperCase())
    .filter(value => methods.has(value)))];
}

// 서버의 LocalDateTime은 한국 시각이다. 명시된 시간대는 그대로 사용한다.
export function parseKstDateTime(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = value.trim().replace(/(\.\d{3})\d+/, "$1");
  const time = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(date) ? date : date + "+09:00");
  return Number.isNaN(time) ? null : time;
}

// 만료 시각까지 남은 초를 계산한다.
export function remainingSeconds(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

// 남은 시간을 화면의 타이머 형식으로 바꾼다.
export function formatRemainingTime(seconds) {
  const safe = Math.max(0, seconds);
  return [Math.floor(safe / 60), safe % 60].map(value => String(value).padStart(2, "0")).join(":");
}

// 세 인증 화면은 같은 한국 시간 기준으로 발송 결과를 검사한다.
export function verificationDeadline(result) {
  const expiresAt = parseKstDateTime(result?.expiresAt);
  /*
   * 정상 응답이라면 서버가 expiresAt을
   * 반드시 보내줘야 한다.
   *
   * 혹시 예상치 못한 응답이 왔다면
   * 인증 UI를 성공 상태로 만들지 않는다.
   */
  if (!expiresAt) {
    throw new Error(
      "인증번호 만료 시간을 확인하지 못했어요."
    );
  }
  return expiresAt;
}
