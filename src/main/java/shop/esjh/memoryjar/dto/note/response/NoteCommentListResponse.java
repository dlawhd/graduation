// 쪽지 댓글 목록 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.note.response;

import java.util.List;

// 댓글 목록 화면에 필요한 응답
public record NoteCommentListResponse(

        // 댓글 목록
        List<NoteCommentItem> items

) {
}