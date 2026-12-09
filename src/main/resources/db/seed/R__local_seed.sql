-- 로컬 개발용 시드 (local 프로필에서만 적용)
-- 사이트 API 키(평문): sk_local_saeropharm_dev_key_0000000000000
-- 관리자: admin / admin1234

DELETE FROM site WHERE id = 'saeropharm';
INSERT INTO site (id, name, api_key_hash, allowed_ips, allowed_origins, active)
VALUES ('saeropharm', '새로팜', 'dd8bc33dd1ab84077ab94c2e133e60b5109c3dc308489971192e8fe142080baa', NULL, NULL, TRUE);

DELETE FROM admin_user WHERE username = 'admin';
INSERT INTO admin_user (username, password_hash, site_id, active)
VALUES ('admin', '$2y$10$S9JIBoR5ee.abRXfTLBYXu4i1SVl86DhCG4WTE0GPPfx.V4M2r0T2', NULL, TRUE);

DELETE FROM site_setting WHERE site_id = 'saeropharm';
INSERT INTO site_setting (site_id, setting_key, setting_value) VALUES ('saeropharm', 'site.open', 'true');
-- 로컬 시연: 새 게임(새로 달리기·새로빵 굽기·세균 팡팡·약 바구니)도 켠다
INSERT INTO site_setting (site_id, setting_key, setting_value) VALUES ('saeropharm', 'game.run.enabled', 'true');
INSERT INTO site_setting (site_id, setting_key, setting_value) VALUES ('saeropharm', 'game.bake.enabled', 'true');
INSERT INTO site_setting (site_id, setting_key, setting_value) VALUES ('saeropharm', 'game.smash.enabled', 'true');
INSERT INTO site_setting (site_id, setting_key, setting_value) VALUES ('saeropharm', 'game.basket.enabled', 'true');
-- 로컬 시연: 뽑기는 3D 인형뽑기 화면으로
INSERT INTO site_setting (site_id, setting_key, setting_value) VALUES ('saeropharm', 'game.claw.view3d', 'true');

DELETE FROM board_cell WHERE board_id IN (SELECT id FROM board WHERE site_id = 'saeropharm');
DELETE FROM board WHERE site_id = 'saeropharm';
INSERT INTO board (id, site_id, code, name, sort_order, active) VALUES
 (1, 'saeropharm', 'friends', '새로 친구들', 1, TRUE),
 (2, 'saeropharm', 'season',  '계절 건강판', 2, TRUE),
 (3, 'saeropharm', 'counsel', '복약지도판', 3, TRUE),
 (4, 'saeropharm', 'monthly', '이달의 한정판', 4, TRUE);

INSERT INTO board_cell (board_id, pos, name, rarity, tint, info_title, info_body) VALUES
 (1,0,'기본 새로','COMMON','#FFCF4A','새로 소개','새로팜의 임시 캐릭터예요. 정식 캐릭터가 나오면 이미지만 바뀌어요.'),
 (1,1,'가운 새로','RARE','#A98BE0','가운 입은 새로','약국 카운터를 지키는 새로예요.'),
 (1,2,'민트 새로','COMMON','#6FCFB4','민트 새로','상쾌한 하루를 응원해요.'),
 (1,3,'코랄 새로','COMMON','#F28B82','코랄 새로','오늘도 수고 많으셨어요.'),
 (1,4,'황금 새로','LEGEND','#F2B705','황금 새로','아주 드물게 만날 수 있는 새로예요.'),
 (1,5,'하늘 새로','COMMON','#7FB8F0','하늘 새로','맑은 날의 새로예요.'),
 (1,6,'모자 새로','COMMON','#FFCF4A','모자 새로','외출 준비 완료!'),
 (1,7,'안경 새로','RARE','#6FCFB4','안경 새로','처방전을 꼼꼼히 보는 새로예요.'),
 (1,8,'잠꾸러기 새로','COMMON','#C3CBC8','잠꾸러기 새로','잠깐 쉬어 가요.'),
 (2,0,'감기','COMMON','#7FB8F0','감기','충분한 휴식과 수분 섭취가 기본이에요.'),
 (2,1,'독감','RARE','#A98BE0','독감','고열·근육통이 갑자기 시작되면 진료를 권해요.'),
 (2,2,'건조한 피부','COMMON','#F28B82','건조한 피부','실내 습도와 보습제 사용을 안내해요.'),
 (2,3,'비염','COMMON','#6FCFB4','비염','찬 공기·건조함이 증상을 악화시킬 수 있어요.'),
 (2,4,'면역 관리','LEGEND','#F2B705','면역 관리','수면·영양·운동의 균형을 강조해요.'),
 (2,5,'인후염','COMMON','#FFCF4A','인후염','따뜻한 물과 가습이 도움이 돼요.'),
 (2,6,'동상 예방','COMMON','#7FB8F0','동상 예방','장시간 추위 노출을 피하도록 안내해요.'),
 (2,7,'관절 통증','RARE','#A98BE0','관절 통증','추운 날 관절 보온을 안내해요.'),
 (2,8,'수분 섭취','COMMON','#6FCFB4','수분 섭취','겨울에도 수분 섭취가 중요해요.'),
 (3,0,'복용 시간','COMMON','#FFCF4A','복용 시간','식전·식후·취침 전 구분을 명확히 안내해요.'),
 (3,1,'병용 주의','RARE','#A98BE0','병용 주의','함께 복용 중인 약을 꼭 확인해요.'),
 (3,2,'보관 방법','COMMON','#6FCFB4','보관 방법','직사광선·습기를 피해 보관하도록 안내해요.'),
 (3,3,'어린이 복용','COMMON','#F28B82','어린이 복용','체중·연령에 맞는 용량을 확인해요.'),
 (3,4,'상담 마스터','LEGEND','#F2B705','상담 마스터','환자의 이야기를 끝까지 듣는 것이 시작이에요.'),
 (3,5,'노인 복용','COMMON','#7FB8F0','노인 복용','복용 개수가 많을수록 중복 성분을 확인해요.'),
 (3,6,'임부 상담','COMMON','#FFCF4A','임부 상담','임신 여부를 먼저 확인해요.'),
 (3,7,'부작용 안내','RARE','#6FCFB4','부작용 안내','흔한 부작용과 바로 진료가 필요한 증상을 구분해요.'),
 (3,8,'복약 순응','COMMON','#C3CBC8','복약 순응','복용을 잊지 않도록 알림 방법을 함께 정해요.'),
 (4,0,'11월 새로','COMMON','#F28B82','11월','환절기 건강 관리를 안내해요.'),
 (4,1,'단풍 새로','RARE','#D9822B','단풍 새로','가을 산행 전 준비 운동을 권해요.'),
 (4,2,'수능 응원','COMMON','#7FB8F0','수능 응원','긴장으로 인한 소화 불량에 유의해요.'),
 (4,3,'김장 새로','COMMON','#6FCFB4','김장 새로','장시간 작업 후 허리 스트레칭을 권해요.'),
 (4,4,'첫눈 새로','LEGEND','#F2B705','첫눈 새로','빙판길 낙상 예방을 안내해요.'),
 (4,5,'목도리 새로','COMMON','#FFCF4A','목도리 새로','체온 유지가 면역에 도움이 돼요.'),
 (4,6,'난방 새로','COMMON','#F28B82','난방 새로','실내 환기를 잊지 않도록 안내해요.'),
 (4,7,'호빵 새로','RARE','#A98BE0','호빵 새로','따뜻한 간식도 적당히!'),
 (4,8,'겨울잠 새로','COMMON','#C3CBC8','겨울잠 새로','충분한 수면이 최고의 보약이에요.');

DELETE FROM reward_rule WHERE site_id = 'saeropharm';
INSERT INTO reward_rule (site_id, reward_code, label, active) VALUES
 ('saeropharm', 'CLAW_COMMON', '마일리지 적립', TRUE),
 ('saeropharm', 'CLAW_RARE', '마일리지 적립', TRUE),
 ('saeropharm', 'CLAW_LEGEND', '마일리지 적립', TRUE),
 ('saeropharm', 'BINGO_LINE', '반품무료배송쿠폰 1장', TRUE),
 ('saeropharm', 'BOARD_COMPLETE', '반품무료배송쿠폰 1장', TRUE),
 ('saeropharm', 'RANK_MONTHLY_1', '1위 마일리지 5,000P', TRUE),
 ('saeropharm', 'RANK_MONTHLY_2', '2위 마일리지 3,000P', TRUE),
 ('saeropharm', 'RANK_MONTHLY_3', '3위 마일리지 1,000P', TRUE);

DELETE FROM ad_creative WHERE site_id = 'saeropharm';
INSERT INTO ad_creative (site_id, slot, title, subtitle, image_url, link_url, category, start_at, end_at, priority, active) VALUES
 ('saeropharm', 'RESULT_CARD', '오늘의 상품', '○○정 · 신규 입고', '/media/sample/product.svg',
  'https://www.saeropharm.com/w/', 'OTC', TIMESTAMP '2026-01-01 00:00:00', TIMESTAMP '2027-12-31 23:59:59', 1, TRUE);
