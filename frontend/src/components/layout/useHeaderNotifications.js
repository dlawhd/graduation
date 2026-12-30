// 현재 로그인한 계정의 알림 목록과 읽음 상태를 관리한다.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRequestGate } from "../../api/useRequestGate";
import { getNotifications, getUnreadCount, readSupportInquiryNotifications, readJarTargetNotifications } from "../../api/notificationApi";

/** 계정이 바뀌면 이전 계정의 목록과 미완료 요청을 함께 무효화한다. */
export function useHeaderNotifications(me, userId) {
  const notificationRequests = useRequestGate(userId);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const notificationWrite = useRef(false);
  // 알림 패널 열림 상태
  const [notificationOpen, setNotificationOpen] = useState(false);

  // 안 읽은 알림 개수
  const [unreadCount, setUnreadCount] = useState(0);
  const [supportCounts, setSupportCounts] = useState({ customer: 0, operator: 0 });

  // 헤더 드롭다운에 보여줄 알림 목록
  const [notifications, setNotifications] = useState([]);

  // 알림 목록 불러오는 중인지
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  // 알림 목록 에러 문구
  const [notificationsError, setNotificationsError] = useState("");


  // --------------------------------------------------------
  // 안 읽은 알림 개수 불러오기
  // --------------------------------------------------------
  const loadUnreadCount = useCallback(async () => {
    if (!me) {
      setUnreadCount(0);
      setSupportCounts({ customer: 0, operator: 0 });
      return;
    }

    const isCurrent = notificationRequests.begin("count");
    try {
      const data = await getUnreadCount();
      if (!isCurrent()) return;
      setUnreadCount(Number(data?.unreadCount || 0));
      setSupportCounts({
        customer: Number(data?.supportUnreadCount || 0),
        operator: Number(data?.operatorSupportUnreadCount || 0),
      });
    } catch (e) {
      if (!isCurrent()) return;
      // 통신 실패만으로 이미 확인한 숫자를 0으로 바꾸지 않는다.
    }
  }, [me, notificationRequests]);

  // --------------------------------------------------------
  // 알림 목록 불러오기
  // --------------------------------------------------------
  const loadNotifications = useCallback(
    async (page = 0, size = 10, { silent = false } = {}) => {
      if (!me) {
        setNotifications([]);
        return;
      }

      const isCurrent = notificationRequests.begin("list");
      try {
        if (!silent) setNotificationsLoading(true);
        setNotificationsError("");

        const data = await getNotifications(page, size);
        if (!isCurrent()) return;
        const items = data?.items || [];

        setNotifications(items);
      } catch (e) {
        if (!isCurrent()) return;
        const serverMessage =
          e?.response?.data?.error?.message ||
          e?.response?.data?.message ||
          "알림을 불러오지 못했어요.";

        setNotificationsError(serverMessage);
        setNotifications([]);
      } finally {
        if (isCurrent()) setNotificationsLoading(false);
      }
    },
    [me, notificationRequests]
  );

  // 이전 알림 조회가 뒤늦게 화면을 바꾸지 못하게 한다.
  const invalidateNotificationReads = useCallback(() => {
    notificationRequests.begin("count");
    notificationRequests.begin("list");
    setNotificationsLoading(false);
  }, [notificationRequests]);

  // 문의 열람을 관련 알림 상태에 반영한다.
  const handleSupportInquiryViewed = useCallback(async (inquiryId, operator, throughId) => {
    const isCurrent = notificationRequests.captureScope();
    try {
      const result = await readSupportInquiryNotifications(inquiryId, operator, isCurrent, throughId);
      if (!isCurrent() || !result) return;
      if (!result.updatedCount && !throughId) return;
      invalidateNotificationReads();
      await Promise.all([loadUnreadCount(), loadNotifications(0, 10, { silent: true })]);
      return isCurrent();
    } catch {
      // 알림 갱신 실패는 문의 열람을 막지 않는다. 다음 상세 조회 때 다시 시도한다.
    }
  }, [notificationRequests, invalidateNotificationReads, loadUnreadCount, loadNotifications]);

  // 저금통의 항목을 열면 해당 알림을 갱신한다.
  const handleJarTargetViewed = useCallback(async (jarId, noteId = 0, commentIds = []) => {
    const isCurrent = notificationRequests.captureScope();
    try {
      const result = await readJarTargetNotifications(jarId, noteId, commentIds, isCurrent);
      if (!isCurrent() || !result.updatedCount) return;
      invalidateNotificationReads();
      await Promise.all([loadUnreadCount(), loadNotifications(0, 10, { silent: true })]);
    } catch {
      // 알림 동기화가 실패해도 저금통과 쪽지는 계속 볼 수 있다.
    }
  }, [notificationRequests, invalidateNotificationReads, loadUnreadCount, loadNotifications]);

  // 계정이 바뀐 직후에는 이전 알림을 한 프레임도 새 계정 화면에 남기지 않는다.
  useLayoutEffect(() => {
    setNotifications([]);
    setUnreadCount(0);
    setSupportCounts({ customer: 0, operator: 0 });
    setNotificationOpen(false);
    setNotificationsLoading(false);
    setNotificationsError("");
    notificationWrite.current = false;
    setNotificationSaving(false);
  }, [notificationRequests]);

  // --------------------------------------------------------
  // 로그인된 상태면 unread count 먼저 불러오기
  // --------------------------------------------------------
  useEffect(() => {
    if (!me) {
      setUnreadCount(0);
      setSupportCounts({ customer: 0, operator: 0 });
      setNotifications([]);
      setNotificationOpen(false);
      return;
    }

    loadUnreadCount();
  }, [me, loadUnreadCount]);

  return {
    notificationRequests, notificationSaving, setNotificationSaving,
    notificationWrite, notificationOpen, setNotificationOpen,
    unreadCount, setUnreadCount, supportCounts,
    setSupportCounts, notifications, setNotifications,
    notificationsLoading, notificationsError, setNotificationsError,
    loadUnreadCount, loadNotifications, invalidateNotificationReads,
    handleSupportInquiryViewed, handleJarTargetViewed,
  };
}
