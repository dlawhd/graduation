// 저금통 쪽지 목록 조회 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.note.response;

import java.util.List;

// 쪽지 목록 전체 응답
public record NoteListResponse(
        List<NoteListItem> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}