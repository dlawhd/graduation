// 실패 원인별로 API 응답에 사용할 상태 번호와 문구를 정한다.
package shop.esjh.memoryjar.config.exception;

import org.springframework.http.HttpStatus;

/** 기능별 오류가 HTTP 상태와 프론트용 안정적인 식별 코드를 함께 제공하는 계약이다. */
public interface ErrorCode {
    // 오류를 구별하는 코드 값을 반환한다.
    String code();
    // 오류에 대응하는 HTTP 상태를 반환한다.
    HttpStatus status();
    // 클라이언트에 보낼 기본 안내문을 반환한다.
    String message();
}
