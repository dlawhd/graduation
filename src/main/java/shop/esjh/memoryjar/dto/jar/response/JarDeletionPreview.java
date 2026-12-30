// 삭제 확인창에서 보여 줄 통계와 허용된 미리보기 정보를 담는다.
package shop.esjh.memoryjar.dto.jar.response;

import java.util.List;

/** 삭제 확인창에 필요한 통계와 보호된 첨부 식별자만 보낸다. */
public record JarDeletionPreview(long days, long memberCount, long noteCount, boolean opened, List<Media> media) {
    /** 저장소 주소나 쪽지 내용은 노출하지 않는다. */
    public record Media(Long attachmentId, boolean video) {}
}
