package shop.esjh.memoryjar.service.ai;

import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import shop.esjh.memoryjar.dto.ai.CustomJarBodyValue;
import shop.esjh.memoryjar.dto.ai.CustomJarBodyValue.Point;
import shop.esjh.memoryjar.entity.ai.CustomJarBodyConverter;
import shop.esjh.memoryjar.entity.ai.JarDesignDraft;
import shop.esjh.memoryjar.enums.ai.*;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 직접 만든 틀의 입력 제한, 안전한 JSON 저장, 후보 변경 시 보존과 외부 호출 전 거절을 검증한다. */
class CustomJarBodyTest {
    @Test void onePercentMarginMatchesBeanValidationAndServiceValidation() {
        var value = new CustomJarBodyValue(List.of(new Point(.01,.01), new Point(.99,.01),
                new Point(.99,.99), new Point(.01,.99)), "#abcdef");
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            assertThat(factory.getValidator().validate(value)).isEmpty();
            for (double outside : new double[]{.009, .991}) {
                var invalid = new CustomJarBodyValue(List.of(new Point(outside,.01), new Point(.99,.01),
                        new Point(.99,.99), new Point(.01,.99)), "#abcdef");
                assertThat(factory.getValidator().validate(invalid)).isNotEmpty();
                assertThatThrownBy(() -> CustomJarBodyValue.validateFor(JarBodyStyle.CUSTOM, invalid))
                        .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
            }
        }
        CustomJarBodyValue.validateFor(JarBodyStyle.CUSTOM, value);
        assertThat(new CustomJarBodyConverter().convertToEntityAttribute(
                new CustomJarBodyConverter().convertToDatabaseColumn(value))).isEqualTo(value);
    }
    @Test void photoContoursAreDeepCopiedValidatedAndStoredWithoutUrls() {
        var inner=new java.util.ArrayList<>(List.of(new Point(.25,.25),new Point(.75,.25),new Point(.75,.75),new Point(.25,.75)));
        var contours=new java.util.ArrayList<List<Point>>();contours.add(inner);
        var value=new CustomJarBodyValue(outline().points(),outline().color(),contours);
        inner.clear();contours.clear();
        assertThat(value.isUsableOutline()).isTrue();
        var converter=new CustomJarBodyConverter();var json=converter.convertToDatabaseColumn(value);
        assertThat(json).contains("photoContours").doesNotContain("artworkUrl","s3Key");
        assertThat(converter.convertToEntityAttribute(json)).isEqualTo(value);
        assertThatThrownBy(()->value.photoContours().get(0).clear()).isInstanceOf(UnsupportedOperationException.class);
        assertThat(converter.convertToDatabaseColumn(outline())).doesNotContain("photoContours");
        assertThat(new CustomJarBodyValue(outline().points(),outline().color(),List.of(outline().points())).isUsableOutline()).isFalse();
        assertThat(new CustomJarBodyValue(outline().points(),outline().color(),List.of(value.photoContours().get(0),value.photoContours().get(0))).isUsableOutline()).isFalse();
    }
    @Test
    void bodyFinishRoundTripsAndRejectsInvalidGradient() {
        var shape = outline();
        var finish = new CustomJarBodyValue.Fill(CustomJarBodyValue.FillMode.GRADIENT, "#aabbcc", "#ffeedd");
        var body = new CustomJarBodyValue(shape.points(), shape.color(), null, finish);
        var converter = new shop.esjh.memoryjar.entity.ai.CustomJarBodyConverter();
        assertThat(converter.convertToEntityAttribute(converter.convertToDatabaseColumn(body))).isEqualTo(body);
        assertThat(converter.convertToEntityAttribute(converter.convertToDatabaseColumn(shape))).isEqualTo(shape);
        var incomplete = new CustomJarBodyValue.Fill(CustomJarBodyValue.FillMode.GRADIENT, "#aabbcc", null);
        var invalid = new CustomJarBodyValue(shape.points(), shape.color(), null, incomplete);
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
            CustomJarBodyValue.validateFor(shop.esjh.memoryjar.enums.ai.JarBodyStyle.CUSTOM, invalid))
            .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    static CustomJarBodyValue outline() { return new CustomJarBodyValue(List.of(new Point(.15,.15),new Point(.85,.15),new Point(.85,.85),new Point(.15,.85)),"#d7e9df"); }
    @Test void validOutlinePassesBeanValidationAndConverterRoundTrip() {
        var value=outline();
        try (var factory=Validation.buildDefaultValidatorFactory()) { assertThat(factory.getValidator().validate(value)).isEmpty(); }
        var converter=new CustomJarBodyConverter();var json=converter.convertToDatabaseColumn(value);
        assertThat(json).doesNotContain("usableOutline","script","path");
        assertThat(converter.convertToEntityAttribute(json)).isEqualTo(value);
        assertThat(converter.convertToEntityAttribute(null)).isNull();assertThat(converter.convertToDatabaseColumn(null)).isNull();
    }
    @Test void savedOutlineDoesNotChangeWhenCallerMutatesItsList() {
        var points=new java.util.ArrayList<>(outline().points());
        var value=new CustomJarBodyValue(points,outline().color());
        points.clear();
        assertThat(value).isEqualTo(outline());
        assertThatThrownBy(()->value.points().clear()).isInstanceOf(UnsupportedOperationException.class);
    }
    @Test void invalidCoordinatesColorsCrossingAndTinyShapesAreRejected() {
        var crossing=new CustomJarBodyValue(List.of(new Point(.1,.1),new Point(.9,.9),new Point(.1,.9),new Point(.9,.1)),"#abcdef");
        for(var bad:List.of(crossing,new CustomJarBodyValue(List.of(new Point(Double.NaN,.1),new Point(.8,.1),new Point(.5,.8)),"#abcdef"),
                new CustomJarBodyValue(List.of(new Point(.1,.1),new Point(.2,.1),new Point(.1,.2)),"#abcdef"),new CustomJarBodyValue(outline().points(),"url(script)")))
            assertThatThrownBy(()->CustomJarBodyValue.validateFor(JarBodyStyle.CUSTOM,bad)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThatThrownBy(()->CustomJarBodyValue.validateFor(JarBodyStyle.CUSTOM,null)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThatThrownBy(()->CustomJarBodyValue.validateFor(JarBodyStyle.CAT,outline())).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        CustomJarBodyValue.validateFor(null,null);CustomJarBodyValue.validateFor(JarBodyStyle.CAT,null);
    }
    @Test void bodySurvivesOriginalAndAiSelectionAndImageOnlySwitch() {
        var draft=JarDesignDraft.builder().bodyStyle(JarBodyStyle.CUSTOM).build();draft.setCustomBody(outline());
        draft.selectOriginal();draft.selectAiGeneration(1L);draft.updateComposition(null,null);
        assertThat(draft.getCustomBody()).isEqualTo(outline());
        draft.updateComposition(JarBodyStyle.CUSTOM,null);assertThat(draft.getCustomBody()).isEqualTo(outline());
    }
    @Test void invalidBodyStopsBeforeDatabaseModerationOrS3Calls() {
        var users=mock(shop.esjh.memoryjar.repository.UserRepository.class);var validator=mock(DraftOriginalImageValidator.class);
        var moderation=mock(DraftOriginalImageModerationService.class);var s3=mock(software.amazon.awssdk.services.s3.S3Client.class);
        var persistence=mock(JarDesignDraftPersistenceService.class);
        var upload=new JarDesignDraftUploadService(users,validator,moderation,s3,new shop.esjh.memoryjar.config.properties.S3Properties(),persistence);
        assertThatThrownBy(()->upload.uploadOriginalAndCreateDraft(1L,null,JarBodyStyle.CUSTOM,null)).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        verifyNoInteractions(users,validator,moderation,s3,persistence);
    }
}
