// 문의 접수와 처리 결과를 외부 파일 전송과 분리해 DB에 기록한다.
package shop.esjh.memoryjar.service.support;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import shop.esjh.memoryjar.dto.support.*;
import shop.esjh.memoryjar.dto.support.SupportInquiryResponse.InquiryPage;
import shop.esjh.memoryjar.entity.support.*;
import shop.esjh.memoryjar.enums.support.SupportInquiryStatus;
import shop.esjh.memoryjar.enums.ai.JarAiGenerationStatus;
import shop.esjh.memoryjar.repository.support.*;
import shop.esjh.memoryjar.repository.ai.*;
import shop.esjh.memoryjar.repository.UserRepository;
import shop.esjh.memoryjar.service.notification.NotificationService;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import static shop.esjh.memoryjar.dto.support.SupportInquiryResponse.*;
import java.util.UUID;

/** 짧은 트랜잭션 안에서 문의를 예약/확정한다. 외부 파일 복사와 삭제는 이 클래스 밖에서 수행한다. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SupportInquiryPersistenceService {
    private final SupportInquiryRepository inquiries;
    private final SupportInquiryAuditRepository audits;
    private final JarDesignDraftRepository drafts;
    private final JarAiGenerationRepository generations;
    private final UserRepository users;
    private final SupportAuthorization authorization;
    private final NotificationService notifications;
    private final SupportRateGuard rates;
    private final SupportMessageRepository messages;
    private final SupportGuestSessionRepository guests;
    private final SupportRateLimitRepository limits;
    private final shop.esjh.memoryjar.service.UserStateRealtimeService userState;
    private static final List<SupportInquiryStatus> SUBMITTED = List.of(SupportInquiryStatus.OPEN,
            SupportInquiryStatus.IN_PROGRESS, SupportInquiryStatus.ANSWERED,
            SupportInquiryStatus.WAITING_USER, SupportInquiryStatus.RESOLVED);

    // 문의 처리 기준 시각을 구한다.
    public static LocalDateTime now() { return LocalDateTime.now(ZoneId.of("Asia/Seoul")); }

    /** 사용자 행과 Draft를 잠가 동시 중복 접수와 시간당 제한 우회를 막는다. 실패 정보는 DB에서만 읽는다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CopyTarget reserve(Long userId, SupportCreateRequest request) {
        if (!Boolean.TRUE.equals(request.shareOriginal())) throw problem(HttpStatus.BAD_REQUEST, "원본 이미지 공유 동의가 필요합니다.");
        LocalDateTime now = now();
        // 일반 접수도 같은 제한 키를 먼저 잡는다. 사용자/Draft 잠금과 순서가 뒤집히지 않는다.
        rates.lock("support-create:user:" + userId);
        users.findByIdForUpdate(userId).orElseThrow(() -> problem(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다."));
        var draft = drafts.findByDraftIdForUpdate(request.draftId()).orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "디자인을 찾을 수 없습니다."));
        if (!draft.isOwner(userId)) throw problem(HttpStatus.NOT_FOUND, "디자인을 찾을 수 없습니다.");
        var generation = generations.findByGenerationIdAndDraft_DraftId(request.generationId(), request.draftId())
                .orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "후보를 찾을 수 없습니다."));
        if (generation.getStatus() != JarAiGenerationStatus.FAILED) throw problem(HttpStatus.CONFLICT, "실패한 후보만 문의할 수 있습니다.");
        var existing = inquiries.findByGenerationId(request.generationId()).orElse(null);
        if (existing != null && existing.isSubmitted()) return new CopyTarget(existing.getInquiryId(), null, null, true);
        if (existing != null && (existing.getStatus() == SupportInquiryStatus.COPYING || existing.getImageDeletedAt() == null))
            throw problem(HttpStatus.CONFLICT, "사진 보관 또는 정리가 진행 중입니다. 잠시 후 다시 확인해 주세요.");
        if (!draft.isActiveAndNotExpired(now) || draft.getOriginalS3DeletedAt() != null)
            throw problem(HttpStatus.GONE, "원본 보관 기간이 지나 새 문의를 접수할 수 없습니다.");
        if (inquiries.countByOwnerIdAndSharingAgreedAtAfter(userId, now.minusHours(1)) >= 10)
            throw problem(HttpStatus.TOO_MANY_REQUESTS, "문의는 한 시간에 10건까지 접수할 수 있습니다.");
        String key = "support-inquiries/" + userId + "/" + UUID.randomUUID() + ".png";
        SupportInquiry ticket;
        if (existing == null) {
            ticket = inquiries.saveAndFlush(SupportInquiry.reserve(userId, generation, request.description().strip(), key, now));
        } else {
            // FAILED 상태도 행 잠금 안에서 바꾼다. 정리 작업은 잠근 뒤 키가 같은지 다시 확인한다.
            ticket = inquiries.findForUpdate(existing.getInquiryId()).orElseThrow();
            ticket.restartCopy(request.description().strip(), draft.getOriginalS3Key(), key, now);
        }
        return new CopyTarget(ticket.getInquiryId(), draft.getOriginalS3Key(), key, false);
    }

    // 공유 이미지 복사 성공을 저장한다.
    @Transactional
    public void completeCopy(Long userId, CopyTarget target) {
        var i = inquiries.findForUpdate(target.inquiryId()).orElseThrow();
        if (!i.getOwnerId().equals(userId) || i.getStatus() != SupportInquiryStatus.COPYING
                || !i.getImageS3Key().equals(target.imageKey()))
            throw problem(HttpStatus.CONFLICT, "접수 상태가 변경되어 사진 보관을 확정하지 못했습니다.");
        i.finishCopy(now());
        audits.save(new SupportInquiryAudit(i.getInquiryId(), userId, "CREATED", now()));
        // 원본 보관과 접수 확정이 성공할 때만 같은 트랜잭션에 알림을 저장한다.
        // 이미 접수된 후보는 completeCopy를 다시 호출하지 않으므로 중복 알림도 만들지 않는다.
        notifications.notifySupportInquiryReceived(authorization.operatorsToNotify(), i.getInquiryId());
        userState.supportChanged(i);
    }

    // 공유 이미지 복사 실패를 저장한다.
    @Transactional
    public void failCopy(CopyTarget target) {
        var i = inquiries.findForUpdate(target.inquiryId()).orElseThrow();
        if (i.getStatus() == SupportInquiryStatus.COPYING && i.getImageS3Key().equals(target.imageKey())) i.failCopy(now());
    }

    // 열람 가능한 문의 상세 정보를 구성한다.
    public SupportInquiryResponse detail(Long userId, Long id, boolean operator) {
        if (operator) authorization.requireOperator(userId);
        var i = ownedOrOperator(userId, id, operator);
        return SupportInquiryResponse.from(i, operator, now());
    }

    // 선택한 초안의 문의 이력을 읽는다.
    public List<SupportInquiryResponse> forDraft(Long userId, Long draftId) {
        if (!drafts.existsByDraftIdAndOwner_Id(draftId, userId)) throw problem(HttpStatus.NOT_FOUND, "디자인을 찾을 수 없습니다.");
        return inquiries.findByOwnerIdAndDraftIdOrderByInquiryIdDesc(userId, draftId, PageRequest.of(0, 200))
                .stream().map(i -> SupportInquiryResponse.from(i, false, now())).toList();
    }

    private static final List<SupportInquiryStatus> PENDING = List.of(SupportInquiryStatus.OPEN, SupportInquiryStatus.IN_PROGRESS);
    private static final List<SupportInquiryStatus> COMPLETED = List.of(SupportInquiryStatus.ANSWERED, SupportInquiryStatus.RESOLVED);

    /** 전체 건수와 현재 페이지를 같은 스냅샷에서 읽고, 본문은 화면에 표시할 12건만 조회한다. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public OperatorPage operatorInbox(Long userId, Long before, SupportInquiryStatus status, InboxFilter filter) {
        authorization.requireOperator(userId);
        if (before != null && before <= 0) throw problem(HttpStatus.BAD_REQUEST, "페이지 번호가 올바르지 않습니다.");
        if (status != null && (!SUBMITTED.contains(status) || filter != InboxFilter.ALL))
            throw problem(HttpStatus.BAD_REQUEST, "문의 상태를 확인해 주세요.");

        var statuses = switch (filter) {
            case PENDING -> PENDING;
            case COMPLETED -> COMPLETED;
            default -> status == null ? SUBMITTED : List.of(status);
        };
        var rows = inquiries.operatorRows(userId, statuses.stream().map(Enum::name).toList(),
                before == null ? Long.MAX_VALUE : before, filter == InboxFilter.UNREAD);
        var ids = rows.stream().limit(12).map(row -> row.getTicketId()).toList();
        Map<Long, String> badges = new LinkedHashMap<>();
        rows.stream().limit(12).filter(row -> row.getBadge() != null)
                .forEach(row -> badges.put(row.getTicketId(), row.getBadge()));
        var timestamp = now();
        var items = inquiries.findAllById(ids).stream()
                .sorted(java.util.Comparator.comparing(SupportInquiry::getInquiryId).reversed())
                .map(i -> SupportInquiryResponse.from(i, false, timestamp)).toList();

        long all = 0, unread = 0, pending = 0, completed = 0;
        for (var group : inquiries.operatorGroups(userId, SUBMITTED.stream().map(Enum::name).toList())) {
            var state = SupportInquiryStatus.valueOf(group.getState());
            all += group.getTotal();
            unread += group.getUnread();
            if (PENDING.contains(state)) pending += group.getTotal();
            if (COMPLETED.contains(state)) completed += group.getTotal();
        }
        return new OperatorPage(items, rows.size() > 12 ? ids.get(11) : null, badges,
                new InboxCounts(all, unread, pending, completed));
    }

    // 조건에 맞는 문의 목록을 읽는다.
    public InquiryPage list(Long userId, Long before, SupportInquiryStatus status, boolean operator) {
        if (operator) authorization.requireOperator(userId);
        long cursor = before == null ? Long.MAX_VALUE : before;
        if (cursor <= 0) throw problem(HttpStatus.BAD_REQUEST, "페이지 번호가 올바르지 않습니다.");
        if (operator && status != null && !SUBMITTED.contains(status)) throw problem(HttpStatus.BAD_REQUEST, "문의 상태를 확인해 주세요.");
        List<SupportInquiry> rows = operator
                ? inquiries.findByInquiryIdLessThanAndStatusInOrderByInquiryIdDesc(cursor,
                    status == null ? SUBMITTED : List.of(status), PageRequest.of(0, 13))
                : inquiries.findByOwnerIdAndInquiryIdLessThanOrderByInquiryIdDesc(userId, cursor, PageRequest.of(0, 13));
        var visible = rows.stream().limit(12).map(i -> SupportInquiryResponse.from(i, false, now())).toList();
        return new InquiryPage(visible, rows.size() > 12 ? visible.get(11).inquiryId() : null);
    }

    /** 내 문의는 본인 기록만 5건씩 조회하고, 검색에는 보관 기간 내의 제목과 본문만 사용한다. */
    @Transactional(readOnly = true)
    public SupportInquiryResponse.NumberedPage listOwnedPage(Long userId, int page, String query, Sort.Direction direction) {
        int pageSize = 5;
        if (page < 1 || page - 1 > Integer.MAX_VALUE / pageSize)
            throw problem(HttpStatus.BAD_REQUEST, "페이지 번호가 올바르지 않습니다.");
        String keyword = query == null ? "" : query.strip();
        if (keyword.length() > 100) throw problem(HttpStatus.BAD_REQUEST, "검색어는 100자 이내로 입력해 주세요.");
        var viewedAt = now();
        var pagination = PageRequest.of(page - 1, pageSize, Sort.by(direction, "inquiryId"));
        var rows = keyword.isEmpty()
                ? inquiries.findByOwnerId(userId, pagination)
                : inquiries.searchOwnedContent(userId, keyword, viewedAt, pagination);
        var items = rows.map(inquiry -> SupportInquiryResponse.from(inquiry, false, viewedAt)).getContent();
        return new SupportInquiryResponse.NumberedPage(items, rows.getTotalPages());
    }

    /** 운영자는 이미지를 명시적으로 열 때만 짧은 수명 URL을 받고 열람 이력이 남는다. */
    @Transactional
    public ImageTarget image(Long userId, Long id, boolean operator) {
        if (operator) authorization.requireOperator(userId);
        var i = ownedOrOperator(userId, id, operator);
        LocalDateTime now = now();
        if (!i.isSubmitted() || i.getImageS3Key() == null || i.getImageExpiresAt() == null
                || i.getImageDeletedAt() != null || !i.getImageExpiresAt().isAfter(now))
            throw problem(HttpStatus.GONE, "사진 보관 기간이 지났거나 아직 접수되지 않았습니다.");
        if (operator) audits.save(new SupportInquiryAudit(id, userId, "IMAGE_VIEWED", now));
        return new ImageTarget(i.getImageS3Key(), i.getImageExpiresAt());
    }

    // 운영자가 검토를 시작한 사실을 기록한다.
    @Transactional
    public SupportInquiryResponse review(Long operatorId, Long id) {
        authorization.requireOperator(operatorId);
        var i = inquiries.findForUpdate(id).orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "문의를 찾을 수 없습니다."));
        requireEditable(i);
        if (i.getStatus() == SupportInquiryStatus.OPEN) {
            i.startReview(now());
            audits.save(new SupportInquiryAudit(id, operatorId, "REVIEW_STARTED", now()));
            userState.supportChanged(i);
        }
        return SupportInquiryResponse.from(i, true, now());
    }

    /** 답변과 알림을 같은 트랜잭션에 저장한다. 이미 답변한 문의는 다시 저장하거나 알리지 않는다. */
    @Transactional
    public SupportInquiryResponse reply(Long operatorId, Long id, String text) {
        authorization.requireOperator(operatorId);
        var i = inquiries.findForUpdate(id).orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "문의를 찾을 수 없습니다."));
        if (i.getReply() != null || i.getStatus() == SupportInquiryStatus.RESOLVED)
            throw problem(HttpStatus.CONFLICT, "이미 답변했거나 해결된 문의입니다. 추가 대화를 이용해 주세요.");
        requireEditable(i);
        i.answer(text.strip(), now());
        messages.save(new SupportMessage(id, operatorId, "OPERATOR", text.strip(), null, false, now()));
        audits.save(new SupportInquiryAudit(id, operatorId, "REPLIED", now()));
        if (i.getOwnerId() != null) notifications.notifySupportReplied(users.getReferenceById(i.getOwnerId()), id);
        userState.supportChanged(i);
        return SupportInquiryResponse.from(i, true, now());
    }

    // 변경이 허용된 상태인지 확인한다.
    private void requireEditable(SupportInquiry i) {
        if (!i.isSubmitted() || !i.getContentExpiresAt().isAfter(now()))
            throw problem(HttpStatus.CONFLICT, "접수되지 않았거나 문의 보관 기간이 지났습니다.");
    }

    // 작성자 또는 운영자만 문의에 접근하도록 검사한다.
    private SupportInquiry ownedOrOperator(Long userId, Long id, boolean operator) {
        var i = inquiries.findById(id).orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "문의를 찾을 수 없습니다."));
        if (!operator && !java.util.Objects.equals(i.getOwnerId(), userId)) throw problem(HttpStatus.NOT_FOUND, "문의를 찾을 수 없습니다.");
        return i;
    }

    /** S3 삭제 후보는 다시 잠가 검사한다. 불명확한 복사는 SDK 제한 120초보다 긴 10분 뒤 정리한다. */
    @Transactional
    public ImageTarget prepareDelete(Long id) {
        var i = inquiries.findForUpdate(id).orElseThrow();
        LocalDateTime now = now();
        if (i.getImageS3Key() == null || i.getImageExpiresAt() == null || i.getImageDeletedAt() != null) return null;
        if (!i.isSubmitted() && !i.getUpdatedAt().isAfter(now.minusMinutes(10))) {
            if (i.getStatus() == SupportInquiryStatus.COPYING) i.failCopy(now);
            return new ImageTarget(i.getImageS3Key(), i.getImageExpiresAt());
        }
        return i.getImageExpiresAt().isAfter(now) ? null : new ImageTarget(i.getImageS3Key(), i.getImageExpiresAt());
    }

    // 공유 파일 삭제 결과를 반영한다.
    @Transactional
    public void deleted(Long id, String key) {
        var i = inquiries.findForUpdate(id).orElseThrow();
        if (i.getImageS3Key().equals(key)) i.markImageDeleted(now());
    }

    // 보관 기한이 지난 본문을 지운다.
    @Transactional
    public void redact(Long id) {
        var i = inquiries.findForUpdate(id).orElseThrow();
        if (!i.getContentExpiresAt().isAfter(now())) {
            i.redactContent(now()); messages.redactByInquiryId(id);
        }
    }

    // 기한을 넘긴 감사 기록을 지운다.
    @Transactional
    public void purgeAudits() {
        audits.deleteExpiredBatch(now().minusDays(90));
        guests.expire(now()); limits.purge(now().minusDays(2));
    }

    // 문의 처리 오류를 구성한다.
    private static ResponseStatusException problem(HttpStatus status, String message) { return new ResponseStatusException(status, message); }
    // 공유를 위해 복사할 파일 정보를 나타낸다.
    public record CopyTarget(Long inquiryId, String sourceKey, String imageKey, boolean alreadySubmitted) { }
    // 문의에 연결된 이미지의 저장 정보를 나타낸다.
    public record ImageTarget(String key, LocalDateTime expiresAt) { }
}
