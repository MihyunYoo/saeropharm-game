-- V2: 랭킹 기록 (지표별·기간별 최고 기록)

CREATE TABLE ranking_score (
    site_id     VARCHAR(40) NOT NULL,
    metric      VARCHAR(30) NOT NULL,
    period_key  VARCHAR(10) NOT NULL,
    member_id   BIGINT      NOT NULL,
    score       INT         NOT NULL,
    achieved_at TIMESTAMP   NOT NULL,
    PRIMARY KEY (site_id, metric, period_key, member_id)
);
CREATE INDEX ix_ranking_order ON ranking_score (site_id, metric, period_key, score, achieved_at);
