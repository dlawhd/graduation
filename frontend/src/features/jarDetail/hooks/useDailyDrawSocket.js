// 공용 연결에서 오늘의 추억 이벤트만 구독하고 안내 타이머를 정리한다.
import { useEffect, useRef } from "react";
import { subscribeDailyDrawSocket } from "../../../api/dailyDrawSocketApi";

const MESSAGE_DURATION_MS = 4000;

export function useDailyDrawSocket({
    jarId, currentUserId, jar, subscribe, setDailyDrawRealtimeMessage,
    dailyDrawRealtimeMessageTimerRef, loadDailyDrawToday, loadDailyDrawHistory, loadJarZoomNotes,
}) {
  /*
   * dailyDrawEventLatestRef 역할
   *
   * Daily Draw WebSocket을 다시 구독하지 않고도
   * 가장 최신 함수와 타이머를 사용할 수 있게 보관하는 상자다.
   *
   * 쉽게 말하면:
   * - WebSocket 구독은 그대로 유지하고
   * - 화면에서 사용하는 함수만 최신 값으로 바꿔준다.
   */
  const dailyDrawEventLatestRef = useRef(null);

  /*
   * Daily Draw에서 사용하는 함수와 상태를
   * 항상 최신 값으로 Ref에 저장한다.
   *
   * 이 Effect는 WebSocket을 해제하거나 다시 구독하지 않는다.
   */
  useEffect(() => {
    dailyDrawEventLatestRef.current = {
      setDailyDrawRealtimeMessage,
      dailyDrawRealtimeMessageTimerRef,
      loadDailyDrawToday,
      loadDailyDrawHistory,
      loadJarZoomNotes,
    };
  }, [
    setDailyDrawRealtimeMessage,
    dailyDrawRealtimeMessageTimerRef,
    loadDailyDrawToday,
    loadDailyDrawHistory,
    loadJarZoomNotes,
  ]);

  /*
   * Daily Draw topic 구독
   *
   * 공용 WebSocket 연결은 그대로 유지하고,
   * 현재 저금통의 Daily Draw topic만 구독한다.
   *
   * 중요한 점:
   * - jarId가 바뀔 때
   * - 로그인 사용자가 바뀔 때
   * - 저금통이 열리거나 잠길 때
   *
   * 위 상황에서만 구독 상태를 변경한다.
   *
   * 화면 함수가 새로 만들어졌다는 이유로
   * WebSocket을 다시 구독하지 않는다.
   */
  useEffect(() => {
    if (!jarId) return;
    if (!currentUserId) return;
    if (!jar?.isOpen) return;

    const unsubscribe =
      subscribeDailyDrawSocket({
        // 공용 STOMP Client의 구독 함수를 전달한다.
        subscribe,
        jarId,

        // 다른 화면에서 추억을 받으면 오늘의 결과를 동기화한다.
        onDailyDrawRevealed: async (event) => {
          /*
           * 이벤트가 도착한 순간의
           * 가장 최신 함수와 Ref를 꺼낸다.
           */
          const latest =
            dailyDrawEventLatestRef.current;

          if (!latest) {
            return;
          }

          /*
           * 사용자에게 실시간 갱신 안내 문구를 보여준다.
           */
          latest.setDailyDrawRealtimeMessage(
            event?.message ||
              "오늘의 추억 한 장이 공개되어 화면을 최신으로 맞췄어요."
          );

          /*
           * 이전 안내 문구 제거 타이머가 남아 있다면
           * 새로운 타이머를 만들기 전에 먼저 제거한다.
           */
          if (
            latest.dailyDrawRealtimeMessageTimerRef
              .current
          ) {
            window.clearTimeout(
              latest
                .dailyDrawRealtimeMessageTimerRef
                .current
            );
          }

          /*
           * 안내 문구를 4초 뒤 자동으로 지운다.
           */
          latest.dailyDrawRealtimeMessageTimerRef.current =
            window.setTimeout(() => {
              latest.setDailyDrawRealtimeMessage("");
            }, MESSAGE_DURATION_MS);

          /*
           * WebSocket 이벤트를 신호로 사용하고,
           * 실제 최신 데이터는 REST API로 다시 조회한다.
           */
          await Promise.allSettled([
            latest.loadDailyDrawToday({
              silent: true,
            }),
            latest.loadDailyDrawHistory({
              silent: true,
            }),
          ]);

          await latest.loadJarZoomNotes();
        },

        // 추억 뽑기 알림 연결 실패에 대응한다.
        onError: (error) => {
          console.error(
            "Daily Draw WebSocket 오류",
            error
          );
        },
      });

    /*
     * 상세 페이지를 나가거나,
     * jarId 또는 로그인 사용자가 바뀌거나,
     * 저금통이 잠금 상태가 되면
     * Daily Draw topic만 구독 해제한다.
     */
    return () => {
      unsubscribe();

      const latest =
        dailyDrawEventLatestRef.current;

      if (
        latest
          ?.dailyDrawRealtimeMessageTimerRef
          ?.current
      ) {
        window.clearTimeout(
          latest
            .dailyDrawRealtimeMessageTimerRef
            .current
        );

        latest.dailyDrawRealtimeMessageTimerRef.current =
          null;
      }
    };
  }, [
    jarId,
    currentUserId,
    jar?.isOpen,
    subscribe,
  ]);
}
