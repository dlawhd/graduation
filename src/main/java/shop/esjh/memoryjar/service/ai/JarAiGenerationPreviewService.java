// 초안 소유자에게 보여 줄 이미지 후보를 찾고 미리보기를 준비한다.
package shop.esjh.memoryjar.service.ai;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.config.properties.S3Properties;
import shop.esjh.memoryjar.dto.ai.response.JarAiGenerationPreviewResponse;
import shop.esjh.memoryjar.entity.ai.JarAiGeneration;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.repository.ai.JarAiGenerationRepository;
import shop.esjh.memoryjar.repository.ai.JarDesignDraftRepository;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.io.IOException;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * Draft OWNER에게만 원본 또는 성공 후보의 짧은 수명 Presigned GET URL을 발급한다.
 * DB에는 S3 URL을 저장하지 않고, 클라이언트에도 내부 S3 Key를 전달하지 않는다.
 */
@Service
@RequiredArgsConstructor
public class JarAiGenerationPreviewService {

    // 미리보기에서 선택할 수 있는 이미지 부분을 나타낸다.
    public enum EditablePart { ORIGINAL, BODY }

    private static final int MAX_EDITABLE_IMAGE_BYTES = 16 * 1024 * 1024;

    private final JarDesignDraftRepository draftRepository;
    private final JarAiGenerationRepository generationRepository;
    private final S3Presigner s3Presigner;
    private final S3Properties s3Properties;
    private final S3Client s3Client;

    /** OWNER·ACTIVE·성공 후보를 모두 확인한 다음에만 브라우저용 읽기 URL을 만든다. */
    @Transactional(readOnly = true)
    public JarAiGenerationPreviewResponse createPreviewUrl(Long userId, Long draftId, Long generationId) {
        JarDesignDraft draft=findOwnedActiveDraft(userId,draftId);

        JarAiGeneration generation = requireCandidate(draftId, generationId);
        var candidate=presignPreviewUrl(generation.getGeneratedS3Key());
        return new JarAiGenerationPreviewResponse(candidate.previewUrl(),candidate.expiresAt(),
                draft.getBodyArtworkS3Key()==null?null:presignPreviewUrl(draft.getBodyArtworkS3Key()).previewUrl());
    }

    /** ORIGINAL 선택 카드도 같은 OWNER·ACTIVE·Private S3 규칙으로 짧은 읽기 URL을 발급한다. */
    @Transactional(readOnly = true)
    public JarAiGenerationPreviewResponse createOriginalPreviewUrl(Long userId, Long draftId) {
        JarDesignDraft draft = findOwnedActiveDraft(userId, draftId);
        if (draft.getOriginalS3Key() == null && draft.getSelectedDesignType() == shop.esjh.memoryjar.enums.ai.JarDraftDesignType.BODY_ONLY) {
            if (draft.getBodyArtworkS3Key() == null) return new JarAiGenerationPreviewResponse(null, null);
            var artwork = presignPreviewUrl(draft.getBodyArtworkS3Key());
            return new JarAiGenerationPreviewResponse(null, artwork.expiresAt(), artwork.previewUrl());
        }
        var original=presignPreviewUrl(draft.getOriginalS3Key());
        return new JarAiGenerationPreviewResponse(original.previewUrl(),original.expiresAt(),
                draft.getBodyArtworkS3Key()==null?null:presignPreviewUrl(draft.getBodyArtworkS3Key()).previewUrl());
    }

    /** 초안 소유자가 편집용 PNG를 API로 읽는다. S3 I/O 동안 DB 트랜잭션을 열지 않는다. */
    public byte[] readEditableImage(Long userId, Long draftId, EditablePart part) {
        JarDesignDraft draft = findOwnedActiveDraft(userId, draftId);
        String key = part == EditablePart.BODY ? draft.getBodyArtworkS3Key() : draft.getOriginalS3Key();
        return readPng(key);
    }

    /** 3D에서 픽셀을 읽을 수 있도록 소유자의 유효한 AI 후보만 API로 전달한다. */
    public byte[] readGenerationImage(Long userId, Long draftId, Long generationId) {
        findOwnedActiveDraft(userId, draftId);
        return readPng(requireCandidate(draftId, generationId).getGeneratedS3Key());
    }

    // 열람 가능한 후보가 있는지 확인한다.
    private JarAiGeneration requireCandidate(Long draftId, Long generationId) {
        JarAiGeneration generation = generationRepository.findByGenerationIdAndDraft_DraftId(generationId, draftId)
                .orElseThrow(() -> new ApiException(AiDraftErrorCode.AI_GENERATION_NOT_FOUND));
        if (!generation.isSelectableSucceededCandidate()) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_NOT_SELECTABLE);
        }
        return generation;
    }

    // 후보 이미지를 PNG 데이터로 읽는다.
    private byte[] readPng(String key) {
        if (key == null || key.isBlank()) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
        }
        var request = GetObjectRequest.builder().bucket(s3Properties.getBucket()).key(key).build();
        try (var image = s3Client.getObject(request)) {
            Long length = image.response().contentLength();
            if (length != null && length > MAX_EDITABLE_IMAGE_BYTES) {
                image.abort();
                throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
            }
            byte[] bytes = image.readNBytes(MAX_EDITABLE_IMAGE_BYTES + 1);
            if (bytes.length > MAX_EDITABLE_IMAGE_BYTES) {
                image.abort();
                throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
            }
            if (bytes.length < 8 || bytes[0] != (byte) 0x89 || bytes[1] != 'P' || bytes[2] != 'N'
                    || bytes[3] != 'G' || bytes[4] != 13 || bytes[5] != 10 || bytes[6] != 26 || bytes[7] != 10) {
                throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
            }
            return bytes;
        } catch (IOException | SdkException exception) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
        }
    }

    // 본인 소유이며 계속 작업할 수 있는 초안만 찾는다.
    private JarDesignDraft findOwnedActiveDraft(Long userId, Long draftId) {
        JarDesignDraft draft = draftRepository.findById(draftId)
                .orElseThrow(() -> new ApiException(AiDraftErrorCode.DRAFT_NOT_FOUND));
        if (!draft.isOwner(userId)) {
            throw new ApiException(AiDraftErrorCode.DRAFT_NOT_OWNER);
        }
        if (!draft.isActiveAndNotExpired(java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")))) {
            throw new ApiException(AiDraftErrorCode.DRAFT_NOT_ACTIVE);
        }
        return draft;
    }

    // 후보 미리보기에 사용할 한시적 접근 주소를 발급한다.
    private JarAiGenerationPreviewResponse presignPreviewUrl(String s3Key) {
        int expiresInSeconds = s3Properties.getPresignExpSeconds();
        if (expiresInSeconds < 1 || s3Properties.getBucket() == null || s3Properties.getBucket().isBlank()
                || s3Key == null || s3Key.isBlank()) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
        }

        try {
            PresignedGetObjectRequest presignedRequest = s3Presigner.presignGetObject(
                    GetObjectPresignRequest.builder()
                            .signatureDuration(Duration.ofSeconds(expiresInSeconds))
                            .getObjectRequest(GetObjectRequest.builder()
                                    .bucket(s3Properties.getBucket())
                                    .key(s3Key)
                                    .responseContentType("image/png")
                                    .build())
                            .build());
            return new JarAiGenerationPreviewResponse(
                    presignedRequest.url().toString(),
                    OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(expiresInSeconds));
        } catch (RuntimeException exception) {
            throw new ApiException(AiDraftErrorCode.AI_GENERATION_PREVIEW_UNAVAILABLE);
        }
    }
}
