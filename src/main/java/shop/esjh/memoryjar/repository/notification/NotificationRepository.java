// 회원별 알림과 읽음 상태 관련 기록을 조회하고 저장한다.
package shop.esjh.memoryjar.repository.notification;

import shop.esjh.memoryjar.entity.notification.Notification;
import shop.esjh.memoryjar.enums.notification.NotificationType;
import java.util.Collection;
import jakarta.transaction.Transactional;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    // 내 알림 목록을 페이지 형태로 조회하는 메서드
    Page<Notification> findByUser_IdAndDeletedAtIsNull(Long userId, Pageable pageable);

    // 삭제된 항목과 제외 대상 유형을 빼고 회원의 알림을 조회한다.
    Page<Notification> findByUser_IdAndDeletedAtIsNullAndTypeNotIn(
            Long userId, Collection<NotificationType> excludedTypes, Pageable pageable);

    // 알림 유형별 미확인 건수를 나타낸다.
    interface UnreadByType {
        // 알림을 구분하는 유형을 반환한다.
        NotificationType getType();
        // 유형별 알림 수를 반환한다.
        long getTotal();
    }

    /** 헤더의 알림과 문의 배지를 같은 DB 스냅샷에서 집계한다. */
    @Query("""
            select n.type as type, count(n) as total
            from Notification n
            where n.user.id = :userId and n.isRead = false and n.deletedAt is null
            group by n.type
            """)
    List<UnreadByType> countUnreadByType(Long userId);

    /** 같은 문의에 여러 알림이 쌓여도 운영 배지는 문의 하나로 센다. */
    @Query(value = """
            select count(distinct json_value(payload_json, '$.inquiryId'))
            from notifications
            where user_id = :userId and is_read = false and deleted_at is null
              and type in ('SUPPORT_INQUIRY_RECEIVED','SUPPORT_FOLLOWED_UP')
            """, nativeQuery = true)
    long countUnreadOperatorTickets(Long userId);

    /** 상세 조회 이후 도착한 메시지까지 읽음 처리하지 않도록 조회 시점의 마지막 번호를 보낸다. */
    @Query(value = """
            select coalesce(max(notification_id), 0) from notifications
            where user_id = :userId and is_read = false and deleted_at is null
              and type in ('SUPPORT_INQUIRY_RECEIVED','SUPPORT_FOLLOWED_UP')
              and json_value(payload_json, '$.inquiryId') = :inquiryId
            """, nativeQuery = true)
    long lastUnreadOperatorNotification(Long userId, Long inquiryId);

    // 안 읽은 알림 개수를 세는 메서드
    long countByUser_IdAndIsReadFalseAndDeletedAtIsNull(Long userId);

    // "내 알림 1개"를 찾는 메서드
    Optional<Notification> findByNotificationIdAndUser_IdAndDeletedAtIsNull(Long notificationId, Long userId);

    /** 같은 문의를 가리키는 내 미확인 알림만 읽음 처리한다. */
    @Modifying
    @Query(value = """
            update notifications
               set is_read = true, read_at = :now
             where user_id = :userId and is_read = false and deleted_at is null
               and notification_id <= :throughId
               and json_value(payload_json, '$.inquiryId') = :inquiryId
               and ((:operator = true and type in ('SUPPORT_INQUIRY_RECEIVED', 'SUPPORT_FOLLOWED_UP'))
                 or (:operator = false and type = 'SUPPORT_REPLIED'))
            """, nativeQuery = true)
    int markSupportInquiryAsRead(Long userId, Long inquiryId, boolean operator, LocalDateTime now, long throughId);

    // 해당 문의에 연결된 알림을 읽음으로 바꾼다.
    default int markSupportInquiryAsRead(Long userId, Long inquiryId, boolean operator, LocalDateTime now) {
        return markSupportInquiryAsRead(userId, inquiryId, operator, now, Long.MAX_VALUE);
    }

    /** 열린 저금통, 쪽지 또는 화면에 펼쳐진 댓글과 일치하는 내 알림만 처리한다. */
    @Modifying
    @Query(value = """
            update notifications
               set is_read = true, read_at = :now
             where user_id = :userId and jar_id = :jarId and is_read = false and deleted_at is null
               and ((:noteId = 0 and type = 'JAR_MEMBER_JOINED')
                 or (:noteId > 0 and json_value(payload_json, '$.noteId') = :noteId
                     and (type = 'NOTE_REACTED'
                       or (type in ('NOTE_COMMENTED', 'COMMENT_REPLIED')
                           and json_value(payload_json, '$.commentId') in (:commentIds)))))
            """, nativeQuery = true)
    int markJarTargetAsRead(Long userId, long jarId, long noteId, List<Long> commentIds, LocalDateTime now);

    /** 종 모양의 전체 읽음은 문의 배지에 영향을 주지 않는다. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Notification n set n.isRead = true, n.readAt = :now
            where n.user.id = :userId and n.isRead = false and n.deletedAt is null
              and n.type not in :excludedTypes
            """)
    int markBellAsRead(Long userId, LocalDateTime now, Collection<NotificationType> excludedTypes);

    // 내 안 읽은 알림을 한 번에 전부 읽음 처리하는 메서드
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Transactional
    @Query("""
            update Notification n
               set n.isRead = true,
                   n.readAt = :now
             where n.user.id = :userId
               and n.isRead = false
               and n.deletedAt is null
            """)
    int markAllAsRead(Long userId, LocalDateTime now);

    /** 읽음 여부와 무관하게 사용자가 이미 삭제한 알림만 유예 기간 뒤 물리 삭제한다. */
    @Transactional
    @Modifying
    @Query(value = """
            DELETE FROM notifications WHERE deleted_at < :cutoff
            ORDER BY deleted_at, notification_id LIMIT 500
            """, nativeQuery = true)
    int deleteRemovedBatch(@Param("cutoff") LocalDateTime cutoff);
}
