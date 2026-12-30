// 생성된 이미지 후보를 확인할 미리보기 정보를 반환한다.
package shop.esjh.memoryjar.dto.ai.response;

import java.time.OffsetDateTime;

/** Private S3 후보 이미지를 직접 노출하지 않고, 짧은 수명의 읽기 URL만 반환한다. */
public record JarAiGenerationPreviewResponse(String previewUrl, OffsetDateTime expiresAt,String bodyArtworkUrl) {
    public JarAiGenerationPreviewResponse(String previewUrl,OffsetDateTime expiresAt) {this(previewUrl,expiresAt,null);}
}
