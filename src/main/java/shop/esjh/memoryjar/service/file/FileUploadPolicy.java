// 파일 업로드를 허용할 조건과 사용량 한도를 검사한다.
package shop.esjh.memoryjar.service.file;

import java.time.*;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.config.properties.FileProperties;
import shop.esjh.memoryjar.repository.file.FileUploadRepository;

/** 사용자 행의 잠금을 잡은 발급 트랜잭션 안에서 횟수·대기 파일 수·보관 용량을 함께 제한한다. */
@Service
public class FileUploadPolicy {
    private final FileUploadRepository uploads; private final FileProperties properties;
    public FileUploadPolicy(FileUploadRepository uploads,FileProperties properties) { this.uploads=uploads;this.properties=properties; }
    // 추가 업로드가 허용되는지 한도를 검사한다.
    public void requireAvailable(Long userId,long size) {
        var usage=uploads.usage(userId,LocalDateTime.now(ZoneId.of("Asia/Seoul")).minusHours(1));
        // 두 제한 모두 429이지만 시간 경과와 미완료 업로드 정리는 서로 다른 조건이다.
        if (usage.getRecentCount() >= properties.getMaxUploadsPerHour()) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "최근 1시간 동안 계정의 업로드 한도(" + properties.getMaxUploadsPerHour()
                            + "개)에 도달했어요. 이전 요청부터 1시간이 지나면 다시 시도해 주세요.");
        }
        if (usage.getPendingCount() >= properties.getMaxPendingUploads()) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "완료 대기 중인 업로드가 " + properties.getMaxPendingUploads()
                            + "개 이상이에요. 진행 중인 업로드가 끝나거나 임시 파일이 정리된 뒤 다시 시도해 주세요.");
        }
        if (size<=0 || size>properties.getMaxAccountBytes()-usage.getStoredBytes())
            throw new ResponseStatusException(HttpStatus.CONFLICT,"계정의 파일 보관 한도에 도달했어.");
    }
}
