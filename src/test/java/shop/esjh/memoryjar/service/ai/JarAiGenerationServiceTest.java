// 초안 원본을 불러와 이미지 생성을 요청하고 결과 저장과 실패 시 정리를 조율하는 과정을 검증한다.
package shop.esjh.memoryjar.service.ai;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.CsvSource;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import shop.esjh.memoryjar.config.properties.AiDraftProperties;
import shop.esjh.memoryjar.config.properties.S3Properties;
import shop.esjh.memoryjar.enums.ai.JarAiGenerationErrorCode;
import shop.esjh.memoryjar.enums.ai.JarAiStyle;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** AI 생성의 외부 I/O와 짧은 DB 상태 전이가 분리되는지 검증한다. */
@ExtendWith(MockitoExtension.class)
class JarAiGenerationServiceTest {

    @org.junit.jupiter.api.BeforeEach
    void activeJobByDefault() { lenient().when(persistenceService.canContinue(anyLong(), anyLong())).thenReturn(true); }

    @Mock private JarAiGenerationPersistenceService persistenceService;
    @Mock private AiPromptCatalog promptCatalog;
    @Mock private CloudflareWorkersAiClient cloudflareClient;
    @Mock private GeneratedAiImageValidator generatedImageValidator;
    @Mock private PixelPostProcessor pixelPostProcessor;
    @Mock private DraftOriginalImageModerationService moderationService;
    @Mock private AiDraftS3KeyFactory s3KeyFactory;
    @Mock private S3Client s3Client;
    @Mock private ResponseInputStream<GetObjectResponse> originalInput;
    @Mock private JarAiGenerationRealtimeService realtimeService;

    @ParameterizedTest
    @EnumSource(value = JarAiStyle.class, names = {"CUTE_2D", "SOFT_25D", "WATERCOLOR", "HAND_DRAWN", "WEIRDO",
            "DORAEMON", "SHIN_CHAN", "GHIBLI", "YOUR_NAME", "NEON_DRAWING", "CHROME_MIRROR", "RISO_PRINT"})
    @DisplayName("일반 스타일은 검증된 후보를 S3에 저장한 뒤에만 성공 처리한다")
    void generate_savesNormalCandidateThenMarksSucceeded(JarAiStyle style) throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(style);
        arrangeCandidateKey();
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenReturn("provider".getBytes(StandardCharsets.UTF_8));
        when(generatedImageValidator.validateAndNormalize("provider".getBytes(StandardCharsets.UTF_8)))
                .thenReturn("normalized".getBytes(StandardCharsets.UTF_8));
        when(persistenceService.completeSucceeded(eq(10L), eq(100L), anyString())).thenReturn(true);

        JarAiGenerationService.GenerationTask task = startAndProcess(service, style, 7L);

        ArgumentCaptor<CloudflareWorkersAiClient.CloudflareImageGenerationRequest> request =
                ArgumentCaptor.forClass(CloudflareWorkersAiClient.CloudflareImageGenerationRequest.class);
        ArgumentCaptor<PutObjectRequest> putRequest = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(cloudflareClient).generateImage(request.capture());
        verify(s3Client).putObject(putRequest.capture(), any(RequestBody.class));
        verify(moderationService).verifyAllowed("normalized".getBytes(StandardCharsets.UTF_8));
        verify(persistenceService).completeSucceeded(eq(10L), eq(100L), eq(putRequest.getValue().key()));
        verify(persistenceService, never()).completeFailed(anyLong(), anyLong(), any(), anyString());
        assertThat(task.target().generationId()).isEqualTo(100L);
        assertThat(request.getValue().images()).hasSize(1);
        assertThat(request.getValue().images().get(0).bytes()).isEqualTo("original".getBytes(StandardCharsets.UTF_8));
        assertThat(request.getValue().prompt()).isEqualTo(new AiPromptCatalog().resolve(style).prompt());
        assertThat(request.getValue().prompt()).contains("preserve and restyle that background together with the subjects");
        assertThat(task.definition().promptVersion()).isEqualTo(new AiPromptCatalog().resolve(style).promptVersion());
        verify(persistenceService).start(eq(1L), eq(10L), eq(style), eq(task.definition()), eq(7L));
        assertThat(request.getValue().seed()).isEqualTo(7L);
        verify(promptCatalog, never()).loadReferenceImage(any());
        verifyNoInteractions(pixelPostProcessor);
        assertThat(putRequest.getValue().contentType()).isEqualTo("image/png");
        assertThat(putRequest.getValue().ifNoneMatch()).isEqualTo("*");
        verify(realtimeService).sendCompleted(10L, 100L, style,
                shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus.SUCCEEDED, null);
    }

    @Test
    @DisplayName("배경 보존 PIXEL_V9은 원본 하나만 전송하고 기존 Java 후처리 결과만 후보로 저장한다")
    void generate_pixelUsesOnlyOriginalAndPostProcessor() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.PIXEL);
        arrangeCandidateKey();
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenReturn("provider".getBytes(StandardCharsets.UTF_8));
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn("normalized".getBytes(StandardCharsets.UTF_8));
        when(pixelPostProcessor.postProcess("normalized".getBytes(StandardCharsets.UTF_8)))
                .thenReturn("pixel".getBytes(StandardCharsets.UTF_8));
        when(persistenceService.completeSucceeded(eq(10L), eq(100L), anyString())).thenReturn(true);

        startAndProcess(service, JarAiStyle.PIXEL, null);

        ArgumentCaptor<CloudflareWorkersAiClient.CloudflareImageGenerationRequest> request =
                ArgumentCaptor.forClass(CloudflareWorkersAiClient.CloudflareImageGenerationRequest.class);
        verify(cloudflareClient).generateImage(request.capture());
        verify(pixelPostProcessor).postProcess("normalized".getBytes(StandardCharsets.UTF_8));
        verify(moderationService).verifyAllowed("pixel".getBytes(StandardCharsets.UTF_8));
        assertThat(request.getValue().images()).hasSize(1);
        assertThat(request.getValue().images().get(0).fileName()).isEqualTo("draft-original.png");
        assertThat(request.getValue().images().get(0).bytes()).isEqualTo("original".getBytes(StandardCharsets.UTF_8));
        assertThat(request.getValue().prompt()).isEqualTo(new AiPromptCatalog().resolve(JarAiStyle.PIXEL).prompt());
        assertThat(request.getValue().prompt()).contains("preserve and restyle that background together with the subjects");
        verify(promptCatalog, never()).loadReferenceImage(any());
        // Java 후처리 규격이 늘어도 AI 생성 호출과 후보 저장은 각각 한 번만 수행한다.
        verifyNoMoreInteractions(cloudflareClient);
        ArgumentCaptor<RequestBody> candidateBody = ArgumentCaptor.forClass(RequestBody.class);
        verify(s3Client).putObject(any(PutObjectRequest.class), candidateBody.capture());
        try (var candidateInput = candidateBody.getValue().contentStreamProvider().newStream()) {
            assertThat(candidateInput.readAllBytes()).isEqualTo("pixel".getBytes(StandardCharsets.UTF_8));
        }
    }

    // 원본을 보존하고 외부 호출을 늘리지 않으면서 저장한 영역만 전송하는지 확인한다.
    @Test
    void generate_sendsOnlySavedCropWithoutChangingSourceOrAddingProviderCalls() throws Exception {
        var style=JarAiStyle.WATERCOLOR;
        when(promptCatalog.resolve(style)).thenReturn(new AiPromptCatalog().resolve(style));
        arrangeCandidateKey();
        var frame=JarAiInputImageProcessorTest.frame(".5","0",".5","1");
        when(persistenceService.start(eq(1L),eq(10L),eq(style),any(),any()))
            .thenReturn(new JarAiGenerationPersistenceService.GenerationStartTarget(100L,10L,1L,"original.png",frame));
        byte[] original=JarAiInputImageProcessorTest.twoColors();
        arrangeOriginalRead(original);
        when(cloudflareClient.generateImage(any())).thenReturn(new byte[]{1});
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn(new byte[]{2});
        when(persistenceService.completeSucceeded(eq(10L),eq(100L),anyString())).thenReturn(true);

        startAndProcess(service(),style,null);

        var request=ArgumentCaptor.forClass(CloudflareWorkersAiClient.CloudflareImageGenerationRequest.class);
        verify(cloudflareClient).generateImage(request.capture());
        var image=JarAiInputImageProcessorTest.decode(request.getValue().images().get(0).bytes());
        assertThat(image.getRGB(240,240)&0xffffff).isEqualTo(0x0000ff);
        assertThat(image.getRGB(0,240)&0xffffff).isEqualTo(0xffffff);
        assertThat(JarAiInputImageProcessorTest.decode(original).getRGB(0,240)&0xffffff).isEqualTo(0xff0000);
        verifyNoMoreInteractions(cloudflareClient);
        verify(s3Client,never()).putObject(argThat((PutObjectRequest r)->r.key().equals("original.png")),any(RequestBody.class));
    }

    @Test
    @DisplayName("Cloudflare timeout은 후보 저장 없이 PROVIDER_TIMEOUT으로 종료한다")
    void generate_recordsProviderTimeout() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenThrow(new CloudflareWorkersAiClient.CloudflareAiClientException(
                CloudflareWorkersAiClient.FailureType.TIMEOUT, "timeout"));

        when(persistenceService.completeFailed(anyLong(), anyLong(), any(), anyString())).thenReturn(true);
        startAndProcess(service, JarAiStyle.CUTE_2D, null);

        verify(persistenceService).completeFailed(10L, 100L,
                JarAiGenerationErrorCode.PROVIDER_TIMEOUT, "AI 제공자 요청 또는 응답 검증에 실패했습니다.");
        verify(realtimeService).sendCompleted(10L, 100L, JarAiStyle.CUTE_2D,
                shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus.FAILED,
                JarAiGenerationErrorCode.PROVIDER_TIMEOUT);
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("Cloudflare 429는 후보 저장 없이 PROVIDER_RATE_LIMITED로 종료한다")
    void generate_recordsProviderRateLimit() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenThrow(new CloudflareWorkersAiClient.CloudflareAiClientException(
                CloudflareWorkersAiClient.FailureType.RATE_LIMITED, "rate limited"));

        startAndProcess(service, JarAiStyle.CUTE_2D, null);

        verify(persistenceService).completeFailed(10L, 100L,
                JarAiGenerationErrorCode.PROVIDER_RATE_LIMITED, "AI 제공자 요청 또는 응답 검증에 실패했습니다.");
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("규격이 잘못된 AI 이미지는 후보 저장 없이 PROVIDER_INVALID_RESPONSE로 종료한다")
    void generate_recordsInvalidGeneratedImage() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenReturn("invalid".getBytes(StandardCharsets.UTF_8));
        when(generatedImageValidator.validateAndNormalize(any())).thenThrow(
                new GeneratedAiImageValidator.InvalidGeneratedAiImageException("invalid image"));

        startAndProcess(service, JarAiStyle.CUTE_2D, null);

        verify(persistenceService).completeFailed(10L, 100L,
                JarAiGenerationErrorCode.PROVIDER_INVALID_RESPONSE, "AI 결과 이미지가 후보 규격을 충족하지 않습니다.");
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    @DisplayName("후보 업로드 뒤 stale 처리된 Generation은 S3 객체를 즉시 보상 삭제한다")
    void generate_deletesCandidateWhenLateSuccessIsRejected() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeCandidateKey();
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenReturn("provider".getBytes(StandardCharsets.UTF_8));
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn("normalized".getBytes(StandardCharsets.UTF_8));
        when(persistenceService.completeSucceeded(eq(10L), eq(100L), anyString())).thenReturn(false);
        when(persistenceService.canCleanupFailedCandidate(10L, 100L, "candidate.png")).thenReturn(true);

        startAndProcess(service, JarAiStyle.CUTE_2D, null);

        ArgumentCaptor<PutObjectRequest> putRequest = ArgumentCaptor.forClass(PutObjectRequest.class);
        ArgumentCaptor<DeleteObjectRequest> deleteRequest = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).putObject(putRequest.capture(), any(RequestBody.class));
        verify(s3Client).deleteObject(deleteRequest.capture());
        assertThat(deleteRequest.getValue().key()).isEqualTo(putRequest.getValue().key());
    }

    @Test
    @DisplayName("원본 S3 읽기 실패는 SOURCE_IMAGE_LOAD_FAILED로 기록한다")
    void generate_recordsSourceImageLoadFailure() {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        when(s3Client.getObject(any(GetObjectRequest.class))).thenThrow(SdkClientException.create("offline"));

        startAndProcess(service, JarAiStyle.CUTE_2D, null);

        verify(persistenceService).completeFailed(10L, 100L,
                JarAiGenerationErrorCode.SOURCE_IMAGE_LOAD_FAILED, "Draft 원본 이미지를 읽을 수 없습니다.");
        verifyNoInteractions(cloudflareClient);
    }

    @Test
    @DisplayName("후보 S3 업로드 실패는 예약 키를 보존하고 즉시 삭제하지 않는다")
    void generate_recordsCandidateUploadFailure() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeCandidateKey();
        arrangeOriginalRead("original".getBytes(StandardCharsets.UTF_8));
        when(cloudflareClient.generateImage(any())).thenReturn("provider".getBytes(StandardCharsets.UTF_8));
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn("normalized".getBytes(StandardCharsets.UTF_8));
        doThrow(SdkClientException.create("S3 unavailable"))
                .when(s3Client).putObject(any(PutObjectRequest.class), any(RequestBody.class));

        startAndProcess(service, JarAiStyle.CUTE_2D, null);

        verify(persistenceService).completeFailed(10L, 100L,
                JarAiGenerationErrorCode.S3_UPLOAD_FAILED, "AI 후보 이미지를 저장하지 못했습니다.");
        verify(persistenceService, never()).completeSucceeded(anyLong(), anyLong(), anyString());
        // 응답이 유실된 PUT과 경합하지 않게 모호한 실패는 예약 기록을 남기고 유예 뒤 재시도한다.
        verify(persistenceService).reserveCandidateUpload(10L, 100L, "candidate.png");
        verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
    }

    // persistenceService.markFailedCandidateCleaned 호출 없이 처리가 끝나는지 확인한다.
    @Test
    void uploadReservationIsCommittedBeforePutAndFailedCompensationRemainsRetryable() throws Exception {
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeCandidateKey();
        arrangeOriginalRead(new byte[]{1});
        when(cloudflareClient.generateImage(any())).thenReturn(new byte[]{2});
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn(new byte[]{3});
        when(persistenceService.canCleanupFailedCandidate(10L, 100L, "candidate.png")).thenReturn(true);
        doThrow(SdkClientException.create("delete unavailable")).when(s3Client).deleteObject(any(DeleteObjectRequest.class));

        startAndProcess(service(), JarAiStyle.CUTE_2D, null);

        var order = inOrder(persistenceService, s3Client);
        order.verify(persistenceService).reserveCandidateUpload(10L, 100L, "candidate.png");
        order.verify(s3Client).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(persistenceService, never()).markFailedCandidateCleaned(anyLong(), anyLong(), anyString());
    }

    // s3Client.putObject 호출 없이 처리가 끝나는지 확인한다.
    @Test
    void staleReservationPreventsPut() throws Exception {
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeCandidateKey();
        arrangeOriginalRead(new byte[]{1});
        when(cloudflareClient.generateImage(any())).thenReturn(new byte[]{2});
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn(new byte[]{3});
        when(persistenceService.reserveCandidateUpload(10L, 100L, "candidate.png")).thenReturn(false);

        startAndProcess(service(), JarAiStyle.CUTE_2D, null);

        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
        verify(persistenceService, never()).completeSucceeded(anyLong(), anyLong(), anyString());
    }

    // s3Client.deleteObject 호출 없이 처리가 끝나는지 확인한다.
    @Test
    void lostSuccessResponseDoesNotDeleteCommittedSuccessfulCandidate() throws Exception {
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeCandidateKey();
        arrangeOriginalRead(new byte[]{1});
        when(cloudflareClient.generateImage(any())).thenReturn(new byte[]{2});
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn(new byte[]{3});
        // DB는 성공했으나 호출자가 완료 응답을 받지 못한 경우를 모의한다.
        when(persistenceService.completeSucceeded(10L, 100L, "candidate.png"))
                .thenThrow(new IllegalStateException("commit response lost"));

        startAndProcess(service(), JarAiStyle.CUTE_2D, null);

        verify(persistenceService).canCleanupFailedCandidate(10L, 100L, "candidate.png");
        verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
        verify(persistenceService, never()).markFailedCandidateCleaned(anyLong(), anyLong(), anyString());
    }


    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {0, 1, 2})
    void stoppedJobDoesNotStartNextExternalStage(int stopAfter) throws Exception {
        var service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        when(persistenceService.canContinue(10L, 100L)).thenReturn(stopAfter > 0, stopAfter > 1, false);
        if (stopAfter > 0) arrangeOriginalRead(new byte[]{1});
        if (stopAfter > 1) {
            when(cloudflareClient.generateImage(any())).thenReturn(new byte[]{2});
            when(generatedImageValidator.validateAndNormalize(any())).thenReturn(new byte[]{3});
        }
        startAndProcess(service, JarAiStyle.CUTE_2D, null);
        if (stopAfter == 0) verifyNoInteractions(s3Client, cloudflareClient, moderationService);
        else if (stopAfter == 1) verifyNoInteractions(cloudflareClient, moderationService);
        else verifyNoInteractions(moderationService);
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(persistenceService, never()).completeSucceeded(anyLong(), anyLong(), anyString());
    }


    private JarAiGenerationService service() {
        S3Properties s3Properties = new S3Properties();
        s3Properties.setBucket("test-bucket");
        AiDraftProperties draftProperties = new AiDraftProperties();
        draftProperties.setMaxOriginalImageSize(10 * 1024 * 1024L);
        return new JarAiGenerationService(persistenceService, promptCatalog, cloudflareClient,
                generatedImageValidator, pixelPostProcessor, moderationService, s3KeyFactory, s3Client, s3Properties,
                draftProperties, realtimeService);
    }

    // 외부 생성 오류가 분류된 실패 사유로 저장되는지 확인한다.
    @ParameterizedTest
    @CsvSource({
            "CONTENT_POLICY_REJECTED, PROVIDER_CONTENT_POLICY_REJECTED",
            "INPUT_INVALID, PROVIDER_INPUT_INVALID",
            "QUOTA_EXCEEDED, PROVIDER_QUOTA_EXCEEDED",
            "CAPACITY_EXCEEDED, PROVIDER_CAPACITY_EXCEEDED",
            "REQUEST_FAILED, PROVIDER_REQUEST_FAILED"
    })
    @DisplayName("분류된 제공자 오류는 해당 코드로 저장·알림하고 이미지 처리와 저장에 진입하지 않는다")
    void recordsClassifiedProviderFailure(CloudflareWorkersAiClient.FailureType type,
                                         JarAiGenerationErrorCode expected) throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.PIXEL);
        arrangeOriginalRead(new byte[]{1});
        when(cloudflareClient.generateImage(any())).thenThrow(
                new CloudflareWorkersAiClient.CloudflareAiClientException(type, "DO_NOT_STORE_TEST_DETAIL"));
        when(persistenceService.completeFailed(anyLong(), anyLong(), any(), anyString())).thenReturn(true);
        startAndProcess(service, JarAiStyle.PIXEL, null);
        verify(persistenceService).completeFailed(10L, 100L, expected, "AI 제공자 요청 또는 응답 검증에 실패했습니다.");
        verify(realtimeService).sendCompleted(10L, 100L, JarAiStyle.PIXEL,
                shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus.FAILED, expected);
        verifyNoInteractions(generatedImageValidator, pixelPostProcessor, moderationService);
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(persistenceService, never()).completeSucceeded(anyLong(), anyLong(), anyString());
    }

    // 심사에서 거절되면 이미지 후보를 저장하지 않고 실패 상태만 기록하는지 확인한다.
    @ParameterizedTest
    @CsvSource({
            "DRAFT_CONTENT_POLICY_REJECTED, CANDIDATE_CONTENT_POLICY_REJECTED",
            "DRAFT_MODERATION_UNAVAILABLE, CANDIDATE_MODERATION_UNAVAILABLE",
            "DRAFT_NOT_ACTIVE, INTERNAL_ERROR"
    })
    @DisplayName("후보 심사 거절·심사 장애를 구분하고 모르는 기능 오류는 내부 오류로 유지한다")
    void recordsModerationFailureWithoutSavingCandidate(AiDraftErrorCode reason,
                                                        JarAiGenerationErrorCode expected) throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeOriginalRead(new byte[]{1});
        when(cloudflareClient.generateImage(any())).thenReturn(new byte[]{2});
        when(generatedImageValidator.validateAndNormalize(any())).thenReturn(new byte[]{3});
        doThrow(new ApiException(reason)).when(moderationService).verifyAllowed(any());
        when(persistenceService.completeFailed(anyLong(), anyLong(), any(), anyString())).thenReturn(true);
        startAndProcess(service, JarAiStyle.CUTE_2D, null);
        verify(persistenceService).completeFailed(10L, 100L, expected, "AI 후보 생성 또는 콘텐츠 심사를 완료하지 못했습니다.");
        verify(realtimeService).sendCompleted(10L, 100L, JarAiStyle.CUTE_2D,
                shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus.FAILED, expected);
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
        verify(persistenceService, never()).completeSucceeded(anyLong(), anyLong(), anyString());
    }

    // AI_PROVIDER_CONFIGURATION_UNAVAILABLE·PROVIDER_CONFIGURATION_UNAVAILABLE 상태를 다루는 경로를 확인한다.
    @Test
    void recordsMissingProviderConfigurationWithoutCallingLaterStages() throws Exception {
        JarAiGenerationService service = service();
        arrangeStart(JarAiStyle.CUTE_2D);
        arrangeOriginalRead(new byte[]{1});
        when(cloudflareClient.generateImage(any())).thenThrow(new ApiException(AiDraftErrorCode.AI_PROVIDER_CONFIGURATION_UNAVAILABLE));
        startAndProcess(service, JarAiStyle.CUTE_2D, null);
        verify(persistenceService).completeFailed(10L, 100L,
                JarAiGenerationErrorCode.PROVIDER_CONFIGURATION_UNAVAILABLE, "AI 후보 생성 또는 콘텐츠 심사를 완료하지 못했습니다.");
        verifyNoInteractions(generatedImageValidator, moderationService, pixelPostProcessor);
    }

    /** HTTP 접수 단계와 백그라운드 생성 단계를 같은 테스트 스레드에서 순서대로 실행한다. */
    private JarAiGenerationService.GenerationTask startAndProcess(
            JarAiGenerationService service, JarAiStyle style, Long seed) {
        JarAiGenerationService.GenerationTask task = service.start(1L, 10L, style, seed);
        service.process(task);
        return task;
    }

    private void arrangeStart(JarAiStyle style) {
        AiPromptCatalog.AiPromptDefinition definition = new AiPromptCatalog().resolve(style);
        when(promptCatalog.resolve(style)).thenReturn(definition);
        when(persistenceService.start(eq(1L), eq(10L), eq(style), eq(definition), any()))
                .thenReturn(new JarAiGenerationPersistenceService.GenerationStartTarget(100L, 10L, 1L, "original.png"));
    }

    private void arrangeCandidateKey() {
        when(s3KeyFactory.candidateKey(1L, 10L, 100L)).thenReturn("candidate.png");
        org.mockito.Mockito.lenient().when(persistenceService.reserveCandidateUpload(10L, 100L, "candidate.png"))
                .thenReturn(true);
    }

    private void arrangeOriginalRead(byte[] bytes) throws Exception {
        when(s3Client.getObject(any(GetObjectRequest.class))).thenReturn(originalInput);
        when(originalInput.readNBytes(anyInt())).thenReturn(bytes);
    }
}
