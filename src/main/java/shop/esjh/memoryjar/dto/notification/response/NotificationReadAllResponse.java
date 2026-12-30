// 모든 알림 읽음 처리 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.notification.response;

import java.time.LocalDateTime;

public record NotificationReadAllResponse(
        int updatedCount,
        LocalDateTime readAt
) {
}