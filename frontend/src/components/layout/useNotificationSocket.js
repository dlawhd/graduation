// 헤더 알림만 구독하고 계정 변경 시 지연된 조회와 기존 구독을 정리한다.
import { useEffect } from "react";
import { getCurrentUserId } from "../../utils/currentUserId.mjs";
import { createCoalescedRefresh } from "../../api/coalescedRefresh.mjs";
import { subscribeNotificationSocket } from "../../api/notificationSocketApi";

export function useNotificationSocket({
  me, notificationRequests, loadUnreadCount, loadNotifications, subscribe,
  invalidateNotificationReads, setNotifications,
}) {
  /*
   * 알림 WebSocket topic 구독
   *
   * 공용 연결은 그대로 유지하고
   * 로그인 사용자의 알림 topic만 구독한다.
   */
  useEffect(() => {
    const currentUserId = getCurrentUserId(me);

    if (!currentUserId) {
      return;
    }

    const isCurrent = notificationRequests.begin("socket");
    // 현재 사용자의 알림 정보를 다시 읽는다.
    const refresh = createCoalescedRefresh(async () => {
      if (!isCurrent()) return;
      await Promise.all([loadUnreadCount(), loadNotifications(0, 10, { silent: true })]);
    });
    const unsubscribe =
      subscribeNotificationSocket({
        subscribe,
        userId: currentUserId,

        // 수신한 알림을 화면에 반영한다.
        onNotificationReceived:
          (newNotification) => {
            if (!isCurrent()) return;
            invalidateNotificationReads();
            refresh.request();
            if (!newNotification?.notificationId || newNotification.type?.startsWith("SUPPORT_")) {
              return;
            }

            // REST 목록에 이미 포함된 알림도 소켓으로 올 수 있다. 숫자는 서버 재조회로만 맞춘다.

            setNotifications((prev) => {
              const alreadyExists = prev.some(
                (item) =>
                  item.notificationId ===
                  newNotification.notificationId
              );

              if (alreadyExists) {
                return prev;
              }

              return [
                newNotification,
                ...prev,
              ].slice(0, 10);
            });
          },

        // 알림 연결 오류에 대응한다.
        onError: () => {
          if (!isCurrent()) return;
          /*
           * WebSocket 오류가 발생해도
           * REST API로 알림 개수를 다시 맞춘다.
           */
          loadUnreadCount();
        },
      });

    /*
     * App 또는 로그인 사용자가 바뀌면
     * 전체 연결이 아니라 알림 topic만 해제한다.
     */
    return () => { refresh.dispose(); unsubscribe(); };
  }, [
    me?.userId,
    me?.id,
    loadUnreadCount,
    loadNotifications,
    invalidateNotificationReads,
    notificationRequests,
    subscribe,
  ]);
}
