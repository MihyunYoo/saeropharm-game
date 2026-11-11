# 게임 플랫폼 1단계 (코어 + 뽑기 + 도감판 빙고 + 콘솔) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 어떤 사이트든 스크립트로 붙일 수 있는 게임 플랫폼의 1단계(사이트 API·실행 토큰·SDK·인형뽑기·도감판 빙고·리워드 이벤트·광고 상품 카드·관리자 콘솔)를 로컬에서 동작·테스트 가능한 상태로 만든다.

**Architecture:** 단일 Spring Boot 애플리케이션이 세 가지 표면을 가진다. ① 사이트 서버용 `/v1/**` API(사이트 API 키), ② 게임 화면용 `/api/play/**` API(플레이 토큰, Bearer), ③ 운영자용 `/console/**` Thymeleaf 화면(폼 로그인). 게임 화면과 SDK는 `frontend/`(Vite + TypeScript, 뽑기 장면만 Phaser)에서 빌드해 Spring Boot 정적 리소스로 함께 배포한다. 뽑기 결과·보장 규칙은 순수 자바 `DrawEngine`이 결정한다.

**Tech Stack:** Java 17, Spring Boot 3.4.5, Gradle(Groovy DSL, wrapper 8.x), MyBatis Spring Boot Starter 3.0.4, Flyway, MySQL 8(운영)·H2 2.x MySQL 모드(테스트·로컬), jjwt 0.12.6, Spring Security, Thymeleaf, Vite 5 + TypeScript 5 + Phaser 3.80.1 + Vitest 2(jsdom).

**Spec:** `docs/specs/2026-11-09-saeropharm-game-design.md` — 특히 20절(플랫폼, 6·7·17절 대체), 15절(게임 정책), 16-1절(도감판 빙고), 19절(부정 방지). 이 계획은 그 문서를 근거로 한다.

**운영 담당자 핵심 요구 (이번 계획에서 모두 다룬다):** 어떤 사이트든 스크립트로 임베드·인터페이스(Task 3·4·5·15), 리워드 정보 연결과 API 제공(Task 10), 랭킹 기록과 API(Task 11A), 보상은 사이트가 자유롭게 정함(Task 10·14의 리워드 규칙 + 사이트 쪽 지급).

**이 계획의 범위 밖 (별도 계획):** 친구 잡기와 그 점수 랭킹·월간 랭킹 리워드 코드(2단계 — Task 11A의 랭킹 구조에 지표만 추가), 새로팜 쇼핑몰 쪽 변경과 리워드 지급 배치, 웹훅, AWS 배포 파이프라인, 통계 대시보드·밸런스 시뮬레이터 화면(엔진의 시뮬레이션 메서드는 이번에 만든다), 이미지 S3 저장.

## Global Constraints

- 저장소 루트: `/Users/mhyoo/project/saeropharm-game` (Task 1에서 `git init`). 자바 패키지 루트 `com.saeropharm.game`.
- Java 17 toolchain, Spring Boot 3.4.5, Gradle Groovy DSL.
- 모든 SQL은 MySQL 8과 H2(`MODE=MySQL;DATABASE_TO_LOWER=TRUE`) 양쪽에서 동작해야 한다. MySQL 전용 구문(`ON DUPLICATE KEY UPDATE`, `INSERT IGNORE`) 금지. 중복은 유니크 키 + `DuplicateKeyException` 처리로 다룬다.
- 시간대: 모든 "오늘"은 `Asia/Seoul` 기준. 시간은 `java.time.Clock` 빈을 주입받아 계산한다(테스트에서 고정).
- 하루 기본값(사이트 설정으로 변경 가능): 출석 기회 1, 둘러보기 미션 기회 1, 사이트 이벤트(`ORDER_COMPLETED`) 기회 1(스위치 `event.orderCompleted.enabled` 기본 `false`). 남은 기회는 이월하지 않는다.
- 등급 가중치 기본: COMMON 75 / RARE 22 / LEGEND 3.
- 보장 규칙 기본: 새 칸 보장 `pity.newCellAfterDuplicates=3`, 희귀 보장 `pity.rareWithin=10`, 새 칸 확률 `pacing.newCellProbStart=0.60` → `pacing.newCellProbEnd=0.30`(보유 칸 비율에 따라 선형).
- 도감판은 3×3(position 0~8). 빙고 줄 8개: 가로 `{0,1,2},{3,4,5},{6,7,8}`, 세로 `{0,3,6},{1,4,7},{2,5,8}`, 대각 `{0,4,8},{2,4,6}`.
- 리워드 코드: `CLAW_COMMON`, `CLAW_RARE`, `CLAW_LEGEND`, `BINGO_LINE`, `BOARD_COMPLETE`. 리워드 이벤트는 활성 `reward_rule`이 있을 때만 생성한다.
- 실행 토큰: HS256 JWT, 유효 120초, `jti` 1회용. 플레이 토큰: HS256 JWT, 유효 8시간. 서명 키는 설정 `game.jwt.secret`(환경변수 `GAME_JWT_SECRET`)으로만 주입. 소스에 하드코딩 금지.
- 사이트 API 키: `sk_` + 32바이트 랜덤 base64url. DB에는 SHA-256 hex만 저장. 발급 시 콘솔에 1회만 표시.
- 플레이 API 인증은 쿠키가 아닌 `Authorization: Bearer <playToken>`(다른 도메인 iframe에서 3rd-party 쿠키 차단 회피).
- 사용자 개인정보: 플랫폼은 `userKey`(최대 64자), `displayName`(최대 40자), `rankExcluded`만 저장한다.
- 이용 안내 문구에 등급 확률과 "남은 기회는 다음 날로 넘어가지 않습니다"를 표시한다.
- 프런트엔드 텍스트·콘솔 화면 문구는 한국어.

## Review Focus

1. **자정 경계(KST)**: 23:59:59에 받은 기회와 00:00:01의 뽑기는 서로 다른 날로 계산되어야 한다 → Task 6 테스트.
2. **연타·중복 요청**: 같은 `requestId`로 두 번 뽑으면 기회는 1번만 차감되고 같은 결과를 돌려준다. 기회 0에서 동시 2요청 시 하나만 성공 → Task 8 테스트.
3. **실행 토큰 재사용·만료·다른 사이트 키**: 같은 토큰 두 번 교환 시 두 번째는 401. 121초 지난 토큰 401 → Task 4·5 테스트.
4. **도감판에 남은 빈 칸이 없거나, 요청 등급의 칸이 없는 경우**: 판 완성 후 뽑기는 중복 칸을 주고 오류가 나지 않는다. 등급 폴백 → Task 7 테스트.
5. **리워드 ack 중복·잘못된 상태**: 이미 PAID인 이벤트에 다시 ack하면 200으로 무시(멱등), 다른 사이트의 이벤트 id는 404 → Task 10 테스트.

---

## 파일 구조

```
saeropharm-game/
  build.gradle, settings.gradle, gradlew, gradle/
  Dockerfile, .gitignore, README.md
  src/main/java/com/saeropharm/game/
    GameApplication.java
    common/   ClockConfig.java, ApiError.java, GlobalExceptionHandler.java, Ids.java
    site/     Site.java, SiteMapper.java, SiteApiKeys.java, SiteAuthFilter.java, SiteContext.java
    settings/ SiteSettings.java, SettingsService.java, SettingsMapper.java
    member/   Member.java, MemberMapper.java, MemberService.java
    token/    TokenService.java, LaunchClaims.java, PlayClaims.java, UsedJtiMapper.java
    launch/   LaunchController.java (/v1/launch), UserSummaryController.java (/v1/users)
    play/     PlayAuthFilter.java, PlayContext.java, PlaySessionController.java, PlayMeController.java
    chance/   ChanceService.java, ChanceMapper.java
    board/    Board.java, BoardCell.java, BoardMapper.java, BoardService.java, Bingo.java, PlayBoardController.java
    draw/     DrawEngine.java, DrawInput.java, DrawOutcome.java, PityState.java, Rarity.java, DrawService.java, DrawMapper.java, PlayDrawController.java
    reward/   RewardRule.java, RewardEvent.java, RewardMapper.java, RewardService.java, RewardApiController.java
    ad/       AdCreative.java, AdMapper.java, AdService.java
    event/    SiteEventController.java, MissionController.java
    console/  ConsoleSecurityConfig.java, ConsoleController.java, Console*Controller.java, MediaStorage.java, LocalMediaStorage.java
  src/main/resources/
    application.yml, application-local.yml
    db/migration/V1__init.sql, db/seed/R__local_seed.sql (local 프로필 전용)
    mapper/*.xml
    templates/console/*.html
  src/test/java/com/saeropharm/game/...  (각 Task에 명시)
  src/test/resources/application-test.yml
  frontend/
    package.json, vite.config.ts, tsconfig.json, vitest.config.ts
    src/sdk/sdk.ts                → dist/sdk.js (IIFE, window.SaeroGame)
    src/play/main.ts, api.ts, state.ts, screens/{home,board,result,info}.ts, claw/{clawScene.ts,clawMotion.ts}, styles.css
    index.html (play)
    tests/*.test.ts
```

---

### Task 1: 프로젝트 골격 (Gradle · Spring Boot · Flyway · H2 테스트 · git)

**Files:**
- Create: `build.gradle`, `settings.gradle`, `.gitignore`, `src/main/java/com/saeropharm/game/GameApplication.java`, `common/ClockConfig.java`, `common/ApiError.java`, `common/GlobalExceptionHandler.java`, `src/main/resources/application.yml`, `application-local.yml`, `src/test/resources/application-test.yml`, `db/migration/V1__init.sql`(빈 주석 한 줄로 시작, Task 2에서 채움)
- Test: `src/test/java/com/saeropharm/game/GameApplicationTest.java`

**Interfaces:**
- Produces: `Clock` 빈(`Asia/Seoul`), `ApiError(String code, String message)` JSON 응답, `GlobalExceptionHandler`가 `ApiException(HttpStatus status, String code, String message)`를 `ApiError`로 변환.

- [ ] **Step 1:** `git init`, `.gitignore`(build/, .gradle/, frontend/node_modules/, frontend/dist/, src/main/resources/static/play/, src/main/resources/static/sdk.js, media/, *.log). `gradle wrapper --gradle-version 8.10.2` 실행.
- [ ] **Step 2:** `build.gradle` 의존성: `spring-boot-starter-web`, `-validation`, `-security`, `-thymeleaf`, `thymeleaf-extras-springsecurity6`, `org.mybatis.spring.boot:mybatis-spring-boot-starter:3.0.4`, `org.flywaydb:flyway-core`, `org.flywaydb:flyway-mysql`, `com.mysql:mysql-connector-j`(runtimeOnly), `com.h2database:h2`(runtimeOnly), `io.jsonwebtoken:jjwt-api:0.12.6` + `jjwt-impl`/`jjwt-jackson`(runtimeOnly), 테스트 `spring-boot-starter-test`, `spring-security-test`.
- [ ] **Step 3:** `application.yml`: `spring.datasource`는 `${DB_URL}` 등 환경변수, `mybatis.mapper-locations=classpath:mapper/*.xml`, `mybatis.configuration.map-underscore-to-camel-case=true`, `game.jwt.secret=${GAME_JWT_SECRET}`, `game.media.dir=${GAME_MEDIA_DIR:./media}`, `game.public-base-url=${GAME_PUBLIC_BASE_URL:http://localhost:8080}`. `application-local.yml`과 `application-test.yml`은 H2 `jdbc:h2:mem:game;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1`과 고정 테스트용 secret(32바이트 이상), local은 `spring.flyway.locations=classpath:db/migration,classpath:db/seed`.
- [ ] **Step 4: 테스트 작성** `GameApplicationTest` — `@SpringBootTest @ActiveProfiles("test")` 컨텍스트 로드, `Clock` 빈의 zone이 `Asia/Seoul`인지 assert.
- [ ] **Step 5:** `./gradlew test` → PASS.
- [ ] **Step 6: Commit** `chore: 프로젝트 골격`

---

### Task 2: DB 스키마 (V1)

**Files:**
- Modify: `src/main/resources/db/migration/V1__init.sql`
- Create: `src/main/resources/db/seed/R__local_seed.sql`
- Test: `src/test/java/com/saeropharm/game/SchemaTest.java`

**Interfaces:**
- Produces (테이블, 컬럼은 snake_case, 시간은 `TIMESTAMP`):
  - `site(id VARCHAR(40) PK, name VARCHAR(100), api_key_hash CHAR(64) UNIQUE, allowed_ips VARCHAR(500) NULL /*콤마 구분, NULL=제한 없음*/, allowed_origins VARCHAR(500) NULL, active BOOLEAN, created_at)`
  - `site_setting(site_id, setting_key VARCHAR(80), setting_value VARCHAR(200), PK(site_id,setting_key))`, `setting_audit(id BIGINT AUTO_INCREMENT PK, site_id, setting_key, old_value, new_value, changed_by VARCHAR(60), changed_at)`
  - `member(id BIGINT AUTO_INCREMENT PK, site_id, user_key VARCHAR(64), display_name VARCHAR(40), rank_excluded BOOLEAN, active_board_id BIGINT NULL, created_at, last_seen_at, UNIQUE(site_id,user_key))`
  - `used_jti(jti VARCHAR(64) PK, expires_at)`
  - `board(id BIGINT AUTO_INCREMENT PK, site_id, code VARCHAR(40), name VARCHAR(60), sort_order INT, active BOOLEAN, UNIQUE(site_id,code))`
  - `board_cell(id BIGINT AUTO_INCREMENT PK, board_id, position TINYINT, name VARCHAR(60), rarity VARCHAR(10), image_url VARCHAR(300) NULL, tint VARCHAR(9) NULL, info_title VARCHAR(100) NULL, info_body VARCHAR(2000) NULL, UNIQUE(board_id,position))`
  - `member_cell(member_id, cell_id, cnt INT, first_at, PK(member_id,cell_id))`
  - `pity_counter(member_id, board_id, dup_streak INT, since_rare INT, PK(member_id,board_id))`
  - `daily_chance(id BIGINT AUTO_INCREMENT PK, member_id, play_date DATE, reason VARCHAR(30), amount INT, ref VARCHAR(80) NULL, created_at, UNIQUE(member_id,play_date,reason))`
  - `draw_log(id BIGINT AUTO_INCREMENT PK, member_id, board_id, cell_id, rarity VARCHAR(10), is_new BOOLEAN, play_date DATE, request_id VARCHAR(64), creative_id BIGINT NULL, created_at, UNIQUE(member_id,request_id))`
  - `reward_rule(id BIGINT AUTO_INCREMENT PK, site_id, reward_code VARCHAR(40), label VARCHAR(100), active BOOLEAN, UNIQUE(site_id,reward_code))`
  - `reward_event(id BIGINT AUTO_INCREMENT PK, site_id, member_id, reward_code, label, source_ref VARCHAR(120), status VARCHAR(10) /*PENDING|PAID|REJECTED*/, reason VARCHAR(200) NULL, created_at, acked_at NULL, UNIQUE(site_id,source_ref))`
  - `ad_creative(id BIGINT AUTO_INCREMENT PK, site_id, slot VARCHAR(20) /*RESULT_CARD*/, title VARCHAR(100), subtitle VARCHAR(100) NULL, image_url VARCHAR(300), link_url VARCHAR(500), category VARCHAR(20) /*RX|OTC|HFOOD|QUASI|ETC*/, start_at, end_at, priority INT, active BOOLEAN)`
  - `ad_stat(creative_id, stat_date DATE, impressions INT, clicks INT, PK(creative_id,stat_date))`
  - `site_event(id BIGINT AUTO_INCREMENT PK, site_id, member_id, code VARCHAR(40), ref VARCHAR(80), created_at, UNIQUE(site_id,code,ref))`
  - `admin_user(username VARCHAR(40) PK, password_hash VARCHAR(100), site_id VARCHAR(40) NULL /*NULL=전체 관리자*/, active BOOLEAN)`
- 시드(local 전용): 사이트 `saeropharm`(API 키 `sk_local_saeropharm_dev_key_0000000000000` 의 SHA-256), 관리자 `admin`/`admin1234`(BCrypt), 도감판 4개(`friends`, `season`, `counsel`, `monthly`) × 9칸(판마다 COMMON 6 · RARE 2 · LEGEND 1, position 4=LEGEND, 1·7=RARE), 리워드 규칙 5종 활성, 광고 소재 1개.

- [ ] **Step 1: 테스트 작성** `SchemaTest`: Flyway 적용 후 위 14개 테이블이 `information_schema.tables`에 존재; `member`에 같은 `(site_id,user_key)` 두 번 insert 시 `DuplicateKeyException`.
- [ ] **Step 2:** 실행 → FAIL(테이블 없음).
- [ ] **Step 3:** `V1__init.sql`, `R__local_seed.sql` 작성.
- [ ] **Step 4:** `./gradlew test --tests SchemaTest` → PASS.
- [ ] **Step 5: Commit** `feat: DB 스키마 V1`

---

### Task 3: 사이트 API 키 인증 (`/v1/**`)

**Files:**
- Create: `site/Site.java`(record), `site/SiteMapper.java` + `mapper/SiteMapper.xml`, `site/SiteApiKeys.java`, `site/SiteAuthFilter.java`, `site/SiteContext.java`, `common/SecurityConfig.java`
- Test: `site/SiteApiKeysTest.java`, `site/SiteAuthFilterTest.java`

**Interfaces:**
- Produces:
  - `record Site(String id, String name, String apiKeyHash, String allowedIps, String allowedOrigins, boolean active)`
  - `SiteMapper.findByApiKeyHash(String hash) : Site`, `findById(String id) : Site`, `insert(Site)`, `updateApiKeyHash(String id, String hash)`
  - `SiteApiKeys.generate() : String`(`sk_` + base64url 32바이트), `SiteApiKeys.hash(String key) : String`(SHA-256 hex)
  - `SiteContext.current() : Site`(요청 스코프, `SiteAuthFilter`가 설정)
  - `SecurityConfig`: `/v1/**`는 `SiteAuthFilter`, `/api/play/**`는 `PlayAuthFilter`(Task 5), `/console/**`는 폼 로그인(Task 13), `/play/**`, `/sdk.js`, `/media/**`, `/actuator/health`는 permitAll. CSRF는 `/console/**`에만 적용.

- [ ] **Step 1: 테스트 작성**
  - `SiteApiKeysTest.generate_startsWithSkAndIsUnique`: 2회 생성 결과가 다르고 `sk_`로 시작, 길이 ≥ 46.
  - `SiteApiKeysTest.hash_isSha256Hex`: `hash("abc")` = `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
  - `SiteAuthFilterTest`(MockMvc + 테스트 전용 `/v1/ping` 컨트롤러는 test 소스에 둔다): 헤더 없음 → 401 `{"code":"SITE_AUTH_REQUIRED"}`; 잘못된 키 → 401 `SITE_AUTH_INVALID`; 비활성 사이트 → 403 `SITE_INACTIVE`; `allowed_ips="10.0.0.1"`인데 원격 주소 127.0.0.1 → 403 `SITE_IP_DENIED`; 올바른 키 → 200, 응답 본문이 site id.
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. 헤더 형식 `Authorization: Bearer sk_...`. IP는 `request.getRemoteAddr()`(프록시 헤더 신뢰는 배포 계획에서 결정).
- [ ] **Step 4:** PASS 확인.
- [ ] **Step 5: Commit** `feat: 사이트 API 키 인증`

---

### Task 4: 회원 자동 생성과 실행 토큰 (`POST /v1/launch`)

**Files:**
- Create: `member/Member.java`, `member/MemberMapper.java` + xml, `member/MemberService.java`, `token/TokenService.java`, `token/LaunchClaims.java`, `token/PlayClaims.java`, `token/UsedJtiMapper.java` + xml, `launch/LaunchController.java`
- Test: `token/TokenServiceTest.java`, `launch/LaunchControllerTest.java`

**Interfaces:**
- Produces:
  - `record Member(long id, String siteId, String userKey, String displayName, boolean rankExcluded, Long activeBoardId)`
  - `MemberService.upsert(String siteId, String userKey, String displayName, boolean rankExcluded) : Member` — 없으면 insert, 있으면 표시명·제외여부·`last_seen_at` 갱신. 동시 insert 경쟁은 `DuplicateKeyException` 잡고 재조회.
  - `record LaunchClaims(String siteId, String userKey, String game, String jti, Instant expiresAt)`
  - `record PlayClaims(String siteId, long memberId, Instant expiresAt)`
  - `TokenService.issueLaunch(String siteId, String userKey, String game) : String`(120초)
  - `TokenService.consumeLaunch(String token) : LaunchClaims` — 서명·만료 검증 후 `used_jti`에 insert, 중복이면 `ApiException(401,"TOKEN_REUSED")`, 만료 `TOKEN_EXPIRED`, 서명 오류 `TOKEN_INVALID`.
  - `TokenService.issuePlay(String siteId, long memberId) : String`(8시간), `verifyPlay(String token) : PlayClaims`
  - `POST /v1/launch` 요청 `{userKey:string(1..64, [A-Za-z0-9_:-]), displayName:string(1..40), rankExcluded?:boolean, game?:"claw"}` → 200 `{token, expiresIn:120}`. 회원 upsert를 이 시점에 수행.

- [ ] **Step 1: 테스트 작성**
  - `TokenServiceTest.launch_roundTrip`: issue → consume 시 claims 일치.
  - `TokenServiceTest.launch_reuse_throwsTokenReused`.
  - `TokenServiceTest.launch_expired_throwsTokenExpired`: 고정 Clock으로 발급, 121초 뒤 Clock으로 consume.
  - `TokenServiceTest.launch_tampered_throwsTokenInvalid`.
  - `LaunchControllerTest.launch_createsMemberAndReturnsToken`: 유효 키로 호출 → 200, `member` 1행.
  - `LaunchControllerTest.launch_sameUserKeyTwice_updatesDisplayName_singleRow`.
  - `LaunchControllerTest.launch_invalidUserKey_400`: `userKey="a b"` → 400 `VALIDATION`.
- [ ] **Step 2:** FAIL 확인. **Step 3:** 구현. **Step 4:** PASS 확인.
- [ ] **Step 5: Commit** `feat: 실행 토큰과 회원 자동 생성`

---

### Task 5: 플레이 세션 교환과 플레이 인증 (`/api/play/session`, `PlayAuthFilter`)

**Files:**
- Create: `play/PlaySessionController.java`, `play/PlayAuthFilter.java`, `play/PlayContext.java`
- Modify: `common/SecurityConfig.java`
- Test: `play/PlaySessionControllerTest.java`

**Interfaces:**
- Consumes: `TokenService.consumeLaunch`, `issuePlay`, `verifyPlay`, `MemberMapper.findBySiteAndUserKey(siteId,userKey)`
- Produces:
  - `POST /api/play/session` 본문 `{launchToken}` → 200 `{playToken, expiresIn:28800, game}`. 인증 불필요(실행 토큰이 인증).
  - `PlayContext.current() : PlayClaims`
  - CORS: `/api/play/**`는 게임 자체 origin만 사용하므로 CORS 허용하지 않음(게임 iframe은 같은 origin).
  - 세션 교환 직후 `ChanceService.grantAttendanceIfFirst(memberId, today)` 호출(Task 6에서 구현, 이 Task에서는 인터페이스 호출만 추가하고 Task 6 테스트로 검증).

- [ ] **Step 1: 테스트 작성** `session_exchangesOnce`(두 번째 교환 401 `TOKEN_REUSED`), `playApi_withoutBearer_401`(`GET /api/play/me` → 401 `PLAY_AUTH_REQUIRED`), `playApi_withExpiredPlayToken_401`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 플레이 세션과 인증`

---

### Task 6: 사이트 설정과 기회 (출석·자정 경계)

**Files:**
- Create: `settings/SiteSettings.java`, `settings/SettingsService.java`, `settings/SettingsMapper.java` + xml, `chance/ChanceService.java`, `chance/ChanceMapper.java` + xml, `play/PlayMeController.java`
- Test: `settings/SettingsServiceTest.java`, `chance/ChanceServiceTest.java`, `play/PlayMeControllerTest.java`

**Interfaces:**
- Produces:
  - `record SiteSettings(int attendanceChances, int browseChances, int orderChances, boolean orderEventEnabled, boolean open, int weightCommon, int weightRare, int weightLegend, int pityNewCellAfterDuplicates, int pityRareWithin, double newCellProbStart, double newCellProbEnd)` — 키: `chance.attendance`, `chance.browse`, `chance.order`, `event.orderCompleted.enabled`, `site.open`, `weight.common`, `weight.rare`, `weight.legend`, `pity.newCellAfterDuplicates`, `pity.rareWithin`, `pacing.newCellProbStart`, `pacing.newCellProbEnd`. 값 없으면 Global Constraints 기본값(`site.open` 기본 `false`).
  - `SettingsService.get(String siteId) : SiteSettings`, `update(String siteId, String key, String value, String changedBy)` — 알려진 키·형식만 허용(아니면 `ApiException(400,"SETTING_INVALID")`), `setting_audit` 기록.
  - `ChanceService.today() : LocalDate`(Clock 기준 KST)
  - `ChanceService.grantAttendanceIfFirst(long memberId, String siteId) : boolean`
  - `ChanceService.grant(long memberId, String siteId, String reason /*ATTENDANCE|BROWSE|ORDER*/, String ref) : boolean` — 오늘 같은 reason 이미 있으면 false(유니크 키).
  - `ChanceService.remaining(long memberId) : int` = 오늘 `daily_chance.amount` 합 − 오늘 `draw_log` 수.
  - `GET /api/play/me` → `{displayName, remaining, open, activeBoardId, boards:[{id, code, name, owned, bingoLines}], guide:{rates:{common,rare,legend}, noCarryOver:true}}`

- [ ] **Step 1: 테스트 작성**
  - `SettingsServiceTest.defaults_whenNoRows`, `update_writesAudit`, `update_unknownKey_400`, `update_weightNotInteger_400`.
  - `ChanceServiceTest.attendance_onlyOncePerDay`.
  - `ChanceServiceTest.midnight_boundary`: Clock 2026-11-11T23:59:59+09:00에 출석 → remaining 1; Clock 2026-11-12T00:00:01+09:00로 바꾸면 remaining 0, 다시 출석 가능.
  - `ChanceServiceTest.browse_and_attendance_add_up`: 둘 다 받으면 remaining 2.
  - `PlayMeControllerTest.me_afterSession_hasOneChance`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 사이트 설정과 하루 기회`

---

### Task 7: DrawEngine (등급·보장 규칙·새 칸 확률) — 순수 로직

**Files:**
- Create: `draw/Rarity.java`(enum COMMON, RARE, LEGEND), `draw/PityState.java`, `draw/DrawInput.java`, `draw/DrawOutcome.java`, `draw/DrawEngine.java`, `board/Bingo.java`
- Test: `draw/DrawEngineTest.java`, `board/BingoTest.java`

**Interfaces:**
- Produces:
  - `record PityState(int dupStreak, int sinceRare)`; `PityState.ZERO`
  - `record CellView(long cellId, int position, Rarity rarity, boolean owned)`
  - `record DrawInput(List<CellView> cells, PityState pity, SiteSettings settings)`
  - `record DrawOutcome(CellView cell, boolean isNew, PityState nextPity)`
  - `DrawEngine(RandomGenerator rng)`; `DrawOutcome draw(DrawInput in)`
  - `static double newCellProbability(int owned, int total, SiteSettings s)` = start − (start − end) × owned / total
  - `static SimulationResult simulate(SiteSettings s, int drawsPerDay, int days, int runs, long seed)` → `record SimulationResult(double medianDaysToFirstBingo, double medianDaysToComplete)` (콘솔 시뮬레이터용, 9칸 판 기준)
  - `Bingo.LINES : int[][]`(Global Constraints의 8줄), `Bingo.completedLines(Set<Integer> positions) : List<Integer>`(줄 인덱스 0~7), `Bingo.newlyCompleted(Set<Integer> before, int addedPosition) : List<Integer>`
- 알고리즘(본문은 구현자가 작성, 규칙은 아래로 고정):
  1. 그룹 결정: 빈 칸이 없으면 보유 그룹. 보유 칸이 없으면 빈 칸 그룹. `pity.dupStreak >= pityNewCellAfterDuplicates`이면 빈 칸 그룹. 그 외에는 `newCellProbability` 확률로 빈 칸 그룹.
  2. 등급 결정: `pity.sinceRare >= pityRareWithin - 1`이면 RARE 이상만 대상(RARE:LEGEND = weightRare:weightLegend). 아니면 세 가중치. 선택된 그룹에 그 등급 칸이 없으면, 희귀 보장 중일 때는 RARE 이상이 있는 다른 그룹으로 바꾸고, 그래도 없으면 그룹 내 존재하는 등급만으로 가중치를 재정규화한다.
  3. 칸 선택: 그룹·등급이 맞는 칸 중 균등 선택.
  4. 다음 상태: `dupStreak` = isNew면 0, 아니면 +1. `sinceRare` = RARE 이상이면 0, 아니면 +1.

- [ ] **Step 1: 테스트 작성** (테스트용 `RandomGenerator`는 `new SplittableRandom(seed)` 또는 고정 시퀀스 스텁)
  - `forcesNewCell_afterThreeDuplicates`: pity(3,0), 빈 칸 1개 → 결과 isNew=true.
  - `forcesRare_atRareWithinMinusOne`: pity(0,9), 전 칸 빈 칸 → 결과 rarity ∈ {RARE, LEGEND}.
  - `completeBoard_returnsDuplicate_noError`: 9칸 모두 owned → isNew=false.
  - `noOwnedCells_alwaysNew`.
  - `newCellProbability_linear`: owned 0/9 → 0.60, 9/9 → 0.30, 3/9 → 0.50.
  - `rarityFallback_whenGroupLacksRarity`: 빈 칸이 COMMON 1개뿐이고 rng가 LEGEND를 뽑아도 그 COMMON 칸이 나온다.
  - `distribution_roughlyMatchesWeights`: 전 칸 빈 칸·pity 무시 조건(pityRareWithin=1000)으로 10만 회 등급 분포가 75/22/3 ± 1%.
  - `simulate_defaultsLandInTargetRange`: 기본 설정, 하루 2회, 60일, 2000회 → `medianDaysToFirstBingo` ∈ [3, 10], `medianDaysToComplete` ∈ [10, 30]. (실패 시 기본값 조정은 금지, 테스트 범위가 아니라 스펙 목표와 다르다는 사실을 보고한다)
  - `BingoTest.newlyCompleted_topRow`: before {0,1}, add 2 → [0]. `BingoTest.center_completesFourLines`: before {0,8,2,6,1,7,3,5}, add 4 → 4줄(가운데 가로·세로·대각 2).
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 뽑기 엔진과 빙고 판정`

---

### Task 8: 뽑기 API (트랜잭션·멱등·동시성)

**Files:**
- Create: `board/Board.java`, `board/BoardCell.java`, `board/BoardMapper.java` + xml, `board/BoardService.java`, `draw/DrawMapper.java` + xml, `draw/DrawService.java`, `draw/PlayDrawController.java`, `ad/AdCreative.java`, `ad/AdMapper.java` + xml, `ad/AdService.java`
- Test: `draw/DrawServiceTest.java`, `draw/PlayDrawControllerTest.java`

**Interfaces:**
- Consumes: `DrawEngine`, `ChanceService.remaining`, `SettingsService.get`, `RewardService.onDraw`(Task 10; 이 Task에서는 빈 구현체 `RewardService`를 만들고 Task 10에서 채운다)
- Produces:
  - `BoardService.activeBoard(Member m) : Board` — `active_board_id`가 없으면 사이트의 `sort_order` 최소 활성 판.
  - `AdService.pickResultCard(String siteId, Instant now) : Optional<AdCreative>` — 활성·기간 내·우선순위 최소, 동순위는 id 오름차순. 선택 시 `ad_stat.impressions` +1.
  - `DrawService.draw(long memberId, String requestId) : DrawResult`
  - `record DrawResult(long drawId, long boardId, CellDto cell, boolean isNew, int ownedCount, List<Integer> newBingoLines, boolean boardCompleted, int remaining, AdCardDto adCard /*nullable*/, List<RewardDto> rewards)`
  - `POST /api/play/draw` 본문 `{requestId: string(8..64)}` → 200 `DrawResult`; 기회 없음 409 `NO_CHANCE`; 사이트 `open=false`이고 회원이 테스트 허용 대상이 아니면 403 `SITE_CLOSED`(테스트 허용: `rankExcluded=true` 회원은 오픈 전에도 플레이 가능 — 내부 시연용).
- 트랜잭션 규칙: `SELECT ... FROM member WHERE id=? FOR UPDATE`로 회원 행을 잠근 뒤 ① 같은 `request_id`의 `draw_log`가 있으면 그 결과를 재구성해 반환 ② remaining 확인 ③ 엔진 실행 ④ `draw_log` insert, `member_cell` upsert(select 후 insert/update), `pity_counter` upsert ⑤ 빙고 판정 ⑥ 리워드 훅 ⑦ 광고 카드 선택.

- [ ] **Step 1: 테스트 작성**
  - `DrawServiceTest.draw_consumesOneChance_andStoresCell`.
  - `DrawServiceTest.sameRequestId_twice_returnsSameResult_consumesOnce`.
  - `DrawServiceTest.noChance_409`.
  - `DrawServiceTest.concurrentDraws_withOneChance_onlyOneSucceeds`: 두 스레드가 다른 requestId로 동시에 호출 → 성공 1, `NO_CHANCE` 1. (H2에서 `FOR UPDATE` 동작 확인; MySQL 차이는 배포 계획에서 재검증)
  - `DrawServiceTest.completingTopRow_reportsBingoLine0`: 0,1 보유 상태에서 엔진이 2를 주도록 `RandomGenerator` 스텁 주입 → `newBingoLines=[0]`.
  - `PlayDrawControllerTest.siteClosed_403_unlessRankExcluded`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 뽑기 API`

---

### Task 9: 도감판 조회·선택 API

**Files:**
- Create: `board/PlayBoardController.java`
- Modify: `board/BoardService.java`, `board/BoardMapper.java` + xml
- Test: `board/PlayBoardControllerTest.java`

**Interfaces:**
- Produces:
  - `GET /api/play/boards/{boardId}` → `{id, code, name, cells:[{position, name, rarity, imageUrl, tint, owned, count, info:{title, body} /*owned일 때만*/}], bingoLines:[...], completed}`; 다른 사이트 판 404 `BOARD_NOT_FOUND`.
  - `PUT /api/play/active-board` 본문 `{boardId}` → 204.

- [ ] **Step 1: 테스트 작성** `unownedCell_hidesInfo`, `ownedCell_showsInfo`, `otherSitesBoard_404`, `selectActiveBoard_thenDrawUsesIt`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 도감판 조회와 선택`

---

### Task 10: 리워드 규칙·이벤트와 사이트 리워드 API

**Files:**
- Create: `reward/RewardRule.java`, `reward/RewardEvent.java`, `reward/RewardMapper.java` + xml, `reward/RewardApiController.java`
- Modify: `reward/RewardService.java`
- Test: `reward/RewardServiceTest.java`, `reward/RewardApiControllerTest.java`

**Interfaces:**
- Produces:
  - `RewardService.onDraw(long siteMemberId, String siteId, long drawId, Rarity rarity, long boardId, List<Integer> newLines, boolean boardCompleted) : List<RewardDto>` — 활성 규칙이 있는 코드만 이벤트 생성. `source_ref` 형식: `CLAW:{drawId}`, `BINGO:{memberId}:{boardId}:{line}`, `BOARD:{memberId}:{boardId}`. 중복 키면 기존 이벤트 사용.
  - `record RewardDto(long id, String code, String label, String status)`
  - `GET /v1/rewards?status=PENDING&limit=100&afterId=0` → `{items:[{id, code, label, userKey, createdAt, sourceRef}], nextAfterId}` (사이트 범위, id 오름차순)
  - `POST /v1/rewards/{id}/ack` 본문 `{status:"PAID"|"REJECTED", reason?:string}` → 200 `{id,status}`. 이미 같은 최종 상태면 200(멱등), PAID↔REJECTED 변경 시 409 `REWARD_ALREADY_ACKED`, 다른 사이트 id 404.
  - `GET /api/play/rewards?limit=20` → 내 리워드 목록(라벨·상태) — 게임 화면 "지급 예정/완료" 표시용.

- [ ] **Step 1: 테스트 작성** `onDraw_noActiveRule_noEvent`, `onDraw_bingo_createsOnePerLine`, `onDraw_sameDrawTwice_noDuplicateEvent`, `api_listsOnlyOwnSite`, `ack_idempotent`, `ack_conflict_409`, `ack_otherSite_404`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 리워드 규칙·이벤트·API`

---

### Task 11: 사이트 이벤트·둘러보기 미션·광고 클릭·사용자 요약

**Files:**
- Create: `event/SiteEventController.java`, `event/MissionController.java`, `launch/UserSummaryController.java`
- Modify: `ad/AdService.java`, `chance/ChanceService.java`
- Test: `event/SiteEventControllerTest.java`, `event/MissionControllerTest.java`, `launch/UserSummaryControllerTest.java`

**Interfaces:**
- Produces:
  - `POST /v1/events` 본문 `{userKey, code:"ORDER_COMPLETED", ref:string(1..80)}` → 200 `{granted:boolean}`. `event.orderCompleted.enabled=false`면 `site_event`만 기록하고 `granted=false`. 같은 `(code,ref)` 재전송은 200 `granted=false`. 미등록 userKey는 404 `MEMBER_NOT_FOUND`.
  - `POST /api/play/mission/browse` 본문 `{creativeId}` → 200 `{granted, remaining, linkUrl}`; 클릭 집계 `ad_stat.clicks` +1; 오늘 이미 받았으면 `granted=false`.
  - `GET /v1/users/{userKey}` → `{userKey, remaining, open, activeBoard:{id,name,owned,bingoLines}, lastDrawAt}`; 없으면 404.

- [ ] **Step 1: 테스트 작성** `order_disabled_recordsOnly`, `order_enabled_grantsOncePerDay`, `order_sameRefTwice_noSecondGrant`, `browse_grantsOncePerDay_countsClick`, `summary_unknownUser_404`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 사이트 이벤트·미션·사용자 요약`

---

### Task 11A: 랭킹 기록과 랭킹 API

**Files:**
- Modify: `src/main/resources/db/migration/` — `V2__ranking.sql` 추가
- Create: `ranking/RankingMapper.java` + xml, `ranking/RankingService.java`, `ranking/RankingApiController.java`(`/v1/rankings`), `ranking/PlayRankingController.java`(`/api/play/rankings`)
- Modify: `draw/DrawService.java`(뽑기 후 `RankingService.record` 호출)
- Test: `ranking/RankingServiceTest.java`, `ranking/RankingApiControllerTest.java`

**Interfaces:**
- Produces:
  - 테이블 `ranking_score(site_id, metric VARCHAR(30), period_key VARCHAR(10) /*ALL | 2026-11 | 2026-W46*/, member_id, score INT, achieved_at TIMESTAMP, PK(site_id,metric,period_key,member_id))`
  - 지표(이번 단계): `COLLECTION` = 해당 사이트 전체 도감판의 보유 칸 수. 기록 방식은 "최댓값 유지"(`score`가 커질 때만 갱신하고 `achieved_at` 갱신). 기간 키 `ALL`과 해당 월 `yyyy-MM` 두 개에 함께 기록. 2단계에서 `MOLE_BEST` 지표를 같은 테이블에 추가한다.
  - `RankingService.record(String siteId, long memberId, String metric, int score)` — 현재 Clock 기준 `ALL`·월 키에 반영.
  - `RankingService.top(String siteId, String metric, String periodKey, int limit) : List<RankRow>`; `record RankRow(int rank, String userKey, String displayName, int score, Instant achievedAt)` — 정렬: score 내림차순, 동점은 `achieved_at` 오름차순(먼저 달성한 사람 우선). `rank_excluded=true` 회원 제외.
  - `RankingService.myRank(String siteId, String metric, String periodKey, long memberId) : Optional<RankRow>`
  - `GET /v1/rankings?metric=COLLECTION&period=ALL|yyyy-MM&limit=100` → `{metric, period, items:[RankRow...]}` (사이트 화면에 랭킹을 보여 주거나 월간 보상 대상 산정에 사용)
  - `GET /api/play/rankings?metric=COLLECTION&period=…` → `{items(top 100, displayName만), me}` — 게임 화면 랭킹 탭(Task 16 홈 화면에 탭 추가)

- [ ] **Step 1: 테스트 작성** `record_keepsMax_andUpdatesAchievedAt`, `top_tieBreaksByEarlierAchieved`, `top_excludesRankExcluded`, `record_writesAllAndMonthKeys`, `api_scopedToSite`, `api_invalidPeriod_400`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 랭킹 기록과 API`

---

### Task 12: 미디어 저장소 (콘솔 이미지 업로드)

**Files:**
- Create: `console/MediaStorage.java`(interface), `console/LocalMediaStorage.java`, `common/MediaWebConfig.java`
- Test: `console/LocalMediaStorageTest.java`

**Interfaces:**
- Produces: `MediaStorage.store(MultipartFile file) : String`(공개 URL `${game.public-base-url}/media/{yyyyMM}/{uuid}.{ext}`). 허용 확장자 png/jpg/jpeg/webp/svg, 최대 2MB, 아니면 `ApiException(400,"MEDIA_INVALID")`. `/media/**`를 `game.media.dir`에서 정적 제공.

- [ ] **Step 1: 테스트 작성** `store_png_returnsUrl_andFileExists`(임시 디렉터리), `store_exe_rejected`, `store_tooLarge_rejected`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 미디어 저장소`

---

### Task 13: 관리자 콘솔 — 로그인·사이트·운영 설정

**Files:**
- Create: `console/ConsoleSecurityConfig.java`(또는 `SecurityConfig`에 체인 추가), `console/AdminUserDetailsService.java`, `console/ConsoleController.java`, `console/ConsoleSiteController.java`, `console/ConsoleSettingsController.java`, `templates/console/{layout,login,sites,site-new,settings}.html`
- Test: `console/ConsoleSiteControllerTest.java`, `console/ConsoleSettingsControllerTest.java`

**Interfaces:**
- Produces:
  - `/console/login`(폼 로그인, BCrypt), 로그인 후 `/console`.
  - 권한: `admin_user.site_id IS NULL` → `ROLE_SUPER`(모든 사이트), 아니면 `ROLE_SITE` + 해당 사이트만.
  - `GET /console/sites`, `POST /console/sites`(id, name, allowedIps, allowedOrigins) → 생성 직후 화면에 API 키 1회 표시, `POST /console/sites/{id}/rotate-key`(재발급, 1회 표시) — `ROLE_SUPER`만.
  - `GET/POST /console/sites/{id}/settings` — Task 6의 키 목록을 폼으로, 저장 시 `SettingsService.update` 사용, 하단에 최근 `setting_audit` 20건.
  - 콘솔 메뉴: 사이트·API 키 / 운영 설정 / 도감판·이미지 / 리워드 규칙 / 광고 소재 / 리워드 이벤트.

- [ ] **Step 1: 테스트 작성**(`@WithUserDetails` 또는 `formLogin` MockMvc) `anonymous_redirectsToLogin`, `super_createsSite_showsKeyOnce`(응답 HTML에 `sk_` 포함, DB에는 해시만), `siteAdmin_cannotSeeOtherSite_403`, `settings_save_writesAudit`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 콘솔 로그인·사이트·설정`

---

### Task 14: 관리자 콘솔 — 도감판·리워드 규칙·광고 소재·리워드 이벤트·시뮬레이터

**Files:**
- Create: `console/ConsoleBoardController.java`, `console/ConsoleRewardController.java`, `console/ConsoleAdController.java`, `templates/console/{boards,board-edit,rewards,reward-events,ads,ad-edit}.html`
- Test: `console/ConsoleBoardControllerTest.java`, `console/ConsoleAdControllerTest.java`

**Interfaces:**
- Consumes: `MediaStorage`, `DrawEngine.simulate`, `RewardMapper`, `AdMapper`
- Produces:
  - 도감판: 목록·생성(code, name, sort_order, active), 판 편집 화면에서 9칸 각각 이름·등급·이미지 업로드·tint·정보 카드 제목/본문 저장. 판 저장 시 등급 구성이 9칸 모두 채워졌는지 검증(빈 칸 있으면 `active=true` 불가).
  - 운영 설정 화면 하단에 "밸런스 시뮬레이터" 버튼: 현재 설정으로 `simulate(settings, 2, 60, 2000, 1L)` 결과(첫 빙고·판 완성 중앙값 일수) 표시.
  - 리워드 규칙: 5개 코드별 활성·라벨 편집.
  - 리워드 이벤트: 상태 필터 목록(읽기 전용).
  - 광고 소재: 목록·생성·편집(slot=RESULT_CARD, 제목, 부제, 이미지 업로드, 이동 URL, 구분, 기간, 우선순위, 활성) + 소재별 노출·클릭 합계. 구분 `RX`를 저장할 때 화면 경고 문구 "전문의약품 노출은 법무 확인 후 사용하세요" 표시(저장은 허용).
- [ ] **Step 1: 테스트 작성** `board_activateWithEmptyCell_rejected`, `board_saveCellWithImage_storesUrl`, `ad_createAndList_showsStats`, `simulator_rendersMedianDays`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 콘솔 도감판·리워드·광고·시뮬레이터`

---

### Task 15: 프런트엔드 골격과 SDK

**Files:**
- Create: `frontend/package.json`, `vite.config.ts`(멀티 엔트리: `index.html` → `play/`, `src/sdk/sdk.ts` → `sdk.js` IIFE), `tsconfig.json`, `vitest.config.ts`(jsdom), `src/sdk/sdk.ts`
- Test: `frontend/tests/sdk.test.ts`

**Interfaces:**
- Produces (`window.SaeroGame`):
  - `open(opts: { token: string; game?: "claw"; mode?: "layer" | "fullscreen"; onClose?: () => void; onReward?: (r: { code: string; label: string }) => void }): void` — 문서에 오버레이 `div#saero-game-overlay`와 `iframe`(src = `${scriptOrigin}/play/#token=${token}`, 토큰은 fragment로 전달) 생성. 기본 mode는 창 너비 < 768이면 fullscreen, 아니면 layer(420×720). 이미 열려 있으면 무시.
  - `close(): void` — 오버레이 제거 후 `onClose`.
  - iframe → 부모 `postMessage` 프로토콜: `{source:"saero-game", type:"close"}`, `{type:"reward", code, label}`, `{type:"navigate", url}`(부모 창을 상품 페이지로 이동 후 닫기). 부모는 `event.origin === scriptOrigin`일 때만 처리.
  - `scriptOrigin`은 `document.currentScript.src`의 origin.
- [ ] **Step 1: 테스트 작성** `open_createsIframeWithFragmentToken`, `open_twice_singleOverlay`, `closeMessage_fromGameOrigin_removesOverlayAndCallsOnClose`, `message_fromOtherOrigin_ignored`, `navigateMessage_setsLocation`(location 스텁).
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** 구현. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: SDK`

---

### Task 16: 게임 화면 — API 클라이언트·홈·도감판·결과·정보 카드

**Files:**
- Create: `frontend/index.html`, `src/play/main.ts`, `src/play/api.ts`, `src/play/state.ts`, `src/play/screens/home.ts`, `screens/board.ts`, `screens/result.ts`, `screens/info.ts`, `src/play/styles.css`
- Test: `frontend/tests/api.test.ts`, `frontend/tests/screens.test.ts`

**Interfaces:**
- Consumes: Task 5·6·8·9·10·11 API
- Produces:
  - `api.ts`: `exchange(launchToken): Promise<{playToken}>`, `me()`, `board(id)`, `setActiveBoard(id)`, `draw(requestId)`, `browse(creativeId)`, `rewards()`. 모든 호출은 `Authorization: Bearer`; 401이면 "세션이 만료되었어요. 창을 닫고 다시 열어 주세요." 화면.
  - `main.ts`: `location.hash`에서 토큰을 읽고 즉시 `history.replaceState`로 hash 제거 → 교환 → 홈.
  - `api.ts`에 `rankings(metric, period)` 추가.
  - 홈 화면: 대표 정보(표시명), 오늘 남은 뽑기, 도감판 탭(판 이름·진행 n/9·빙고 줄 수), 랭킹 탭(도감 수집 이번 달·전체, 내 순위 하단 고정), "새로팜 뽑기" 버튼(기회 0이면 비활성 + "내일 또 만나요 · 기회 얻는 방법" 안내), 이용 안내(등급 확률·이월 없음).
  - 도감판 화면: 3×3 칸(보유: 이미지 또는 tint 원, 미보유: 실루엣), 완성 줄 강조, 칸 클릭 시 정보 카드(보유 칸만), 판 선택 버튼(`setActiveBoard`).
  - 결과 화면: 등급·이름·NEW·n/9, 새 빙고 줄 축하, 리워드 라벨(상태 PENDING이면 "지급 예정"), 광고 카드("보러 가기" → `browse` 후 부모에 `navigate` 메시지), "도감판 보기"/"한 번 더"(남은 기회 있을 때).
  - 닫기 버튼 → 부모에 `close` 메시지.
- [ ] **Step 1: 테스트 작성** (fetch 모킹) `api_sendsBearer`, `api_401_showsExpiredScreen`, `home_noChance_disablesDrawButton`, `board_unownedCell_noInfo`, `result_adCardClick_callsBrowseThenPostsNavigate`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS.
- [ ] **Step 5: Commit** `feat: 게임 화면(홈·도감판·결과)`

---

### Task 17: 인형뽑기 장면 (Phaser)

**Files:**
- Create: `frontend/src/play/claw/clawMotion.ts`, `src/play/claw/clawScene.ts`
- Test: `frontend/tests/clawMotion.test.ts`

**Interfaces:**
- Produces:
  - `clawMotion.ts`(순수): `clawX(tMs: number, left: number, right: number, periodMs = 1500): number`(삼각파 왕복), `dropTimeline(totalMs = 3000): { lowerMs: number; grabMs: number; liftMs: number; toChuteMs: number }`(합 = totalMs).
  - `clawScene.ts`: `startClaw(container: HTMLElement, onPress: () => Promise<DrawResult>, onDone: (r: DrawResult) => void): () => void`(정리 함수 반환). 버튼 누름 즉시 `onPress` 호출(서버가 결과 결정), 응답 대기 중 하강 연출, 결과 등급 색 캡슐을 집어 출구로 이동 후 `onDone`. 버튼은 1회만 동작(연타 무시). 그래픽은 덱 SB-04 방향(노란 간판, 유리창, 2색 캡슐, 주황 버튼)을 Phaser 도형으로.
- [ ] **Step 1: 테스트 작성** `clawX_atZero_isLeft`, `clawX_atHalfPeriod_isRight`, `clawX_periodic`, `dropTimeline_sumsToTotal`.
- [ ] **Step 2~4:** FAIL → 구현 → PASS. 장면 자체는 Task 18의 수동 확인으로 검증.
- [ ] **Step 5: Commit** `feat: 인형뽑기 장면`

---

### Task 18: 빌드 통합·Dockerfile·README·로컬 종단 확인

**Files:**
- Modify: `build.gradle`(task `npmBuild`: `frontend`에서 `npm ci && npm run build`, 산출물을 `src/main/resources/static/`로 복사 — `processResources.dependsOn npmBuild`, `-PskipFrontend`로 생략 가능)
- Create: `Dockerfile`(멀티 스테이지: node 20 → 프런트 빌드, temurin 17 jdk → `bootJar -PskipFrontend`, temurin 17 jre 실행; `ecs-test/Dockerfile` 구조 참고), `README.md`(로컬 실행, 환경변수, API 예시 curl), `src/test/resources/demo/host.html`(가짜 사이트 페이지: SDK 로드 후 버튼으로 open)
- Test: 수동 종단 확인 + 전체 테스트

- [ ] **Step 1:** `./gradlew bootRun --args='--spring.profiles.active=local'` 실행.
- [ ] **Step 2:** curl로 `POST /v1/launch`(시드 키) → 토큰 획득.
- [ ] **Step 3:** 브라우저에서 `http://localhost:8080/demo/host.html?token=...`(local 프로필에서만 `/demo/**` 제공) → 게임 열림 → 뽑기 2회 → 도감판에서 칸·정보 카드 확인 → 결과 광고 카드 클릭 시 부모 이동 확인.
- [ ] **Step 4:** `curl /v1/rewards` → 활성 규칙에 맞는 이벤트 확인 → ack → 게임 화면 리워드 상태 갱신 확인.
- [ ] **Step 5:** `/console` 로그인 → 칸 이미지 업로드·설정 변경·시뮬레이터 확인.
- [ ] **Step 6:** `./gradlew clean test` 와 `cd frontend && npm test` 모두 PASS.
- [ ] **Step 7: Commit** `chore: 빌드 통합과 로컬 시연`
