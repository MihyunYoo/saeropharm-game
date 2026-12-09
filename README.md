# 새로팜 게임 플랫폼

어떤 사이트에든 스크립트 한 줄로 붙이는 미니게임 플랫폼입니다. 1단계는 인형뽑기, 도감판 빙고, 리워드 API, 랭킹 API, 관리자 콘솔로 구성됩니다.

- 기획서: [docs/specs/2026-11-09-saeropharm-game-design.md](docs/specs/2026-11-09-saeropharm-game-design.md) (20절이 플랫폼 구조)
- 1단계 개발 계획: [docs/superpowers/plans/2026-11-11-platform-phase1.md](docs/superpowers/plans/2026-11-11-platform-phase1.md)

## 기술 스택

- 서버: Java 17, Spring Boot 3.4, MyBatis, Flyway, Spring Security, Thymeleaf(콘솔)
- DB: MySQL 8(운영), H2 MySQL 모드(로컬·테스트)
- 화면: Vite, TypeScript, Phaser 3(인형뽑기 장면)
- 배포: Docker 이미지

## 로컬 실행

```bash
./gradlew bootRun --args='--spring.profiles.active=local'
```

포트를 바꾸려면 `--server.port=18080 --game.public-base-url=http://localhost:18080`을 함께 넘깁니다.

local 프로필에서만 쓸 수 있는 것:

| 항목 | 값 |
|---|---|
| 가짜 쇼핑몰(임베드 시연) | http://localhost:8080/demo/host.html |
| 관리자 콘솔 | http://localhost:8080/console (admin / admin1234) |
| 시드 사이트 API 키 | `sk_local_saeropharm_dev_key_0000000000000` |

로컬 DB는 메모리 DB라서 서버를 다시 켜면 처음 상태로 돌아갑니다.

## 테스트

```bash
./gradlew test          # 서버 테스트 (프런트엔드 빌드 포함)
./gradlew test -PskipFrontend   # 서버 테스트만
cd frontend && npm test  # 화면·SDK 테스트
```

## 사이트에 붙이는 방법

1. 콘솔에서 사이트를 등록하고 서버 전용 API 키를 받습니다. 키는 사이트 서버에만 보관합니다.
2. 사용자가 게임 버튼을 누르면 사이트 서버가 실행 토큰을 받습니다(2분, 1회용).

```bash
curl -X POST https://<게임 도메인>/v1/launch \
  -H 'Authorization: Bearer <사이트 API 키>' -H 'Content-Type: application/json' \
  -d '{"userKey":"m-1001","displayName":"새로*약국"}'
```

3. 화면에서 SDK로 게임을 엽니다.

```html
<script src="https://<게임 도메인>/sdk.js"></script>
<script>
  SaeroGame.open({ token, onClose: () => {}, onReward: (r) => console.log(r.code, r.label) });
</script>
```

## 사이트 서버용 API

모든 호출에 `Authorization: Bearer <사이트 API 키>`가 필요합니다.

| API | 설명 |
|---|---|
| `POST /v1/launch` | 사용자 키로 실행 토큰 발급(처음 보는 키는 사용자 자동 생성) |
| `GET /v1/users/{userKey}` | 남은 기회, 도전 중인 도감판 진행, 마지막 뽑기 시각 |
| `GET /v1/rankings?metric=COLLECTION&period=ALL\|yyyy-MM` | 랭킹(상위 100) |
| `GET /v1/rewards?status=PENDING&afterId=0&limit=100` | 지급 대기 리워드 이벤트 |
| `POST /v1/rewards/{id}/ack` | 지급 결과 회신 `{"status":"PAID"\|"REJECTED","reason":"..."}` |
| `POST /v1/events` | 사이트 이벤트 `{"userKey","code":"ORDER_COMPLETED","ref"}` (설정에서 켰을 때만 기회 지급) |

리워드 코드: `CLAW_COMMON`, `CLAW_RARE`, `CLAW_LEGEND`, `BINGO_LINE`, `BOARD_COMPLETE`. 플랫폼은 무엇을 달성했는지만 알리고, 무엇을 줄지는 사이트가 정합니다.

## 운영 환경변수

| 변수 | 설명 |
|---|---|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | MySQL 접속 정보 |
| `GAME_JWT_SECRET` | 토큰 서명 키(32바이트 이상, 소스에 넣지 않음) |
| `GAME_PUBLIC_BASE_URL` | 게임 공개 주소(이미지 URL 생성에 사용) |
| `GAME_MEDIA_DIR` | 업로드 이미지 저장 폴더 |
| `GAME_ADMIN_USERNAME`, `GAME_ADMIN_PASSWORD` | 첫 관리자(전체 관리자). 그 아이디가 없을 때만 한 번 만들고, 있으면 바꾸지 않습니다. 비밀번호는 12자 이상이며, 만든 뒤에는 지웁니다. 둘 중 하나만 넣거나 규칙에 맞지 않으면 서버가 켜지지 않습니다. |
| `SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES` | (선택) 믿을 수 있는 프록시 IP 정규식. 기본값은 사설망·루프백 IP입니다. 로드밸런서가 공인 IP일 때만 넣습니다. |

### 로드밸런서·Nginx 뒤에서

- 서버는 바로 앞 접속이 믿을 수 있는 프록시일 때만 `X-Forwarded-For`(방문자 IP)와 `X-Forwarded-Proto`(https)를 받아들입니다. 사이트 API의 IP 허용 목록은 이 방문자 IP로 확인합니다.
- 프록시는 `X-Forwarded-For`의 맨 뒤에 실제 접속 IP를 붙여야 합니다. Nginx에서는 `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`와 `proxy_set_header X-Forwarded-Proto $scheme;`를 씁니다. AWS ALB는 기본으로 붙입니다.
- 게임 서버 포트(8080)는 로드밸런서에서만 들어오게 막습니다. 같은 사설망의 다른 기기가 바로 들어오면 헤더를 꾸며 보낼 수 있습니다.
- 운영에서는 `local`·`share` 프로필을 켜지 않습니다(시연 페이지·시험용 계정이 올라갑니다).

```bash
docker build -t saeropharm-game .
```
