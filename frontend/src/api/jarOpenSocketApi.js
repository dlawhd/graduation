// 저금통 개봉 소식을 받도록 실시간 연결에 구독을 등록한다.
/*
 * jarOpenSocketApi.js 역할
 *
 * 공용 STOMP Client에서
 * 저금통 오픈 topic만 구독한다.
 */
export function subscribeJarOpenSocket({
  subscribe,
  jarId,
  onJarOpened,
  onError,
}) {
  return subscribe({
    destination:
      `/topic/jars/${jarId}/open`,

    // 구독한 채널에서 받은 메시지를 화면에 전달한다.
    onMessage: (message) => {
      try {
        const event = JSON.parse(message.body);

        if (event?.eventType === "JAR_OPENED") {
          onJarOpened?.(event);
        }
      } catch (error) {
        console.error(
          "저금통 오픈 WebSocket 메시지 파싱 실패",
          error
        );

        onError?.(error);
      }
    },

    onError,
  });
}