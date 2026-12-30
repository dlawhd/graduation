// JarAiGenerationPreviewService의 동작을 확인한다.
package shop.esjh.memoryjar.service.ai;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.config.properties.S3Properties;
import shop.esjh.memoryjar.entity.ai.JarAiGeneration;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;
import shop.esjh.memoryjar.repository.ai.JarAiGenerationRepository;
import shop.esjh.memoryjar.repository.ai.JarDesignDraftRepository;
import software.amazon.awssdk.core.ResponseInputStream;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;

import java.io.ByteArrayInputStream;
import java.net.URL;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/** 후보 보관함용 읽기 URL이 OWNER·같은 Draft·성공 후보 조건에서만 발급되는지 검증한다. */
@ExtendWith(MockitoExtension.class)
class JarAiGenerationPreviewServiceTest {

    @Mock private JarDesignDraftRepository draftRepository;
    @Mock private JarAiGenerationRepository generationRepository;
    @Mock private S3Presigner s3Presigner;
    @Mock private S3Properties s3Properties;
    @Mock private S3Client s3Client;

    // 본인 초안에서 생성에 성공한 후보만 열람할 수 있는지 확인한다.
    @Test
    void readsOnlySuccessfulCandidateFromOwnedDraft() {
        var draft = mock(JarDesignDraft.class);
        var generation = mock(JarAiGeneration.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(2L)).thenReturn(false);
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(generationRepository.findByGenerationIdAndDraft_DraftId(100L, 10L)).thenReturn(Optional.of(generation));
        when(generation.isSelectableSucceededCandidate()).thenReturn(false, true);
        assertThatThrownBy(() -> service().readGenerationImage(2L, 10L, 100L)).isInstanceOf(ApiException.class);
        verifyNoInteractions(generationRepository);
        assertThatThrownBy(() -> service().readGenerationImage(1L, 10L, 100L)).isInstanceOf(ApiException.class);
        verifyNoInteractions(s3Client);

        when(generation.getGeneratedS3Key()).thenReturn("candidate.png");
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        byte[] png = {(byte) 137, 80, 78, 71, 13, 10, 26, 10};
        when(s3Client.getObject(any(GetObjectRequest.class))).thenReturn(new ResponseInputStream<>(
                GetObjectResponse.builder().contentLength((long) png.length).build(), new ByteArrayInputStream(png)));
        assertThat(service().readGenerationImage(1L, 10L, 100L)).isEqualTo(png);
        verify(s3Client).getObject(argThat((GetObjectRequest request) -> "candidate.png".equals(request.key())));
    }

    // response.previewUrl() 결과가 기대값과 일치하는지 확인한다.
    @Test void ownerGetsOriginalAndBorderReadUrlsWithSameExpiryWithoutAdditionalDraftQuery() throws Exception {
        var draft=mock(JarDesignDraft.class);var signed=mock(PresignedGetObjectRequest.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);when(draft.getOriginalS3Key()).thenReturn("original.png");
        when(draft.getBodyArtworkS3Key()).thenReturn("original.png.body.png");
        when(s3Properties.getBucket()).thenReturn("private-bucket");when(s3Properties.getPresignExpSeconds()).thenReturn(300);
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(signed);
        when(signed.url()).thenReturn(new URL("https://signed.example.test/photo"),new URL("https://signed.example.test/border"));
        var response=service().createOriginalPreviewUrl(1L,10L);
        assertThat(response.previewUrl()).isEqualTo("https://signed.example.test/photo");
        assertThat(response.bodyArtworkUrl()).isEqualTo("https://signed.example.test/border");
        verify(draftRepository).findById(10L);
        var requests=ArgumentCaptor.forClass(GetObjectPresignRequest.class);verify(s3Presigner,times(2)).presignGetObject(requests.capture());
        assertThat(requests.getAllValues()).allSatisfy(r->assertThat(r.signatureDuration().getSeconds()).isEqualTo(300));
    }

    // 저장소 키를 응답 필드로 노출하지 않고 짧게 유효한 조회 주소를 발급하는지 검사한다.
    @Test
    void createPreviewUrl_issuesShortLivedGetUrlWithoutExposingKeyInDto() throws Exception {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        JarAiGeneration generation = mock(JarAiGeneration.class);
        PresignedGetObjectRequest presignedRequest = mock(PresignedGetObjectRequest.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(generationRepository.findByGenerationIdAndDraft_DraftId(100L, 10L)).thenReturn(Optional.of(generation));
        when(generation.isSelectableSucceededCandidate()).thenReturn(true);
        when(generation.getGeneratedS3Key()).thenReturn("jar-design-drafts/generations/1/10/100.png");
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(s3Properties.getPresignExpSeconds()).thenReturn(300);
        when(presignedRequest.url()).thenReturn(new URL("https://signed.example.test/candidate"));
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presignedRequest);

        var response = service().createPreviewUrl(1L, 10L, 100L);

        assertThat(response.previewUrl()).isEqualTo("https://signed.example.test/candidate");
        assertThat(response.expiresAt()).isNotNull();
        ArgumentCaptor<GetObjectPresignRequest> requestCaptor = ArgumentCaptor.forClass(GetObjectPresignRequest.class);
        verify(s3Presigner).presignGetObject(requestCaptor.capture());
        assertThat(requestCaptor.getValue().getObjectRequest().bucket()).isEqualTo("private-bucket");
        assertThat(requestCaptor.getValue().getObjectRequest().key()).isEqualTo("jar-design-drafts/generations/1/10/100.png");
        assertThat(requestCaptor.getValue().signatureDuration().getSeconds()).isEqualTo(300);
    }

    // DRAFT_NOT_OWNER 상태를 다루는 경로를 확인한다.
    @Test
    void createPreviewUrl_rejectsNonOwnerBeforeGenerationAndS3Lookup() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(2L)).thenReturn(false);

        assertThatThrownBy(() -> service().createPreviewUrl(2L, 10L, 100L))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_NOT_OWNER);

        verifyNoInteractions(generationRepository, s3Presigner);
    }

    // 초안 소유자에게만 변환한 원본의 미리보기 주소를 발급하는지 확인한다.
    @Test
    void createOriginalPreviewUrl_issuesOwnerOnlyUrlForNormalizedOriginal() throws Exception {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        PresignedGetObjectRequest presignedRequest = mock(PresignedGetObjectRequest.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getOriginalS3Key()).thenReturn("jar-design-drafts/1/10/original.png");
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        when(s3Properties.getPresignExpSeconds()).thenReturn(300);
        when(presignedRequest.url()).thenReturn(new URL("https://signed.example.test/original"));
        when(s3Presigner.presignGetObject(any(GetObjectPresignRequest.class))).thenReturn(presignedRequest);

        var response = service().createOriginalPreviewUrl(1L, 10L);

        assertThat(response.previewUrl()).isEqualTo("https://signed.example.test/original");
        ArgumentCaptor<GetObjectPresignRequest> requestCaptor = ArgumentCaptor.forClass(GetObjectPresignRequest.class);
        verify(s3Presigner).presignGetObject(requestCaptor.capture());
        assertThat(requestCaptor.getValue().getObjectRequest().key())
                .isEqualTo("jar-design-drafts/1/10/original.png");
        verifyNoInteractions(generationRepository);
    }

    // s3Presigner, generationRepository 호출 없이 처리가 끝나는지 확인한다.
    @Test
    void readEditableImageUsesOriginalEvenWhenAiWasSelected() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));
        when(draft.isOwner(1L)).thenReturn(true);
        when(draft.isActiveAndNotExpired(any())).thenReturn(true);
        when(draft.getOriginalS3Key()).thenReturn("original.png");
        when(s3Properties.getBucket()).thenReturn("private-bucket");
        byte[] png = {(byte) 0x89, 80, 78, 71, 13, 10, 26, 10};
        when(s3Client.getObject(any(GetObjectRequest.class))).thenReturn(new ResponseInputStream<>(
                GetObjectResponse.builder().contentLength((long) png.length).build(), new ByteArrayInputStream(png)));

        assertThat(service().readEditableImage(1L, 10L, JarAiGenerationPreviewService.EditablePart.ORIGINAL)).isEqualTo(png);
        verify(s3Client).getObject(GetObjectRequest.builder().bucket("private-bucket").key("original.png").build());
        verifyNoInteractions(s3Presigner, generationRepository);
    }

    // DRAFT_NOT_OWNER 상태를 다루는 경로를 확인한다.
    @Test
    void readEditableImageDoesNotReadStorageForNonOwner() {
        JarDesignDraft draft = mock(JarDesignDraft.class);
        when(draftRepository.findById(10L)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> service().readEditableImage(2L, 10L, JarAiGenerationPreviewService.EditablePart.BODY))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.DRAFT_NOT_OWNER);
        verifyNoInteractions(s3Client);
    }

    private JarAiGenerationPreviewService service() {
        return new JarAiGenerationPreviewService(draftRepository, generationRepository, s3Presigner, s3Properties, s3Client);
    }
}
