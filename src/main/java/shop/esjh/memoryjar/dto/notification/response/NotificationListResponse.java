// 회원 알림 목록 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.notification.response;

import java.util.List;

public record NotificationListResponse(
        List<NotificationItemResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
