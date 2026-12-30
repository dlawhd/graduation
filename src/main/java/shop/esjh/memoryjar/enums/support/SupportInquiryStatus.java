// 접수한 문의가 어느 처리 단계에 있는지 나타낸다.
package shop.esjh.memoryjar.enums.support;

/** COPYING과 COPY_FAILED는 파일 보관 단계이며, 나머지 세 상태가 실제 문의 처리 단계다. */
public enum SupportInquiryStatus {
    COPYING, COPY_FAILED, OPEN, IN_PROGRESS, ANSWERED, WAITING_USER, RESOLVED
}
