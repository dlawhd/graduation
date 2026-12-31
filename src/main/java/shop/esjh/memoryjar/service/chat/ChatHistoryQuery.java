// 멤버 확인이 끝난 채팅방에서 첫 미확인 메시지 또는 과거 커서 기준으로 한 페이지를 조회한다.
package shop.esjh.memoryjar.service.chat;

import shop.esjh.memoryjar.dto.chat.response.ChatMessageListResponse;
import shop.esjh.memoryjar.dto.chat.response.ChatMessageResponse;
import shop.esjh.memoryjar.entity.chat.ChatMessage;
import shop.esjh.memoryjar.repository.chat.ChatMessageRepository;
import org.springframework.data.domain.PageRequest;
import java.util.Comparator;
import java.util.List;

final class ChatHistoryQuery {
    private ChatHistoryQuery() {}

    /*
     * 첫 번째 안 읽은 메시지부터 채팅 목록 조회
     *
     * 사용 상황:
     * - 채팅방을 처음 열었고
     * - 사용자가 안 읽은 메시지가 있을 때
     *
     * 이렇게 하면 화면이 최신 메시지 맨 아래가 아니라
     * 첫 번째 안 읽은 메시지를 기준으로 열릴 수 있다.
     */
    static ChatMessageListResponse fromFirstUnread(
            ChatMessageRepository chatMessageRepository,
            Long currentUserId,
            Long jarId,
            int safeLimit,
            Long lastReadMessageId,
            Long firstUnreadMessageId
    ) {
        List<ChatMessage> fetchedMessages = chatMessageRepository.findMessagesFrom(
                jarId,
                firstUnreadMessageId,
                PageRequest.of(0, safeLimit)
        );

        List<ChatMessageResponse> items = fetchedMessages.stream()
                .map(message -> ChatMessageView.from(message, currentUserId))
                .toList();

        Long nextBeforeMessageId = fetchedMessages.isEmpty()
                ? null
                : fetchedMessages.get(0).getMessageId();

        boolean hasNext = nextBeforeMessageId != null
                && chatMessageRepository.existsByJar_JarIdAndMessageIdLessThan(
                jarId,
                nextBeforeMessageId
        );

        return ChatMessageListResponse.of(
                items,
                hasNext,
                nextBeforeMessageId,
                lastReadMessageId,
                firstUnreadMessageId
        );
    }

    /*
     * 기존 채팅 목록 조회
     *
     * 사용 상황:
     * - 안 읽은 메시지가 없어서 최신 메시지를 보여줄 때
     * - 위로 스크롤해서 이전 메시지를 더 불러올 때
     */
    static ChatMessageListResponse latestOrOlder(
            ChatMessageRepository chatMessageRepository,
            Long currentUserId,
            Long jarId,
            Long beforeMessageId,
            int safeLimit,
            Long lastReadMessageId,
            Long firstUnreadMessageId
    ) {
        List<ChatMessage> fetchedMessages = chatMessageRepository.findMessagesBefore(
                jarId,
                beforeMessageId,
                PageRequest.of(0, safeLimit + 1)
        );

        boolean hasNext = fetchedMessages.size() > safeLimit;

        List<ChatMessage> limitedMessages = fetchedMessages.stream()
                .limit(safeLimit)
                .toList();

        List<ChatMessage> orderedMessages = limitedMessages.stream()
                .sorted(Comparator.comparing(ChatMessage::getMessageId))
                .toList();

        List<ChatMessageResponse> items = orderedMessages.stream()
                .map(message -> ChatMessageView.from(message, currentUserId))
                .toList();

        Long nextBeforeMessageId = orderedMessages.isEmpty()
                ? null
                : orderedMessages.get(0).getMessageId();

        return ChatMessageListResponse.of(
                items,
                hasNext,
                nextBeforeMessageId,
                lastReadMessageId,
                firstUnreadMessageId
        );
    }
}
