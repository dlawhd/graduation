// 읽지 않은 채팅 수 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.chat.response;

// 특정 저금통 채팅방의 안 읽은 메시지 개수를 내려주는 응답 DTO
public record ChatUnreadResponse(

        // 저금통 ID
        Long jarId,

        // 안 읽은 메시지 개수
        long unreadCount
) {
}