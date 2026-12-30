// 문의 첨부 파일의 업로드와 삭제 단계를 DB에 기록한다.
package shop.esjh.memoryjar.service.support;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import shop.esjh.memoryjar.entity.support.SupportAttachment;
import shop.esjh.memoryjar.dto.support.SupportAttachmentResponse;
import shop.esjh.memoryjar.repository.support.*;
import java.util.*;
import java.time.Duration;
import java.time.LocalDateTime;
import static shop.esjh.memoryjar.service.support.SupportInquiryAccess.problem;

/** 첨부의 예약/확정/삭제 표시만 짧게 처리한다. 문의 → 첨부 순서를 유지하고 S3는 호출하지 않는다. */
@Service @RequiredArgsConstructor @Transactional(readOnly=true)
public class SupportAttachmentPersistenceService {
    static final int MAX_ATTACHMENTS_PER_INQUIRY = 5;

    private final SupportAttachmentRepository attachments;
    private final SupportInquiryRepository inquiries;
    private final SupportInquiryAccess access;
    private final SupportRateGuard rates;
    private final SupportInquiryAuditRepository audits;
    private final shop.esjh.memoryjar.service.UserStateRealtimeService userState;
    // 볼 수 있는 문의 첨부 목록을 읽는다.
    public List<SupportAttachmentResponse> list(SupportActor actor,Long inquiryId) {
        var i=access.require(actor,inquiryId,false); access.activeContent(i);
        var now=SupportInquiryPersistenceService.now();
        return attachments.visible(inquiryId,now,PageRequest.of(0,MAX_ATTACHMENTS_PER_INQUIRY))
                .stream().filter(a->a.getExpiresAt().isAfter(now)).map(SupportAttachmentResponse::from).toList();
    }
    // 중복 등록과 파일 개수 제한을 확인하고 첨부를 예약한다.
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public UploadTarget reserve(SupportActor actor,Long inquiryId,String requestId) {
        var limit=rates.lock("support-upload:"+actor.scope());
        var i=access.require(actor,inquiryId,true); access.activeContent(i);
        if (i.getStatus()==shop.esjh.memoryjar.enums.support.SupportInquiryStatus.RESOLVED) throw problem(HttpStatus.CONFLICT,"문의를 다시 연 뒤 첨부해 주세요.");
        var existing=attachments.findByInquiryIdAndClientRequestId(inquiryId,requestId);
        if (existing.isPresent()) {
            var a=existing.get();
            if (!Objects.equals(a.getAuthorId(),actor.userId()) || !Objects.equals(a.getGuestSessionId(),actor.guestSessionId()))
                throw problem(HttpStatus.CONFLICT,"다른 요청의 첨부 번호입니다.");
            if ("READY".equals(a.getStatus()) && a.getDeletedAt()==null && a.getExpiresAt().isAfter(SupportInquiryPersistenceService.now())) return target(a,true);
            // 응답 유실과 확정 실패를 구분한다. READY 재전송은 위에서 복구하고 FAILED만 새 요청을 허용한다.
            if ("FAILED".equals(a.getStatus())) throw problem(HttpStatus.UNPROCESSABLE_ENTITY,"보관에 실패한 첨부입니다. 다시 시도하면 새 첨부 요청으로 보냅니다.");
            throw problem(HttpStatus.CONFLICT,"이미 처리 중이거나 사용할 수 없는 첨부 요청입니다. 잠시 후 다시 확인해 주세요.");
        }
        if (attachments.activeCount(inquiryId,SupportInquiryPersistenceService.now())>=MAX_ATTACHMENTS_PER_INQUIRY)
            throw problem(HttpStatus.CONFLICT,"한 문의에는 화면 자료를 " + MAX_ATTACHMENTS_PER_INQUIRY + "개까지 첨부할 수 있습니다.");
        var now=SupportInquiryPersistenceService.now();
        if (!limit.consume(20,Duration.ofHours(1),now)) throw problem(HttpStatus.TOO_MANY_REQUESTS,"첨부 요청이 많습니다. 잠시 후 다시 시도해 주세요.");
        var expiry=now.plusDays(30).isBefore(i.getContentExpiresAt())?now.plusDays(30):i.getContentExpiresAt();
        var a=attachments.saveAndFlush(new SupportAttachment(inquiryId,requestId,actor.userId(),actor.guestSessionId(),
                "support-attachments/"+inquiryId+"/"+UUID.randomUUID()+".png",expiry,now));
        return target(a,false);
    }
    // 저장소 업로드 결과를 첨부 기록에 반영한다.
    @Transactional
    public SupportAttachmentResponse finish(SupportActor actor,UploadTarget target,long bytes) {
        var inquiry=access.require(actor,target.inquiryId(),true);access.activeContent(inquiry);
        var a=attachments.lock(target.id()).orElseThrow();
        if (!a.getExpiresAt().isAfter(SupportInquiryPersistenceService.now())) throw problem(HttpStatus.GONE,"첨부 보관 기간이 지났습니다.");
        if (!Objects.equals(a.getStorageKey(),target.key()) || !"UPLOADING".equals(a.getStatus())) throw problem(HttpStatus.CONFLICT,"첨부 상태가 바뀌었습니다.");
        a.ready(bytes);
        userState.supportChanged(inquiry);
        audits.save(new shop.esjh.memoryjar.entity.support.SupportInquiryAudit(target.inquiryId(),actor.authorId(),actor.role()+"_ATTACHED",SupportInquiryPersistenceService.now()));
        return SupportAttachmentResponse.from(a);
    }
    /** 확정 결과가 유실됐어도 READY 사본은 보존하고 성공 결과를 복구한다. */
    @Transactional(propagation=Propagation.REQUIRES_NEW,isolation=Isolation.READ_COMMITTED)
    public SupportAttachmentResponse failedOrCommitted(SupportActor actor,UploadTarget target) {
        access.require(actor,target.inquiryId(),true);
        var a=attachments.lock(target.id()).orElseThrow();
        if (!Objects.equals(a.getStorageKey(),target.key())) return null;
        if ("READY".equals(a.getStatus())) return SupportAttachmentResponse.from(a);
        a.fail(); return null;
    }
    // 첨부 미리보기에 필요한 정보를 읽는다.
    @Transactional
    public UploadTarget preview(SupportActor actor,Long inquiryId,Long id) {
        access.activeContent(access.require(actor,inquiryId,false));
        var a=attachments.findById(id).filter(x->x.getInquiryId().equals(inquiryId)).orElseThrow(()->problem(HttpStatus.NOT_FOUND,"첨부를 찾을 수 없습니다."));
        if (!"READY".equals(a.getStatus()) || a.getDeletedAt()!=null || !a.getExpiresAt().isAfter(SupportInquiryPersistenceService.now()))
            throw problem(HttpStatus.GONE,"첨부 보관 기간이 지났습니다.");
        if (actor.operator()) audits.save(new shop.esjh.memoryjar.entity.support.SupportInquiryAudit(inquiryId,actor.authorId(),"ATTACHMENT_VIEWED",SupportInquiryPersistenceService.now()));
        return target(a,true);
    }
    // 파일 삭제 전 대상과 현재 상태를 확인한다.
    @Transactional
    public UploadTarget prepareDelete(Long id) {
        var reference=attachments.findById(id).orElse(null); if (reference==null) return null;
        inquiries.findForUpdate(reference.getInquiryId()).orElseThrow();
        var a=attachments.lock(id).orElseThrow(); var now=SupportInquiryPersistenceService.now();
        if (a.getDeletedAt()!=null || (a.getExpiresAt().isAfter(now) && ("READY".equals(a.getStatus()) || a.getCreatedAt().isAfter(now.minusMinutes(10))))) return null;
        a.fail(); return target(a,false);
    }
    // 삭제 결과를 첨부 기록에 반영한다.
    @Transactional
    public void deleted(UploadTarget target) {
        inquiries.findForUpdate(target.inquiryId()).orElseThrow();
        var a=attachments.lock(target.id()).orElseThrow();
        if (Objects.equals(a.getStorageKey(),target.key())) a.deleted(SupportInquiryPersistenceService.now());
    }
    // 처리할 첨부 대상을 찾는다.
    private UploadTarget target(SupportAttachment a,boolean ready) {
        return new UploadTarget(a.getAttachmentId(),a.getInquiryId(),a.getStorageKey(),a.getExpiresAt(),ready,SupportAttachmentResponse.from(a));
    }
    // 첨부 파일 업로드에 필요한 대상 정보를 나타낸다.
    public record UploadTarget(Long id,Long inquiryId,String key,LocalDateTime expiresAt,boolean ready,SupportAttachmentResponse response) { }
}
