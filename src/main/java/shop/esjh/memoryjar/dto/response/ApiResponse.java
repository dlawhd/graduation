// API 처리 결과 결과를 클라이언트에 전달한다.
package shop.esjh.memoryjar.dto.response;

public record ApiResponse<T>(T data) {
    // 처리 결과를 공통 API 응답에 담는다.
    public static <T> ApiResponse<T> of(T data) {
        return new ApiResponse<>(data);
    }
}