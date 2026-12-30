// 다른 화면에 알릴 추억 뽑기 상태 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.dailydraw.response;

import java.time.LocalDate;

public record DailyDrawSocketEventResponse(
        Long jarId,
        String eventType,
        Long drawId,
        LocalDate drawDate,
        Long noteId,
        String message
) {}