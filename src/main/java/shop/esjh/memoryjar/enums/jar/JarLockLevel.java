// 저금통 잠금 수준에 사용하는 값을 정의한다.
package shop.esjh.memoryjar.enums.jar;

public enum JarLockLevel {
    HIDDEN,     // 거의 아무것도 안 보임
    META_ONLY,  // 날짜, 태그 같은 정보만 보임
    TITLE_ONLY  // 제목만 보이고 내용은 잠김
}