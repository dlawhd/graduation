// 알림 종류와 개수를 메뉴에 표시할 문구와 아이콘으로 바꾼다.
export function formatNotificationBadge(count) {
  if (!count || count <= 0) return "";
  if (count > 99) return "99+";
  return String(count);
}

// 알림 종류에 맞는 그림을 선택한다.
export function getNotificationEmoji(type) {
  switch (type) {
    case "NOTE_COMMENTED":
      return "💬";
    case "COMMENT_REPLIED":
      return "↪️";
    case "NOTE_REACTED":
      return "❤️";
    case "JAR_MEMBER_JOINED":
      return "🎉";
    case "SUPPORT_REPLIED":
      return "✉️";
    case "SUPPORT_INQUIRY_RECEIVED":
    case "SUPPORT_FOLLOWED_UP":
      return "📨";
    default:
      return "🔔";
  }
}

// 혹시 서버 message가 없을 때를 대비한 예비 문구 만들기
export function buildNotificationFallbackMessage(item) {
  const actorName = item?.actorName || "누군가";

  switch (item?.type) {
    case "NOTE_COMMENTED":
      return `${actorName}님이 내 쪽지에 댓글을 남겼어요.`;
    case "COMMENT_REPLIED":
      return `${actorName}님이 내 댓글에 답글을 남겼어요.`;
    case "NOTE_REACTED":
      return `${actorName}님이 내 쪽지에 ${item?.emoji || "❤️"} 반응을 남겼어요.`;
    case "JAR_MEMBER_JOINED":
      return `${actorName}님이 저금통에 새로 들어왔어요.`;
    case "SUPPORT_REPLIED":
      return "문의에 운영자 답변이 도착했어요.";
    case "SUPPORT_INQUIRY_RECEIVED":
      return "새 문의가 접수됐어요.";
    case "SUPPORT_FOLLOWED_UP":
      return "문의에 추가 내용이나 재개 요청이 도착했어요.";
    default:
      return "새 알림이 도착했어요.";
  }
}

// createdAt을 사람이 보기 쉬운 시간으로 바꿔주는 함수
export function formatNotificationTime(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diffMs < minute) {
    return "방금 전";
  }

  if (diffMs < hour) {
    return `${Math.floor(diffMs / minute)}분 전`;
  }

  if (diffMs < day) {
    return `${Math.floor(diffMs / hour)}시간 전`;
  }

  return date.toLocaleDateString("ko-KR", {
    month: "numeric",
    day: "numeric",
  });
}
