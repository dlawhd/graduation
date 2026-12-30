// NotificationRepository의 동작을 확인한다.
package shop.esjh.memoryjar.repository.notification;

import shop.esjh.memoryjar.config.JpaAuditConfig;
import shop.esjh.memoryjar.entity.User;
import shop.esjh.memoryjar.entity.jar.Jar;
import shop.esjh.memoryjar.entity.notification.Notification;
import shop.esjh.memoryjar.enums.notification.NotificationType;
import shop.esjh.memoryjar.model.notification.NotificationPayload;
import shop.esjh.memoryjar.repository.support.AbstractMariaDbRepositoryTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=none")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(JpaAuditConfig.class)
class NotificationRepositoryTest extends AbstractMariaDbRepositoryTest {

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private shop.esjh.memoryjar.repository.support.SupportInquiryRepository inquiries;

    // row.getBadge() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void inboxCountsTicketsAndKeepsLateMessagesUnreadForEachOperator() {
        var user = saveUser("inbox-owner", "owner@example.com", "owner");
        var other = saveUser("inbox-other", "other@example.com", "other");
        var now = LocalDateTime.now();
        var ticket = inquiries.saveAndFlush(shop.esjh.memoryjar.entity.support.SupportInquiry.openGeneral(
                user.getId(), null, shop.esjh.memoryjar.enums.support.SupportCategory.OTHER,
                "문의", "내용", "inbox-test", "a".repeat(64), null, null, null, null, null, now));
        var id = ticket.getInquiryId();
        var data = new NotificationPayload(null, null, null, null, "operator", null, id);
        saveNotification(user, null, NotificationType.SUPPORT_INQUIRY_RECEIVED, data);
        saveNotification(other, null, NotificationType.SUPPORT_INQUIRY_RECEIVED, data);
        var states = List.of("OPEN");
        var viewer = user.getId();
        assertThat(inquiries.operatorRows(viewer, states, Long.MAX_VALUE, true)).singleElement()
                .satisfies(row -> assertThat(row.getBadge()).isEqualTo("NEW"));
        long through = notificationRepository.lastUnreadOperatorNotification(viewer, id);
        saveNotification(user, null, NotificationType.SUPPORT_FOLLOWED_UP, data);
        assertThat(notificationRepository.countUnreadOperatorTickets(viewer)).isEqualTo(1);
        assertThat(inquiries.operatorGroups(viewer, states)).singleElement().satisfies(group -> {
            assertThat(group.getTotal()).isEqualTo(1);
            assertThat(group.getUnread()).isEqualTo(1);
            assertThat(group.getState()).isEqualTo("OPEN");
        });
        assertThat(notificationRepository.markSupportInquiryAsRead(viewer, id, true, now, through)).isEqualTo(1);
        assertThat(inquiries.operatorRows(viewer, states, Long.MAX_VALUE, true)).singleElement()
                .satisfies(row -> assertThat(row.getBadge()).isEqualTo("MESSAGE"));
        assertThat(inquiries.operatorRows(viewer, states, id, true)).isEmpty();
        assertThat(notificationRepository.markSupportInquiryAsRead(viewer, id, true, now)).isEqualTo(1);
        assertThat(inquiries.operatorRows(viewer, states, Long.MAX_VALUE, true)).isEmpty();
        assertThat(inquiries.operatorRows(other.getId(), states, Long.MAX_VALUE, true)).hasSize(1);
        assertThat(inquiries.operatorRows(viewer, states, Long.MAX_VALUE, false)).hasSize(1);
    }

    @Test
    void marksOnlyNotificationsForOpenedJarNoteAndVisibleComment() {
        var user = saveUser("jar-reader", "jar-reader@example.com", "reader");
        var other = saveUser("jar-other", "jar-other@example.com", "other");
        var jar = saveJar(user, "jar-read-target", LocalDateTime.now().plusDays(1));
        var anotherJar = saveJar(user, "jar-read-other", LocalDateTime.now().plusDays(1));
        var target = payload(jar.getJarId(), 10L, 20L, other, null);
        saveNotification(user, jar, NotificationType.JAR_MEMBER_JOINED, target);
        saveNotification(user, jar, NotificationType.NOTE_REACTED, target);
        saveNotification(user, jar, NotificationType.NOTE_COMMENTED, target);
        saveNotification(user, jar, NotificationType.COMMENT_REPLIED, payload(jar.getJarId(), 10L, 21L, other, null));
        saveNotification(user, jar, NotificationType.NOTE_REACTED, payload(jar.getJarId(), 11L, null, other, null));
        saveNotification(user, anotherJar, NotificationType.JAR_MEMBER_JOINED, target);
        saveNotification(other, jar, NotificationType.NOTE_COMMENTED, target);
        flushAndClear();

        var now = LocalDateTime.now();
        assertThat(notificationRepository.markJarTargetAsRead(user.getId(), jar.getJarId(), 0L, java.util.List.of(0L), now)).isEqualTo(1);
        assertThat(notificationRepository.markJarTargetAsRead(user.getId(), jar.getJarId(), 10L, java.util.List.of(20L), now)).isEqualTo(2);
        assertThat(notificationRepository.markJarTargetAsRead(user.getId(), jar.getJarId(), 10L, java.util.List.of(20L), now)).isZero();
        assertThat(notificationRepository.countByUser_IdAndIsReadFalseAndDeletedAtIsNull(user.getId())).isEqualTo(3);
        assertThat(notificationRepository.markJarTargetAsRead(user.getId(), jar.getJarId(), 10L, java.util.List.of(21L), now)).isEqualTo(1);
        assertThat(notificationRepository.countByUser_IdAndIsReadFalseAndDeletedAtIsNull(other.getId())).isEqualTo(1);
    }

    @Test
    void marksOnlyNotificationsForViewedInquiryAndCurrentRecipient() {
        var user = saveUser("support-reader", "support-reader@example.com", "reader");
        var other = saveUser("other-reader", "other-reader@example.com", "other");
        var target = new NotificationPayload(null, null, null, null, "operator", null, 10L);
        var separate = new NotificationPayload(null, null, null, null, "operator", null, 11L);
        saveNotification(user, null, NotificationType.SUPPORT_REPLIED, target);
        saveNotification(user, null, NotificationType.SUPPORT_REPLIED, separate);
        saveNotification(user, null, NotificationType.SUPPORT_INQUIRY_RECEIVED, target);
        saveNotification(other, null, NotificationType.SUPPORT_REPLIED, target);
        flushAndClear();

        var now = LocalDateTime.now();
        assertThat(notificationRepository.markSupportInquiryAsRead(user.getId(), 10L, false, now)).isEqualTo(1);
        assertThat(notificationRepository.markSupportInquiryAsRead(user.getId(), 10L, false, now)).isZero();
        assertThat(notificationRepository.countByUser_IdAndIsReadFalseAndDeletedAtIsNull(user.getId())).isEqualTo(2);
        assertThat(notificationRepository.markSupportInquiryAsRead(user.getId(), 10L, true, now)).isEqualTo(1);
        assertThat(notificationRepository.countByUser_IdAndIsReadFalseAndDeletedAtIsNull(user.getId())).isEqualTo(1);
        assertThat(notificationRepository.countByUser_IdAndIsReadFalseAndDeletedAtIsNull(other.getId())).isEqualTo(1);
    }

    @Test
    @DisplayName("findByUser_IdAndDeletedAtIsNull은 현재 사용자의 삭제되지 않은 알림만 조회한다")
    void findByUserIdAndDeletedAtIsNull_returnsOnlyActiveNotificationsForUser() {
        User user = saveUser("notification-list-user", "notification-list-user@example.com", "user");
        User otherUser = saveUser("notification-list-other", "notification-list-other@example.com", "other");
        Jar jar = saveJar(user, "notification-list-jar", LocalDateTime.now().plusDays(1));

        Notification olderNotification = saveNotification(
                user,
                jar,
                NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 1L, 10L, otherUser, null)
        );
        Notification newerNotification = saveNotification(
                user,
                jar,
                NotificationType.NOTE_REACTED,
                payload(jar.getJarId(), 2L, null, otherUser, "LOVE")
        );
        saveNotification(otherUser, jar, NotificationType.JAR_MEMBER_JOINED,
                payload(jar.getJarId(), null, null, user, null));

        Notification deletedNotification = saveNotification(
                user,
                jar,
                NotificationType.COMMENT_REPLIED,
                payload(jar.getJarId(), 3L, 30L, otherUser, null)
        );
        notificationRepository.delete(deletedNotification);

        flushAndClear();

        Page<Notification> result = notificationRepository.findByUser_IdAndDeletedAtIsNull(
                user.getId(),
                PageRequest.of(0, 10, Sort.by(
                        Sort.Order.desc("createdAt"),
                        Sort.Order.desc("notificationId")
                ))
        );

        assertThat(result.getContent())
                .extracting(Notification::getNotificationId)
                .containsExactly(newerNotification.getNotificationId(), olderNotification.getNotificationId());
    }

    @Test
    @DisplayName("countByUser_IdAndIsReadFalseAndDeletedAtIsNull은 읽지 않은 활성 알림만 센다")
    void countUnread_countsOnlyUnreadActiveNotifications() {
        User user = saveUser("notification-count-user", "notification-count-user@example.com", "user");
        User otherUser = saveUser("notification-count-other", "notification-count-other@example.com", "other");
        Jar jar = saveJar(user, "notification-count-jar", LocalDateTime.now().plusDays(1));

        saveNotification(user, jar, NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 1L, 10L, otherUser, null));
        saveNotification(user, jar, NotificationType.NOTE_REACTED,
                payload(jar.getJarId(), 2L, null, otherUser, "SMILE"));

        Notification readNotification = saveNotification(user, jar, NotificationType.COMMENT_REPLIED,
                payload(jar.getJarId(), 3L, 30L, otherUser, null));
        readNotification.markAsRead(LocalDateTime.now());

        Notification deletedNotification = saveNotification(user, jar, NotificationType.JAR_MEMBER_JOINED,
                payload(jar.getJarId(), null, null, otherUser, null));
        notificationRepository.delete(deletedNotification);

        saveNotification(otherUser, jar, NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 4L, 40L, user, null));

        flushAndClear();

        assertThat(notificationRepository.countByUser_IdAndIsReadFalseAndDeletedAtIsNull(user.getId()))
                .isEqualTo(2);
    }

    @Test
    @DisplayName("findByNotificationIdAndUser_IdAndDeletedAtIsNull은 알림 소유자가 맞는 경우만 조회한다")
    void findByNotificationIdAndUserId_returnsOnlyOwnedActiveNotification() {
        User user = saveUser("notification-find-user", "notification-find-user@example.com", "user");
        User otherUser = saveUser("notification-find-other", "notification-find-other@example.com", "other");
        Jar jar = saveJar(user, "notification-find-jar", LocalDateTime.now().plusDays(1));

        Notification notification = saveNotification(user, jar, NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 1L, 10L, otherUser, null));

        flushAndClear();

        assertThat(notificationRepository.findByNotificationIdAndUser_IdAndDeletedAtIsNull(
                notification.getNotificationId(),
                user.getId()
        )).isPresent();
        assertThat(notificationRepository.findByNotificationIdAndUser_IdAndDeletedAtIsNull(
                notification.getNotificationId(),
                otherUser.getId()
        )).isEmpty();
    }

    @Test
    @DisplayName("findByNotificationIdAndUser_IdAndDeletedAtIsNull은 soft delete 된 알림을 제외한다")
    void findByNotificationIdAndUserId_excludesSoftDeletedNotification() {
        User user = saveUser("notification-delete-user", "notification-delete-user@example.com", "user");
        User actor = saveUser("notification-delete-actor", "notification-delete-actor@example.com", "actor");
        Jar jar = saveJar(user, "notification-delete-jar", LocalDateTime.now().plusDays(1));

        Notification notification = saveNotification(user, jar, NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 1L, 10L, actor, null));
        notificationRepository.delete(notification);

        flushAndClear();

        assertThat(notificationRepository.findByNotificationIdAndUser_IdAndDeletedAtIsNull(
                notification.getNotificationId(),
                user.getId()
        )).isEmpty();
    }

    @Test
    @DisplayName("markAllAsRead는 현재 사용자의 읽지 않은 활성 알림만 읽음 처리한다")
    void markAllAsRead_marksOnlyCurrentUsersUnreadActiveNotifications() {
        User user = saveUser("notification-read-all-user", "notification-read-all-user@example.com", "user");
        User otherUser = saveUser("notification-read-all-other", "notification-read-all-other@example.com", "other");
        Jar jar = saveJar(user, "notification-read-all-jar", LocalDateTime.now().plusDays(1));

        Notification unreadOne = saveNotification(user, jar, NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 1L, 10L, otherUser, null));
        Notification unreadTwo = saveNotification(user, jar, NotificationType.NOTE_REACTED,
                payload(jar.getJarId(), 2L, null, otherUser, "CHEER"));

        LocalDateTime oldReadAt = LocalDateTime.of(2026, 4, 16, 12, 30);
        Notification alreadyRead = saveNotification(user, jar, NotificationType.COMMENT_REPLIED,
                payload(jar.getJarId(), 3L, 30L, otherUser, null));
        alreadyRead.markAsRead(oldReadAt);

        Notification deletedNotification = saveNotification(user, jar, NotificationType.JAR_MEMBER_JOINED,
                payload(jar.getJarId(), null, null, otherUser, null));
        notificationRepository.delete(deletedNotification);

        Notification otherUsersNotification = saveNotification(otherUser, jar, NotificationType.NOTE_COMMENTED,
                payload(jar.getJarId(), 4L, 40L, user, null));

        LocalDateTime now = LocalDateTime.of(2026, 4, 17, 12, 30);

        int updatedCount = notificationRepository.markAllAsRead(user.getId(), now);
        flushAndClear();

        assertThat(updatedCount).isEqualTo(2);

        Notification updatedOne = notificationRepository.findById(unreadOne.getNotificationId()).orElseThrow();
        Notification updatedTwo = notificationRepository.findById(unreadTwo.getNotificationId()).orElseThrow();
        Notification unchangedRead = notificationRepository.findById(alreadyRead.getNotificationId()).orElseThrow();
        Notification unchangedOtherUser = notificationRepository.findById(otherUsersNotification.getNotificationId()).orElseThrow();

        assertThat(updatedOne.isRead()).isTrue();
        assertThat(updatedOne.getReadAt()).isEqualTo(now);
        assertThat(updatedTwo.isRead()).isTrue();
        assertThat(updatedTwo.getReadAt()).isEqualTo(now);

        assertThat(unchangedRead.isRead()).isTrue();
        assertThat(unchangedRead.getReadAt()).isEqualTo(oldReadAt);
        assertThat(unchangedOtherUser.isRead()).isFalse();
        assertThat(unchangedOtherUser.getReadAt()).isNull();
    }

    // bell.getContent() 결과가 기대값과 일치하는지 확인한다.
    @Test
    void readingBellDoesNotClearUnreadSupportBadges() {
        User receiver = saveUser("notification-badge-user", "notification-badge@example.com", "receiver");
        Jar jar = saveJar(receiver, "notification-badge-jar", LocalDateTime.now().plusDays(1));
        saveNotification(receiver, jar, NotificationType.NOTE_REACTED,
                payload(jar.getJarId(), 2L, null, receiver, "SMILE"));
        saveNotification(receiver, null, NotificationType.SUPPORT_REPLIED,
                new NotificationPayload(null, null, null, receiver.getId(), receiver.getName(), null));
        flushAndClear();

        var supportTypes = List.of(NotificationType.SUPPORT_REPLIED, NotificationType.SUPPORT_FOLLOWED_UP,
                NotificationType.SUPPORT_INQUIRY_RECEIVED);
        var bell = notificationRepository.findByUser_IdAndDeletedAtIsNullAndTypeNotIn(
                receiver.getId(), supportTypes, PageRequest.of(0, 10));
        assertThat(bell.getContent()).extracting(Notification::getType).containsExactly(NotificationType.NOTE_REACTED);

        assertThat(notificationRepository.markBellAsRead(receiver.getId(), LocalDateTime.now(), supportTypes))
                .isEqualTo(1);
        assertThat(notificationRepository.countUnreadByType(receiver.getId())).singleElement().satisfies(row -> {
            assertThat(row.getType()).isEqualTo(NotificationType.SUPPORT_REPLIED);
            assertThat(row.getTotal()).isEqualTo(1);
        });
    }

    private Notification saveNotification(
            User user,
            Jar jar,
            NotificationType type,
            NotificationPayload payload
    ) {
        return persist(Notification.create(user, jar, type, payload));
    }

    private NotificationPayload payload(
            Long jarId,
            Long noteId,
            Long commentId,
            User actor,
            String emoji
    ) {
        return new NotificationPayload(
                jarId,
                noteId,
                commentId,
                actor.getId(),
                actor.getName(),
                emoji
        );
    }
}
