// 댓글 내용 수정 요청에 필요한 입력값을 담는다.
package shop.esjh.memoryjar.dto.note.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 댓글을 수정할 때 프론트가 보내는 요청값
public record NoteCommentUpdateRequest(

        // 수정할 댓글 내용도 필수
        @NotBlank(message = "content는 비어 있을 수 없어.")
        @Size(max = 1000, message = "댓글은 1000자 이하로 입력해줘.")
        String content

) {
}