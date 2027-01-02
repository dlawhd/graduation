// 저금통 디자인 초안을 조회하고 같은 초안이 동시에 변경되지 않도록 잠금 조회를 제공한다.
package shop.esjh.memoryjar.repository.ai;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.enums.ai.JarDraftStatus;

import java.util.Optional;
import java.util.List;
import java.time.LocalDateTime;

/**
 * Draft를 조회하고 경쟁 상태가 있는 작업에서는 Draft 행을 잠가 직렬화한다.
 */
public interface JarDesignDraftRepository extends JpaRepository<JarDesignDraft, Long> {

    /** 이미지 바이트, 연관 후보, 소유자를 추가 조회하지 않고 유효한 본인 초안의 배치 정보를 페이지로 읽는다. */
    @Query("""
            select d
            from JarDesignDraft d where d.owner.id = :ownerId and d.status = :status and d.expiresAt > :now
            order by d.updatedAt desc, d.draftId desc
            """)
    Page<JarDesignDraft> findResumable(@Param("ownerId") Long ownerId,
            @Param("status") JarDraftStatus status, @Param("now") LocalDateTime now,
            Pageable pageable);

    /** 보상 삭제는 soft delete 여부와 무관하게 실제 원본 참조가 남아 있으면 금지한다. */
    @Query(value = "SELECT COUNT(*) FROM jar_design_drafts WHERE owner_id = :userId AND original_s3_key = :key", nativeQuery = true)
    long countOriginalReferencesIncludingDeleted(@Param("userId") Long userId, @Param("key") String key);

    /** Draft 실시간 topic은 OWNER만 구독할 수 있도록 민감한 데이터 없이 소유 여부만 확인한다. */
    boolean existsByDraftIdAndOwner_Id(Long draftId, Long ownerId);

    // 동시에 같은 초안을 변경하지 못하도록 해당 행에 쓰기 잠금을 걸고 읽는다.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT draft
            FROM JarDesignDraft draft
            WHERE draft.draftId = :draftId
            """)
    Optional<JarDesignDraft> findByDraftIdForUpdate(@Param("draftId") Long draftId);

    // 만료 시각이 지난 활성 초안의 번호를 만료 순서대로 조회한다.
    @Query("""
            SELECT draft.draftId AS draftId
            FROM JarDesignDraft draft
            WHERE draft.status = :activeStatus
              AND draft.expiresAt <= :now
            ORDER BY draft.expiresAt ASC, draft.draftId ASC
            """)
    List<DraftReference> findActiveReferencesExpiredAtOrBefore(@Param("now") LocalDateTime now,
                                                                @Param("activeStatus") JarDraftStatus activeStatus,
                                                                org.springframework.data.domain.Pageable pageable);

    // 정리 작업에 필요한 만료 초안 목록을 페이지 단위로 구한다.
    default List<DraftReference> findActiveReferencesExpiredAtOrBefore(LocalDateTime now, int batchSize) {
        return findActiveReferencesExpiredAtOrBefore(now, JarDraftStatus.ACTIVE,
                org.springframework.data.domain.PageRequest.of(0, batchSize));
    }

    // 종료된 초안에서 정리가 필요한 원본의 저장 정보를 조회한다.
    @Query("""
            SELECT draft.draftId AS draftId, draft.originalS3Key AS originalS3Key, draft.bodyArtworkS3Key AS bodyArtworkS3Key
            FROM JarDesignDraft draft
            WHERE draft.status IN :terminalStatuses
              AND draft.updatedAt <= :terminalCutoff
              AND draft.originalS3DeletedAt IS NULL
              AND (draft.originalS3Key IS NOT NULL OR draft.bodyArtworkS3Key IS NOT NULL)
            ORDER BY draft.draftId ASC
            """)
    List<DraftS3Reference> findUndeletedOriginalReferencesForTerminalDrafts(
            @Param("terminalCutoff") LocalDateTime terminalCutoff,
            @Param("terminalStatuses") List<JarDraftStatus> terminalStatuses,
            org.springframework.data.domain.Pageable pageable);

    // 보관 기한이 지난 초안의 원본 정리 대상을 묶어서 읽는다.
    default List<DraftS3Reference> findUndeletedOriginalReferencesForTerminalDrafts(
            LocalDateTime terminalCutoff, int batchSize) {
        return findUndeletedOriginalReferencesForTerminalDrafts(terminalCutoff,
                List.of(JarDraftStatus.FINALIZED, JarDraftStatus.ABANDONED, JarDraftStatus.EXPIRED),
                org.springframework.data.domain.PageRequest.of(0, batchSize));
    }

    // 만료 처리를 위한 초안 번호를 나타낸다.
    interface DraftReference {
        // 정리 대상 초안의 번호를 반환한다.
        Long getDraftId();
    }

    // 초안과 정리할 원본 파일의 연결 정보를 나타낸다.
    interface DraftS3Reference extends DraftReference {
        // 원본 이미지가 저장된 S3 키를 반환한다.
        String getOriginalS3Key();
        // 외형 그림이 저장된 S3 키를 반환한다.
        String getBodyArtworkS3Key();
    }

    // 이 회원의 초안이 해당 외형 그림을 아직 참조하는지 확인한다.
    boolean existsByOwner_IdAndBodyArtworkS3Key(Long userId, String bodyArtworkS3Key);
}
