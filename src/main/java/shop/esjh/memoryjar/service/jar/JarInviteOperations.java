// 저금통 서비스에서 권한 확인 후 호출하는 초대코드 발급, 조회, 폐기 처리다.
package shop.esjh.memoryjar.service.jar;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import shop.esjh.memoryjar.dto.jar.request.JarInviteCreateRequest;
import shop.esjh.memoryjar.dto.jar.response.JarInviteCreateResponse;
import shop.esjh.memoryjar.dto.jar.response.JarInviteItem;
import shop.esjh.memoryjar.dto.jar.response.JarInviteListResponse;
import shop.esjh.memoryjar.dto.jar.response.JarInviteRevokeResponse;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.entity.jar.JarInvite;
import shop.esjh.memoryjar.repository.jar.JarInviteRepository;
import shop.esjh.memoryjar.service.UserStateRealtimeService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static shop.esjh.memoryjar.service.jar.JarService.KST;
import static shop.esjh.memoryjar.service.jar.JarService.toKstOffsetDateTime;

final class JarInviteOperations {
    // 초대코드 기본 정책
    // 요청값이 비어 있으면 이 기본값을 사용
    private static final int DEFAULT_EXPIRES_HOURS = 24;
    private static final int DEFAULT_MAX_USES = 1;

    private static final int MAX_CODE_ATTEMPTS = 10;
    private static final int CODE_LENGTH = 12;

    private final JarInviteRepository jarInviteRepository;
    private final UserStateRealtimeService userState;

    JarInviteOperations(JarInviteRepository jarInviteRepository, UserStateRealtimeService userState) {
        this.jarInviteRepository = jarInviteRepository;
        this.userState = userState;
    }

    // 멤버 잠금을 잡은 트랜잭션에서 코드 저장과 변경 알림을 순서대로 처리한다.
    JarInviteCreateResponse create(Jar jar, User currentUser, JarInviteCreateRequest request) {
        // 4. 요청값이 비어 있으면 기본값 사용
        int expiresInHours = request.expiresInHours() != null
                ? request.expiresInHours()
                : DEFAULT_EXPIRES_HOURS;

        int maxUses = request.maxUses() != null
                ? request.maxUses()
                : DEFAULT_MAX_USES;

        // 5. 중복되지 않는 초대코드 생성
        String code = generateUniqueInviteCode();

        LocalDateTime now = LocalDateTime.now(KST);

        // 6. 초대장 만들기
        JarInvite invite = JarInvite.builder()
                .jar(jar)
                .createdBy(currentUser)
                .code(code)
                .expiresAt(now.plusHours(expiresInHours))
                .maxUses(maxUses)
                .build();

        JarInvite savedInvite = jarInviteRepository.save(invite);
        userState.invitesChanged(jar.getJarId());

        // 7. 응답 만들기
        return new JarInviteCreateResponse(
                savedInvite.getInviteId(),
                jar.getJarId(),
                savedInvite.getCode(),

                // 프론트 라우팅 규칙이 정해지면 여기는 그 주소로 바꾸면 돼.
                // 지금은 예시 링크 형태만 넣어둘게.
                "/invite/" + savedInvite.getCode(),

                toKstOffsetDateTime(savedInvite.getExpiresAt()),
                savedInvite.getMaxUses(),
                savedInvite.getUsedCount(),
                savedInvite.isAvailable(now),
                toKstOffsetDateTime(savedInvite.getCreatedAt())
        );
    }

    // 한 번 읽은 현재 시각을 목록의 모든 코드에 적용한다.
    JarInviteListResponse list(Long jarId) {
        // 2. 초대코드 목록 조회
        List<JarInvite> invites = jarInviteRepository.findAllByJarIdOrderByCreatedAtDesc(jarId);

        LocalDateTime now = LocalDateTime.now(KST);

        // 3. DTO로 변환
        List<JarInviteItem> items = invites.stream()
                .map(invite -> new JarInviteItem(
                        invite.getInviteId(),
                        invite.getCode(),
                        toKstOffsetDateTime(invite.getExpiresAt()),
                        invite.getRevokedAt() == null ? null : toKstOffsetDateTime(invite.getRevokedAt()),
                        invite.getMaxUses(),
                        invite.getUsedCount(),
                        invite.isAvailable(now),
                        invite.getCreatedBy().getId(),
                        toKstOffsetDateTime(invite.getCreatedAt())
                ))
                .toList();

        return new JarInviteListResponse(items);
    }

    // 폐기와 참여 요청의 경합을 막기 위해 초대코드 조회 잠금을 유지한다.
    JarInviteRevokeResponse revoke(Long jarId, Long inviteId) {
        // 2. 초대코드 찾기
        JarInvite invite = jarInviteRepository.findByIdAndJarIdForUpdate(inviteId, jarId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "초대코드를 찾을 수 없어."
                ));

        // 3. 이미 폐기된 초대코드면 예외
        if (invite.isRevoked()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "이미 폐기된 초대코드야."
            );
        }

        // 4. 폐기 처리
        invite.revoke();
        userState.invitesChanged(jarId);

        // 5. 응답 반환
        return new JarInviteRevokeResponse(
                invite.getInviteId(),
                toKstOffsetDateTime(invite.getRevokedAt())
        );
    }

    // 사용 횟수가 소진된 코드만 삭제할 수 있다.
    void deleteUsed(Long jarId, Long inviteId) {
        JarInvite invite = jarInviteRepository.findByIdAndJarIdForUpdate(inviteId, jarId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "초대코드를 찾을 수 없어요."));
        if (!invite.isExhausted()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "사용이 완료된 초대코드만 삭제할 수 있어요.");
        }
        jarInviteRepository.delete(invite);
        userState.invitesChanged(jarId);
    }

    // 중복되지 않는 초대코드를 만들기 위한 간단한 메서드
    // 매우 드물게 중복이 날 수 있으니 몇 번 시도하다가 안 되면 예외를 던짐
    private String generateUniqueInviteCode() {
        for (int i = 0; i < MAX_CODE_ATTEMPTS; i++) {
            String code = UUID.randomUUID()
                    .toString()
                    .replace("-", "")
                    .substring(0, CODE_LENGTH)
                    .toUpperCase();

            if (jarInviteRepository.findByCode(code).isEmpty()) {
                return code;
            }
        }

        throw new ResponseStatusException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "초대코드 생성에 실패했어. 다시 시도해줘."
        );
    }
}
