// 완성 전의 저금통 디자인을 저장하고 본인의 만료되지 않은 작업을 이어가게 하는 과정을 검증한다.
package shop.esjh.memoryjar.service.ai;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.config.properties.AiDraftProperties;
import shop.esjh.memoryjar.entity.ai.JarAiGeneration;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.repository.ai.JarAiGenerationRepository;
import shop.esjh.memoryjar.repository.ai.JarDesignDraftRepository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.List;
import shop.esjh.memoryjar.dto.ai.JarDesignCutoutPoint;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;
import shop.esjh.memoryjar.enums.ai.JarSlotStyle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/**
 * Draft 후보 선택에서 OWNER, 잠금 조회, FAILED 후보 차단을 검증한다.
 */
@ExtendWith(MockitoExtension.class)
class JarDesignDraftServiceTest {

    @Mock private JarDesignDraftRepository draftRepository;
    @Mock private JarAiGenerationRepository generationRepository;
    @Mock private AiDraftProperties properties;
    @Mock private JarDesignCutoutPathCodec cutoutPathCodec;
    @InjectMocks private JarDesignDraftService draftService;


    // DRAFT_NOT_OWNER 상태를 다루는 경로를 확인한다.
    @Test
    void abandonRequiresOwnerEvenWhenAlreadyDeleted() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(2L)).thenReturn(false);
        assertThatThrownBy(() -> draftService.abandon(2L, 10L)).isInstanceOf(ApiException.class)
                .hasMessage(AiDraftErrorCode.DRAFT_NOT_OWNER.message());
        verify(draft, never()).markAbandoned();
        verifyNoInteractions(generationRepository);
    }

    // DRAFT_NOT_FOUND 상태를 다루는 경로를 확인한다.
    @Test
    void abandonMissingDraftReturnsNotFound() {
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> draftService.abandon(1L, 10L)).isInstanceOf(ApiException.class)
                .hasMessage(AiDraftErrorCode.DRAFT_NOT_FOUND.message());
    }

    // FINALIZED·DRAFT_ALREADY_FINALIZED 상태를 다루는 경로를 확인한다.
    @Test
    void abandonFinalizedDraftDoesNotChangeCompletedJar() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.getStatus()).thenReturn(shop.esjh.memoryjar.enums.ai.JarDraftStatus.FINALIZED);
        assertThatThrownBy(() -> draftService.abandon(1L, 10L)).isInstanceOf(ApiException.class)
                .hasMessage(AiDraftErrorCode.DRAFT_ALREADY_FINALIZED.message());
        verify(draft, never()).markAbandoned();
    }

    // ACTIVE·ABANDONED 상태를 다루는 경로를 확인한다.
    @Test
    void abandonActiveDraftAndRetryOnlyEndsItOnce() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.getStatus()).thenReturn(shop.esjh.memoryjar.enums.ai.JarDraftStatus.ACTIVE);
        draftService.abandon(1L, 10L);
        when(draft.getStatus()).thenReturn(shop.esjh.memoryjar.enums.ai.JarDraftStatus.ABANDONED);
        draftService.abandon(1L, 10L);
        verify(draft, times(1)).markAbandoned();
        verify(draftRepository, times(2)).findByDraftIdForUpdate(10L);
        verifyNoInteractions(generationRepository);
    }

    // 이어 만들기 목록을 두 개씩 읽고 후보별 추가 조회 없이 필요한 정보만 반환하는지 확인한다.
    @Test
    void listResumableUsesTwoItemPageAndReturnsSafeDesignMetadataWithoutCandidateQueries() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        var now = java.time.LocalDateTime.of(2026, 11, 19, 10, 0);
        when(draft.getDraftId()).thenReturn(10L);
        when(draft.getStatus()).thenReturn(shop.esjh.memoryjar.enums.ai.JarDraftStatus.ACTIVE);
        when(draft.getUpdatedAt()).thenReturn(now);
        when(draft.getCreatedAt()).thenReturn(now.minusDays(1));
        when(draft.getExpiresAt()).thenReturn(now.plusDays(7));
        when(draft.getBodyStyle()).thenReturn(shop.esjh.memoryjar.enums.ai.JarBodyStyle.CAT);
        when(cutoutPathCodec.decodeRegions(null)).thenReturn(List.of());
        when(draftRepository.findResumable(eq(1L), any(), any(), any())).thenReturn(
                new org.springframework.data.domain.PageImpl<>(List.of(draft), org.springframework.data.domain.PageRequest.of(0, 2), 5));
        var result = draftService.listResumable(1L, 0);
        assertThat(result.hasNext()).isTrue();
        assertThat(result.totalElements()).isEqualTo(5);
        assertThat(result.items().get(0).createdAt().getOffset()).isEqualTo(java.time.ZoneOffset.ofHours(9));
        assertThat(result.items().get(0).design().bodyStyle()).isEqualTo(shop.esjh.memoryjar.enums.ai.JarBodyStyle.CAT);
        assertThat(result.items().get(0).design().generations()).isEmpty();
        verify(draftRepository).findResumable(eq(1L), any(), any(), eq(org.springframework.data.domain.PageRequest.of(0, 2)));
        verifyNoInteractions(generationRepository);
        verify(draft, never()).getOriginalS3Key();
    }

    @Test
    @DisplayName("FAILED 후보는 같은 Draft 소속이어도 선택할 수 없다")
    void selectAiGeneration_rejectsFailedCandidate() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        JarAiGeneration failedGeneration = mock(JarAiGeneration.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getDraftId()).thenReturn(10L);
        when(generationRepository.findByGenerationIdAndDraft_DraftId(20L, 10L)).thenReturn(Optional.of(failedGeneration));
        when(failedGeneration.isSelectableSucceededCandidate()).thenReturn(false);

        assertThatThrownBy(() -> draftService.selectAiGeneration(
                1L, 10L, 20L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.AI_GENERATION_NOT_SELECTABLE);

        verify(draftRepository).findByDraftIdForUpdate(10L);
        verify(draft, never()).selectAiGeneration(anyLong());
    }

    @Test
    @DisplayName("타인의 Draft는 후보를 조회하기 전에 거절한다")
    void selectAiGeneration_rejectsNonOwner() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(2L)).thenReturn(false);

        assertThatThrownBy(() -> draftService.selectAiGeneration(
                2L, 10L, 20L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_NOT_OWNER);

        verify(generationRepository, never()).findByGenerationIdAndDraft_DraftId(anyLong(), anyLong());
    }

    @Test
    @DisplayName("타인의 Draft 조회는 후보 목록을 읽기 전에 OWNER 오류로 거절한다")
    void getDraftSummary_rejectsNonOwner() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(2L)).thenReturn(false);

        assertThatThrownBy(() -> draftService.getDraftSummary(2L, 10L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_NOT_OWNER);

        verify(generationRepository, never()).findByDraft_DraftIdOrderByGenerationIdDesc(anyLong());
    }

    @Test
    @DisplayName("다른 Draft에 속한 AI 후보 ID는 선택할 수 없다")
    void selectAiGeneration_rejectsCandidateFromAnotherDraft() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getDraftId()).thenReturn(10L);
        when(generationRepository.findByGenerationIdAndDraft_DraftId(20L, 10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> draftService.selectAiGeneration(1L, 10L, 20L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.AI_GENERATION_NOT_FOUND);

        verify(draft, never()).selectAiGeneration(anyLong());
    }

    @Test
    @DisplayName("DEFAULT 선택은 후보와 Slot을 비우고 Draft 만료를 7일 연장한다")
    void selectDefault_clearsSelectionAndExtendsExpiration() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(properties.getExpiresAfterDays()).thenReturn(7);

        draftService.selectDefault(1L, 10L);

        verify(draft).selectDefault();
        verify(draft).extendExpiration(any());
    }

    @Test
    @DisplayName("DEFAULT 또는 미선택 Draft에는 Slot을 저장할 수 없다")
    void updateSlot_rejectsDraftWithoutCustomSelection() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.hasCustomDesignSelection()).thenReturn(false);

        assertThatThrownBy(() -> draftService.updateSlot(
                1L, 10L, new BigDecimal("0.5"), new BigDecimal("0.5"), new BigDecimal("0.3")))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_CUSTOM_SELECTION_REQUIRED);

        verify(draft, never()).updateSlot(any(), any(), any());
    }

    @Test
    @DisplayName("Slot은 ORIGINAL 또는 AI 선택에서만 0~1, 소수점 다섯째 자리까지 저장한다")
    void updateSlot_savesValidatedSlotAndExtendsExpiration() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.hasCustomDesignSelection()).thenReturn(true);
        when(properties.getExpiresAfterDays()).thenReturn(7);

        draftService.updateSlot(1L, 10L,
                new BigDecimal("0.50000"), new BigDecimal("0.40000"), new BigDecimal("0.30000"));

        verify(draft).updateSlot(new BigDecimal("0.50000"), new BigDecimal("0.40000"), new BigDecimal("0.30000"));
        verify(draft, never()).updateSlotStyle(any());
        verify(draft).extendExpiration(any());
    }

    @Test
    void updateSlot_savesStyleWithMatchingSelection() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getSelectedDesignType()).thenReturn(JarDraftDesignType.ORIGINAL);
        when(draft.getSelectedGenerationId()).thenReturn(null);
        when(draft.hasCustomDesignSelection()).thenReturn(true);
        when(properties.getExpiresAfterDays()).thenReturn(7);

        draftService.updateSlot(1L, 10L, new BigDecimal("0.5"), new BigDecimal("0.5"), BigDecimal.ZERO,
                JarDraftDesignType.ORIGINAL, null, JarSlotStyle.WOOD);

        verify(draft).updateSlotStyle(JarSlotStyle.WOOD);
        verify(draft).extendExpiration(any());
    }

    // DRAFT_SLOT_OUT_OF_BOUNDS 상태를 다루는 경로를 확인한다.
    @Test
    void updateSlot_validatesStoredFreeformWhenOldClientOmitsStyle() {
        var draft=mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.hasCustomDesignSelection()).thenReturn(true);
        when(draft.getSlotStyle()).thenReturn(JarSlotStyle.BLOSSOM_GATE);
        // 가로 슬롯에서 허용했던 y=.04는 높이가 있는 꽃에서는 이미지 밖이다.
        assertThatThrownBy(()->draftService.updateSlot(1L,10L,new BigDecimal("0.5"),new BigDecimal("0.04"),BigDecimal.ONE))
                .isInstanceOf(ApiException.class).extracting(e->((ApiException)e).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_SLOT_OUT_OF_BOUNDS);
        verify(draft,never()).updateSlot(any(),any(),any());
        verify(draft,never()).extendExpiration(any());
        when(properties.getExpiresAfterDays()).thenReturn(7);
        draftService.updateSlot(1L,10L,new BigDecimal("0.5"),new BigDecimal("0.14"),BigDecimal.ONE);
        verify(draft).updateSlot(new BigDecimal("0.5"),new BigDecimal("0.14"),BigDecimal.ONE);
        verify(draft,never()).updateSlotStyle(any());
    }

    // DRAFT_SLOT_TARGET_CHANGED 상태를 다루는 경로를 확인한다.
    @Test
    void updateSlot_rejectsChangedCandidateWithoutWritingOrExtendingExpiration() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getSelectedDesignType()).thenReturn(JarDraftDesignType.AI);
        when(draft.getSelectedGenerationId()).thenReturn(22L);

        assertThatThrownBy(() -> draftService.updateSlot(1L, 10L,
                new BigDecimal("0.5"), new BigDecimal("0.5"), new BigDecimal("0.5"), JarDraftDesignType.AI, 21L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AiDraftErrorCode.DRAFT_SLOT_TARGET_CHANGED);
        verify(draft, never()).updateSlot(any(), any(), any());
        verify(draft, never()).extendExpiration(any());
    }

    @Test
    void updateSlot_acceptsMatchingOriginalSnapshot() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getSelectedDesignType()).thenReturn(JarDraftDesignType.ORIGINAL);
        when(draft.getSelectedGenerationId()).thenReturn(null);
        when(draft.hasCustomDesignSelection()).thenReturn(true);
        when(properties.getExpiresAfterDays()).thenReturn(7);
        draftService.updateSlot(1L, 10L, new BigDecimal("0.5"), new BigDecimal("0.5"), BigDecimal.ZERO,
                JarDraftDesignType.ORIGINAL, null);
        verify(draft).updateSlot(new BigDecimal("0.5"), new BigDecimal("0.5"), BigDecimal.ZERO);
        verify(draft).extendExpiration(any());
    }

    @Test
    @DisplayName("범위를 벗어난 Slot 값은 기능별 입력 오류 코드로 거절한다")
    void updateSlot_rejectsInvalidSlotValue() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.hasCustomDesignSelection()).thenReturn(true);

        assertThatThrownBy(() -> draftService.updateSlot(
                1L, 10L, new BigDecimal("1.00001"), new BigDecimal("0.5"), new BigDecimal("0.3")))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_SLOT_INVALID);

        verify(draft, never()).updateSlot(any(), any(), any());
    }

    @Test
    @DisplayName("외곽선은 현재 선택 Snapshot과 함께 저장하고 Draft 만료를 연장한다")
    void updateCutout_savesMatchingSelection() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        List<JarDesignCutoutPoint> points = List.of(
                new JarDesignCutoutPoint(new BigDecimal("0.1"), new BigDecimal("0.1")),
                new JarDesignCutoutPoint(new BigDecimal("0.9"), new BigDecimal("0.1")),
                new JarDesignCutoutPoint(new BigDecimal("0.5"), new BigDecimal("0.9")));
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getSelectedDesignType()).thenReturn(JarDraftDesignType.AI);
        when(draft.getSelectedGenerationId()).thenReturn(20L);
        when(draft.hasCustomDesignSelection()).thenReturn(true);
        when(properties.getExpiresAfterDays()).thenReturn(7);
        when(cutoutPathCodec.encodeRegions(List.of(points))).thenReturn("[[{}]]");

        draftService.updateCutout(1L, 10L, points, JarDraftDesignType.AI, 20L);

        verify(draft).updateCutoutPathJson("[[{}]]");
        verify(draft).extendExpiration(any());
    }

    @Test
    @DisplayName("현재 후보가 바뀌었으면 외곽선을 저장하지 않는다")
    void updateCutout_rejectsChangedSelection() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findByDraftIdForUpdate(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getSelectedDesignType()).thenReturn(JarDraftDesignType.ORIGINAL);

        assertThatThrownBy(() -> draftService.updateCutout(1L, 10L, List.of(), JarDraftDesignType.AI, 20L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_CUTOUT_TARGET_CHANGED);
        verify(draft, never()).updateCutoutPathJson(any());
    }
}
