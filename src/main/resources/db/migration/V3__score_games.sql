-- V3: 점수형 게임(친구 잡기, 알약 합치기)의 판 기록

CREATE TABLE game_play (
    id             BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id        VARCHAR(40)  NOT NULL,
    member_id      BIGINT       NOT NULL,
    game           VARCHAR(20)  NOT NULL,
    play_date      DATE         NOT NULL,
    status         VARCHAR(12)  NOT NULL,
    seed           BIGINT       NOT NULL,
    specials       VARCHAR(200) NULL,
    started_at     TIMESTAMP    NOT NULL,
    finished_at    TIMESTAMP    NULL,
    score          INT          NULL,
    detail         VARCHAR(400) NULL,
    invalid_reason VARCHAR(60)  NULL
);
CREATE INDEX ix_game_play_member_day ON game_play (member_id, game, play_date, status);
