// 확정한 디자인의 이미지 복사와 저금통 등록 과정을 조율한다.
package shop.esjh.memoryjar.service.ai;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.config.properties.S3Properties;
import shop.esjh.memoryjar.dto.jar.request.JarCreateRequest;
import shop.esjh.memoryjar.enums.ai.JarDraftDesignType;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.dto.ai.JarDesignCutoutPoint;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.CopyObjectRequest;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

import java.io.IOException;
import java.util.List;

/**
 * Draft의 선택 이미지를 영구 S3 영역으로 복사한 뒤 Jar 최종화를 조정한다.
 * 느린 S3 I/O와 짧은 DB 확정 트랜잭션을 분리하고, DB 확정 실패 시 이 요청의 복사본만 보상 삭제한다.
 */
@Service
public class JarDesignFinalizeService {

    private final JarDesignFinalizePersistenceService persistenceService;
    private final JarDesignFinalS3KeyFactory finalS3KeyFactory;
    private final S3Client s3Client;
    private final S3Properties s3Properties;
    private final JarDesignCutoutPathCodec cutoutPathCodec;
    private final JarDesignCutoutImageProcessor cutoutImageProcessor;

    public JarDesignFinalizeService(JarDesignFinalizePersistenceService persistenceService,
                                    JarDesignFinalS3KeyFactory finalS3KeyFactory,
                                    S3Client s3Client,
                                    S3Properties s3Properties,
                                    JarDesignCutoutPathCodec cutoutPathCodec,
                                    JarDesignCutoutImageProcessor cutoutImageProcessor) {
        this.persistenceService = persistenceService;
        this.finalS3KeyFactory = finalS3KeyFactory;
        this.s3Client = s3Client;
        this.s3Properties = s3Properties;
        this.cutoutPathCodec = cutoutPathCodec;
        this.cutoutImageProcessor = cutoutImageProcessor;
    }

    /** ORIGINAL·AI·DEFAULT 선택을 최종 Jar로 한 번만 확정한다. API는 다음 단계에서 이 메서드를 호출한다. */
    public JarDesignFinalizePersistenceService.FinalizeResult finalizeDraft(Long userId, Long draftId,
                                                                             JarCreateRequest request) {
        JarDesignFinalizePersistenceService.FinalizeTarget target = persistenceService.prepare(userId, draftId);
        if (target.designType() == JarDraftDesignType.DEFAULT) {
            return persistenceService.finalizeDefault(userId, draftId, request, target);
        }
        if (target.designType() == JarDraftDesignType.BODY_ONLY && target.bodyArtworkS3Key() == null) {
            return persistenceService.finalizeCustom(userId, draftId, request, target, null);
        }

        String finalS3Key = finalS3KeyFactory.createKey(userId, draftId);
        if (target.sourceS3Key() != null) {
            writeToPermanentS3(target.sourceS3Key(), finalS3Key, cutoutPathCodec.decodeRegions(target.cutoutPathJson()));
        }
        try {
            if(target.bodyArtworkS3Key()!=null) writeToPermanentS3(target.bodyArtworkS3Key(),finalS3Key+".body.png",List.of());
            return persistenceService.finalizeCustom(userId, draftId, request, target, finalS3Key);
        } catch (RuntimeException exception) {
            // DB 확정 실패 시 이 요청만 만든 UUID 복사본을 지운다. 기존 임시 원본·후보는 건드리지 않는다.
            // 예외만으로 롤백을 단정하지 않는다. DB 확인까지 실패하면 운영 대조를 위해 사본을 보존한다.
            try {
                String storedKey = target.sourceS3Key() == null ? finalS3Key + ".body.png" : finalS3Key;
                if (persistenceService.mayDeleteFinalCopy(userId, draftId, storedKey)) {
                    if (target.sourceS3Key() != null) deleteCopiedFinalQuietly(finalS3Key);
                    if(target.bodyArtworkS3Key()!=null) deleteCopiedFinalQuietly(finalS3Key+".body.png");
                }
            } catch (RuntimeException verificationUnavailable) {
                // 원래 예외를 유지하며, 불명확한 DB 상태에서 파일을 삭제하지 않는다.
            }
            throw exception;
        }
    }

    /** 외곽선이 없으면 비용이 적은 S3 복사를, 있으면 투명 PNG 생성 후 업로드를 사용한다. */
    private void writeToPermanentS3(String sourceS3Key, String finalS3Key,
                                    List<List<JarDesignCutoutPoint>> cutoutRegions) {
        try {
            // DB의 서버 생성 Key를 다시 확인해 누락된 임시 파일을 DEFAULT 결과로 오인하지 않는다.
            s3Client.headObject(HeadObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(sourceS3Key)
                    .build());
            if (cutoutRegions == null || cutoutRegions.isEmpty()) {
                s3Client.copyObject(CopyObjectRequest.builder()
                        .copySource(s3Properties.getBucket() + "/" + sourceS3Key)
                        .bucket(s3Properties.getBucket())
                        .key(finalS3Key)
                        .build());
                return;
            }

            ResponseBytes<?> source = s3Client.getObjectAsBytes(GetObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(sourceS3Key)
                    .build());
            byte[] transparentPng = cutoutImageProcessor.applyTransparentCutoutRegions(
                    source.asByteArray(), cutoutRegions);
            s3Client.putObject(PutObjectRequest.builder()
                            .bucket(s3Properties.getBucket())
                            .key(finalS3Key)
                            .contentType("image/png")
                            .build(),
                    RequestBody.fromBytes(transparentPng));
        } catch (S3Exception | SdkClientException | IOException exception) {
            throw new ApiException(AiDraftErrorCode.FINAL_IMAGE_COPY_FAILED);
        }
    }

    // 확정 실패 시 복사해 둔 최종 파일을 정리한다.
    private void deleteCopiedFinalQuietly(String finalS3Key) {
        try {
            s3Client.deleteObject(DeleteObjectRequest.builder()
                    .bucket(s3Properties.getBucket())
                    .key(finalS3Key)
                    .build());
        } catch (S3Exception | SdkClientException ignored) {
            // 프로세스 종료 등으로 남은 영구 영역 객체는 자동 TTL로 지우지 않고 별도 운영 대조 대상으로 남긴다.
        }
    }
}
