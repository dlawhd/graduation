-- 이전 즐겨찾기의 시각은 알 수 없어 NULL로 두고 기존 목록 순서로 정렬한다.
ALTER TABLE jar_members ADD COLUMN favorited_at DATETIME(6) NULL;
