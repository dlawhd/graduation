// 첨부 순서 변경 요청의 형식과 실제 쪽지의 첨부 목록을 차례로 검증한다.
package shop.esjh.memoryjar.service.note;

import shop.esjh.memoryjar.dto.note.request.NoteAttachmentSortUpdateRequest;
import shop.esjh.memoryjar.entity.note.NoteAttachment;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import java.util.stream.Collectors;

final class AttachmentOrderValidator {
    private AttachmentOrderValidator() {}

    /*
     * DB 조회 전에 요청 자체의 기본 오류를 검사한다.
     */
    static void validateInput(
            List<NoteAttachmentSortUpdateRequest> requests
    ) {
        // null 요청 또는 attachmentId가 없는 요청 확인
        boolean hasNullAttachmentId =
                requests.stream()
                        .anyMatch(
                                request ->
                                        request == null ||
                                                request.attachmentId() == null
                        );

        if (hasNullAttachmentId) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "attachmentId는 비어 있을 수 없어."
            );
        }

        // sortOrder가 없는 요청 확인
        boolean hasNullSortOrder =
                requests.stream()
                        .anyMatch(
                                request ->
                                        request.sortOrder() == null
                        );

        if (hasNullSortOrder) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "sortOrder는 비어 있을 수 없어."
            );
        }

        // 같은 attachmentId가 두 번 들어왔는지 확인
        long distinctAttachmentIdCount =
                requests.stream()
                        .map(
                                NoteAttachmentSortUpdateRequest
                                        ::attachmentId
                        )
                        .distinct()
                        .count();

        if (
                distinctAttachmentIdCount !=
                        requests.size()
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "중복된 attachmentId가 있어."
            );
        }

        // 같은 sortOrder가 두 번 들어왔는지 확인
        long distinctSortOrderCount =
                requests.stream()
                        .map(
                                NoteAttachmentSortUpdateRequest
                                        ::sortOrder
                        )
                        .distinct()
                        .count();

        if (
                distinctSortOrderCount !=
                        requests.size()
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "중복된 sortOrder가 있어."
            );
        }
    }

    /*
     * 순서 변경 요청이 현재 첨부파일 전체와 일치하는지 검사한다.
     */
    static void validateAgainstAttachments(
            List<NoteAttachment> attachments,
            List<NoteAttachmentSortUpdateRequest> requests
    ) {
        // 현재 첨부 개수와 요청 개수가 같아야 한다.
        if (
                attachments.size() !=
                        requests.size()
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "첨부파일 순서 정보가 올바르지 않아."
            );
        }

        // 요청으로 받은 attachmentId 목록
        Set<Long> requestedAttachmentIds =
                requests.stream()
                        .map(
                                NoteAttachmentSortUpdateRequest
                                        ::attachmentId
                        )
                        .collect(
                                Collectors.toSet()
                        );

        // 실제 쪽지에 들어 있는 attachmentId 목록
        Set<Long> currentAttachmentIds =
                attachments.stream()
                        .map(NoteAttachment::getId)
                        .collect(
                                Collectors.toSet()
                        );

        // 다른 쪽지의 첨부파일이 섞이면 막는다.
        if (
                !currentAttachmentIds.equals(
                        requestedAttachmentIds
                )
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "현재 쪽지에 없는 첨부파일이 포함되어 있어."
            );
        }

        /*
         * 첨부가 3개라면 최종 sortOrder는
         * 정확히 0, 1, 2여야 한다.
         */
        Set<Integer> requestedSortOrders =
                requests.stream()
                        .map(
                                NoteAttachmentSortUpdateRequest
                                        ::sortOrder
                        )
                        .collect(
                                Collectors.toSet()
                        );

        Set<Integer> expectedSortOrders =
                new HashSet<>();

        for (
                int sortOrder = 0;
                sortOrder < attachments.size();
                sortOrder++
        ) {
            expectedSortOrders.add(
                    sortOrder
            );
        }

        if (
                !requestedSortOrders.equals(
                        expectedSortOrders
                )
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "sortOrder는 0부터 첨부파일 개수만큼 빠짐없이 입력해야 해."
            );
        }
    }
}
