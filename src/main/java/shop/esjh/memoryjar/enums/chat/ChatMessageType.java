// 일반 채팅과 시스템 안내의 구분에 사용하는 값을 정의한다.
package shop.esjh.memoryjar.enums.chat;

public enum ChatMessageType {

    TEXT,   // 사용자가 직접 입력해서 보낸 일반 채팅
    SYSTEM; // "xx님이 입장했어요" 같은 시스템 안내 메시지

    // 사용자가 작성한 대화인지 구분한다.
    public boolean isText() {
        return this == TEXT;
    }

    // 자동으로 생성된 시스템 안내인지 구분한다.
    public boolean isSystem() {
        return this == SYSTEM;
    }
}