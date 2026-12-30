// 개봉 기차 여행의 날짜 진행과 도착 문구를 계산한다.
/** 오픈 연출은 서버가 이미 공개한 현재 저금통에서만 표시한다. 연출 자체는 공개 권한을 바꾸지 않는다. */
export function canShowJarOpening(open, jar, event) {
  const jarId = Number(jar?.jarId);
  return Boolean(open && jar?.isOpen === true && Number.isSafeInteger(jarId) && jarId > 0
    && (event?.jarId == null || Number(event.jarId) === jarId));
}

const DAY = 86400000;
const KST = 9 * 3600000;
// 값이 허용 범위를 벗어나지 않도록 보정한다.
export const clamp = n => Math.min(1, Math.max(n, 0));
export const smooth = n => clamp(n) ** 2 * (3 - 2 * clamp(n));

/** 도착 문구만 실제 경과 시간으로 계산한다. 24시간부터는 기존 한국 날짜 수를 사용한다. */
function arrivalDuration(ms, days) {
  if (days == null) return [];
  if (ms >= DAY) return [{ value: days, unit: "일" }];
  if (ms < 60000) return [{ value: Math.floor(ms / 1000), unit: "초" }];
  const minutes = Math.floor(ms / 60000);
  return [
    { value: Math.floor(minutes / 60), unit: "시간" },
    { value: minutes % 60, unit: "분" },
  ].filter(part => part.value > 0);
}

/** 한국 날짜를 UTC 달력 위에 옮겨 브라우저의 시간대나 일광절약시간 영향을 없앤다. */
export function journeyDates(createdAt, openAt) {
  const end = Date.parse(openAt) + KST;
  const start = Date.parse(createdAt) + KST;
  const valid = Number.isFinite(start) && Number.isFinite(end) && start <= end;
  const days = valid ? Math.floor(end / DAY) - Math.floor(start / DAY) + 1 : null;
  const at = p => new Date(valid ? start + (end - start) * clamp(p) : end);
  // 여행 중인 시점에 맞는 표시 문구를 만든다.
  const label = p => {
    const d = at(p);
    if (!Number.isFinite(d.getTime())) return "";
    if (days === 1) return d.toISOString().slice(11, 16);
    return d.toISOString().slice(0, 10).replaceAll("-", ".");
  };
  return { at, label, days, arrival: arrivalDuration(end - start, days), duration: Math.min(24, 7.4 + (days || 1) / 110) };
}

/** 꽃이 지는 5월과 초가을 단풍 등은 두 계절의 가중치를 연속적으로 바꾼다. */
export function seasonAt(date) {
  if (!Number.isFinite(date.getTime())) return [1, 0, 0, 0];
  const y = date.getUTCFullYear(), m = date.getUTCMonth();
  const month = m + 1 + (date - Date.UTC(y, m)) / (Date.UTC(y, m + 1) - Date.UTC(y, m));
  const weights = [0, 0, 0, 0];
  const [from, to, begin, span] = month < 5 ? [3, 0, 2.7, 1.2]
    : month < 9 ? [0, 1, 5, 1] : month < 11 ? [1, 2, 9, 1.3] : [2, 3, 11, 1.2];
  weights[to] = smooth((month - begin) / span);
  weights[from] = 1 - weights[to];
  return weights;
}
