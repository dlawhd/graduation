// 쪽지를 저장하고 개봉 여부와 작성자에 따라 읽을 수 있는 쪽지의 범위를 정한다.
package shop.esjh.memoryjar.service.note;

import shop.esjh.memoryjar.dto.note.request.NoteCreateRequest;
import shop.esjh.memoryjar.dto.note.response.*;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.entity.note.Note;
import shop.esjh.memoryjar.entity.note.NoteAttachment;
import shop.esjh.memoryjar.enums.note.NoteReactionEmoji;
import shop.esjh.memoryjar.repository.UserRepository;
import shop.esjh.memoryjar.repository.jar.JarMemberRepository;
import shop.esjh.memoryjar.repository.jar.JarRepository;
import shop.esjh.memoryjar.repository.note.NoteRepository;
import shop.esjh.memoryjar.repository.note.NoteListRow;
import shop.esjh.memoryjar.service.jar.JarOpenService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class NoteService {

    // 우리 서비스 응답 시간을 한국 시간(+09:00)으로 맞출 때 사용
    private static final ZoneOffset KST_OFFSET = ZoneOffset.ofHours(9);

    private final JarOpenService jarOpenService;
    private final NoteRepository noteRepository;
    private final JarRepository jarRepository;
    private final JarMemberRepository jarMemberRepository;
    private final UserRepository userRepository;
    private final NoteAttachmentService noteAttachmentService;
    private final NoteReactionService noteReactionService;
    private final NoteCommentService noteCommentService;

    public NoteService(
            NoteRepository noteRepository,
            JarRepository jarRepository,
            JarMemberRepository jarMemberRepository,
            UserRepository userRepository,
            JarOpenService jarOpenService,
            NoteAttachmentService noteAttachmentService,
            NoteReactionService noteReactionService,
            NoteCommentService noteCommentService
    ) {
        this.noteRepository = noteRepository;
        this.jarRepository = jarRepository;
        this.jarMemberRepository = jarMemberRepository;
        this.userRepository = userRepository;
        this.jarOpenService = jarOpenService;
        this.noteAttachmentService = noteAttachmentService;
        this.noteReactionService = noteReactionService;
        this.noteCommentService = noteCommentService;
    }

    // 쪽지를 새로 작성하는 기능
    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public NoteCreateResponse createNote(
            Long currentUserId,
            Long jarId,
            NoteCreateRequest request
    ) {

        // Controller 검증을 통하지 않는 내부 호출에서도 새 쪽지의 본문 제한을 지킨다.
        if (request.content() != null && request.content().length() > 300) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "쪽지 본문은 300자까지 입력할 수 있어.");
        }

        // 1. 현재 사용자 찾기
        User currentUser = getUserOrThrow(currentUserId);

        // 2. 저금통 찾기
        Jar jar = getJarOrThrow(jarId);

        // 3. 현재 사용자가 이 저금통의 active 멤버인지 검사
        lockActiveMember(jarId, currentUserId, "현재 저금통 멤버만 쪽지를 작성할 수 있어.");

        // 멤버 행 잠금으로 같은 작성자의 재시도를 순서대로 읽고 UNIQUE 제약으로도 보호한다.
        String requestId = request.requestId();
        String fingerprint = null;
        if (requestId != null) {
            if (!requestId.matches("[A-Za-z0-9_-]{1,64}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "작성 요청 번호를 확인해 주세요.");
            requestId = requestId.toLowerCase(java.util.Locale.ROOT);
            fingerprint = NoteCreateFingerprint.of(request);
            var existing = noteRepository.findByJar_JarIdAndAuthor_IdAndClientRequestId(jarId, currentUserId, requestId);
            if (existing.isPresent()) {
                if (!fingerprint.equals(existing.get().getRequestFingerprint()))
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "같은 작성 요청 번호의 내용이 달라요. 내용을 확인해 주세요.");
                return createdResponse(existing.get());
            }
        }

        // 4. 태그 정리(중복 제거, 공백 제거, 너무 긴 글자 자르기 등을 해줌)
        List<String> normalizedTags = normalizeTags(request.tags());

        // 5. Note 엔티티 만들기
        Note note = Note.builder()
                .jar(jar)
                .author(currentUser)
                .title(request.title())
                .content(request.content())
                .isEncrypted(false) // 지금 Phase 3에서는 아직 AES 안 쓰니까 false
                .noteDate(request.noteDate())
                .location(request.location())
                .tags(normalizedTags)
                .build();

        // 6. 저장
        note.identifyCreateRequest(requestId, fingerprint);
        Note savedNote = noteRepository.save(note);

        // 7. 첨부가 있으면 "complete 끝난 내 파일"만 연결
        // 이제는 currentUserId + s3Key를 바탕으로 file_uploads에서 검증된 파일만 붙임
        noteAttachmentService.createAttachments(
                currentUserId,
                savedNote.getNoteId(),
                request.attachments()
        );

        // 8. 응답 반환
        return createdResponse(savedNote);
    }

    // 작성된 쪽지 정보를 생성 결과로 변환한다.
    private NoteCreateResponse createdResponse(Note savedNote) {
        return new NoteCreateResponse(
                savedNote.getNoteId(),
                savedNote.getJar().getJarId(),
                savedNote.getAuthor().getId(),
                savedNote.getTitle(),
                savedNote.getContent(),
                savedNote.isEncrypted(),
                savedNote.getNoteDate(),
                savedNote.getLocation(),
                safeTags(savedNote.getTags()),
                toOffsetDateTime(savedNote.getCreatedAt().truncatedTo(java.time.temporal.ChronoUnit.MICROS))
        );
    }

    // 현재 사용자 찾기, 없으면 404
    private User getUserOrThrow(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "사용자를 찾을 수 없어."
                ));
    }



    // 태그를 예쁘게 정리하는 함수
    // 예:
    // [" 여행 ", "", "봄", "여행"] -> ["여행", "봄"]
    private List<String> normalizeTags(List<String> tags) {
        if (tags == null || tags.isEmpty()) {
            return List.of();
        }

        return tags.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(tag -> !tag.isBlank())
                .map(tag -> tag.length() > 30 ? tag.substring(0, 30) : tag)
                .collect(Collectors.collectingAndThen(
                        Collectors.toCollection(LinkedHashSet::new),
                        List::copyOf
                ));
    }

    // 쪽지 목록 조회
    public NoteListResponse listNotes(
            Long currentUserId,
            Long jarId,
            int page,
            int size
    ) {
        return listNotes(currentUserId, jarId, page, size, "", "");
    }

    /** 개봉 여행에는 쪽지나 첨부 없이 현재 멤버가 열람 가능한 쪽지 수만 보낸다. */
    public long countOpenedNotes(Long userId, Long jarId) {
        Jar jar = getJarOrThrow(jarId);
        validateActiveMember(jarId, userId, "현재 저금통 멤버만 추억을 볼 수 있어.");
        if (!isJarOpen(jar)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "아직 저금통이 열리지 않았어요.");
        }
        return noteRepository.countByJar_JarId(jarId);
    }

    /** 목록의 짧은 미리보기가 아니라 서버의 전체 본문을 검색하고 결과 자체를 페이지로 조회한다. */
    public NoteListResponse listNotes(Long currentUserId, Long jarId, int page, int size, String q, String tag) {

        return loadNotePage(currentUserId, jarId, page, size, q, tag, false);
    }

    /** 검색과 전체 개수에도 로그인한 작성자 조건을 적용한다. */
    public NoteListResponse listMyNotes(Long userId, Long jarId, int page, int size, String q, String tag) {
        return loadNotePage(userId, jarId, page, size, q, tag, true);
    }

    /** 작성자 필터는 조회 범위만 좁힌다. 두 탭의 리액션과 댓글 공개 여부는 개봉 상태로 결정한다. */
    private NoteListResponse loadNotePage(Long currentUserId, Long jarId, int page, int size,
                                          String q, String tag, boolean ownOnly) {
        Jar jar = getJarOrThrow(jarId);
        validateActiveMember(jarId, currentUserId, ownOnly
                ? "현재 저금통 멤버만 본인의 쪽지를 볼 수 있어."
                : "현재 저금통 멤버만 쪽지 목록을 볼 수 있어.");
        boolean jarOpen = isJarOpen(jar);

        String query = q == null ? "" : q.trim();
        String tagQuery = tag == null ? "" : tag.trim();
        if (query.length() > 200 || tagQuery.length() > 100 || page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "검색어 또는 페이지 범위를 확인해 주세요.");
        }
        Pageable pageable = PageRequest.of(page, size);
        Page<NoteListRow> notePage;
        // 개봉 전에는 전체 탭에서도 타인의 쪽지나 검색 건수가 노출되지 않도록 DB에서 제한한다.
        if (ownOnly || !jarOpen) {
            notePage = noteRepository.searchOwnListRows(jarId, currentUserId,
                    searchPattern(query), searchPattern(tagQuery), pageable);
        } else if (query.isEmpty() && tagQuery.isEmpty()) {
            notePage = noteRepository.findListRowsByJarId(jarId, pageable);
        } else {
            notePage = noteRepository.searchListRowsByJarId(jarId, searchPattern(query), searchPattern(tagQuery), pageable);
        }
        List<NoteListRow> notes = notePage.getContent();
        // noteId만 뽑기: 같은 페이지의 첨부 파일, 리액션, 댓글 조회에서 한 목록을 재사용한다.
        List<Long> noteIds = notes.stream().map(NoteListRow::noteId).toList();

        Map<Long, List<NoteAttachmentResponse>> attachmentMap = getAttachmentResponseMap(noteIds);
        boolean includeActivity = jarOpen && !noteIds.isEmpty();
        Map<Long, List<NoteReactionCountItem>> reactionMap = includeActivity
                ? noteReactionService.getCountMapByNoteIds(noteIds) : Map.of();
        Map<Long, NoteReactionEmoji> myReactionMap = includeActivity
                ? noteReactionService.getMyReactionMapByNoteIds(currentUserId, noteIds) : Map.of();
        Map<Long, Long> commentCountMap = includeActivity
                ? noteCommentService.getCommentCountMapByNoteIds(noteIds) : Map.of();

        List<NoteListItem> items = notes.stream()
                .map(note -> toNoteListItem(
                        note,
                        attachmentMap,
                        reactionMap,
                        myReactionMap,
                        commentCountMap))
                .toList();

        return new NoteListResponse(
                items,
                notePage.getNumber(),
                notePage.getSize(),
                notePage.getTotalElements(),
                notePage.getTotalPages()
        );
    }

    // 첨부 파일들을 쪽지 응답에 포함할 형식으로 바꾼다.
    private List<NoteAttachmentResponse> toAttachmentResponses(Long noteId) {
        return noteAttachmentService.getAttachments(noteId).stream()
                .map(attachment -> NoteAttachmentResponse.protectedResponse(attachment))
                .toList();
    }

    // 검색어를 데이터베이스 조회용 패턴으로 변환한다.
    private String searchPattern(String value) {
        if (value.isEmpty()) return "";
        // LIKE 와일드카드도 사용자가 입력한 글자 그대로 검색한다.
        return "%" + value.toLowerCase(java.util.Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }

    // 목록에서는 내용 전체 대신 미리보기만 짧게 보여주기
    private String makePreviewContent(String content) {
        if (content == null || content.isBlank()) {
            return "";
        }

        int maxLength = 30;
        if (content.length() <= maxLength) {
            return content;
        }

        return content.substring(0, maxLength) + "...";
    }

    // 쪽지 상세 조회
    public NoteDetailResponse getNoteDetail(
            Long currentUserId,
            Long jarId,
            Long noteId
    ) {

        // 1. 저금통 존재 확인
        Jar jar = getJarOrThrow(jarId);

        // 2. 현재 사용자가 이 저금통의 active 멤버인지 확인
        validateActiveMember(jarId, currentUserId, "현재 저금통 멤버만 쪽지를 볼 수 있어.");

        // 3. 이 저금통 안의 특정 쪽지 1개 찾기
        Note note = noteRepository.findByJarIdAndNoteId(jar.getJarId(), noteId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "쪽지를 찾을 수 없어."
                ));

        // 4. 응답 DTO로 변환
        return toNoteDetailResponse(currentUserId, note, jar);
    }

    // LocalDateTime -> OffsetDateTime(+09:00) 변환
    private OffsetDateTime toOffsetDateTime(java.time.LocalDateTime localDateTime) {
        return localDateTime == null ? null : localDateTime.atOffset(KST_OFFSET);
    }

    // 저금통 찾기
    private Jar getJarOrThrow(Long jarId) {
        return jarRepository.findByJarId(jarId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "저금통을 찾을 수 없어."
                ));
    }

    // 현재 사용자가 저금통 active 멤버인지 검사, 아니면 403
    /** 강퇴 및 탈퇴와 같은 멤버 행을 잠가, 권한 확인부터 저장 확정까지 참여 상태를 보호한다. */
    private void lockActiveMember(Long jarId, Long userId, String message) {
        jarMemberRepository.findActiveMemberForUpdateByJarIdAndUserId(jarId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, message));
    }

    // 현재 저금통에 참여하고 있는 회원인지 확인한다.
    private void validateActiveMember(Long jarId, Long currentUserId, String message) {
        boolean isActiveMember = jarMemberRepository
                .existsByJar_JarIdAndUser_IdAndDeletedAtIsNull(jarId, currentUserId);

        if (!isActiveMember) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    message
            );
        }
    }

    // 저금통이 열렸는지 확인
    private boolean isJarOpen(Jar jar) {
        return jarOpenService.ensureOpenedIfDue(jar.getJarId());
    }

    // 목록 응답 만들기
    private NoteListItem toNoteListItem(
            NoteListRow note,
            Map<Long, List<NoteAttachmentResponse>> attachmentMap,
            Map<Long, List<NoteReactionCountItem>> reactionMap,
            Map<Long, NoteReactionEmoji> myReactionMap,
            Map<Long, Long> commentCountMap
    ) {
        return new NoteListItem(
                note.noteId(),
                note.title(),
                makePreviewContent(note.content()),
                note.noteDate(),
                note.location(),
                note.authorId(),
                note.authorName(),
                note.encrypted(),
                toOffsetDateTime(note.createdAt()),
                safeTags(note.tags()),
                attachmentMap.getOrDefault(note.noteId(), List.of()),
                myReactionMap.get(note.noteId()),
                reactionMap.getOrDefault(note.noteId(), List.of()),
                commentCountMap.getOrDefault(note.noteId(), 0L)
        );
    }

    // 상세 응답 만들기
    private NoteDetailResponse toNoteDetailResponse(
            Long currentUserId,
            Note note,
            Jar jar) {

        boolean opened=isJarOpen(jar);
        // 없는 번호와 타인의 번호를 구분하지 않아 오픈 전 작성 여부를 추측할 수 없게 한다.
        if(!opened && !Objects.equals(note.getAuthor().getId(),currentUserId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"쪽지를 찾을 수 없어.");
        if(!opened) return new NoteDetailResponse(note.getNoteId(),jar.getJarId(),currentUserId,note.getAuthor().getName(),
                note.getTitle(),note.getContent(),note.isEncrypted(),note.getNoteDate(),note.getLocation(),
                toOffsetDateTime(note.getCreatedAt()),toOffsetDateTime(note.getUpdatedAt()),safeTags(note.getTags()),
                toAttachmentResponses(note.getNoteId()),null,List.of(),0L);
        long commentCount = noteCommentService.countComments(note.getNoteId());

        // 열린 뒤에는 본문과 첨부, 리액션을 함께 반환한다.
        NoteReactionSummaryResponse reactionSummary =
                noteReactionService.getSummary(
                        currentUserId,
                        jar.getJarId(),
                        note.getNoteId()
                );

        return new NoteDetailResponse(
                note.getNoteId(),
                note.getJar().getJarId(),
                note.getAuthor().getId(),
                note.getAuthor().getName(),
                note.getTitle(),
                note.getContent(),
                note.isEncrypted(),
                note.getNoteDate(),
                note.getLocation(),
                toOffsetDateTime(note.getCreatedAt()),
                toOffsetDateTime(note.getUpdatedAt()),
                safeTags(note.getTags()),
                toAttachmentResponses(note.getNoteId()),
                reactionSummary.myReaction(),
                reactionSummary.counts(),
                commentCount
        );
    }

    // 미리 다 가져와서 묶어둠
    private Map<Long, List<NoteAttachmentResponse>> getAttachmentResponseMap(List<Long> noteIds) {

        if (noteIds == null || noteIds.isEmpty()) {
            return Map.of();
        }

        // noteId만 뽑는 작업은 목록 조회에서 한 번 수행하고 전달받는다.

        List<NoteAttachment> attachments =
                noteAttachmentService.getAttachmentsByNoteIds(noteIds);

        return attachments.stream()
                .collect(Collectors.groupingBy(
                        attachment -> attachment.getNote().getNoteId(),
                        java.util.stream.Collectors.mapping(
                                attachment -> NoteAttachmentResponse.protectedResponse(attachment),
                                java.util.stream.Collectors.toList()
                        )
                ));
    }

    // null 방지용
    private List<String> safeTags(List<String> tags) {
        return tags == null ? List.of() : tags;
    }
}
