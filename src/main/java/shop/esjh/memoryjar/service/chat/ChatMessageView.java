// 메시지 발신자와 현재 사용자를 비교해 화면용 채팅 응답을 만든다.
package shop.esjh.memoryjar.service.chat;

import shop.esjh.memoryjar.dto.chat.response.ChatMessageResponse;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.chat.ChatMessage;

final class ChatMessageView {
    private ChatMessageView() {}

    /*
     * ChatMessage 엔티티를 화면용 DTO로 변환
     *
     * mine 값:
     * - 현재 로그인한 사용자가 보낸 메시지면 true
     * - 다른 사람이 보냈거나 시스템 메시지면 false
     *
     * 프론트에서는 mine=true면 오른쪽 말풍선,
     * mine=false면 왼쪽 또는 시스템 메시지로 보여줄 수 있다.
     */
    static ChatMessageResponse from(
            ChatMessage message,
            Long currentUserId
    ) {
        User sender = message.getSender();

        Long senderId = sender == null ? null : sender.getId();
        String senderName = sender == null ? null : sender.getName();

        boolean mine = senderId != null && senderId.equals(currentUserId);

        return new ChatMessageResponse(
                message.getMessageId(),
                message.getJar().getJarId(),
                senderId,
                senderName,
                message.getType(),
                message.getContent(),
                mine,
                message.getCreatedAt()
        );
    }
}
