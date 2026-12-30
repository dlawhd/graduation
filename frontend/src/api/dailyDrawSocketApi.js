// 다른 화면에서 뽑은 오늘의 추억을 현재 화면에서도 확인하도록 알림을 받는다.
/*
 * dailyDrawSocketApi.js 역할
 *
 * 공용 STOMP Client에서
 * Daily Draw topic만 구독한다.
 */
export function subscribeDailyDrawSocket({
  subscribe,
  jarId,
  onDailyDrawRevealed,
  onError,
}) {
  return subscribe({
    destination:
      `/topic/jars/${jarId}/daily-draw`,

    // 구독한 채널에서 받은 메시지를 화면에 전달한다.
    onMessage: (message) => {
      try {
        const event = JSON.parse(message.body);

        if (
          event?.eventType ===
          "DAILY_DRAW_REVEALED"
        ) {
          onDailyDrawRevealed?.(event);
        }
      } catch (error) {
        console.error(
          "Daily Draw WebSocket 메시지 파싱 실패",
          error
        );

        onError?.(error);
      }
    },

    onError,
  });
}