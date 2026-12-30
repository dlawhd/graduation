// 저금통 디자인용 AI 이미지 생성 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.ai;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import shop.esjh.memoryjar.entity.ai.JarAiGeneration;
import shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus;
import shop.esjh.memoryjar.enums.ai.JarDraftStatus;

import java.util.Optional;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Draft에 속한 AI 후보와 진행 중인 생성 작업을 조회한다.
 */
public interface JarAiGenerationRepository extends JpaRepository<JarAiGeneration, Long> {

    // 초안 번호와 생성 번호가 모두 일치하는 이미지 작업을 찾는다.
    Optional<JarAiGeneration> findByGenerationIdAndDraft_DraftId(Long generationId, Long draftId);

    // 같은 초안에 지정한 상태의 생성 작업이 남았는지 확인한다.
    boolean existsByDraft_DraftIdAndStatus(Long draftId, JarAiGenerationStatus status);

    // 초안별 생성 이력을 최근 요청부터 읽는다.
    List<JarAiGeneration> findByDraft_DraftIdOrderByGenerationIdDesc(Long draftId);

    // 처리 기한을 넘긴 생성 작업의 식별 정보를 페이지로 읽는다.
    @Query(value = """
            SELECT generation.generationId AS generationId, generation.draft.draftId AS draftId
            FROM JarAiGeneration generation
            WHERE generation.status = :processingStatus
              AND generation.createdAt <= :cutoff
            ORDER BY generation.createdAt ASC, generation.generationId ASC
            """)
    List<GenerationReference> findProcessingReferencesCreatedBefore(@Param("cutoff") LocalDateTime cutoff,
                                                                      @Param("processingStatus") JarAiGenerationStatus processingStatus,
                                                                      org.springframework.data.domain.Pageable pageable);

    // 기한을 넘긴 작업만 골라 정리 대상 목록을 만든다.
    default List<GenerationReference> findProcessingReferencesCreatedBefore(LocalDateTime cutoff, int batchSize) {
        return findProcessingReferencesCreatedBefore(cutoff, JarAiGenerationStatus.PROCESSING,
                org.springframework.data.domain.PageRequest.of(0, batchSize));
    }

    // 종료된 초안에서 아직 삭제하지 않은 성공 후보의 저장 위치를 조회한다.
    @Query(value = """
            SELECT generation.generationId AS generationId, generation.draft.draftId AS draftId,
                   generation.generatedS3Key AS generatedS3Key
            FROM JarAiGeneration generation
            JOIN generation.draft draft
            WHERE draft.status IN :terminalStatuses
              AND draft.updatedAt <= :terminalCutoff
              AND generation.status = :succeededStatus
              AND generation.s3DeletedAt IS NULL
            ORDER BY generation.generationId ASC
            """)
    List<GenerationS3Reference> findUndeletedSucceededReferencesForTerminalDrafts(
            @Param("terminalCutoff") LocalDateTime terminalCutoff,
            @Param("terminalStatuses") List<JarDraftStatus> terminalStatuses,
            @Param("succeededStatus") JarAiGenerationStatus succeededStatus,
            org.springframework.data.domain.Pageable pageable);

    // 보관 기간을 지난 후보를 한 묶음씩 조회한다.
    default List<GenerationS3Reference> findUndeletedSucceededReferencesForTerminalDrafts(
            LocalDateTime terminalCutoff, int batchSize) {
        return findUndeletedSucceededReferencesForTerminalDrafts(terminalCutoff,
                List.of(JarDraftStatus.FINALIZED, JarDraftStatus.ABANDONED, JarDraftStatus.EXPIRED),
                JarAiGenerationStatus.SUCCEEDED,
                org.springframework.data.domain.PageRequest.of(0, batchSize));
    }

    // 정리 대상 생성 작업의 식별 정보를 나타낸다.
    interface GenerationReference {
        // 후보를 생성한 작업 번호를 반환한다.
        Long getGenerationId();
        // 생성 요청이 속한 초안 번호를 반환한다.
        Long getDraftId();
    }

    // FAILED의 업로드 예약만 조회한다. 성공 후보와 영구 이미지는 이 정리 대상에 포함하지 않는다.
    @Query("""
            select g.generationId as generationId, g.draft.draftId as draftId,
                   g.candidateUploadS3Key as candidateKey
            from JarAiGeneration g
            where g.status = shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus.FAILED
              and g.candidateUploadS3Key is not null and g.candidateCleanupAt is null
              and g.completedAt <= :cutoff
            order by g.completedAt asc, g.generationId asc
            """)
    List<FailedCandidateReference> findFailedCandidateCleanupReferences(
            @Param("cutoff") LocalDateTime cutoff, org.springframework.data.domain.Pageable pageable);

    // 실패한 이미지 후보의 정리 정보를 나타낸다.
    interface FailedCandidateReference extends GenerationReference {
        // 정리할 후보의 키를 반환한다.
        String getCandidateKey();
    }

    // 생성 결과와 S3 파일을 연결할 정보를 나타낸다.
    interface GenerationS3Reference extends GenerationReference {
        // 생성 이미지가 저장된 S3 키를 반환한다.
        String getGeneratedS3Key();
    }
}
