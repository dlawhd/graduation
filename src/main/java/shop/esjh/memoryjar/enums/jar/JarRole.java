// 저금통 참여 권한에 사용하는 값을 정의한다.
package shop.esjh.memoryjar.enums.jar;

public enum JarRole {
    OWNER,  // 저금통 주인
    ADMIN,  // 관리자
    MEMBER; // 일반 멤버

    // 방장 권한인지 확인한다.
    public boolean isOwner() {
        return this == OWNER;
    }

    // 저금통을 관리할 수 있는 역할인지 확인한다.
    public boolean isAdminOrOwner() {
        return this == OWNER || this == ADMIN;
    }
}