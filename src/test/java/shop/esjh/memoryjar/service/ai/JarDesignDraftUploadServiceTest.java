// JarDesignDraftUploadService의 동작을 확인한다.
package shop.esjh.memoryjar.service.ai;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.enums.ai.JarBodyStyle;
import shop.esjh.memoryjar.config.properties.S3Properties;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.repository.UserRepository;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * S3 저장 성공 뒤 DB Draft 생성 실패 시 같은 요청의 원본 객체를 보상 삭제하는지 검증한다.
 */
@ExtendWith(MockitoExtension.class)
class JarDesignDraftUploadServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private DraftOriginalImageValidator imageValidator;
    @Mock private DraftOriginalImageModerationService moderationService;
    @Mock private S3Client s3Client;
    @Mock private JarDesignDraftPersistenceService persistenceService;
    @Mock private S3Properties s3Properties;
    @InjectMocks private JarDesignDraftUploadService uploadService;

    // 테두리 그림을 별도로 심사하고 DB 저장 실패 시 두 파일 모두 정리하는지 확인한다.
    @Test void borderIsModeratedAndStoredSeparatelyAndBothObjectsAreCompensatedOnDbFailure() throws Exception {
        byte[] border=JarBodyArtworkImageValidatorTest.png(480,true);
        var original=new MockMultipartFile("image","photo.jpg","image/jpeg",new byte[]{1,2,3});
        when(userRepository.existsById(1L)).thenReturn(true);when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(imageValidator.normalizeWithContentFrame(new byte[]{1,2,3}, true))
            .thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7}, null, new byte[]{9}));
        when(imageValidator.normalizeWithContentFrame(any(byte[].class)))
            .thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{8}, null));
        when(persistenceService.createDraft(eq(1L),anyString(),eq(JarBodyStyle.CUSTOM),isNull(),eq(CustomJarBodyTest.outline()),anyString()))
            .thenThrow(new IllegalStateException("DB failed"));
        when(persistenceService.mayDeleteOriginal(eq(1L), anyString())).thenReturn(true);
        assertThatThrownBy(()->uploadService.uploadOriginalAndCreateDraft(1L,original,JarBodyStyle.CUSTOM,CustomJarBodyTest.outline(),JarBodyArtworkImageValidatorTest.file(border)))
            .isInstanceOf(IllegalStateException.class);
        verify(moderationService).verifyAllowed(new byte[]{9});verify(moderationService).verifyAllowed(new byte[]{8});
        var puts=ArgumentCaptor.forClass(PutObjectRequest.class);
        var payloads=ArgumentCaptor.forClass(RequestBody.class);
        verify(s3Client,times(2)).putObject(puts.capture(),payloads.capture());
        try (var savedOriginal = payloads.getAllValues().get(0).contentStreamProvider().newStream()) {
            assertThat(savedOriginal.readAllBytes()).containsExactly((byte) 7);
        }
        var keys=puts.getAllValues();assertThat(keys.get(1).key()).isEqualTo(keys.get(0).key()+".body.png");
        var deletes=ArgumentCaptor.forClass(DeleteObjectRequest.class);verify(s3Client,times(2)).deleteObject(deletes.capture());
        assertThat(deletes.getAllValues().stream().map(DeleteObjectRequest::key)).containsExactlyInAnyOrder(keys.get(0).key(),keys.get(1).key());
    }

    // 테두리가 잘못되면 콘텐츠 검사와 파일 저장, DB 쓰기를 진행하지 않는다.
    @Test void invalidBorderStopsBeforeModerationStorageOrDbWrite() {
        when(userRepository.existsById(1L)).thenReturn(true);
        assertThatThrownBy(()->uploadService.uploadOriginalAndCreateDraft(1L,null,JarBodyStyle.CUSTOM,CustomJarBodyTest.outline(),
            JarBodyArtworkImageValidatorTest.file(new byte[]{1}))).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        verifyNoInteractions(imageValidator,moderationService,s3Client,persistenceService);
    }

    @Test
    void wholeDrawingPreservesAlphaAndModeratesBeforeSavingWithoutOldBody() {
        var image = new MockMultipartFile("image", "test.png", "image/png", new byte[]{1});
        var draft = mock(JarDesignDraft.class);
        when(userRepository.existsById(1L)).thenReturn(true);
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(imageValidator.normalizeWithContentFrame(new byte[]{1}, true))
                .thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7}, null));
        when(persistenceService.createDraft(eq(1L), anyString(), isNull(), isNull())).thenReturn(draft);
        when(draft.getDraftId()).thenReturn(100L);
        when(draft.getExpiresAt()).thenReturn(LocalDateTime.of(2026, 9, 25, 12, 0));

        uploadService.uploadWholeDrawing(1L, image);

        var request = ArgumentCaptor.forClass(PutObjectRequest.class);
        var order = org.mockito.Mockito.inOrder(moderationService, s3Client, persistenceService);
        order.verify(moderationService).verifyAllowed(new byte[]{7});
        order.verify(s3Client).putObject(request.capture(), any(RequestBody.class));
        String key = request.getValue().key();
        assertThat(key).endsWith(WholeDrawing.SUFFIX);
        order.verify(persistenceService).createDraft(eq(1L), eq(key), isNull(), isNull());
    }

    // 원본의 형식과 내용 검사를 모두 통과한 뒤에만 저장하는지 확인한다.
    @Test
    void uploadOriginalAndCreateDraft_savesOnlyAfterValidationAndModeration() {
        MockMultipartFile image = new MockMultipartFile("image", "ignored.jpg", "image/jpeg", new byte[]{1, 2, 3});
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(userRepository.existsById(1L)).thenReturn(true);
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(imageValidator.normalizeWithContentFrame(new byte[]{1, 2, 3})).thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7, 8, 9}, null));
        when(persistenceService.createDraft(eq(1L), anyString(), eq(JarBodyStyle.CAT), isNull())).thenReturn(draft);
        when(draft.getDraftId()).thenReturn(100L);
        when(draft.getExpiresAt()).thenReturn(LocalDateTime.of(2026, 9, 25, 12, 0));

        var response = uploadService.uploadOriginalAndCreateDraft(1L, image, JarBodyStyle.CAT);

        ArgumentCaptor<PutObjectRequest> requestCaptor = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3Client).putObject(requestCaptor.capture(), any(RequestBody.class));
        assertThat(requestCaptor.getValue().key()).startsWith("jar-design-drafts/originals/").endsWith(".png");
        assertThat(requestCaptor.getValue().ifNoneMatch()).isEqualTo("*");
        verify(imageValidator).normalizeWithContentFrame(new byte[]{1, 2, 3});
        verify(moderationService).verifyAllowed(new byte[]{7, 8, 9});
        verify(persistenceService).createDraft(eq(1L), anyString(), eq(JarBodyStyle.CAT), isNull());
        assertThat(response.draftId()).isEqualTo(100L);
    }

    // DRAFT_NOT_ACTIVE 상태를 다루는 경로를 확인한다.
    @Test
    void uploadOriginalAndCreateDraft_deletesS3ObjectWhenDraftPersistenceFails() {
        MockMultipartFile image = new MockMultipartFile("image", "canvas.png", "image/png", new byte[]{1, 2, 3});
        when(userRepository.existsById(1L)).thenReturn(true);
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(imageValidator.normalizeWithContentFrame(new byte[]{1, 2, 3})).thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7, 8, 9}, null));
        when(persistenceService.createDraft(eq(1L), anyString(), isNull(), isNull())).thenThrow(new ApiException(AiDraftErrorCode.DRAFT_NOT_ACTIVE));
        when(persistenceService.mayDeleteOriginal(eq(1L), anyString())).thenReturn(true);

        assertThatThrownBy(() -> uploadService.uploadOriginalAndCreateDraft(1L, image))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_NOT_ACTIVE);

        ArgumentCaptor<DeleteObjectRequest> deleteCaptor = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3Client).deleteObject(deleteCaptor.capture());
        assertThat(deleteCaptor.getValue().key()).startsWith("jar-design-drafts/originals/");
    }

    // DRAFT_SOURCE_UPLOAD_FAILED 상태를 다루는 경로를 확인한다.
    @Test
    void uploadOriginalAndCreateDraft_returnsFeatureCodeWhenOriginalUploadFails() {
        MockMultipartFile image = new MockMultipartFile("image", "canvas.png", "image/png", new byte[]{1, 2, 3});
        when(userRepository.existsById(1L)).thenReturn(true);
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(imageValidator.normalizeWithContentFrame(new byte[]{1, 2, 3})).thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7, 8, 9}, null));
        doThrow(SdkClientException.create("S3 unavailable"))
                .when(s3Client).putObject(any(PutObjectRequest.class), any(RequestBody.class));

        assertThatThrownBy(() -> uploadService.uploadOriginalAndCreateDraft(1L, image))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_SOURCE_UPLOAD_FAILED);

        verify(persistenceService, never()).createDraft(anyLong(), anyString(), any(), any());
    }

    /** 커밋 결과를 확인할 수 없거나 참조가 남으면 원본과 테두리 모두 삭제하지 않는다. */
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {false, true})
    void ambiguousCommitProtectsBothUploadedObjects(boolean verificationFails) throws Exception {
        byte[] border = JarBodyArtworkImageValidatorTest.png(480, true);
        when(userRepository.existsById(1L)).thenReturn(true);
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(imageValidator.normalizeWithContentFrame(any(byte[].class)))
                .thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7}, null));
        when(imageValidator.normalizeWithContentFrame(new byte[]{1}, true))
                .thenReturn(new DraftOriginalImageValidator.NormalizedOriginal(new byte[]{7}, null, new byte[]{8}));
        var originalFailure = new IllegalStateException("commit outcome unknown");
        when(persistenceService.createDraft(eq(1L), anyString(), eq(JarBodyStyle.CUSTOM), isNull(),
                eq(CustomJarBodyTest.outline()), anyString())).thenThrow(originalFailure);
        if (verificationFails) when(persistenceService.mayDeleteOriginal(eq(1L), anyString()))
                .thenThrow(new IllegalStateException("database unavailable"));
        else when(persistenceService.mayDeleteOriginal(eq(1L), anyString())).thenReturn(false);
        assertThatThrownBy(() -> uploadService.uploadOriginalAndCreateDraft(1L,
                new MockMultipartFile("image", "photo.png", "image/png", new byte[]{1}),
                JarBodyStyle.CUSTOM, CustomJarBodyTest.outline(), JarBodyArtworkImageValidatorTest.file(border)))
                .isSameAs(originalFailure);
        verify(moderationService).verifyAllowed(new byte[]{8});
        verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
    }
    // 세 번째 원본 요청은 이미지를 읽기 전에 막고 실패한 작업의 자리는 다시 사용할 수 있다.
    @Test void thirdConcurrentOriginalIsRejectedBeforeReadingImageAndSlotsReturnAfterFailure() throws Exception {
        var entered=new java.util.concurrent.CountDownLatch(2);var release=new java.util.concurrent.CountDownLatch(1);
        when(userRepository.existsById(1L)).thenAnswer(call->{entered.countDown();if(!release.await(10,java.util.concurrent.TimeUnit.SECONDS))throw new AssertionError("timeout");return false;});
        var pool=java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            var a=pool.submit(()->assertThatThrownBy(()->uploadService.uploadOriginalAndCreateDraft(1L,null,JarBodyStyle.CAT)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class));
            var b=pool.submit(()->assertThatThrownBy(()->uploadService.uploadOriginalAndCreateDraft(1L,null,JarBodyStyle.CAT)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class));
            assertThat(entered.await(10,java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(()->uploadService.uploadOriginalAndCreateDraft(1L,null,JarBodyStyle.CAT))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,e->assertThat(e.getStatusCode().value()).isEqualTo(429));
            verifyNoInteractions(imageValidator,moderationService,s3Client,persistenceService);
            release.countDown();a.get(10,java.util.concurrent.TimeUnit.SECONDS);b.get(10,java.util.concurrent.TimeUnit.SECONDS);
            assertThatThrownBy(()->uploadService.uploadOriginalAndCreateDraft(1L,null,JarBodyStyle.CAT))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,e->assertThat(e.getStatusCode().value()).isEqualTo(404));
        } finally {release.countDown();pool.shutdownNow();}
    }
}
