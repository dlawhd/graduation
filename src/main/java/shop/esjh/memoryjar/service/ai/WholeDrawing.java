// 그림 전체를 처리할 때 필요한 픽셀 영역을 찾는다.
package shop.esjh.memoryjar.service.ai;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;

/** 직접 그린 저금통 전체를 변환할 때만 배경을 분리해 3D에서 읽을 수 있는 투명 PNG를 만든다. */
final class WholeDrawing {
    // 서버가 발급한 불변 원본 키로 재시도와 이어 만들기에서도 같은 변환 범위를 유지한다.
    static final String SUFFIX = ".whole.png";
    private WholeDrawing() {}

    /** 전체 변환은 틀과 내부 그림에 같은 스타일을 적용한다. 낙서를 인물로 해석하지 않도록 원본 보존을 우선한다. */
    static String prompt(String style) {
        return style + """

                Whole drawing: these subject and background rules take priority over conflicting style instructions.
                Treat the outer outline and the interior drawing as one artwork. Preserve the original subjects,
                their number, placement, proportions, distinctive marks and colors.
                Apply facial or character styling only to features clearly present in the source.
                Never invent characters, faces, eyes, noses, mouths, hair, limbs or other body parts.
                Keep objects and geometric shapes inanimate. Keep ambiguous marks abstract.
                Preserve open gaps, unfinished strokes and blank spaces. Do not complete or reinterpret them.
                Apply the requested style through line quality, palette, texture, shading and depth.
                Refine the existing contour for a clear 3D silhouette without joining separate strokes.
                Center the entire artwork with a clean white margin on every side. Pure white background.
                No scene, cast shadow, floor, added frame or floating decoration.
                """;
    }

    /** 이미지 가장자리에서 이어지는 밝은 배경만 지운다. 닫힌 윤곽 안의 흰 눈이나 옷은 보존한다. */
    static byte[] isolate(byte[] png) {
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
            if (image == null) return png;
            int width = image.getWidth(), height = image.getHeight();
            int[] pixels = image.getRGB(0, 0, width, height, null, 0, width);
            int[] queue = new int[pixels.length];
            int end = 0;
            for (int i = 0; i < pixels.length; i++) {
                if (i < width || i >= pixels.length - width || i % width == 0 || i % width == width - 1)
                    end = enqueue(i, pixels, queue, end);
            }
            for (int head = 0; head < end; head++) {
                int i = queue[head];
                if (i >= width) end = enqueue(i - width, pixels, queue, end);
                if (i + width < pixels.length) end = enqueue(i + width, pixels, queue, end);
                if (i % width > 0) end = enqueue(i - 1, pixels, queue, end);
                if (i % width < width - 1) end = enqueue(i + 1, pixels, queue, end);
            }
            // 경계가 불명확하면 후보를 훼손하지 않고 기존 수동 영역 선택을 허용한다.
            if (end < pixels.length / 50 || end > pixels.length * .98) return png;
            BufferedImage output = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
            output.setRGB(0, 0, width, height, pixels, 0, width);
            var bytes = new ByteArrayOutputStream();
            ImageIO.write(output, "png", bytes);
            return bytes.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("저금통의 윤곽을 추출하지 못했습니다.", e);
        }
    }

    // 다음에 검사할 픽셀을 대기열에 추가한다.
    private static int enqueue(int i, int[] pixels, int[] queue, int end) {
        int color = pixels[i];
        if (color != 0 && ((color >>> 24) < 20 ||
                ((color >> 16 & 255) >= 236 && (color >> 8 & 255) >= 236 && (color & 255) >= 236))) {
            pixels[i] = 0;
            queue[end++] = i;
        }
        return end;
    }
}
