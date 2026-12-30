// 업로드한 원본을 확인하고 저장한 뒤 디자인 초안에 연결한다.
package shop.esjh.memoryjar.service.ai;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.config.properties.S3Properties;
import shop.esjh.memoryjar.dto.ai.response.JarDesignDraftCreateResponse;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.repository.UserRepository;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

/**
 * Canvas 또는 외부 원본을 PNG로 정규화·동기 심사·Private S3 저장 후 Draft로 생성하는 전체 흐름을 조정한다.
 */
@Service
@org.springframework.transaction.annotation.Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
public class JarDesignDraftUploadService {
    private final shop.esjh.memoryjar.security.BoundedWorkGate imageWork =
            new shop.esjh.memoryjar.security.BoundedWorkGate(2);

    private static final Logger log = LoggerFactory.getLogger(JarDesignDraftUploadService.class);

    private final UserRepository userRepository;
    private final DraftOriginalImageValidator imageValidator;
    private final DraftOriginalImageModerationService moderationService;
    private final S3Client s3Client;
    private final S3Properties s3Properties;
    private final JarDesignDraftPersistenceService persistenceService;

    public JarDesignDraftUploadService(UserRepository userRepository,
                                       DraftOriginalImageValidator imageValidator,
                                       DraftOriginalImageModerationService moderationService,
                                       S3Client s3Client,
                                       S3Properties s3Properties,
                                       JarDesignDraftPersistenceService persistenceService) {
        this.userRepository = userRepository;
        this.imageValidator = imageValidator;
        this.moderationService = moderationService;
        this.s3Client = s3Client;
        this.s3Properties = s3Properties;
        this.persistenceService = persistenceService;
    }

    /**
     * 프론트가 보낸 파일명·Content-Type을 신뢰하지 않고 실제 바이트만으로 검증한 뒤 Draft를 만든다.
     */
    public JarDesignDraftCreateResponse uploadOriginalAndCreateDraft(Long userId, MultipartFile image) {
        return uploadOriginalAndCreateDraft(userId, image, null);
    }

    /** 본체 정보는 DB에만 기록하고 심사·S3·AI 입력에는 검증된 원본 바이트를 그대로 사용한다. */
    public JarDesignDraftCreateResponse uploadOriginalAndCreateDraft(Long userId, MultipartFile image, JarBodyStyle bodyStyle) {
        return uploadOriginalAndCreateDraft(userId, image, bodyStyle, null);
    }

    /** 틀은 외부 심사/S3 호출 전에 검증하며 사진이나 AI 입력에 합성하지 않는다. */
    public JarDesignDraftCreateResponse uploadOriginalAndCreateDraft(Long userId, MultipartFile image, JarBodyStyle bodyStyle,
                                                                  shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody) {
        return uploadOriginalAndCreateDraft(userId,image,bodyStyle,customBody,null);
    }

    /** 테두리 PNG는 별도 심사/비공개 저장하며 AI 입력 사진과 합치지 않는다. 구 요청은 파일 없이도 동작한다. */
    public JarDesignDraftCreateResponse uploadOriginalAndCreateDraft(Long userId,MultipartFile image,JarBodyStyle bodyStyle,
            shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody,MultipartFile bodyArtwork) {
        // 디코딩·심사·저장 전체에 슬롯을 유지한다. 업로드 요청 스레드가 무제한으로 큰 이미지를 풀지 못한다.
        try (var permit = imageWork.acquire()) {
            return processOriginal(userId, image, bodyStyle, customBody, bodyArtwork, false);
        }
    }

    /** 사진은 생략하되, 직접 그린 틀에 픽셀 장식이 있으면 기존과 같은 방식으로 보존한다. */
    public JarDesignDraftCreateResponse createBodyOnlyDraft(Long userId, JarBodyStyle bodyStyle,
                                                           shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody,
                                                           MultipartFile bodyArtwork) {
        if (bodyArtwork == null) {
            var draft = persistenceService.createBodyOnlyDraft(userId, bodyStyle, customBody, null);
            return new JarDesignDraftCreateResponse(draft.getDraftId(), draft.getExpiresAt());
        }
        shop.esjh.memoryjar.dto.ai.CustomJarBodyValue.validateFor(bodyStyle, customBody);
        if (bodyStyle != JarBodyStyle.CUSTOM || customBody == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "테두리 그림은 직접 만든 틀에서만 사용할 수 있습니다.");
        }
        if (!userRepository.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "사용자를 찾을 수 없습니다.");
        }
        try (var permit = imageWork.acquire()) {
            byte[] artwork = JarBodyArtworkImageValidator.normalize(bodyArtwork);
            moderationService.verifyAllowed(imageValidator.normalizeWithContentFrame(artwork).pngBytes());
            String artworkKey = createImmutableOriginalS3Key(false) + ".body.png";
            putPrivateOriginal(artworkKey, artwork);
            try {
                var draft = persistenceService.createBodyOnlyDraft(userId, bodyStyle, customBody, artworkKey);
                return new JarDesignDraftCreateResponse(draft.getDraftId(), draft.getExpiresAt());
            } catch (RuntimeException exception) {
                // DB 결과를 확인할 수 없다면 이미 저장된 틀을 잃지 않도록 파일을 보존한다.
                try {
                    if (persistenceService.mayDeleteBodyArtwork(userId, artworkKey)) {
                        deleteOriginalAfterPersistenceFailure(artworkKey);
                    }
                } catch (RuntimeException verificationUnavailable) {
                    exception.addSuppressed(verificationUnavailable);
                }
                throw exception;
            }
        }
    }

    /** 합성 원본의 투명도를 보존하고 기존 원본과 같은 검증 및 심사를 거친다. */
    public JarDesignDraftCreateResponse uploadWholeDrawing(Long userId, MultipartFile image) {
        try (var permit = imageWork.acquire()) {
            return processOriginal(userId, image, null, null, null, true);
        }
    }

    // 업로드 원본을 검증하고 저장할 이미지로 준비한다.
    private JarDesignDraftCreateResponse processOriginal(Long userId, MultipartFile image, JarBodyStyle bodyStyle,
            shop.esjh.memoryjar.dto.ai.CustomJarBodyValue customBody, MultipartFile bodyArtwork, boolean wholeDrawing) {
        shop.esjh.memoryjar.dto.ai.CustomJarBodyValue.validateFor(bodyStyle, customBody);
        if(bodyArtwork!=null && (bodyStyle!=JarBodyStyle.CUSTOM||customBody==null))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"테두리 그림은 직접 만든 틀에서만 사용할 수 있습니다.");
        // 존재하지 않는 사용자의 요청으로 외부 심사·S3 비용이 발생하지 않게 먼저 확인한다.
        if (!userRepository.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "사용자를 찾을 수 없습니다.");
        }

        byte[] border=bodyArtwork==null?null:JarBodyArtworkImageValidator.normalize(bodyArtwork);
        byte[] uploadedBytes = readImageBytes(image);
        // 검증한 같은 픽셀에서 저장 원본과 심사 이미지를 만든다. 직접 만든 틀에는 원본의 투명 영역이 필요하다.
        DraftOriginalImageValidator.NormalizedOriginal normalized = wholeDrawing || bodyStyle == JarBodyStyle.CUSTOM
                ? imageValidator.normalizeWithContentFrame(uploadedBytes, true)
                : imageValidator.normalizeWithContentFrame(uploadedBytes);
        byte[] normalizedPngBytes = normalized.pngBytes();
        moderationService.verifyAllowed(normalized.moderationPngBytes());
        if(border!=null) moderationService.verifyAllowed(imageValidator.normalizeWithContentFrame(border).pngBytes());

        String originalS3Key = createImmutableOriginalS3Key(wholeDrawing);
        putPrivateOriginal(originalS3Key, normalizedPngBytes);
        String borderKey=border==null?null:originalS3Key+".body.png";

        try {
            if(border!=null) putPrivateOriginal(borderKey,border);
            JarDesignDraft draft = borderKey!=null
                    ? persistenceService.createDraft(userId,originalS3Key,bodyStyle,normalized.contentFrame(),customBody,borderKey)
                    : customBody == null
                    ? persistenceService.createDraft(userId, originalS3Key, bodyStyle, normalized.contentFrame())
                    : persistenceService.createDraft(userId, originalS3Key, bodyStyle, normalized.contentFrame(), customBody);
            return new JarDesignDraftCreateResponse(draft.getDraftId(), draft.getExpiresAt());
        } catch (RuntimeException exception) {
            // S3 저장만 성공하고 DB Draft 생성이 실패하면 이 요청의 고유 객체만 보상 삭제한다.
            // 예외만으로 롤백을 단정하지 않는다. DB 확인까지 실패하면 사용 중일 수 있는 사본을 보존한다.
            try {
                if (persistenceService.mayDeleteOriginal(userId, originalS3Key)) {
                    deleteOriginalAfterPersistenceFailure(originalS3Key);
                    if(borderKey!=null) deleteOriginalAfterPersistenceFailure(borderKey);
                }
            } catch (RuntimeException verificationUnavailable) {
                // 원래 오류를 유지하고, 불확실한 파일은 운영 대조를 위해 남긴다.
            }
            throw exception;
        }
    }

    // 업로드 파일에서 이미지 바이트를 읽는다.
    private byte[] readImageBytes(MultipartFile image) {
        if (image == null || image.isEmpty()) {
            throw new ApiException(AiDraftErrorCode.DRAFT_SOURCE_IMAGE_REQUIRED);
        }
        try {
            return image.getBytes();
        } catch (IOException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "원본 이미지 파일을 읽을 수 없습니다.");
        }
    }

    // 원본 이미지를 비공개 저장소에 올린다.
    private void putPrivateOriginal(String s3Key, byte[] imageBytes) {
        try {
            s3Client.putObject(
                    PutObjectRequest.builder()
                            .bucket(s3Properties.getBucket())
                            .key(s3Key)
                            .contentType("image/png")
                            // UUID Key와 조건부 쓰기를 함께 사용해 이미 검증된 원본 덮어쓰기를 막는다.
                            .ifNoneMatch("*")
                            .build(),
                    RequestBody.fromBytes(imageBytes)
            );
        } catch (S3Exception exception) {
            // 사용자 응답에는 S3 내부 상세를 주지 않되, 서버 로그에는 AWS가 준 상태·오류 코드만 남긴다.
            log.warn("Draft 원본 S3 저장이 실패했습니다. status={} awsErrorCode={} awsRequestId={}",
                    exception.statusCode(), awsErrorCode(exception), exception.requestId());
            throw new ApiException(AiDraftErrorCode.DRAFT_SOURCE_UPLOAD_FAILED);
        } catch (SdkClientException exception) {
            log.warn("Draft 원본 S3 저장 클라이언트 오류입니다. rootCauseType={}", rootCauseType(exception));
            throw new ApiException(AiDraftErrorCode.DRAFT_SOURCE_UPLOAD_FAILED);
        }
    }

    // 기존 원본을 덮어쓰지 않도록 새 저장 경로를 만든다.
    private String createImmutableOriginalS3Key(boolean wholeDrawing) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        return "jar-design-drafts/originals/"
                + now.getYear() + "/"
                + String.format("%02d", now.getMonthValue()) + "/"
                + String.format("%02d", now.getDayOfMonth()) + "/"
                + UUID.randomUUID() + (wholeDrawing ? WholeDrawing.SUFFIX : ".png");
    }

    // 초안 저장 실패 시 참조되지 않는 원본 파일을 정리한다.
    private void deleteOriginalAfterPersistenceFailure(String s3Key) {
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(s3Key)
                    .build());
        } catch (S3Exception | SdkClientException cleanupException) {
            // 원래 DB 오류를 보존한다. 남은 객체는 이후 cleanup 단계의 점검 대상으로 남는다.
            log.warn("Draft 원본 보상 삭제에 실패했습니다. key={}", s3Key, cleanupException);
        }
    }

    // 저장소 예외에서 AWS 오류 코드를 추린다.
    private String awsErrorCode(S3Exception exception) {
        return exception.awsErrorDetails() == null || exception.awsErrorDetails().errorCode() == null
                ? "unknown" : exception.awsErrorDetails().errorCode();
    }

    /** SDK 예외 메시지에는 로컬 프로필 경로 등이 포함될 수 있으므로 원문 없이 최종 원인 타입만 기록한다. */
    private String rootCauseType(Throwable exception) {
        Throwable root = exception;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        return root.getClass().getSimpleName();
    }
}
