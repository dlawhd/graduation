// PixelPostProcessor의 동작을 확인한다.
package shop.esjh.memoryjar.service.ai;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** PIXEL_PP_V3의 규격, 강조색 보존, 팔레트 제한, 정수 확대 규칙을 검증한다. */
class PixelPostProcessorTest {

    private final PixelPostProcessor postProcessor = new PixelPostProcessor();

    // result.getWidth() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void postProcess_createsOpaque480PngWithAtMost64Colors() throws Exception {
        BufferedImage source = colorfulImage();
        source.setRGB(0, 0, 0x00000000);

        BufferedImage result = decode(postProcessor.postProcess(writePng(source)));

        assertThat(result.getWidth()).isEqualTo(480);
        assertThat(result.getHeight()).isEqualTo(480);
        assertThat(result.getColorModel().hasAlpha()).isFalse();
        assertThat(distinctColors(result)).hasSizeGreaterThan(24).hasSizeLessThanOrEqualTo(64);
    }

    @Test
    void postProcess_usesNearestNeighborForEnlargement() throws Exception {
        BufferedImage source = new BufferedImage(1024, 1024, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < source.getHeight(); y++) {
            for (int x = 0; x < source.getWidth(); x++) {
                source.setRGB(x, y, x < 512 ? Color.RED.getRGB() : Color.BLUE.getRGB());
            }
        }

        BufferedImage result = decode(postProcessor.postProcess(writePng(source)));

        // bilinear 축소 후에도 두 색만 남고, nearest-neighbor 확대는 새 중간색을 만들지 않는다.
        assertThat(distinctColors(result)).containsExactlyInAnyOrder(0x00FF0000, 0x000000FF);
    }

    // 가로와 세로가 1024픽셀인 이미지에만 후처리를 허용한다.
    @Test
    void postProcess_rejectsInputThatDidNotPassThe1024SquareContract() throws Exception {
        BufferedImage unexpectedSize = new BufferedImage(1024, 768, BufferedImage.TYPE_INT_RGB);

        assertThatThrownBy(() -> postProcessor.postProcess(writePng(unexpectedSize)))
                .isInstanceOf(PixelPostProcessor.InvalidPixelPostprocessException.class)
                .hasMessageContaining("1024×1024");
    }

    // 손상된 이미지 바이트는 후처리하지 않는다.
    @Test
    void postProcess_rejectsCorruptedBytes() {
        assertThatThrownBy(() -> postProcessor.postProcess(new byte[]{1, 2, 3}))
                .isInstanceOf(PixelPostProcessor.InvalidPixelPostprocessException.class);
    }

    // 흰색 배경이 대부분이어도 작은 빨간 영역이 색상 변환 뒤에 남는지 확인한다.
    @Test
    void postProcess_preservesSmallRedRegionOnDominantWhiteBackground() throws Exception {
        BufferedImage source = new BufferedImage(1024, 1024, BufferedImage.TYPE_INT_RGB);
        var graphics = source.createGraphics();
        graphics.setColor(Color.WHITE);
        graphics.fillRect(0, 0, 1024, 1024);
        // 검정의 미세한 변형이 64색보다 많고 흰색이 과반인 분포를 만든다.
        for (int i = 0; i < 80; i++) {
            graphics.setColor(new Color(i, i, i));
            graphics.fillRect(i * 12, 700, 12, 100);
        }
        graphics.setColor(new Color(200, 50, 50));
        graphics.fillRect(450, 450, 120, 120);
        graphics.dispose();

        BufferedImage result = decode(postProcessor.postProcess(writePng(source)));
        Color center = new Color(result.getRGB(239, 239));
        assertThat(center.getRed()).isGreaterThan(150);
        assertThat(center.getGreen()).isLessThan(90);
        assertThat(center.getBlue()).isLessThan(90);
        assertThat(result.getRGB(0, 0) & 0xFFFFFF).isEqualTo(0xFFFFFF);
    }

    @Test
    void postProcess_enlargesEveryPixelToUniformFiveByFiveBlock() throws Exception {
        BufferedImage result = decode(postProcessor.postProcess(writePng(colorfulImage())));
        for (int y = 0; y < 480; y += 5) {
            for (int x = 0; x < 480; x += 5) {
                int expected = result.getRGB(x, y);
                for (int dy = 0; dy < 5; dy++) {
                    for (int dx = 0; dx < 5; dx++) {
                        assertThat(result.getRGB(x + dx, y + dy)).isEqualTo(expected);
                    }
                }
            }
        }
    }

    @Test
    void postProcess_recordsNewVersionAndProducesDeterministicBytes() throws Exception {
        byte[] source = writePng(colorfulImage());

        assertThat(PixelPostProcessor.POSTPROCESS_VERSION).isEqualTo("PIXEL_PP_V3");
        assertThat(postProcessor.postProcess(source)).isEqualTo(postProcessor.postProcess(source));
    }

    // result.getColorModel() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void postProcess_compositesTransparentAndTranslucentPixelsOnWhite() throws Exception {
        BufferedImage source = new BufferedImage(1024, 1024, BufferedImage.TYPE_INT_ARGB);
        var graphics = source.createGraphics();
        try {
            graphics.setColor(new Color(255, 0, 0, 128));
            graphics.fillRect(512, 0, 512, 1024);
        } finally {
            graphics.dispose();
        }

        BufferedImage result = decode(postProcessor.postProcess(writePng(source)));

        assertThat(result.getColorModel().hasAlpha()).isFalse();
        assertThat(result.getRGB(100, 240) & 0xFFFFFF).isEqualTo(0xFFFFFF);
        assertThat(result.getRGB(380, 240) & 0xFFFFFF).isEqualTo(0xFF7F7F);
    }

    // 이미지 바이트가 없으면 후처리를 시작하지 않는다.
    @ParameterizedTest
    @NullAndEmptySource
    void postProcess_rejectsMissingBytes(byte[] bytes) {
        assertThatThrownBy(() -> postProcessor.postProcess(bytes))
                .isInstanceOf(PixelPostProcessor.InvalidPixelPostprocessException.class)
                .hasMessageContaining("이미지가 없습니다");
    }

    private BufferedImage colorfulImage() {
        BufferedImage image = new BufferedImage(1024, 1024, BufferedImage.TYPE_INT_ARGB);
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                int red = x * 255 / 1023;
                int green = y * 255 / 1023;
                int blue = (x + y) * 255 / 2046;
                image.setRGB(x, y, new Color(red, green, blue).getRGB());
            }
        }
        return image;
    }

    private Set<Integer> distinctColors(BufferedImage image) {
        Set<Integer> colors = new HashSet<>();
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                colors.add(image.getRGB(x, y) & 0x00FFFFFF);
            }
        }
        return colors;
    }

    private byte[] writePng(BufferedImage image) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, "png", output)).isTrue();
        return output.toByteArray();
    }

    private BufferedImage decode(byte[] bytes) throws Exception {
        return ImageIO.read(new ByteArrayInputStream(bytes));
    }
}
