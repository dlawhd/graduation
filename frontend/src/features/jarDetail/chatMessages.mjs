// 채팅 조회와 실시간 수신에서 같은 메시지 식별자와 정렬 기준을 적용한다.
/*
 * 채팅 시간을 화면에 보기 좋게 바꾸는 함수
 */
export function formatChatTime(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/*
 * 메시지 배열을 안전하게 정리하는 함수
 *
 * 서버가 혹시 items를 안 내려줘도 화면이 터지지 않게 해준다.
 */
export function normalizeMessageItems(payload) {
  if (!payload) return [];

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload.items)) {
    return payload.items;
  }

  return [];
}

/*
 * 메시지 목록에서 가장 마지막 messageId 찾기
 *
 * Polling에서 afterMessageId로 사용한다.
 */
export function getLastMessageId(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return null;
  }

  return messages[messages.length - 1]?.messageId ?? null;
}

/*
 * 메시지 목록에서 중복 messageId를 제거해서 합치는 함수
 *
 * 왜 필요하냐면?
 * - Polling 중에 같은 메시지가 다시 들어올 수도 있고
 * - 이전 메시지 더 보기와 기존 목록이 겹칠 수도 있어.
 *
 * messageId 기준으로 중복을 제거한다.
 */
export function mergeUniqueMessages(oldMessages, newMessages) {
  const map = new Map();

  [...oldMessages, ...newMessages].forEach((message) => {
    if (!message?.messageId) return;
    map.set(message.messageId, message);
  });

  return Array.from(map.values()).sort((a, b) => a.messageId - b.messageId);
}

/*
 * 첫 번째 안 읽은 메시지가 현재 화면에 있는지 확인한다.
 *
 * 서버가 firstUnreadMessageId를 내려줘도
 * 현재 messages 안에 해당 메시지가 없으면 바로 스크롤할 수 없다.
 */
export function hasMessageById(messages, messageId) {
  if (!messageId) return false;

  return messages.some((message) => Number(message.messageId) === Number(messageId));
}

/*
 * WebSocket으로 받은 메시지를 화면에서 쓰기 좋은 모양으로 바꿔주는 함수
 *
 * WebSocket 응답에는 mine 값이 없을 수 있다.
 * 그래서 senderId와 현재 로그인한 사용자 ID를 비교해서
 * "내가 보낸 메시지인지"를 프론트에서 계산한다.
 */
export function normalizeSocketMessage(message, currentUserId) {
  if (!message) return null;

  return {
    ...message,

    // 내가 보낸 메시지면 오른쪽에 보여주기 위해 true로 만든다.
    mine:
      currentUserId != null &&
      Number(message.senderId) === Number(currentUserId),
  };
}

/*
 * 채팅 내용 입력값이 "공백만 있는지" 확인하는 함수
 *
 * 주의:
 * - 실제로 서버에 보낼 때는 trim한 값을 보내지 않는다.
 * - 사용자가 입력한 원본 content를 그대로 보낸다.
 * - 이 함수는 전송 가능 여부만 판단한다.
 */
export function isBlankMessage(value) {
  return typeof value !== "string" || value.trim().length === 0;
}
