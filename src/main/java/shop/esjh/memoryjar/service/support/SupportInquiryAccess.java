// 작성자와 운영자의 접근 범위 및 본문 보관 상태를 검사한다.
package shop.esjh.memoryjar.service.support;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.entity.support.SupportInquiry;
import shop.esjh.memoryjar.repository.support.SupportInquiryRepository;

/** 일반/운영/게스트 요청에 같은 소유권·보관 기한 검사를 적용한다. 호출자의 짧은 트랜잭션에 참여한다. */
@Service @RequiredArgsConstructor @Transactional(propagation = Propagation.MANDATORY)
public class SupportInquiryAccess {
    private final SupportInquiryRepository inquiries;
    private final SupportAuthorization authorization;
    // 문의 열람 자격을 검사한다.
    public SupportInquiry require(SupportActor actor, Long id, boolean lock) {
        if (actor.operator()) authorization.requireOperator(actor.userId());
        var i = (lock ? inquiries.findForUpdate(id) : inquiries.findById(id))
                .orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "문의를 찾을 수 없습니다."));
        if (!actor.operator() && !actor.owns(i)) throw problem(HttpStatus.NOT_FOUND, "문의를 찾을 수 없습니다.");
        return i;
    }
    // 본문이 아직 보관 기간 안에 있는지 확인한다.
    public void activeContent(SupportInquiry i) {
        if (!i.isSubmitted() || i.getContentDeletedAt() != null || !i.getContentExpiresAt().isAfter(SupportInquiryPersistenceService.now()))
            throw problem(HttpStatus.GONE, "접수되지 않았거나 문의 보관 기간이 지났습니다.");
    }
    // 접근할 수 없는 문의에 대한 오류를 만든다.
    static ResponseStatusException problem(HttpStatus status, String message) { return new ResponseStatusException(status, message); }
}
