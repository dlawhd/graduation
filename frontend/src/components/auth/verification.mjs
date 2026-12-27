const methods = new Set(["LOCAL", "NAVER", "GOOGLE", "KAKAO"]);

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

export function remainingSeconds(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function formatRemainingTime(seconds) {
  const safe = Math.max(0, seconds);
  return [Math.floor(safe / 60), safe % 60].map(value => String(value).padStart(2, "0")).join(":");
}
