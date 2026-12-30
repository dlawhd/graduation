// 제작을 이어갈 수 있는 초안과 작업이 끝난 초안을 구분한다.
package shop.esjh.memoryjar.enums.ai;

/**
 * Jar 디자인 초안이 생성부터 최종 확정까지 어떤 단계에 있는지 나타낸다.
 */
public enum JarDraftStatus {
    ACTIVE,
    FINALIZED,
    ABANDONED,
    EXPIRED
}
