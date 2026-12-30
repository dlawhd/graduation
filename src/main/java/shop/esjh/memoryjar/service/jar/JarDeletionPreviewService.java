// 삭제할 저금통의 통계와 공개 가능한 사진을 골라 확인창에 전달한다.
package shop.esjh.memoryjar.service.jar;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.dto.jar.response.JarDeletionPreview;
import shop.esjh.memoryjar.entity.jar.JarMember;
import shop.esjh.memoryjar.repository.jar.JarMemberRepository;
import shop.esjh.memoryjar.repository.jar.JarRepository;
import shop.esjh.memoryjar.repository.note.NoteAttachmentRepository;
import shop.esjh.memoryjar.repository.note.NoteRepository;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;

/** 방장이 삭제를 결정하기 전에 확인할 통계와 최대 두 개의 추억을 조회한다. */
@Service
@RequiredArgsConstructor
public class JarDeletionPreviewService {
    private final JarRepository jars;
    private final JarMemberRepository members;
    private final NoteRepository notes;
    private final NoteAttachmentRepository attachments;
    private final JarOpenService opening;

    /** 삭제와 동일하게 활성 방장을 확인한다. 이 조회로 저금통을 열거나 쪽지를 읽음 처리하지 않는다. */
    @Transactional(readOnly = true)
    public JarDeletionPreview preview(Long userId, Long jarId) {
        JarMember owner = members.findByJar_JarIdAndUser_IdAndDeletedAtIsNull(jarId, userId)
                .filter(JarMember::isOwner)
                .filter(member -> jars.existsByJarIdAndOwner_Id(jarId, userId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "방장만 확인할 수 있어요."));
        var today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        long days = Math.max(1, ChronoUnit.DAYS.between(owner.getJar().getCreatedAt().toLocalDate(), today) + 1);
        long total = notes.countByJar_JarId(jarId);
        boolean opened = opening.isOpened(jarId);
        // 본인 쪽지여도 공개 전에는 첨부를 조회하지 않는다.
        return new JarDeletionPreview(days, members.countByJar_JarIdAndDeletedAtIsNull(jarId), total, opened,
                opened && total > 0 ? sample(jarId, total == 1) : List.of());
    }

    // 삭제 확인창에 보여 줄 추억을 무작위로 고른다.
    private List<JarDeletionPreview.Media> sample(Long jarId, boolean single) {
        var files = attachments.sampleForDeletion(jarId, single, "image/%");
        boolean video = files.isEmpty();
        if (video) files = attachments.sampleForDeletion(jarId, single, "video/%");
        return files.stream().map(file -> new JarDeletionPreview.Media(file.getFileId(), video)).toList();
    }
}
