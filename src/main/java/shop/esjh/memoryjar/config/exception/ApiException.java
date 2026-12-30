// 서비스에서 발생한 오류를 공통 오류 코드와 함께 전달한다.
package shop.esjh.memoryjar.config.exception;

/** Service가 사용자에게 알려 줄 기능별 오류 코드를 전역 응답 계층으로 전달한다. */
public class ApiException extends RuntimeException {
    private final ErrorCode errorCode;

    public ApiException(ErrorCode errorCode) {
        super(errorCode.message());
        this.errorCode = errorCode;
    }

    // 예외에 담긴 서비스 오류 코드를 돌려준다.
    public ErrorCode getErrorCode() {
        return errorCode;
    }
}
