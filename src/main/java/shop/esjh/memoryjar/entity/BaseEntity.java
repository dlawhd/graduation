// 여러 데이터에 공통으로 쓰는 시각과 삭제 표시를 관리한다.
package shop.esjh.memoryjar.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.MappedSuperclass;
import lombok.Getter;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;
import java.time.ZoneId;

@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
@Getter
public abstract class BaseEntity {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    // Soft Delete: 지우는 대신 “삭제 시간”만 찍기
    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    // 행을 보존하고 삭제 시각을 기록한다.
    public void softDelete() {
        this.deletedAt = LocalDateTime.now(KST);
    }

    // 삭제 시각을 기준으로 논리 삭제 여부를 판별한다.
    public boolean isDeleted() {
        return deletedAt != null;
    }

    // 삭제 표시를 해제해 다시 사용할 수 있게 한다.
    public void restore() {
        this.deletedAt = null;
    }

}