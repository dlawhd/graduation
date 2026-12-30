// NoteAttachmentRepository의 동작을 확인한다.
package shop.esjh.memoryjar.repository.note;

import shop.esjh.memoryjar.config.JpaAuditConfig;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.entity.note.Note;
import shop.esjh.memoryjar.entity.note.NoteAttachment;
import shop.esjh.memoryjar.repository.support.AbstractMariaDbRepositoryTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.testcontainers.junit.jupiter.Testcontainers;
import shop.esjh.memoryjar.dto.note.request.NoteAttachmentSortUpdateRequest;
import shop.esjh.memoryjar.service.note.NoteAttachmentService;

import java.time.LocalDateTime;
import shop.esjh.memoryjar.enums.jar.JarRole;
import shop.esjh.memoryjar.service.jar.JarDeletionPreviewService;
import shop.esjh.memoryjar.service.jar.JarOpenService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

/**
 * NoteAttachmentRepository의 정렬 조회, 마지막 첨부 조회, 개수 조회를 검증한다.
 */
@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=none")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({
        JpaAuditConfig.class,
        JarDeletionPreviewService.class,
        NoteAttachmentService.class
})
class NoteAttachmentRepositoryTest extends AbstractMariaDbRepositoryTest {

    @MockitoBean JarOpenService opening;
    @Autowired JarDeletionPreviewService preview;

    // 개봉 여부를 지키면서 삭제 미리보기 사진을 서로 다른 쪽지에서 고른다.
    @Test
    void deletionPreviewRespectsOpeningAndSamplesDifferentNotes() {
        var owner = saveUser("preview-owner", "preview@example.com", "owner");
        var now = LocalDateTime.now();
        var jar = saveJar(owner, "preview", now.plusDays(1));
        var id = jar.getJarId();
        saveJarMember(jar, owner, JarRole.OWNER, now);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> preview.preview(owner.getId()+1, id))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThat(preview.preview(owner.getId(), id).noteCount()).isZero();
        var first = saveNote(jar, owner, "one", now);
        var a = saveAttachment(first, 0, "a.jpg");
        var b = saveAttachment(first, 1, "b.jpg");
        var locked = preview.preview(owner.getId(), id);
        assertThat(locked.media()).isEmpty();
        assertThat(locked.memberCount()).isOne();
        assertThat(locked.days()).isOne();
        org.mockito.Mockito.when(opening.isOpened(id)).thenReturn(true);
        assertThat(preview.preview(owner.getId(), id).media()).extracting("attachmentId")
                .containsExactlyInAnyOrder(a.getId(), b.getId());
        var second = saveNote(jar, owner, "two", now);
        assertThat(preview.preview(owner.getId(), id).media()).hasSize(1);
        var c = saveAttachment(second, 0, "c.jpg");
        assertThat(preview.preview(owner.getId(), id).media()).extracting("attachmentId")
                .hasSize(2).contains(c.getId());
        entityManager.remove(c);
        // 첨부가 남은 상태에서 쪽지만 소프트 삭제된 경우도 표본에서 제외한다.
        entityManager.createNativeQuery("update notes set deleted_at = now() where note_id = :id")
                .setParameter("id", first.getNoteId()).executeUpdate();
        flushAndClear();
        var after = preview.preview(owner.getId(), id);
        assertThat(after.noteCount()).isOne();
        assertThat(after.media()).isEmpty();
        entityManager.createNativeQuery("update note_attachments set deleted_at = null, content_type = 'video/mp4' where attachment_id = :id")
                .setParameter("id", c.getId()).executeUpdate();
        assertThat(preview.preview(owner.getId(), id).media()).singleElement()
                .satisfies(file -> assertThat(file.video()).isTrue());
    }

    @Autowired
    private NoteAttachmentService noteAttachmentService;

    @Autowired
    private NoteAttachmentRepository noteAttachmentRepository;

    @Test
    @DisplayName("두 첨부의 순서를 서로 바꿔도 DB unique 충돌 없이 저장된다")
    void updateSortOrders_swapOrder_withoutUniqueConflict() {
        User owner = saveUser(
                "owner-attachment-swap",
                "owner-attachment-swap@example.com",
                "owner"
        );

        Jar jar = saveJar(
                owner,
                "attachment-swap-jar",
                LocalDateTime.now()
                        .plusDays(1)
        );

        Note note = saveNote(
                jar,
                owner,
                "attachment-swap-note",
                LocalDateTime.now()
        );

        // 첫 번째 첨부는 sortOrder 0
        NoteAttachment first =
                saveAttachment(
                        note,
                        0,
                        "swap/order-0.png"
                );

        // 두 번째 첨부는 sortOrder 1
        NoteAttachment second =
                saveAttachment(
                        note,
                        1,
                        "swap/order-1.png"
                );

        flushAndClear();

        /*
         * A: 0 → 1
         * B: 1 → 0
         *
         * 서로 자리를 맞바꾸도록 요청한다.
         */
        noteAttachmentService
                .updateSortOrders(
                        note.getNoteId(),
                        List.of(
                                new NoteAttachmentSortUpdateRequest(
                                        first.getId(),
                                        1
                                ),
                                new NoteAttachmentSortUpdateRequest(
                                        second.getId(),
                                        0
                                )
                        )
                );

        flushAndClear();

        /*
         * DB에서 다시 조회했을 때
         * 두 번째 첨부가 0번,
         * 첫 번째 첨부가 1번이어야 한다.
         */
        assertThat(
                noteAttachmentRepository
                        .findAllByNote_NoteIdOrderBySortOrderAsc(
                                note.getNoteId()
                        )
        )
                .extracting(
                        NoteAttachment::getId,
                        NoteAttachment::getSortOrder
                )
                .containsExactly(
                        tuple(
                                second.getId(),
                                0
                        ),
                        tuple(
                                first.getId(),
                                1
                        )
                );
    }

    @Test
    @DisplayName("findAllByNoteOrderBySortOrderAsc는 sortOrder 오름차순으로 반환한다")
    void findAllByNoteOrderBySortOrderAsc_returnsInSortOrder() {
        User owner = saveUser("owner-attachment-note", "owner-attachment-note@example.com", "owner");
        Jar jar = saveJar(owner, "attachment-note-jar", LocalDateTime.now().plusDays(1));
        Note note = saveNote(jar, owner, "attachment-note", LocalDateTime.now());
        saveAttachment(note, 2, "note/order-2.png");
        saveAttachment(note, 0, "note/order-0.png");
        saveAttachment(note, 1, "note/order-1.png");

        flushAndClear();

        assertThat(noteAttachmentRepository.findAllByNoteOrderBySortOrderAsc(note))
                .extracting(NoteAttachment::getSortOrder)
                .containsExactly(0, 1, 2);
    }

    @Test
    @DisplayName("findAllByNote_NoteIdOrderBySortOrderAsc는 noteId로도 같은 정렬 결과를 반환한다")
    void findAllByNoteIdOrderBySortOrderAsc_returnsInSortOrder() {
        User owner = saveUser("owner-attachment-noteid", "owner-attachment-noteid@example.com", "owner");
        Jar jar = saveJar(owner, "attachment-noteid-jar", LocalDateTime.now().plusDays(1));
        Note note = saveNote(jar, owner, "attachment-noteid", LocalDateTime.now());
        saveAttachment(note, 1, "noteid/order-1.png");
        saveAttachment(note, 0, "noteid/order-0.png");

        flushAndClear();

        assertThat(noteAttachmentRepository.findAllByNote_NoteIdOrderBySortOrderAsc(note.getNoteId()))
                .extracting(NoteAttachment::getSortOrder)
                .containsExactly(0, 1);
    }

    @Test
    @DisplayName("findTopByNoteOrderBySortOrderDesc와 noteId 버전은 마지막 첨부를 조회한다")
    void findTopByNoteOrderBySortOrderDesc_returnsLastAttachment() {
        User owner = saveUser("owner-attachment-top", "owner-attachment-top@example.com", "owner");
        Jar jar = saveJar(owner, "attachment-top-jar", LocalDateTime.now().plusDays(1));
        Note note = saveNote(jar, owner, "attachment-top", LocalDateTime.now());
        saveAttachment(note, 0, "top/order-0.png");
        saveAttachment(note, 2, "top/order-2.png");
        saveAttachment(note, 1, "top/order-1.png");

        flushAndClear();

        assertThat(noteAttachmentRepository.findTopByNoteOrderBySortOrderDesc(note))
                .isPresent()
                .get()
                .extracting(NoteAttachment::getSortOrder)
                .isEqualTo(2);
        assertThat(noteAttachmentRepository.findTopByNote_NoteIdOrderBySortOrderDesc(note.getNoteId()))
                .isPresent()
                .get()
                .extracting(NoteAttachment::getSortOrder)
                .isEqualTo(2);
    }

    @Test
    @DisplayName("findAllByNote_NoteIdInOrderByNote_NoteIdAscSortOrderAsc는 noteId와 sortOrder 기준으로 정렬한다")
    void findAllByNoteIdInOrderByNoteIdAscSortOrderAsc_returnsSortedAttachments() {
        User owner = saveUser("owner-attachment-in", "owner-attachment-in@example.com", "owner");
        Jar jar = saveJar(owner, "attachment-in-jar", LocalDateTime.now().plusDays(1));
        Note firstNote = saveNote(jar, owner, "attachment-first", LocalDateTime.now());
        Note secondNote = saveNote(jar, owner, "attachment-second", LocalDateTime.now());
        saveAttachment(secondNote, 1, "second/order-1.png");
        saveAttachment(firstNote, 1, "first/order-1.png");
        saveAttachment(firstNote, 0, "first/order-0.png");
        saveAttachment(secondNote, 0, "second/order-0.png");

        flushAndClear();

        assertThat(noteAttachmentRepository.findAllByNote_NoteIdInOrderByNote_NoteIdAscSortOrderAsc(
                List.of(secondNote.getNoteId(), firstNote.getNoteId())
        )).extracting(
                attachment -> attachment.getNote().getNoteId(),
                NoteAttachment::getSortOrder
        ).containsExactly(
                tuple(firstNote.getNoteId(), 0),
                tuple(firstNote.getNoteId(), 1),
                tuple(secondNote.getNoteId(), 0),
                tuple(secondNote.getNoteId(), 1)
        );
    }

    @Test
    @DisplayName("existsByS3Key, findByS3Key, findAllByS3KeyIn, count 계열 메서드는 첨부 기본 조회를 지원한다")
    void attachmentLookupMethods_supportLookupAndCount() {
        User owner = saveUser("owner-attachment-lookup", "owner-attachment-lookup@example.com", "owner");
        Jar jar = saveJar(owner, "attachment-lookup-jar", LocalDateTime.now().plusDays(1));
        Note note = saveNote(jar, owner, "attachment-lookup", LocalDateTime.now());
        saveAttachment(note, 0, "lookup/file-0.png");
        saveAttachment(note, 1, "lookup/file-1.png");

        flushAndClear();

        assertThat(noteAttachmentRepository.existsByS3Key("lookup/file-1.png")).isTrue();
        assertThat(noteAttachmentRepository.findByS3Key("lookup/file-1.png")).isPresent();
        assertThat(noteAttachmentRepository.countByNote(note)).isEqualTo(2);
        assertThat(noteAttachmentRepository.countByNote_NoteId(note.getNoteId())).isEqualTo(2);

        // 여러 s3Key 중 이미 첨부로 저장된 것만 한 번에 조회한다.
        assertThat(noteAttachmentRepository.findAllByS3KeyIn(
                List.of("lookup/file-0.png", "lookup/missing.png", "lookup/file-1.png")
        ))
                .extracting(NoteAttachment::getS3Key)
                .containsExactlyInAnyOrder("lookup/file-0.png", "lookup/file-1.png");
    }
}
