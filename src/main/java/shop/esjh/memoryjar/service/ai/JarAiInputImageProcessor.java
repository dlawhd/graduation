// 원본을 AI 모델에 전달할 입력 이미지로 가공한다.
package shop.esjh.memoryjar.service.ai;

import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import javax.imageio.ImageIO;
import shop.esjh.memoryjar.dto.ai.JarPhotoFrameValue;

/** 보존된 원본은 변경하지 않고 사용자가 고른 장면만 AI 입력 PNG로 만든다. 네트워크/DB 접근은 하지 않는다. */
public final class JarAiInputImageProcessor {
    private JarAiInputImageProcessor() { }

    /** 직사각 선택은 늘이지 않고 배치하며 투명한 원본만 전체 선택에서도 흰 배경에 맞춘다. */
    public static byte[] prepare(byte[] original, JarPhotoFrameValue frame) {
        if (frame == null) {
            // 검증된 저장 PNG의 IHDR 색상 유형 6은 RGB와 알파를 함께 가진다. 기존 RGB 원본은 그대로 전달한다.
            if (original.length <= 25 || original[0] != (byte) 137 || original[25] != 6) return original;
            frame = new JarPhotoFrameValue(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ONE, BigDecimal.ONE);
        }
        frame.validate();
        try {
            BufferedImage input = ImageIO.read(new ByteArrayInputStream(original));
            if (input == null || input.getWidth() != 480 || input.getHeight() != 480)
                throw new IllegalArgumentException("정규화 원본이 필요합니다.");
            int x = (int) Math.floor(frame.x().doubleValue() * 480), y = (int) Math.floor(frame.y().doubleValue() * 480);
            int right = Math.min(480, (int) Math.ceil(frame.x().add(frame.width()).doubleValue() * 480));
            int bottom = Math.min(480, (int) Math.ceil(frame.y().add(frame.height()).doubleValue() * 480));
            int w = right - x, h = bottom - y;
            double scale = 480.0 / Math.max(w, h);
            int dw = Math.max(1, (int) Math.round(w * scale)), dh = Math.max(1, (int) Math.round(h * scale));
            BufferedImage output = new BufferedImage(480, 480, BufferedImage.TYPE_INT_RGB);
            var graphics = output.createGraphics();
            try {
                graphics.setColor(Color.WHITE); graphics.fillRect(0, 0, 480, 480);
                graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
                graphics.drawImage(input, (480-dw)/2, (480-dh)/2, (480+dw)/2, (480+dh)/2, x, y, right, bottom, null);
            } finally { graphics.dispose(); }
            var bytes = new ByteArrayOutputStream();
            if (!ImageIO.write(output, "png", bytes)) throw new IllegalStateException("PNG 인코딩 실패");
            return bytes.toByteArray();
        } catch (java.io.IOException exception) {
            throw new IllegalArgumentException("AI 입력 장면을 준비하지 못했습니다.", exception);
        }
    }
}
