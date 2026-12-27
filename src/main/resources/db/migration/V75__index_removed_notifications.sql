-- 기존 인덱스는 user_id가 선두라 전체 사용자의 삭제 시각 순 정리에 사용할 수 없다.
ALTER TABLE notifications
    ADD INDEX IF NOT EXISTS idx_notifications_removed (deleted_at, notification_id),
    ALGORITHM=INPLACE, LOCK=NONE;
