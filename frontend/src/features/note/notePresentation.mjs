// 작성 미리보기와 상세 화면의 텍스트, 태그 및 날짜 표시 규칙을 공유한다.
// 쪽지 태그는 서버 DTO 기준 최대 10개까지 보낼 수 있다.
// 프론트에서도 같은 숫자를 사용해서 안내 문구와 검증 기준을 맞춘다.
export const NOTE_TAG_LIMIT = 10;

// 입력값이 문자열이면 앞뒤 공백을 정리해줘.
export function toSafeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

// 태그가 배열일 수도 있고, 문자열일 수도 있으니 모두 처리해줘.
export function normalizeTags(tags) {
  if (Array.isArray(tags)) {
    return tags.map((tag) => toSafeText(tag)).filter(Boolean);
  }

  if (typeof tags === "string") {
    return tags
      .split(",")
      .map((tag) => toSafeText(tag))
      .filter(Boolean);
  }

  return [];
}

// 날짜만 예쁘게 보여주기
export function formatDateOnly(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}
