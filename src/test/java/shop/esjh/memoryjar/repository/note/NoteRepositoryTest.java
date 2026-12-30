// NoteRepository의 동작을 확인한다.
package shop.esjh.memoryjar.repository.note;

import jakarta.persistence.PersistenceUnitUtil;
import shop.esjh.memoryjar.config.JpaAuditConfig;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.entity.note.Note;
import shop.esjh.memoryjar.repository.support.AbstractMariaDbRepositoryTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * NoteRepository의 soft delete, jar 범위 조회, 정렬 조건을 검증한다.
 */
@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=none")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditConfig.class)
class NoteRepositoryTest extends AbstractMariaDbRepositoryTest {

    @Autowired
    private NoteRepository noteRepository;

    // stats.getPrepareStatementCount() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void drawAtNonzeroOffsetOnlyReadsOneNoteAndItsAuthor() {
        var owner = saveUser("draw-offset", "draw-offset@example.invalid", "작성자");
        var jar = saveJar(owner, "draw", LocalDateTime.now().minusDays(1));
        saveNote(jar, owner, "첫 장", LocalDateTime.now());
        var second = saveNote(jar, owner, "둘째 장", LocalDateTime.now());
        flushAndClear();
        var stats = entityManager.getEntityManagerFactory().unwrap(org.hibernate.SessionFactory.class).getStatistics();
        boolean enabled = stats.isStatisticsEnabled();
        try {
            stats.setStatisticsEnabled(true);
            long before = stats.getPrepareStatementCount();
            var notes = noteRepository.findDailyDrawCandidatesByJarId(jar.getJarId(), PageRequest.of(1, 1));
            assertThat(notes).hasSize(1);
            assertThat(notes.get(0).getNoteId()).isEqualTo(second.getNoteId());
            assertThat(notes.get(0).getAuthor().getName()).isEqualTo("작성자");
            assertThat(stats.getPrepareStatementCount() - before).isOne();
        } finally {
            stats.setStatisticsEnabled(enabled);
        }
    }

    // rows.getTotalElements() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void memoryDatesSortAscendingAcrossPagesWithUndatedLastForAllOwnAndSearch() {
        var owner = saveUser("date-sort", "date-sort@example.invalid", "작성자");
        var jar = saveJar(owner, "sort", LocalDateTime.now().minusDays(1));
        var created = LocalDateTime.of(2026, 8, 1, 10, 0);
        var undated = saveNote(jar, owner, "날짜 없음", created.minusDays(5));
        var march = saveNote(jar, owner, "3월", created);
        var february = saveNote(jar, owner, "2월", created.plusDays(1));
        var februaryTie = saveNote(jar, owner, "2월 둘째", created.plusDays(2));
        org.springframework.test.util.ReflectionTestUtils.setField(march, "noteDate", java.time.LocalDate.of(2026,3,1));
        org.springframework.test.util.ReflectionTestUtils.setField(february, "noteDate", java.time.LocalDate.of(2026,2,1));
        org.springframework.test.util.ReflectionTestUtils.setField(februaryTie, "noteDate", java.time.LocalDate.of(2026,2,1));
        org.springframework.test.util.ReflectionTestUtils.setField(undated, "noteDate", null);
        flushAndClear();
        // 동일 추억 날짜와 작성 시각까지 같아도 번호 순서로 페이지 경계가 안정적이어야 한다.
        entityManager.createNativeQuery("update notes set created_at = :created where note_id in (:ids)")
                .setParameter("created", created).setParameter("ids", java.util.List.of(february.getNoteId(),februaryTie.getNoteId())).executeUpdate();
        var expected = java.util.List.of(february.getNoteId(),februaryTie.getNoteId(),march.getNoteId(),undated.getNoteId());
        var all = new java.util.ArrayList<Long>();
        for (int page = 0; page < 2; page++) {
            var pageable = PageRequest.of(page, 2);
            var rows = noteRepository.findListRowsByJarId(jar.getJarId(), pageable);
            assertThat(rows.getTotalElements()).isEqualTo(4);
            all.addAll(rows.map(NoteListRow::noteId).getContent());
            assertThat(noteRepository.searchOwnListRows(jar.getJarId(),owner.getId(),"","",pageable).map(NoteListRow::noteId).getContent())
                    .isEqualTo(rows.map(NoteListRow::noteId).getContent());
            assertThat(noteRepository.searchListRowsByJarId(jar.getJarId(),"","",pageable).map(NoteListRow::noteId).getContent())
                    .isEqualTo(rows.map(NoteListRow::noteId).getContent());
        }
        assertThat(all).containsExactlyElementsOf(expected);
    }

    // rows.getTotalElements() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void ownRowsAndCountsNeverIncludeOtherAuthorsJarsOrDeletedNotes() {
        var owner = saveUser("own-rows", "own-rows@example.invalid", "나");
        var other = saveUser("other-rows", "other-rows@example.invalid", "다른 멤버");
        var jar = saveJar(owner, "closed-own", LocalDateTime.now().plusDays(3));
        for (int index = 0; index < 4; index++) {
            var note = saveNote(jar, owner, "내 검색" + index, LocalDateTime.now());
            if (index == 3) note.softDelete();
        }
        saveNote(jar, other, "타인의 비밀 검색", LocalDateTime.now());
        var otherJar = saveJar(owner, "other-jar", LocalDateTime.now());
        saveNote(otherJar, owner, "내 검색", LocalDateTime.now());
        flushAndClear();
        for (int page = 0; page < 2; page++) {
            var rows = noteRepository.searchOwnListRows(jar.getJarId(), owner.getId(), "%검색%", "", PageRequest.of(page, 2));
            assertThat(rows.getTotalElements()).isEqualTo(3);
            assertThat(rows.getTotalPages()).isEqualTo(2);
            assertThat(rows.getContent()).allSatisfy(row -> assertThat(row.authorId()).isEqualTo(owner.getId()));
        }
        assertThat(noteRepository.searchOwnListRows(jar.getJarId(), owner.getId(), "%비밀%", "", PageRequest.of(0, 2)))
                .isEmpty();
    }

    // statistics.getEntityLoadCount() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void listRowsKeepPagingTagsAndFullContentWithoutHydratingEntities() {
        User owner = saveUser("row-owner", "row-owner@example.invalid", "작성자");
        Jar jar = saveJar(owner, "rows", LocalDateTime.now().minusDays(1));
        String content = " ".repeat(40) + "😀" + "전체본문".repeat(1000);
        for (int index = 0; index < 3; index++) {
            Note note = saveNote(jar, owner, "row-" + index, LocalDateTime.of(2026, 3, 20, 9, 0));
            org.springframework.test.util.ReflectionTestUtils.setField(note, "content", content);
            org.springframework.test.util.ReflectionTestUtils.setField(note, "tags", java.util.List.of("추억100%", "바다"));
        }
        flushAndClear();
        var statistics = entityManager.getEntityManagerFactory().unwrap(org.hibernate.SessionFactory.class).getStatistics();
        boolean previouslyEnabled = statistics.isStatisticsEnabled();
        statistics.setStatisticsEnabled(true);
        try {
            statistics.clear();
            var oldPage = noteRepository.findByJarId(jar.getJarId(), PageRequest.of(0, 2));
            assertThat(statistics.getEntityLoadCount()).isGreaterThanOrEqualTo(3);
            var oldIds = oldPage.map(Note::getNoteId).getContent();
            entityManager.clear(); statistics.clear();
            var rows = noteRepository.findListRowsByJarId(jar.getJarId(), PageRequest.of(0, 2));
            assertThat(rows.getTotalElements()).isEqualTo(3);
            assertThat(rows.getTotalPages()).isEqualTo(2);
            assertThat(rows.map(NoteListRow::noteId).getContent()).isEqualTo(oldIds);
            assertThat(rows.getContent()).allSatisfy(row -> {
                assertThat(row.authorId()).isEqualTo(owner.getId());
                assertThat(row.authorName()).isEqualTo("작성자");
                assertThat(row.content()).isEqualTo(content);
                assertThat(row.tags()).containsExactly("추억100%", "바다");
            });
            assertThat(statistics.getEntityLoadCount()).isZero();
            assertThat(statistics.getPrepareStatementCount()).isEqualTo(2);
        } finally { statistics.setStatisticsEnabled(previouslyEnabled); }
    }

    // rows.getTotalElements() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void rowSearchMatchesExistingFullBodyTagsAndSoftDeleteRules() {
        User owner = saveUser("row-search", "row-search@example.invalid", "작성자");
        Jar jar = saveJar(owner, "row-search", LocalDateTime.now().minusDays(1));
        for (int index = 0; index < 4; index++) {
            Note note = saveNote(jar, owner, "search-" + index, LocalDateTime.now());
            org.springframework.test.util.ReflectionTestUtils.setField(note, "content", "앞부분".repeat(100) + "검색본문");
            org.springframework.test.util.ReflectionTestUtils.setField(note, "tags", java.util.List.of("추억100%"));
            if (index == 3) note.softDelete();
        }
        flushAndClear();
        for (var page : java.util.List.of(PageRequest.of(0, 2), PageRequest.of(1, 2))) {
            var old = noteRepository.searchByJarId(jar.getJarId(), "%검색본문%", "%100!%%", page);
            var rows = noteRepository.searchListRowsByJarId(jar.getJarId(), "%검색본문%", "%100!%%", page);
            assertThat(rows.getTotalElements()).isEqualTo(3).isEqualTo(old.getTotalElements());
            assertThat(rows.map(NoteListRow::noteId).getContent()).isEqualTo(old.map(Note::getNoteId).getContent());
        }
        var firstPage = PageRequest.of(0, 2);
        assertThat(noteRepository.searchListRowsByJarId(jar.getJarId(), "%100!%%", "", firstPage)
                .getTotalElements()).isEqualTo(3);
        assertThat(noteRepository.searchOwnListRows(jar.getJarId(), owner.getId(), "%100!%%", "", firstPage)
                .getTotalElements()).isEqualTo(3);
        assertThat(noteRepository.searchListRowsByJarId(jar.getJarId(), "%없음%", "", PageRequest.of(0, 2)))
                .isEmpty();
    }

    // first.getTotalElements() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void searchFindsFullContentBeyondPreviewAndPaginatesAllNotes() {
        User owner = saveUser("search-owner", "search-owner@example.com", "owner");
        Jar jar = saveJar(owner, "search", LocalDateTime.now().minusDays(1));
        for (int index = 0; index < 28; index++) {
            Note note = saveNote(jar, owner, "note-" + index, LocalDateTime.now());
            org.springframework.test.util.ReflectionTestUtils.setField(note, "content", "앞부분".repeat(30) + "숨겨진검색어");
            org.springframework.test.util.ReflectionTestUtils.setField(note, "tags", java.util.List.of("추억100%", "바다"));
        }
        Jar other = saveJar(owner, "other", LocalDateTime.now());
        saveNote(other, owner, "not-in-this-jar", LocalDateTime.now());
        flushAndClear();
        Page<Note> first = noteRepository.searchByJarId(jar.getJarId(), "%숨겨진검색어%", "%바다%", PageRequest.of(0, 3));
        Page<Note> last = noteRepository.searchByJarId(jar.getJarId(), "%숨겨진검색어%", "%바다%", PageRequest.of(9, 3));
        assertThat(first.getTotalElements()).isEqualTo(28);
        assertThat(first.getTotalPages()).isEqualTo(10);
        assertThat(first.getContent()).hasSize(3);
        assertThat(last.getContent()).hasSize(1);
        assertThat(noteRepository.searchByJarId(jar.getJarId(), "", "%100!%%", PageRequest.of(0, 3)).getTotalElements()).isEqualTo(28);
        assertThat(noteRepository.searchByJarId(jar.getJarId(), "%없는검색어%", "", PageRequest.of(0, 3)).getContent()).isEmpty();
    }

    @Test
    @DisplayName("findByNoteId는 삭제되지 않은 쪽지를 조회한다")
    void findByNoteId_returnsActiveNote() {
        User owner = saveUser("owner-note-find", "owner-note-find@example.com", "owner");
        Jar jar = saveJar(owner, "note-find-jar", LocalDateTime.now().plusDays(1));
        Note note = saveNote(jar, owner, "first-note", LocalDateTime.now());

        flushAndClear();

        assertThat(noteRepository.findByNoteId(note.getNoteId())).isPresent();
    }

    @Test
    @DisplayName("findByNoteId는 soft delete 된 쪽지를 제외한다")
    void findByNoteId_excludesSoftDeletedNote() {
        User owner = saveUser("owner-note-delete", "owner-note-delete@example.com", "owner");
        Jar jar = saveJar(owner, "note-delete-jar", LocalDateTime.now().plusDays(1));
        Note note = saveNote(jar, owner, "deleted-note", LocalDateTime.now());

        noteRepository.delete(note);
        flushAndClear();

        assertThat(noteRepository.findByNoteId(note.getNoteId())).isEmpty();
    }

    @Test
    @DisplayName("추억 날짜가 없는 쪽지끼리는 작성 순서를 유지한다")
    void findByJarId_keepsStableCreationOrderForUndatedNotes() {
        User owner = saveUser("owner-note-list", "owner-note-list@example.com", "owner");
        Jar jar = saveJar(owner, "note-list-jar", LocalDateTime.now().plusDays(1));
        var older = saveNote(jar, owner, "older-note", LocalDateTime.now().minusDays(1));
        var newer = saveNote(jar, owner, "newer-note", LocalDateTime.now());
        org.springframework.test.util.ReflectionTestUtils.setField(older, "noteDate", null);
        org.springframework.test.util.ReflectionTestUtils.setField(newer, "noteDate", null);

        flushAndClear();

        Page<Note> result = noteRepository.findByJarId(jar.getJarId(), PageRequest.of(0, 10));

        assertThat(result.getContent()).extracting(Note::getTitle)
                .containsExactly("older-note", "newer-note");
    }

    @Test
    @DisplayName("findByJarIdAndNoteId는 jar 범위가 맞는 쪽지만 반환한다")
    void findByJarIdAndNoteId_returnsOnlyNoteWithinJar() {
        User owner = saveUser("owner-note-scope", "owner-note-scope@example.com", "owner");
        Jar jar = saveJar(owner, "note-scope-jar", LocalDateTime.now().plusDays(1));
        Jar otherJar = saveJar(owner, "other-note-scope-jar", LocalDateTime.now().plusDays(2));
        Note note = saveNote(jar, owner, "scope-note", LocalDateTime.now());

        flushAndClear();

        assertThat(noteRepository.findByJarIdAndNoteId(jar.getJarId(), note.getNoteId())).isPresent();
        assertThat(noteRepository.findByJarIdAndNoteId(otherJar.getJarId(), note.getNoteId())).isEmpty();
    }

    @Test
    @DisplayName("findByJarId는 작성자 정보를 함께 조회한다")
    void findByJarId_fetchesAuthorToAvoidNPlusOne() {
        User owner = saveUser("owner-note-author", "owner-note-author@example.com", "owner");
        User author = saveUser("author-note-author", "author-note-author@example.com", "author");
        Jar jar = saveJar(owner, "note-author-jar", LocalDateTime.now().plusDays(1));
        saveNote(jar, author, "author-fetch-note", LocalDateTime.now());

        flushAndClear();

        Page<Note> result = noteRepository.findByJarId(jar.getJarId(), PageRequest.of(0, 10));

        Note foundNote = result.getContent().get(0);
        PersistenceUnitUtil persistenceUnitUtil = entityManager
                .getEntityManagerFactory()
                .getPersistenceUnitUtil();

        // findByJarId는 목록 화면에서 작성자 이름을 바로 사용한다.
        // 그래서 작성자를 미리 함께 가져와야 note.getAuthor().getName()에서 추가 쿼리가 늘어나지 않는다.
        assertThat(persistenceUnitUtil.isLoaded(foundNote.getAuthor())).isTrue();
        assertThat(foundNote.getAuthor().getName()).isEqualTo("author");
    }
}
