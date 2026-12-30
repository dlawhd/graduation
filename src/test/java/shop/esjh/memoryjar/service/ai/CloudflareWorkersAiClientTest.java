// CloudflareWorkersAiClient의 동작을 확인한다.
package shop.esjh.memoryjar.service.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.ArgumentMatchers;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.slf4j.LoggerFactory;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import shop.esjh.memoryjar.config.exception.ApiException;
import shop.esjh.memoryjar.config.properties.AiGenerationImageProperties;
import shop.esjh.memoryjar.config.properties.CloudflareAiProperties;
import shop.esjh.memoryjar.enums.ai.AiDraftErrorCode;

import java.io.ByteArrayOutputStream;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Cloudflare REST Client가 1024×1024 요청 계약과 외부 오류 분류를 지키는지 검증한다.
 */
@ExtendWith(MockitoExtension.class)
class CloudflareWorkersAiClientTest {

    @Mock private HttpClient httpClient;
    @Mock private HttpResponse<InputStream> response;

    private CloudflareWorkersAiClient client;
    private AiGenerationImageProperties generationImageProperties;

    // 각 시험을 독립적으로 실행하도록 공통 준비 상태를 만든다.
    @BeforeEach
    void setUp() {
        CloudflareAiProperties cloudflareProperties = new CloudflareAiProperties();
        cloudflareProperties.setAccountId("account_123");
        cloudflareProperties.setApiToken("test-token");
        cloudflareProperties.setModel("@cf/black-forest-labs/flux-2-klein-4b");
        cloudflareProperties.setTimeoutSeconds(60);

        generationImageProperties = new AiGenerationImageProperties();
        generationImageProperties.setMaxGeneratedImageSize(10L * 1024 * 1024);
        generationImageProperties.setRequiredGeneratedImageWidth(1024);
        generationImageProperties.setRequiredGeneratedImageHeight(1024);

        client = new CloudflareWorkersAiClient(httpClient, new ObjectMapper(), cloudflareProperties, generationImageProperties);
    }

    // 서버가 지정한 1024픽셀 정사각형 요청을 보내고 결과를 이미지로 읽는지 검사한다.
    @Test
    void generateImage_sendsServerControlled1024SquareRequestAndDecodesImage() throws Exception {
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream("""
                {"success":true,"result":{"image":"data:image/png;base64,AQID"}}
                """.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);

        byte[] image = client.generateImage(request(123L));

        ArgumentCaptor<HttpRequest> requestCaptor = ArgumentCaptor.forClass(HttpRequest.class);
        verify(httpClient).send(requestCaptor.capture(), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any());
        HttpRequest httpRequest = requestCaptor.getValue();
        String body = readBody(httpRequest);

        assertThat(image).containsExactly(1, 2, 3);
        assertThat(httpRequest.uri().toString()).isEqualTo(
                "https://api.cloudflare.com/client/v4/accounts/account_123/ai/run/@cf/black-forest-labs/flux-2-klein-4b");
        assertThat(httpRequest.headers().firstValue("Authorization")).contains("Bearer test-token");
        assertThat(body).contains("name=\"prompt\"", "draw a cat");
        assertThat(body).contains("name=\"width\"", "1024", "name=\"height\"");
        assertThat(body).contains("name=\"seed\"", "123", "name=\"input_image_0\"");
        assertThat(body).contains("filename=\"original.png\"");
        assertThat(body).doesNotContain("filename*=");
    }

    // 외부 서비스의 호출 한도 초과를 별도 오류로 구분한다.
    @Test
    void generateImage_mapsRateLimitToDedicatedFailureType() throws Exception {
        when(response.statusCode()).thenReturn(429);
        when(response.body()).thenReturn(new ByteArrayInputStream(new byte[0]));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);

        assertThatThrownBy(() -> client.generateImage(request(null)))
                .isInstanceOf(CloudflareWorkersAiClient.CloudflareAiClientException.class)
                .extracting(error -> ((CloudflareWorkersAiClient.CloudflareAiClientException) error).getFailureType())
                .isEqualTo(CloudflareWorkersAiClient.FailureType.RATE_LIMITED);
    }

    // 거절된 요청의 진단 기록에 HTTP 상태와 허용된 오류 코드만 남는지 확인한다.
    @Test
    void generateImage_retainsOnlySafeHttpStatusAndCloudflareErrorCodesForRejectedRequest() throws Exception {
        when(response.statusCode()).thenReturn(403);
        when(response.headers()).thenReturn(HttpHeaders.of(Map.of("cf-ray", List.of("9f13c10a0b0c1234-ICN")),
                (name, value) -> true));
        when(response.body()).thenReturn(new ByteArrayInputStream("""
                {"success":false,"errors":[{"code":10000,"message":"sensitive provider detail"}]}
                """.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);

        assertThatThrownBy(() -> client.generateImage(request(null)))
                .isInstanceOf(CloudflareWorkersAiClient.CloudflareAiClientException.class)
                .satisfies(error -> {
                    var cloudflareError = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
                    assertThat(cloudflareError.getFailureType())
                            .isEqualTo(CloudflareWorkersAiClient.FailureType.REQUEST_FAILED);
                    assertThat(cloudflareError.getHttpStatus()).isEqualTo(403);
                    assertThat(cloudflareError.getCfRay()).isEqualTo("9f13c10a0b0c1234-ICN");
                    assertThat(cloudflareError.getCloudflareErrorCodes()).containsExactly("10000");
                });
    }

    // Cloudflare가 HTTP 200을 반환해도 실패로 표시한 응답의 오류 코드는 유지한다.
    @Test
    void generateImage_retainsErrorCodesWhenCloudflareReturnsSuccessFalseWithHttp200() throws Exception {
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream("""
                {"success":false,"errors":[{"code":3041,"message":"sensitive provider detail"}]}
                """.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);

        assertThatThrownBy(() -> client.generateImage(request(null)))
                .isInstanceOf(CloudflareWorkersAiClient.CloudflareAiClientException.class)
                .satisfies(error -> {
                    var cloudflareError = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
                    assertThat(cloudflareError.getHttpStatus()).isEqualTo(200);
                    assertThat(cloudflareError.getCloudflareErrorCodes()).containsExactly("3041");
                });
    }

    // 응답 시간 초과를 별도 실패 사유로 구분한다.
    @Test
    void generateImage_mapsTimeoutToDedicatedFailureType() throws Exception {
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenThrow(new HttpTimeoutException("timeout"));

        assertThatThrownBy(() -> client.generateImage(request(null)))
                .isInstanceOf(CloudflareWorkersAiClient.CloudflareAiClientException.class)
                .extracting(error -> ((CloudflareWorkersAiClient.CloudflareAiClientException) error).getFailureType())
                .isEqualTo(CloudflareWorkersAiClient.FailureType.TIMEOUT);
    }

    // 잘못된 Base64 문자열을 유효하지 않은 응답으로 처리한다.
    @Test
    void generateImage_mapsMalformedBase64ToInvalidResponse() throws Exception {
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream(
                "{\"success\":true,\"result\":{\"image\":\"not-base64\"}}".getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);

        assertThatThrownBy(() -> client.generateImage(request(null)))
                .isInstanceOf(CloudflareWorkersAiClient.CloudflareAiClientException.class)
                .extracting(error -> ((CloudflareWorkersAiClient.CloudflareAiClientException) error).getFailureType())
                .isEqualTo(CloudflareWorkersAiClient.FailureType.INVALID_RESPONSE);
    }

    // 허용 크기를 넘는 응답은 Base64 해독 전에 차단한다.
    @Test
    void generateImage_rejectsOversizedResponseBodyBeforeBase64Decoding() throws Exception {
        generationImageProperties.setMaxGeneratedImageSize(3);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream(new byte[70 * 1024]));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);

        assertThatThrownBy(() -> client.generateImage(request(null)))
                .isInstanceOf(CloudflareWorkersAiClient.CloudflareAiClientException.class)
                .extracting(error -> ((CloudflareWorkersAiClient.CloudflareAiClientException) error).getFailureType())
                .isEqualTo(CloudflareWorkersAiClient.FailureType.INVALID_RESPONSE);
    }

    // AI_PROVIDER_CONFIGURATION_UNAVAILABLE 상태를 다루는 경로를 확인한다.
    @Test
    void generateImage_rejectsMissingProviderConfigurationWithFeatureCode() {
        CloudflareAiProperties invalidProperties = new CloudflareAiProperties();
        invalidProperties.setAccountId("account_123");
        invalidProperties.setModel("@cf/black-forest-labs/flux-2-klein-4b");
        invalidProperties.setTimeoutSeconds(60);
        CloudflareWorkersAiClient invalidClient = new CloudflareWorkersAiClient(
                httpClient, new ObjectMapper(), invalidProperties, generationImageProperties);

        assertThatThrownBy(() -> invalidClient.generateImage(request(null)))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AiDraftErrorCode.AI_PROVIDER_CONFIGURATION_UNAVAILABLE);
    }

    private CloudflareWorkersAiClient.CloudflareImageGenerationRequest request(Long seed) {
        return new CloudflareWorkersAiClient.CloudflareImageGenerationRequest(
                "draw a cat",
                List.of(new CloudflareWorkersAiClient.CloudflareImageInput("original.png", new byte[]{1, 2, 3})),
                seed
        );
    }

    // 외부 응답 원문을 로그나 저장소에 남기지 않고 정책 거부 사유를 구분하는지 확인한다.
    @ParameterizedTest
    @ValueSource(ints = {400, 200})
    void policyReasonIsClassifiedWithoutKeepingOrLoggingProviderText(int httpStatus) throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger(CloudflareWorkersAiClient.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            when(response.statusCode()).thenReturn(httpStatus);
            when(response.body()).thenReturn(new ByteArrayInputStream("""
                    {"success":false,"errors":[{"code":3030,
                      "message":"AiError: Input prompt contains NSFW content. DO_NOT_LOG_TEST_DETAIL"}]}
                    """.getBytes(StandardCharsets.UTF_8)));
            when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                    .thenReturn(response);

            assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
                var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
                assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.CONTENT_POLICY_REJECTED);
                assertThat(failure.getHttpStatus()).isEqualTo(httpStatus);
                assertThat(failure.getCloudflareErrorCodes()).containsExactly("3030");
                assertThat(failure.getMessage()).doesNotContain("DO_NOT_LOG_TEST_DETAIL", "NSFW");
                assertThat(failure.getCause()).isNull();
            });
            assertThat(appender.list).hasSize(1);
            assertThat(appender.list.get(0).getFormattedMessage()).contains("reason=CONTENT_POLICY_REJECTED", "3030")
                    .doesNotContain("DO_NOT_LOG_TEST_DETAIL", "Input prompt", "draw a cat", "test-token");
            assertThat(appender.list.get(0).getThrowableProxy()).isNull();
            verify(httpClient).send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any());
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }

    // failure.getFailureType() 결과가 기대값과 일치하는지 확인한다.
    @ParameterizedTest
    @ValueSource(strings = {"<html>DO_NOT_LOG_TEST_DETAIL</html>", "{broken DO_NOT_LOG_TEST_DETAIL", ""})
    void malformedErrorBodyUsesSafeGenericFailure(String body) throws Exception {
        when(response.statusCode()).thenReturn(400);
        when(response.body()).thenReturn(new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);
        assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
            var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
            assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.REQUEST_FAILED);
            assertThat(failure.getCloudflareErrorCodes()).isEmpty();
            assertThat(failure.getMessage()).doesNotContain("DO_NOT_LOG_TEST_DETAIL");
            assertThat(failure.getCause()).isNull();
        });
    }

    // failure.getFailureType() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void oversizedErrorBodyIsDiscardedRatherThanClassifiedFromPartialText() throws Exception {
        when(response.statusCode()).thenReturn(400);
        when(response.body()).thenReturn(new ByteArrayInputStream(new byte[64 * 1024 + 1]));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);
        assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
            var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
            assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.REQUEST_FAILED);
            assertThat(failure.getCloudflareErrorCodes()).isEmpty();
            assertThat(failure.getSafeDiagnostics()).contains("body=TOO_LARGE");
        });
    }

    // failure.getFailureType() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void arbitraryErrorCodesAndUnsafeRequestIdentifiersAreNotRetained() throws Exception {
        when(response.statusCode()).thenReturn(400);
        when(response.headers()).thenReturn(HttpHeaders.of(Map.of("cf-ray", List.of("unsafe identifier")), (name, value) -> true));
        when(response.body()).thenReturn(new ByteArrayInputStream("""
                {"errors":[{"code":"DO_NOT_LOG_TEST_DETAIL"},{"code":3030}]}
                """.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);
        assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
            var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
            assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.REQUEST_FAILED);
            assertThat(failure.getCfRay()).isNull();
            assertThat(failure.getCloudflareErrorCodes()).containsExactly("3030");
        });
    }

    // 정책에 걸린 결과는 재시도 없이 원문과 식별자를 뺀 안내만 반환하는지 확인한다.
    @ParameterizedTest
    @ValueSource(ints = {400, 200})
    void outputFlaggedReturnsPolicyGuidanceWithoutRawTextUuidOrRetries(int status) throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger(CloudflareWorkersAiClient.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            when(response.statusCode()).thenReturn(status);
            when(response.body()).thenReturn(new ByteArrayInputStream("""
                    {"success":false,"errors":[{"code":3030,
                      "message":"AiError: AiError: Your output has been flagged. Please choose another prompt / input image combination (00000000-0000-4000-8000-000000000001)",
                      "detail":"PRIVATE_DETAIL Bearer PRIVATE_TOKEN"}],"result":{},"messages":[]}
                    """.getBytes(StandardCharsets.UTF_8)));
            when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                    .thenReturn(response);

            assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
                var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
                assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.CONTENT_POLICY_REJECTED);
                assertThat(failure.getHttpStatus()).isEqualTo(status);
                assertThat(failure.getCloudflareErrorCodes()).containsExactly("3030");
                assertThat(failure.getSafeDiagnostics()).contains("OUTPUT_IMAGE_FLAGGED")
                        .doesNotContain("Your output", "00000000-0000-4000-8000-000000000001", "PRIVATE", "NSFW");
                assertThat(failure.toString()).doesNotContain("Your output", "00000000-0000-4000-8000-000000000001", "PRIVATE");
                assertThat(failure.getCause()).isNull();
            });
            assertThat(appender.list).hasSize(1);
            assertThat(appender.list.get(0).getFormattedMessage())
                    .contains("reason=CONTENT_POLICY_REJECTED", "signals=[OUTPUT_IMAGE_FLAGGED]")
                    .doesNotContain("Your output", "00000000-0000-4000-8000-000000000001", "PRIVATE", "test-token", "account_123");
            assertThat(appender.list.get(0).getThrowableProxy()).isNull();
            verify(httpClient).send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any());
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }

    private String readBody(HttpRequest request) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        CompletableFuture<Void> completed = new CompletableFuture<>();
        request.bodyPublisher().orElseThrow().subscribe(new Flow.Subscriber<>() {
            @Override
            public void onSubscribe(Flow.Subscription subscription) {
                subscription.request(Long.MAX_VALUE);
            }

            @Override
            public void onNext(ByteBuffer item) {
                ByteBuffer copy = item.duplicate();
                byte[] bytes = new byte[copy.remaining()];
                copy.get(bytes);
                output.writeBytes(bytes);
            }

            @Override
            public void onError(Throwable throwable) {
                completed.completeExceptionally(throwable);
            }

            @Override
            public void onComplete() {
                completed.complete(null);
            }
        });
        completed.get(5, TimeUnit.SECONDS);
        return output.toString(StandardCharsets.UTF_8);
    }

    // 오류 세부 정보, 이미지 생성 지침, 사진과 인증 정보가 진단 기록에 남지 않는지 확인한다.
    @ParameterizedTest
    @ValueSource(ints = {400, 200})
    void diagnosticsNeverRetainRawErrorFieldsPromptImageOrCredentials(int status) throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger(CloudflareWorkersAiClient.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            when(response.statusCode()).thenReturn(status);
            when(response.body()).thenReturn(new ByteArrayInputStream("""
                    {"success":false,"PRIVATE_FIELD":"PRIVATE_VALUE",
                     "errors":[{"code":3030,"message":"AiError: PRIVATE_PROVIDER_DETAIL\\nFAKE_LOG_ENTRY",
                     "detail":"Bearer PRIVATE_TOKEN https://private.invalid/image?token=PRIVATE_URL_TOKEN"}]}
                    """.getBytes(StandardCharsets.UTF_8)));
            when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                    .thenReturn(response);
            var privateRequest = new CloudflareWorkersAiClient.CloudflareImageGenerationRequest(
                    "PRIVATE_PROMPT", List.of(new CloudflareWorkersAiClient.CloudflareImageInput(
                    "PRIVATE_FILENAME", "PRIVATE_IMAGE".getBytes(StandardCharsets.UTF_8))), null);

            assertThatThrownBy(() -> client.generateImage(privateRequest)).satisfies(error -> {
                var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
                assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.REQUEST_FAILED);
                assertThat(failure.getSafeDiagnostics()).contains("body=JSON", "errorCount=1", "AI_ERROR_UNRECOGNIZED")
                        .doesNotContain("PRIVATE", "FAKE_LOG_ENTRY", "Bearer", "https://");
                assertThat(failure.toString()).doesNotContain("PRIVATE", "FAKE_LOG_ENTRY");
                assertThat(failure.getCause()).isNull();
            });
            assertThat(appender.list).hasSize(1);
            assertThat(appender.list.get(0).getFormattedMessage())
                    .contains("diagnosticVersion=CF_ERROR_V1", "inputImageCount=1", "seedProvided=false", "body=JSON")
                    .doesNotContain("PRIVATE", "FAKE_LOG_ENTRY", "draw a cat", "test-token", "account_123", "Bearer", "https://");
            assertThat(appender.list.get(0).getArgumentArray()).allSatisfy(argument ->
                    assertThat(String.valueOf(argument)).doesNotContain("PRIVATE", "test-token", "account_123"));
            assertThat(appender.list.get(0).getThrowableProxy()).isNull();
            // HTTP 400은 자동 재시도하지 않는다. 진단 추가가 유료 호출 수를 늘리지 않아야 한다.
            verify(httpClient).send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any());
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }

    // failure.getSafeDiagnostics() 결과가 기대값과 일치하는지 확인한다.
    @ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({
            "'<html>PRIVATE_DETAIL</html>', NON_JSON",
            "'{broken PRIVATE_DETAIL', NON_JSON",
            "' ', EMPTY",
            "'[]', JSON",
            "'null', JSON"
    })
    void diagnosesBodyFormatWithoutRetainingParsingExceptions(String body, String bodyState) throws Exception {
        when(response.statusCode()).thenReturn(400);
        when(response.body()).thenReturn(new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);
        assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
            var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
            assertThat(failure.getSafeDiagnostics()).contains("body=" + bodyState).doesNotContain("PRIVATE_DETAIL");
            assertThat(failure.getCause()).isNull();
        });
    }

    // failure.getFailureType() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void malformedHttp200JsonDoesNotKeepRawParsingCause() throws Exception {
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream("{PRIVATE_DETAIL".getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);
        assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
            var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
            assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.INVALID_RESPONSE);
            assertThat(failure.getHttpStatus()).isEqualTo(200);
            assertThat(failure.getCause()).isNull();
            assertThat(failure.toString()).doesNotContain("PRIVATE_DETAIL");
        });
    }

    // failure.getFailureType() 결과가 기대값과 일치하는지 확인한다.
    @ParameterizedTest
    @ValueSource(strings = {"", "[]", "null"})
    void emptyOrNonObjectHttp200IsAnInvalidResponseRatherThanAnInternalError(String body) throws Exception {
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
        when(httpClient.send(any(HttpRequest.class), ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenReturn(response);
        assertThatThrownBy(() -> client.generateImage(request(null))).satisfies(error -> {
            var failure = (CloudflareWorkersAiClient.CloudflareAiClientException) error;
            assertThat(failure.getFailureType()).isEqualTo(CloudflareWorkersAiClient.FailureType.INVALID_RESPONSE);
            assertThat(failure.getHttpStatus()).isEqualTo(200);
            assertThat(failure.getCause()).isNull();
        });
    }
}
