// 저금통 목록의 날짜와 남은 일수를 표시한다.
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

// 날짜를 보기 좋게 바꿔주는 함수
export function formatDate(dateTime) {
  if (!dateTime) return "-";

  const date = new Date(dateTime);

  // 날짜가 이상하면 "-" 로 보여주기
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// 날짜 문자열을 안전하게 Date 객체로 바꾸는 함수
export function parseDate(dateTime) {
  if (!dateTime) return null;

  const date = new Date(dateTime);
  if (Number.isNaN(date.getTime())) return null;

  return date;
}

// D-day 텍스트를 만들어주는 함수
export function getDdayText(openAt, isOpen) {
  if (isOpen) return "열림";

  const openDate = parseDate(openAt);
  if (!openDate) return "날짜 미정";

  const diff = openDate.getTime() - Date.now();
  const days = Math.ceil(diff / MILLISECONDS_PER_DAY);

  if (diff <= 0) return "열림 확인 중";
  if (days === 1) return "D-1";

  return `D-${days}`;
}
