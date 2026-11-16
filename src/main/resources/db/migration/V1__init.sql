-- V1: 게임 플랫폼 초기 스키마 (MySQL 8 / H2 MySQL 모드 공용)

CREATE TABLE site (
    id              VARCHAR(40)  NOT NULL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    api_key_hash    CHAR(64)     NOT NULL,
    allowed_ips     VARCHAR(500) NULL,
    allowed_origins VARCHAR(500) NULL,
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_site_api_key UNIQUE (api_key_hash)
);

CREATE TABLE site_setting (
    site_id       VARCHAR(40)  NOT NULL,
    setting_key   VARCHAR(80)  NOT NULL,
    setting_value VARCHAR(200) NOT NULL,
    PRIMARY KEY (site_id, setting_key)
);

CREATE TABLE setting_audit (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id     VARCHAR(40)  NOT NULL,
    setting_key VARCHAR(80)  NOT NULL,
    old_value   VARCHAR(200) NULL,
    new_value   VARCHAR(200) NOT NULL,
    changed_by  VARCHAR(60)  NOT NULL,
    changed_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE member (
    id              BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id         VARCHAR(40) NOT NULL,
    user_key        VARCHAR(64) NOT NULL,
    display_name    VARCHAR(40) NOT NULL,
    rank_excluded   BOOLEAN     NOT NULL DEFAULT FALSE,
    active_board_id BIGINT      NULL,
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_member_site_user UNIQUE (site_id, user_key)
);

CREATE TABLE used_jti (
    jti        VARCHAR(64) NOT NULL PRIMARY KEY,
    expires_at TIMESTAMP   NOT NULL
);

CREATE TABLE board (
    id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id    VARCHAR(40) NOT NULL,
    code       VARCHAR(40) NOT NULL,
    name       VARCHAR(60) NOT NULL,
    sort_order INT         NOT NULL DEFAULT 0,
    active     BOOLEAN     NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_board_site_code UNIQUE (site_id, code)
);

CREATE TABLE board_cell (
    id         BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    board_id   BIGINT        NOT NULL,
    pos        INT           NOT NULL,
    name       VARCHAR(60)   NOT NULL,
    rarity     VARCHAR(10)   NOT NULL,
    image_url  VARCHAR(300)  NULL,
    tint       VARCHAR(9)    NULL,
    info_title VARCHAR(100)  NULL,
    info_body  VARCHAR(2000) NULL,
    CONSTRAINT uk_cell_board_pos UNIQUE (board_id, pos)
);

CREATE TABLE member_cell (
    member_id BIGINT    NOT NULL,
    cell_id   BIGINT    NOT NULL,
    cnt       INT       NOT NULL DEFAULT 1,
    first_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (member_id, cell_id)
);

CREATE TABLE pity_counter (
    member_id  BIGINT NOT NULL,
    board_id   BIGINT NOT NULL,
    dup_streak INT    NOT NULL DEFAULT 0,
    since_rare INT    NOT NULL DEFAULT 0,
    PRIMARY KEY (member_id, board_id)
);

CREATE TABLE daily_chance (
    id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    member_id  BIGINT      NOT NULL,
    play_date  DATE        NOT NULL,
    reason     VARCHAR(30) NOT NULL,
    amount     INT         NOT NULL,
    ref        VARCHAR(80) NULL,
    created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_chance_member_date_reason UNIQUE (member_id, play_date, reason)
);

CREATE TABLE draw_log (
    id          BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    member_id   BIGINT      NOT NULL,
    board_id    BIGINT      NOT NULL,
    cell_id     BIGINT      NOT NULL,
    rarity      VARCHAR(10) NOT NULL,
    is_new      BOOLEAN     NOT NULL,
    play_date   DATE        NOT NULL,
    request_id  VARCHAR(64) NOT NULL,
    creative_id BIGINT      NULL,
    created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_draw_member_request UNIQUE (member_id, request_id)
);
CREATE INDEX ix_draw_member_date ON draw_log (member_id, play_date);

CREATE TABLE reward_rule (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id     VARCHAR(40)  NOT NULL,
    reward_code VARCHAR(40)  NOT NULL,
    label       VARCHAR(100) NOT NULL,
    active      BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT uk_rule_site_code UNIQUE (site_id, reward_code)
);

CREATE TABLE reward_event (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id     VARCHAR(40)  NOT NULL,
    member_id   BIGINT       NOT NULL,
    reward_code VARCHAR(40)  NOT NULL,
    label       VARCHAR(100) NOT NULL,
    source_ref  VARCHAR(120) NOT NULL,
    status      VARCHAR(10)  NOT NULL DEFAULT 'PENDING',
    reason      VARCHAR(200) NULL,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    acked_at    TIMESTAMP    NULL,
    CONSTRAINT uk_reward_site_ref UNIQUE (site_id, source_ref)
);
CREATE INDEX ix_reward_site_status ON reward_event (site_id, status, id);

CREATE TABLE ad_creative (
    id        BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id   VARCHAR(40)  NOT NULL,
    slot      VARCHAR(20)  NOT NULL,
    title     VARCHAR(100) NOT NULL,
    subtitle  VARCHAR(100) NULL,
    image_url VARCHAR(300) NOT NULL,
    link_url  VARCHAR(500) NOT NULL,
    category  VARCHAR(20)  NOT NULL,
    start_at  TIMESTAMP    NOT NULL,
    end_at    TIMESTAMP    NOT NULL,
    priority  INT          NOT NULL DEFAULT 100,
    active    BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE ad_stat (
    creative_id BIGINT NOT NULL,
    stat_date   DATE   NOT NULL,
    impressions INT    NOT NULL DEFAULT 0,
    clicks      INT    NOT NULL DEFAULT 0,
    PRIMARY KEY (creative_id, stat_date)
);

CREATE TABLE site_event (
    id         BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id    VARCHAR(40) NOT NULL,
    member_id  BIGINT      NOT NULL,
    code       VARCHAR(40) NOT NULL,
    ref        VARCHAR(80) NOT NULL,
    created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_site_event UNIQUE (site_id, code, ref)
);

CREATE TABLE admin_user (
    username      VARCHAR(40)  NOT NULL PRIMARY KEY,
    password_hash VARCHAR(100) NOT NULL,
    site_id       VARCHAR(40)  NULL,
    active        BOOLEAN      NOT NULL DEFAULT TRUE
);
