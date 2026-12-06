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