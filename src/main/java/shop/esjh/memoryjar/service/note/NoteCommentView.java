// 쪽지 댓글을 단건 또는 답글 트리 형태의 응답으로 변환한다.
package shop.esjh.memoryjar.service.note;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.dto.note.response.NoteCommentItem;
import shop.esjh.memoryjar.entity.note.NoteComment;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

final class NoteCommentView {
    private static final int MAX_TREE_ITEMS = 1000;
    private static final int MAX_TREE_DEPTH = 100;
    // 화면 응답 시간을 한국 시간(+09:00)으로 맞출 때 사용
    private static final ZoneOffset KST_OFFSET = ZoneOffset.ofHours(9);

    private NoteCommentView() {}

    /*
     * Entity -> 화면용 DTO 변환
     */
    static NoteCommentItem toItem(NoteComment comment, List<NoteCommentItem> replies) {
        return new NoteCommentItem(
                comment.getCommentId(),
                comment.getUser().getId(),
                comment.getUser().getName(),
                comment.getParentComment() != null ? comment.getParentComment().getCommentId() : null,
                comment.getContent(),
                toOffsetDateTime(comment.getCreatedAt()),
                toOffsetDateTime(comment.getUpdatedAt()),
                replies
        );
    }

    /*
     * LocalDateTime -> OffsetDateTime(+09:00) 변환
     *
     * NoteService와 같은 방식으로 맞춰서
     * 응답 시간이 화면에서 일관되게 보이게 한다.
     */
    private static OffsetDateTime toOffsetDateTime(LocalDateTime localDateTime) {
        return localDateTime == null ? null : localDateTime.atOffset(KST_OFFSET);
    }

    /*
     * 댓글 목록을 트리 형태로 만드는 함수다.
     *
     * 예:
     * 댓글 A
     * └ 답글 B
     *   └ 답글 C
     *
     * 쉽게 말하면:
     * DB에는 댓글이 한 줄씩 저장되어 있지만,
     * 화면에는 댓글 안에 replies가 들어있는 구조로 보내야 한다.
     */
    static List<NoteCommentItem> buildCommentTree(List<NoteComment> comments) {
        if (comments.size() > MAX_TREE_ITEMS) throw legacyTreeTooLarge();

        // 1. 부모 댓글 id 기준으로 자식 댓글들을 묶는다.
        Map<Long, List<NoteComment>> childrenMap = comments.stream()
                .filter(NoteComment::isReply)
                .collect(Collectors.groupingBy(
                        comment -> comment.getParentComment().getCommentId()
                ));

        // 2. 부모가 없는 최상위 댓글부터 시작한다.
        return comments.stream().filter(NoteComment::isRootComment)
                .map(root -> toItemWithChildren(root, childrenMap)).toList();
    }

    /*
     * 댓글 1개를 DTO로 바꾸면서,
     * 그 댓글 아래 답글들도 계속 붙여주는 함수다.
     *
     * 반복형 트리 조립으로 깊은 답글도 호출 스택 제한 없이 내려갈 수 있다.
     */
    private static NoteCommentItem toItemWithChildren(
            NoteComment comment,
            Map<Long, List<NoteComment>> childrenMap
    ) {
        // 자기 자신을 호출하지 않고, 자식 DTO부터 조립해 호출 스택이 답글 깊이에 비례하지 않게 한다.
        List<NoteComment> subtree = new ArrayList<>();
        ArrayDeque<NoteComment> queue = new ArrayDeque<>();
        queue.add(comment);
        while (!queue.isEmpty()) {
            NoteComment current = queue.removeFirst();
            subtree.add(current);
            queue.addAll(childrenMap.getOrDefault(current.getCommentId(), List.of()));
        }
        // JSON은 객체와 replies 배열이 번갈아 중첩된다. 직렬화 실패 전에 안전한 오류로 안내한다.
        Map<Long, Integer> depths = new HashMap<>();
        for (NoteComment current : subtree) {
            int depth = current.isRootComment() ? 1
                    : depths.getOrDefault(current.getParentComment().getCommentId(), 0) + 1;
            if (depth > MAX_TREE_DEPTH) throw legacyTreeTooLarge();
            depths.put(current.getCommentId(), depth);
        }
        Map<Long, NoteCommentItem> converted = new HashMap<>();
        for (int index = subtree.size() - 1; index >= 0; index--) {
            NoteComment current = subtree.get(index);
            converted.put(current.getCommentId(), toItem(current, childrenMap
                    .getOrDefault(current.getCommentId(), List.of()).stream()
                    .map(child -> converted.get(child.getCommentId())).toList()));
        }
        return converted.get(comment.getCommentId());
    }

    // 이전 방식으로 반환하기에 댓글 트리가 너무 큰 경우를 알린다.
    private static ResponseStatusException legacyTreeTooLarge() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "댓글이 많거나 답글이 깊습니다. /comments/page 페이지 조회를 사용해 주세요.");
    }
}
