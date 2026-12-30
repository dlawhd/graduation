// WholeDrawing의 동작을 확인한다.
package shop.esjh.memoryjar.service.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

/** 테두리 안의 흰색과 배경이 구분되고 빈 화면으로 바뀌지 않는지 확인한다. */
class WholeDrawingTest {
    @Test
    void clearsOnlyConnectedBackground() throws Exception {
        var image = new BufferedImage(100, 100, BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        g.setColor(java.awt.Color.WHITE);
        g.fillRect(0, 0, 100, 100);
        g.setColor(java.awt.Color.BLUE);
        g.drawOval(20, 20, 60, 60);
        g.dispose();
        var result = ImageIO.read(new ByteArrayInputStream(WholeDrawing.isolate(png(image))));
        assertThat(result.getRGB(5, 5)).isZero();
        assertThat(result.getRGB(50, 50)).isEqualTo(0xffffffff);
        assertThat(result.getRGB(20, 50)).isEqualTo(0xff0000ff);
    }

    @Test
    void preservesCandidateWhenNoSilhouetteIsFound() throws Exception {
        var image = new BufferedImage(100, 100, BufferedImage.TYPE_INT_RGB);
        var dark = png(image);
        assertThat(WholeDrawing.isolate(dark)).isEqualTo(dark);
        var g = image.createGraphics();
        g.setColor(java.awt.Color.WHITE);
        g.fillRect(0, 0, 100, 100);
        g.dispose();
        var blank = png(image);
        assertThat(WholeDrawing.isolate(blank)).isEqualTo(blank);
    }

    private byte[] png(BufferedImage image) throws Exception {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(image, "png", bytes);
        return bytes.toByteArray();
    }
}
