// 클라이언트에 보낼 오류 정보를 공통 구조로 감싼다.
package shop.esjh.memoryjar.dto.response;

public record ErrorEnvelope(ErrorResponse error) {
    // 오류 내용을 공통 응답 형식으로 감싼다.
    public static ErrorEnvelope of(ErrorResponse error) {
        return new ErrorEnvelope(error);
    }
}