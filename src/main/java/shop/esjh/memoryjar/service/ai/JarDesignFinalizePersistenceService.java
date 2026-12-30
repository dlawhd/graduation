// 같은 초안으로 중복 생성하지 않도록 확정 과정의 DB 조회와 쓰기를 처리한다.
package shop.esjh.memoryjar.service.ai;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import shop.esjh.memoryjar.dto.jar.request.JarCreateRequest;
import shop.esjh.memoryjar.entity.ai.JarAiGeneration;
import shop.esjh.memoryjar.entity.ai.JarDesign;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus;
import shop.esjh.memoryjar.enums.ai.JarDesignType;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;
import shop.esjh.memoryjar.enums.ai.JarDraftStatus;
import shop.esjh.memoryjar.enums.ai.JarSlotStyle;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.repository.ai.JarAiGenerationRepository;
import shop.esjh.memoryjar.repository.ai.JarDesignDraftRepository;
import shop.esjh.memoryjar.repository.UserRepository;
import shop.esjh.memoryjar.repository.ai.JarDesignRepository;
import shop.esjh.memoryjar.service.jar.JarService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import shop.esjh.memoryjar.entity.ai.JarPhotoFrame;
import shop.esjh.memoryjar.dto.ai.JarPhotoFrameValue;

/**
 * Finalize의 DB 상태 검증과 Jar·JarDesign·Draft 확정을 짧은 트랜잭션으로 처리한다.
 * S3 복사는 이 서비스 밖에서 끝낸 뒤 들어오므로 네트워크 대기 동안 Draft 잠금을 잡지 않는다.
 */
@Service
public class JarDesignFinalizePersistenceService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final JarDesignDraftRepository draftRepository;
    private final JarAiGenerationRepository generationRepository;
    private final JarDesignRepository designRepository;
    private final JarService jarService;
    private final UserRepository userRepository;

    public JarDesignFinalizePersistenceService(JarDesignDraftRepository draftRepository,
                                               JarAiGenerationRepository generationRepository,
                                               JarDesignRepository designRepository,
                                               JarService jarService,
                                               UserRepository userRepository) {
        this.draftRepository = draftRepository;
        this.generationRepository = generationRepository;
        this.designRepository = designRepository;
        this.jarService = jarService;
        this.userRepository = userRepository;
    }

    /** S3 복사 전에 현재 선택을 잠금 아래에서 검증하고, 복사에 필요한 불변 Snapshot만 반환한다. */
    @Transactional
    public FinalizeTarget prepare(Long userId, Long draftId) {
        JarDesignDraft draft = findOwnedActiveDraftForUpdate(userId, draftId);
        return createTarget(draft);
    }

    /** 커밋 응답이 유실돼도 완성된 디자인은 보호한다. 확정 트랜잭션과 같은 Draft 잠금으로 결과를 기다린다. */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW,
            isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public boolean mayDeleteFinalCopy(Long userId, Long draftId, String finalS3Key) {
        JarDesignDraft draft = draftRepository.findByDraftIdForUpdate(draftId).orElse(null);
        if (draft == null || !draft.isOwner(userId)) return false;
        if (draft.getStatus() != JarDraftStatus.FINALIZED) return true;
        if (draft.getFinalizedJar() == null) return false;
        // 동일 Draft의 다른 요청이 만든 사본만 삭제할 수 있다. 확정 키를 못 찾으면 보존한다.
        return designRepository.findPermanentKeyIncludingDeleted(draft.getFinalizedJar().getJarId())
                .filter(usedKey -> !usedKey.equals(finalS3Key)).isPresent();
    }

    /** DEFAULT는 외부 파일 없이 기존 Jar 생성 로직과 Draft 종료를 하나의 트랜잭션으로 확정한다. */
    @Transactional
    public FinalizeResult finalizeDefault(Long userId, Long draftId, JarCreateRequest request, FinalizeTarget expected) {
        JarDesignDraft draft = findOwnedActiveDraftForUpdate(userId, draftId);
        FinalizeTarget actual = createTarget(draft);
        requireSameTarget(expected, actual);
        if (actual.designType() != JarDraftDesignType.DEFAULT) {
            throw new ApiException(AiDraftErrorCode.FINALIZE_DEFAULT_SELECTION_REQUIRED);
        }

        Jar jar = jarService.createJarForDesignFinalize(userId, request);
        draft.markFinalized(jar);
        return new FinalizeResult(jar.getJarId(), JarDraftDesignType.DEFAULT);
    }

    /** 선택이 바뀌지 않았을 때만 Jar·JarDesign·Draft를 함께 확정한다. 본체 단독은 영구 파일을 만들지 않는다. */
    @Transactional
    public FinalizeResult finalizeCustom(Long userId, Long draftId, JarCreateRequest request,
                                         FinalizeTarget expected, String finalS3Key) {
        JarDesignDraft draft = findOwnedActiveDraftForUpdate(userId, draftId);
        FinalizeTarget actual = createTarget(draft);
        requireSameTarget(expected, actual);
        if (actual.designType() == JarDraftDesignType.DEFAULT) {
            throw new ApiException(AiDraftErrorCode.FINALIZE_CUSTOM_SELECTION_REQUIRED);
        }

        Jar jar = jarService.createJarForDesignFinalize(userId, request);
        JarAiGeneration selectedGeneration = actual.generationId() == null ? null
                : generationRepository.findByGenerationIdAndDraft_DraftId(actual.generationId(), draftId)
                .orElseThrow(() -> new IllegalStateException("최종화 대상 AI 후보를 다시 찾을 수 없습니다."));
        JarDesign design = JarDesign.builder()
                .jar(jar)
                .designType(toJarDesignType(actual.designType()))
                .finalS3Key(actual.designType() == JarDraftDesignType.BODY_ONLY ? null : finalS3Key)
                .selectedGeneration(selectedGeneration)
                .slotCenterX(actual.slotCenterX())
                .slotCenterY(actual.slotCenterY())
                .slotSizeRatio(actual.slotSizeRatio())
                .slotStyle(actual.slotStyle())
                .bodyStyle(actual.bodyStyle())
                .customBody(actual.customBody())
                .bodyArtworkS3Key(actual.bodyArtworkS3Key()==null?null:finalS3Key+".body.png")
                .photoFrame(actual.photoFrame() == null ? null : new JarPhotoFrame(actual.photoFrame()))
                .build();
        designRepository.save(design);
        draft.markFinalized(jar);
        return new FinalizeResult(jar.getJarId(), actual.designType());
    }

    // 최종 생성 중 중복 수정을 막도록 본인의 활성 초안을 잠그고 읽는다.
    private JarDesignDraft findOwnedActiveDraftForUpdate(Long userId, Long draftId) {
        // 문의 접수와 같은 사용자 → Draft 순서다. Jar INSERT의 소유자 외래키 검사와 잠금이 엇갈리지 않는다.
        userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ApiException(AiDraftErrorCode.DRAFT_NOT_FOUND));
        JarDesignDraft draft = draftRepository.findByDraftIdForUpdate(draftId)
                .orElseThrow(() -> new ApiException(AiDraftErrorCode.DRAFT_NOT_FOUND));
        if (!draft.isOwner(userId)) {
            throw new ApiException(AiDraftErrorCode.DRAFT_NOT_OWNER);
        }
        if (draft.getStatus() == JarDraftStatus.FINALIZED) {
            throw new ApiException(AiDraftErrorCode.DRAFT_ALREADY_FINALIZED);
        }
        if (!draft.isActiveAndNotExpired(LocalDateTime.now(KST))) {
            throw new ApiException(AiDraftErrorCode.DRAFT_NOT_ACTIVE);
        }
        if (generationRepository.existsByDraft_DraftIdAndStatus(draftId, JarAiGenerationStatus.PROCESSING)) {
            throw new ApiException(AiDraftErrorCode.DRAFT_PROCESSING_FINALIZE_BLOCKED);
        }
        return draft;
    }

    // 확정할 디자인의 저장 대상을 정한다.
    private FinalizeTarget createTarget(JarDesignDraft draft) {
        JarDraftDesignType selectedType = draft.getSelectedDesignType();
        if (selectedType == null) {
            throw new ApiException(AiDraftErrorCode.DRAFT_SELECTION_REQUIRED);
        }
        if (selectedType == JarDraftDesignType.DEFAULT) {
            return new FinalizeTarget(JarDraftDesignType.DEFAULT, null, null, null, null, null, null);
        }
        requireSlot(draft);
        if (selectedType == JarDraftDesignType.BODY_ONLY) {
            return new FinalizeTarget(selectedType, null, null, draft.getSlotCenterX(), draft.getSlotCenterY(),
                    draft.getSlotSizeRatio(), null, draft.getSlotStyle(), draft.getBodyStyle(), null, draft.getCustomBody(),
                    draft.getBodyArtworkS3Key());
        }
        if (selectedType == JarDraftDesignType.ORIGINAL) {
            return new FinalizeTarget(JarDraftDesignType.ORIGINAL, draft.getOriginalS3Key(), null,
                    draft.getSlotCenterX(), draft.getSlotCenterY(), draft.getSlotSizeRatio(), draft.getCutoutPathJson(), draft.getSlotStyle(), draft.getBodyStyle(), JarPhotoFrame.valueOf(draft.getPhotoFrame()), draft.getBodyStyle() == JarBodyStyle.CUSTOM ? draft.getCustomBody() : null,
                    draft.getBodyStyle()==JarBodyStyle.CUSTOM?draft.getBodyArtworkS3Key():null);
        }

        Long generationId = draft.getSelectedGenerationId();
        if (generationId == null) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_SELECTION_REQUIRED);
        }
        JarAiGeneration generation = generationRepository.findByGenerationIdAndDraft_DraftId(generationId, draft.getDraftId())
                .orElseThrow(() -> new ApiException(AiDraftErrorCode.AI_GENERATION_NOT_FOUND));
        if (!generation.isSelectableSucceededCandidate()) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_FINALIZE_NOT_SELECTABLE);
        }
        return new FinalizeTarget(JarDraftDesignType.AI, generation.getGeneratedS3Key(), generation.getGenerationId(),
                draft.getSlotCenterX(), draft.getSlotCenterY(), draft.getSlotSizeRatio(), draft.getCutoutPathJson(), draft.getSlotStyle(), draft.getBodyStyle(), JarPhotoFrame.valueOf(draft.getPhotoFrame()), draft.getBodyStyle() == JarBodyStyle.CUSTOM ? draft.getCustomBody() : null,
                draft.getBodyStyle()==JarBodyStyle.CUSTOM?draft.getBodyArtworkS3Key():null);
    }

    // 필수 투입구 설정이 있는지 확인한다.
    private void requireSlot(JarDesignDraft draft) {
        if (draft.getSlotCenterX() == null || draft.getSlotCenterY() == null || draft.getSlotSizeRatio() == null) {
            throw new ApiException(AiDraftErrorCode.DRAFT_SLOT_REQUIRED);
        }
        // 과거에 저장된 중심값만 유효한 슬롯도 이미지 밖으로 나가면 최종화 전에 다시 편집한다.
        JarSlotGeometry.validate(draft.getSlotCenterX(), draft.getSlotCenterY(), draft.getSlotSizeRatio(), draft.getSlotStyle());
    }

    // 파일 복사 사이에 확정 대상이 달라지지 않았는지 검사한다.
    private void requireSameTarget(FinalizeTarget expected, FinalizeTarget actual) {
        if (!expected.equals(actual)) {
            throw new ApiException(AiDraftErrorCode.FINALIZE_TARGET_CHANGED);
        }
    }

    // 초안의 선택을 최종 저금통 디자인 유형으로 변환한다.
    private JarDesignType toJarDesignType(JarDraftDesignType draftDesignType) {
        return switch (draftDesignType) {
            case ORIGINAL -> JarDesignType.ORIGINAL;
            case AI -> JarDesignType.AI;
            case BODY_ONLY -> JarDesignType.BODY_ONLY;
            case DEFAULT -> throw new IllegalStateException("DEFAULT에는 JarDesign을 만들 수 없습니다.");
        };
    }

    /** S3 처리 전후에 비교하는 선택 종류·원본 Key·Generation·Slot·외곽선의 불변 Snapshot이다. */
    public record FinalizeTarget(JarDraftDesignType designType, String sourceS3Key, Long generationId,
                                 BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio,
                                 String cutoutPathJson, JarSlotStyle slotStyle, JarBodyStyle bodyStyle, JarPhotoFrameValue photoFrame,
                                 shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody,String bodyArtworkS3Key) {
        public FinalizeTarget {
            slotStyle = JarSlotStyle.orDefault(slotStyle);
        }

        public FinalizeTarget(JarDraftDesignType designType,String sourceS3Key,Long generationId,
                              BigDecimal slotCenterX,BigDecimal slotCenterY,BigDecimal slotSizeRatio,String cutoutPathJson,
                              JarSlotStyle slotStyle,JarBodyStyle bodyStyle,JarPhotoFrameValue photoFrame,
                              shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody) {
            this(designType,sourceS3Key,generationId,slotCenterX,slotCenterY,slotSizeRatio,cutoutPathJson,slotStyle,bodyStyle,photoFrame,customBody,null);
        }

        public FinalizeTarget(JarDraftDesignType designType, String sourceS3Key, Long generationId,
                              BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio,
                              String cutoutPathJson, JarSlotStyle slotStyle, JarBodyStyle bodyStyle, JarPhotoFrameValue photoFrame) {
            this(designType, sourceS3Key, generationId, slotCenterX, slotCenterY, slotSizeRatio, cutoutPathJson, slotStyle, bodyStyle, photoFrame, null);
        }

        public FinalizeTarget(JarDraftDesignType designType, String sourceS3Key, Long generationId,
                              BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio,
                              String cutoutPathJson, JarSlotStyle slotStyle, JarBodyStyle bodyStyle) {
            this(designType, sourceS3Key, generationId, slotCenterX, slotCenterY, slotSizeRatio, cutoutPathJson, slotStyle, bodyStyle, null);
        }

        /** 본체가 없던 기존 Draft의 Snapshot은 원본 이미지 표시를 유지한다. */
        public FinalizeTarget(JarDraftDesignType designType, String sourceS3Key, Long generationId,
                              BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio,
                              String cutoutPathJson, JarSlotStyle slotStyle) {
            this(designType, sourceS3Key, generationId, slotCenterX, slotCenterY, slotSizeRatio, cutoutPathJson, slotStyle, null);
        }

        /** 투입구 모양이 없는 기존 스냅샷은 기본값으로 비교한다. */
        public FinalizeTarget(JarDraftDesignType designType, String sourceS3Key, Long generationId,
                              BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio, String cutoutPathJson) {
            this(designType, sourceS3Key, generationId, slotCenterX, slotCenterY, slotSizeRatio, cutoutPathJson, JarSlotStyle.CAPSULE);
        }
        /** 기존 Finalize 단위 테스트와 호출부가 외곽선 없는 Snapshot을 계속 만들 수 있게 한다. */
        public FinalizeTarget(JarDraftDesignType designType, String sourceS3Key, Long generationId,
                              BigDecimal slotCenterX, BigDecimal slotCenterY, BigDecimal slotSizeRatio) {
            this(designType, sourceS3Key, generationId, slotCenterX, slotCenterY, slotSizeRatio, null);
        }
    }

    /** API 단계에서 기존 Jar 생성 응답과 연결할 최종 Jar 식별자와 디자인 종류다. */
    public record FinalizeResult(Long jarId, JarDraftDesignType designType) {
    }
}
