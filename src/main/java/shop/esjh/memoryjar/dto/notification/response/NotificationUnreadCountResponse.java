// 미확인 알림 수 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.notification.response;

public record NotificationUnreadCountResponse(
        long unreadCount,
        long supportUnreadCount,
        long operatorSupportUnreadCount
) {
    public NotificationUnreadCountResponse(long unreadCount) {
        this(unreadCount, 0, 0);
    }
}