// 저장소 업로드 완료 확인 요청에 필요한 입력값을 담는다.
package shop.esjh.memoryjar.dto.file.request;

import shop.esjh.memoryjar.enums.file.FilePurpose;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

// 이 요청은 "내가 S3 업로드를 끝냈어. 서버가 확인해줘." 라고 말할 때 사용
public record FileCompleteRequest(

        @NotNull(message = "파일 목적은 필수야.")
        FilePurpose purpose,

        @NotBlank(message = "s3Key는 비어 있을 수 없어.")
        String s3Key
) {
}