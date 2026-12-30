// 보관함에서 보여 줄 저금통을 찾기 위한 조건을 정리한다.
package shop.esjh.memoryjar.service.jar;

import shop.esjh.memoryjar.dto.jar.response.*;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.enums.jar.JarRole;
import shop.esjh.memoryjar.repository.jar.JarMemberRepository;
import shop.esjh.memoryjar.repository.jar.JarRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

import static shop.esjh.memoryjar.service.jar.JarService.KST;
import static shop.esjh.memoryjar.service.jar.JarService.toKstOffsetDateTime;

/** JarService의 읽기 트랜잭션 안에서 보관함 검색, 일괄 조회와 목록 응답 구성을 담당한다. */
@lombok.RequiredArgsConstructor
final class JarShelfQuery {
    private final JarRepository jarRepository;
    private final JarMemberRepository jarMemberRepository;
    private final JarOpenService jarOpenService;
    private final JarDesignViewService jarDesignViewService;

    /** 전체 보관함을 서버에서 검색하므로 페이지 밖의 저금통도 찾을 수 있다. */
    JarListResponse listMyJars(Long currentUserId, int page, int size, String q, String state, boolean favoritesOnly) {
        String search = q == null ? "" : q.strip();
        if (search.length() > 100 || state == null || !Set.of("ALL", "OPEN", "LOCKED").contains(state)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "검색 조건을 확인해 주세요.");
        }
        String pattern = search.isEmpty() ? "" : "%" + search.toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";

        // page, size는 너무 이상한 값이 들어오지 않게 간단히 보정
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);

        Pageable pageable = PageRequest.of(safePage, safeSize);

        // 내가 active 멤버로 들어가 있는 저금통 목록 가져오기
        Page<Jar> jarPage = pattern.isEmpty() && state.equals("ALL") && !favoritesOnly
                ? jarRepository.findMyJarsByUserId(currentUserId, pageable)
                : jarRepository.searchMyJars(currentUserId, pattern, state, favoritesOnly, LocalDateTime.now(KST), pageable);

        // 현재 페이지에 있는 저금통들만 꺼낸다.
        List<Jar> jars = jarPage.getContent();

        // 현재 페이지에 저금통이 하나도 없으면 추가 조회 없이 빈 목록을 반환한다.
        if (jars.isEmpty()) {
            return new JarListResponse(
                    List.of(),
                    jarPage.getNumber(),
                    jarPage.getSize(),
                    jarPage.getTotalElements(),
                    jarPage.getTotalPages()
            );
        }

        // 현재 페이지에 있는 저금통 ID만 모은다.
        // 예: [1, 2, 3, 4, 5]
        List<Long> jarIds = jars.stream()
                .map(Jar::getJarId)
                .toList();

        // 저금통별 멤버 수를 한 번에 조회한 뒤 Map으로 바꾼다.
        // 예: {1=2, 2=5, 3=1}
        Map<Long, Long> memberCountMap = jarMemberRepository.countActiveMembersByJarIds(jarIds)
                .stream()
                .collect(Collectors.toMap(
                        JarMemberRepository.JarMemberCountView::getJarId,
                        JarMemberRepository.JarMemberCountView::getMemberCount
                ));

        // 저금통별 내 역할을 한 번에 조회한 뒤 Map으로 바꾼다.
        // 예: {1=OWNER, 2=MEMBER, 3=ADMIN}
        var myMemberships = jarMemberRepository.findMyRolesByJarIdsAndUserId(jarIds, currentUserId);
        Map<Long, Boolean> favorites = myMemberships.stream().collect(Collectors.toMap(
                JarMemberRepository.MyJarRoleView::getJarId, JarMemberRepository.MyJarRoleView::getFavorite));
        Map<Long, JarRole> myRoleMap = myMemberships.stream()
                .collect(Collectors.toMap(
                        JarMemberRepository.MyJarRoleView::getJarId,
                        JarMemberRepository.MyJarRoleView::getRole
                ));

        // 현재 페이지 저금통들의 오픈 상태를 한 번에 계산한다.
        // 예전처럼 DTO를 만들 때마다 isOpen(jar)를 호출하면,
        // 저금통 개수만큼 ensureOpenedIfDue()가 실행될 수 있다.
        Set<Long> openedJarIds = resolveOpenedJarIdsForList(jars, jarIds);

        // Optional JarDesign도 한 번에 조회해 목록 카드마다 추가 DB 조회가 발생하지 않게 한다.
        Map<Long, JarDesignResponse> designMap = Optional
                .ofNullable(jarDesignViewService.findByJarIds(jarIds))
                .orElseGet(Map::of);

        // 각 저금통을 목록용 DTO로 변환한다.
        List<JarListItem> items = jars.stream()
                .map(jar -> {
                    Long jarId = jar.getJarId();

                    // 멤버 수가 없으면 0명으로 처리한다.
                    // 정상 상황에서는 active 멤버가 있기 때문에 보통 0은 나오지 않는다.
                    long memberCount = memberCountMap.getOrDefault(jarId, 0L);

                    // 현재 사용자의 역할을 가져온다.
                    JarRole myRole = myRoleMap.get(jarId);

                    // 내가 속한 저금통 목록인데 역할이 없으면 데이터가 꼬인 상황이므로 막는다.
                    if (myRole == null) {
                        throw new ResponseStatusException(
                                HttpStatus.FORBIDDEN,
                                "현재 저금통 멤버가 아니야."
                        );
                    }

                    return new JarListItem(
                            jarId,
                            jar.getName(),
                            jar.getTheme(),
                            jar.getDescription(),
                            Math.toIntExact(memberCount),
                            jar.getMaxMembers(),
                            toKstOffsetDateTime(jar.getOpenAt()),
                            jar.getOpenMode(),
                            jar.getLockLevel(),
                            openedJarIds.contains(jarId),
                            myRole,
                            toKstOffsetDateTime(jar.getUpdatedAt()),
                            designMap.get(jarId), favorites.getOrDefault(jarId, false), jar.getScenery()
                    );
                })
                .toList();

        return new JarListResponse(
                items,
                jarPage.getNumber(),
                jarPage.getSize(),
                jarPage.getTotalElements(),
                jarPage.getTotalPages()
        );
    }

    /*
     * 목록 화면에서 사용할 오픈 상태를 한 번에 계산한다.
     *
     * 핵심 목표:
     * - 이미 열린 저금통은 jar_open_events를 IN 쿼리로 한 번에 확인한다.
     * - 아직 안 열렸고 openAt이 지난 저금통만 보정 오픈 처리를 실행한다.
     * - openAt이 아직 미래인 저금통은 굳이 ensureOpenedIfDue()를 호출하지 않는다.
     *
     * 쉽게 말하면,
     * 저금통 목록 20개를 볼 때 20개 전부 문을 두드리는 게 아니라,
     * 먼저 열린 저금통 목록을 한 번에 확인하고 필요한 것만 처리하는 방식이다.
     */
    private Set<Long> resolveOpenedJarIdsForList(List<Jar> jars, List<Long> jarIds) {
        // 1. 이미 열린 저금통 ID를 한 번에 조회한다.
        // 예: jarIds = [1, 2, 3] 이고 1번만 열렸다면 openedJarIds = [1]
        Set<Long> openedJarIds = new HashSet<>(jarOpenService.findOpenedJarIdSet(jarIds));

        // 2. 현재 시간을 한 번만 구한다.
        // 저금통마다 now를 새로 만들지 않고 같은 기준 시간을 사용한다.
        LocalDateTime now = LocalDateTime.now(KST);

        // 3. 현재 페이지에 있는 저금통들을 하나씩 확인한다.
        for (Jar jar : jars) {
            Long jarId = jar.getJarId();

            // 이미 열린 기록이 있으면 더 확인할 필요가 없다.
            if (openedJarIds.contains(jarId)) {
                continue;
            }

            // 아직 오픈 시간이 미래라면 열릴 수 없으므로 무거운 보정 로직을 건너뛴다.
            if (jar.getOpenAt().isAfter(now)) {
                continue;
            }

            // 오픈 시간이 지났는데 아직 열린 기록이 없다면 기존 보정 로직을 실행한다.
            // ensureOpenedIfDue 내부에서 중복 오픈 방지와 채팅 시스템 메시지 생성을 처리한다.
            if (jarOpenService.ensureOpenedIfDue(jarId)) {
                openedJarIds.add(jarId);
            }
        }

        return openedJarIds;
    }
}
