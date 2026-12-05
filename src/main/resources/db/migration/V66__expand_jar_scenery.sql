-- V65에 저장된 갈대 호수와 배경 미선택 값은 그대로 유지한다.
ALTER TABLE jars
    DROP CONSTRAINT chk_jar_scenery,
    ADD CONSTRAINT chk_jar_scenery CHECK (scenery IN (
        'REED_LAKE', 'MAPLE_HANOK', 'TEA_FIELDS', 'LAVENDER_HILL', 'COAST',
        'BAMBOO_GROVE', 'HYDRANGEA_GREENHOUSE', 'AURORA_SNOWFIELD', 'RED_DUNES', 'RAINY_ALLEY'
    ));
