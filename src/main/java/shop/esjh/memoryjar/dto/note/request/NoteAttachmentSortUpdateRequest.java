// 쪽지 첨부 파일 순서 변경 요청에 필요한 입력값을 담는다.
package shop.esjh.memoryjar.dto.note.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record NoteAttachmentSortUpdateRequest(
        @NotNull(message = "attachmentId는 필수야.")
        Long attachmentId,

        @NotNull(message = "sortOrder는 필수야.")
        @PositiveOrZero(message = "sortOrder는 0 이상이어야 해.")
        Integer sortOrder
) {
}