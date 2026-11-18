-- V4: 뽑기 후보(보이는 캡슐). 서버가 확률표로 후보를 정하고, 회원은 그중 하나를 타이밍으로 집는다.

CREATE TABLE draw_offer (
    id         BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    member_id  BIGINT       NOT NULL,
    board_id   BIGINT       NOT NULL,
    cells      VARCHAR(200) NOT NULL,
    created_at TIMESTAMP    NOT NULL,
    used       BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX ix_draw_offer_member ON draw_offer (member_id, used);
