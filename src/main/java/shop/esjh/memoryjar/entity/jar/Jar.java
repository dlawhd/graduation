// 저금통 정보와 참여 관계 정보를 관리한다.
package shop.esjh.memoryjar.entity.jar;

import shop.esjh.memoryjar.entity.BaseEntity;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.enums.jar.JarLockLevel;
import shop.esjh.memoryjar.enums.jar.JarOpenMode;
import shop.esjh.memoryjar.enums.jar.JarScenery;
import shop.esjh.memoryjar.enums.jar.JarTheme;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "jars")
@SQLDelete(sql = "UPDATE jars SET deleted_at = NOW(), updated_at = NOW() WHERE jar_id = ?")
@SQLRestriction("deleted_at IS NULL")
public class Jar extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "jar_id")
    private Long jarId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "description", length = 255)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "theme", nullable = false, length = 30)
    private JarTheme theme;

    @Enumerated(EnumType.STRING)
    @Column(name = "scenery", length = 30)
    private JarScenery scenery;

    @Column(name = "max_members", nullable = false)
    private int maxMembers;

    @Column(name = "open_at", nullable = false)
    private LocalDateTime openAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "open_mode", nullable = false, length = 30)
    private JarOpenMode openMode;

    @Enumerated(EnumType.STRING)
    @Column(name = "lock_level", nullable = false, length = 30)
    private JarLockLevel lockLevel;

    @Builder
    private Jar(
            User owner,
            String name,
            String description,
            JarTheme theme,
            int maxMembers,
            LocalDateTime openAt,
            JarOpenMode openMode,
            JarLockLevel lockLevel,
            JarScenery scenery
    ) {
        this.scenery = scenery;
        this.owner = owner;
        this.name = name;
        this.description = description;
        this.theme = theme;
        this.maxMembers = maxMembers;
        this.openAt = openAt;
        this.openMode = openMode;
        this.lockLevel = lockLevel;
    }

    // 저금통의 변경 가능한 기본 정보를 갱신한다.
    public void updateInfo(
            String name,
            String description,
            JarTheme theme,
            int maxMembers,
            LocalDateTime openAt,
            JarOpenMode openMode,
            JarLockLevel lockLevel
    ) {
        this.name = name;
        this.description = description;
        this.theme = theme;
        this.maxMembers = maxMembers;
        this.openAt = openAt;
        this.openMode = openMode;
        this.lockLevel = lockLevel;
    }

    // 저금통 기본 설정만 수정하는 메서드
    public void updateSettings(
            String name,
            String description,
            JarTheme theme,
            int maxMembers
    ) {
        this.name = name;
        this.description = description;
        this.theme = theme;
        this.maxMembers = maxMembers;
    }

    /** 저금통에 표시할 풍경을 바꾼다. 기존 테마는 저금통 자체의 장식에 사용한다. */
    public void changeScenery(JarScenery scenery) {
        this.scenery = scenery;
    }

    // 회원이 이 저금통의 방장인지 확인한다.
    public boolean isOwner(Long userId) {
        return owner != null && owner.getId().equals(userId);
    }
}