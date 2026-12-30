// 저금통 개봉 방식에 사용하는 값을 정의한다.
package shop.esjh.memoryjar.enums.jar;

public enum JarOpenMode {
    ALL_AT_ONCE,    // 열리는 날 전체 공개
    DAILY_DRAW      // 열리고 나서 하루 1장 랜덤 뽑기 방식
}