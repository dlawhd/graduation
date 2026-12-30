// 저금통 정보와 참여 관계 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.jar;

import shop.esjh.memoryjar.entity.jar.Jar;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface JarRepository extends JpaRepository<Jar, Long> {

    // Entity를 미리 로딩하지 않아 잠금 조회 때 오래된 1차 캐시 값을 재사용하지 않게 한다.
    @Query("select j.openAt as openAt, j.openMode as openMode, j.lockLevel as lockLevel from Jar j where j.jarId = :jarId")
    Optional<OpenPolicyView> findOpenPolicy(@Param("jarId") Long jarId);

    // 개봉 조건에 필요한 시각과 잠금 정보를 나타낸다.
    interface OpenPolicyView {
        // 예정된 개봉 시각을 반환한다.
        LocalDateTime getOpenAt();
        // 저금통을 여는 방식을 반환한다.
        shop.esjh.memoryjar.enums.jar.JarOpenMode getOpenMode();
        // 설정한 잠금 수준을 반환한다.
        shop.esjh.memoryjar.enums.jar.JarLockLevel getLockLevel();
    }

    // 삭제되지 않은 저금통 1개 찾기
    // Jar 엔티티에 @SQLRestriction("deleted_at IS NULL")가 붙어 있으면 soft delete 된 데이터는 자동으로 제외.
    Optional<Jar> findByJarId(Long jarId);

    // 저금통 상세 조회용
    // owner를 같이 가져오면 나중에 service / dto 변환할 때 추가 조회가 줄어들 수 있음
    @Query("""
            select j
            from Jar j
            join fetch j.owner
            where j.jarId = :jarId
            """)
    Optional<Jar> findDetailByJarId(@Param("jarId") Long jarId);

    // 페이지를 나누기 전에 개인 즐겨찾기를 최신순으로 올리고, 나머지는 기존 저금통 수정순을 따른다.
    String SHELF_ORDER = " order by case when jm.favorite = true then 0 else 1 end,"
            + " jm.favoritedAt desc nulls last, j.updatedAt desc, j.jarId desc";

    // 내가 속한 저금통 목록 조회
    @Query(
            value = """
                    select j
                    from JarMember jm
                    join jm.jar j
                    where jm.user.id = :userId
                      and jm.deletedAt is null
                    """ + SHELF_ORDER,
            countQuery = """
                    select count(j)
                    from JarMember jm
                    join jm.jar j
                    where jm.user.id = :userId
                      and jm.deletedAt is null
                    """
    )
    Page<Jar> findMyJarsByUserId(@Param("userId") Long userId, Pageable pageable);

    // 페이지를 자르기 전에 현재 멤버의 전체 보관함에 조건을 적용한다.
    String SHELF_FILTER = """
            from JarMember jm join jm.jar j
            where jm.user.id = :userId and jm.deletedAt is null
              and (:q = '' or lower(j.name) like :q escape '!')
              and (:favoritesOnly = false or jm.favorite = true)
              and (:state = 'ALL'
                or (:state = 'OPEN' and (j.openAt <= :now or exists (select e from JarOpenEvent e where e.jar = j)))
                or (:state = 'LOCKED' and j.openAt > :now and not exists (select e from JarOpenEvent e where e.jar = j)))
            """;
    // 참여 중인 저금통을 검색어, 개봉 상태, 즐겨찾기 조건으로 좁혀 페이지로 읽는다.
    @Query(value = "select j " + SHELF_FILTER + SHELF_ORDER,
           countQuery = "select count(j) " + SHELF_FILTER)
    Page<Jar> searchMyJars(@Param("userId") Long userId, @Param("q") String q,
            @Param("state") String state, @Param("favoritesOnly") boolean favoritesOnly,
            @Param("now") LocalDateTime now, Pageable pageable);

    //joinByInvite()용 저금통 잠금 조회
    // 왜 잠그냐?
    // 동시에 여러 사람이 초대코드로 들어올 때 둘 다 "아직 자리 있네?"라고 보면 정원 초과가 날 수 있음
    // 그래서 정원 체크 직전에 저금통 row를 잠그는 용도로 쓸 수 있음
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select j
            from Jar j
            where j.jarId = :jarId
            """)
    Optional<Jar> findByJarIdForUpdate(@Param("jarId") Long jarId);

    // 개봉 시각이 지났지만 개봉 기록이 없는 저금통을 마지막 조회 지점부터 찾는다.
    @Query("""
            select new shop.esjh.memoryjar.repository.jar.DueJar(j.jarId, j.openAt)
            from Jar j
            where j.openAt <= :now
              and (:afterTime is null or j.openAt > :afterTime
                   or (j.openAt = :afterTime and j.jarId > :afterId))
              and not exists (select 1 from JarOpenEvent e where e.jar = j)
            order by j.openAt, j.jarId
            """)
    List<DueJar> findDueJarsWithoutOpenEvent(@Param("now") LocalDateTime now,
            @Param("afterTime") LocalDateTime afterTime, @Param("afterId") long afterId, Pageable limit);

    /*
     * 조회 시점 보정 오픈 전에 해당 저금통의 오픈 시간이 지났는지만 가볍게 확인한다.
     * 아직 미래인 저금통까지 비관적 잠금과 REQUIRES_NEW 트랜잭션에 진입하지 않도록 하는 빠른 검사다.
     */
    boolean existsByJarIdAndOpenAtLessThanEqual(Long jarId, LocalDateTime now);

    // OWNER 체크할 때 간단하게 쓸 수 있는 메서드
    //  예: 저금통 삭제, owner 전용 기능
    boolean existsByJarIdAndOwner_Id(Long jarId, Long ownerId);
}
