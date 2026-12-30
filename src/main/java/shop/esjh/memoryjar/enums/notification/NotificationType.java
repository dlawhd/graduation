// 알림의 종류에 사용하는 값을 정의한다.
package shop.esjh.memoryjar.enums.notification;

/*
 * 이 enum은 "알림 종류 이름표" 역할

 * 쉽게 말하면:
 * - 어떤 이유로 알림이 생겼는지 구분하는 표지판
 */
public enum NotificationType {

    // 내 쪽지에 일반 댓글이 달렸을 때
    NOTE_COMMENTED,

    // 내 댓글에 대댓글이 달렸을 때
    COMMENT_REPLIED,

    // 내 쪽지에 리액션이 달렸을 때
    NOTE_REACTED,

    // 내 저금통에 새로운 멤버가 들어왔을 때
    JAR_MEMBER_JOINED,

    // 문의 답변이 등록되었을 때. 저금통에 참여하지 않아도 본인에게 전달한다.
    SUPPORT_REPLIED,

    // 원본 보관이 완료되어 새 문의가 접수되었을 때 지정된 운영자에게 전달한다.
    SUPPORT_INQUIRY_RECEIVED,

    // 기존 문의에 추가 설명이나 재개 요청이 도착했을 때.
    SUPPORT_FOLLOWED_UP
}
