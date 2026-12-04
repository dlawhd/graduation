-- 기존 저금통에서 NULL은 테마 기본 배경을 의미한다.
ALTER TABLE jars
    ADD COLUMN scenery VARCHAR(30) NULL,
    ADD CONSTRAINT chk_jar_scenery CHECK (scenery IN ('REED_LAKE'));
