// 계정에 접속할 수 없는 사용자를 위한 문의 세션을 발급하고 확인한다.
package shop.esjh.memoryjar.service.support;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.repository.support.SupportGuestSessionRepository;
import shop.esjh.memoryjar.entity.support.SupportGuestSession;
import java.time.Duration;
import java.time.LocalDateTime;

/** 로그인 도움의 세션 발급/조회만 담당한다. 계정 로그인이나 비밀번호 변경 권한은 주지 않는다. */
@Service @RequiredArgsConstructor @Transactional(readOnly = true)
public class SupportGuestService {
    private final SupportGuestSessionRepository sessions;
    private final SupportAccessCrypto crypto;
    private final SupportRateGuard rates;
    // 문의 작성에 사용할 비회원 세션을 발급한다.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public GuestIssue issue(String existingToken, String clientAddress) {
        var existing = find(existingToken);
        if (existing != null) return new GuestIssue(null, existing.getExpiresAt());
        rates.consume("guest-session-global", 1000, Duration.ofHours(1));
        rates.consume("guest-session-ip:" + clientAddress, 60, Duration.ofHours(1));
        String token = crypto.newToken();
        var session = sessions.save(new SupportGuestSession(crypto.hash(token), SupportInquiryPersistenceService.now()));
        return new GuestIssue(token, session.getExpiresAt());
    }
    // 유효한 비회원 문의 세션이 있는지 확인한다.
    public SupportActor require(String token) {
        var session = find(token);
        if (session == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "로그인 도움 문의 조회 시간이 지났습니다. 새 문의를 접수해 주세요.");
        return SupportActor.guest(session.getGuestSessionId());
    }
    // 현재 비회원 세션 상태를 반환한다.
    public GuestStatus status(String token) {
        var s = find(token); return new GuestStatus(s != null, s == null ? null : s.getExpiresAt());
    }
    // 세션 토큰으로 비회원 문의 기록을 찾는다.
    private SupportGuestSession find(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) return null;
        return sessions.findByTokenHashAndExpiresAtAfter(crypto.hash(token), SupportInquiryPersistenceService.now()).orElse(null);
    }
    // 새 비회원 세션 발급 결과를 나타낸다.
    public record GuestIssue(String token, LocalDateTime expiresAt) { }
    // 현재 비회원 문의 세션의 상태를 나타낸다.
    public record GuestStatus(boolean active, LocalDateTime expiresAt) { }
}
