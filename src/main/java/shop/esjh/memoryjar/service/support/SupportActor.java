// 회원, 비회원과 운영자를 구분하고 문의에 대한 역할을 나타낸다.
package shop.esjh.memoryjar.service.support;

import shop.esjh.memoryjar.entity.support.SupportInquiry;

/** 컨트롤러가 인증한 계정 또는 로그인 도움 전용 세션을 서비스에 전달한다. 요청 본문으로 권한을 받지 않는다. */
public record SupportActor(Long userId, Long guestSessionId, boolean operator) {
    public SupportActor {
        if ((userId == null) == (guestSessionId == null) || (operator && userId == null))
            throw new IllegalArgumentException("문의 접근 주체가 올바르지 않습니다.");
    }
    // 로그인 회원을 문의 참여자로 표현한다.
    public static SupportActor user(Long id) { return new SupportActor(id, null, false); }
    // 운영자를 문의 참여자로 표현한다.
    public static SupportActor operator(Long id) { return new SupportActor(id, null, true); }
    // 비회원 세션을 문의 참여자로 표현한다.
    public static SupportActor guest(Long id) { return new SupportActor(null, id, false); }
    // 현재 참여자가 문의 작성자인지 확인한다.
    public boolean owns(SupportInquiry i) {
        return userId != null ? userId.equals(i.getOwnerId()) : guestSessionId.equals(i.getGuestSessionId());
    }
    // 참여자가 접근할 수 있는 범위를 구한다.
    public String scope() { return userId != null ? "user:" + userId : "guest:" + guestSessionId; }
    // 문의에서 맡는 역할을 반환한다.
    public String role() { return operator ? "OPERATOR" : userId != null ? "USER" : "GUEST"; }
    // 대화 기록에 쓸 작성자 번호를 반환한다.
    public Long authorId() { return userId != null ? userId : guestSessionId; }
}
