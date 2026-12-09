import { CATCH_DURATION_MS, POINTS, SPECIAL_VISIBLE_MS } from './catch/catchEngine';
import { el } from './dom';
import { MERGE_POINTS, TIERS, TOP_BONUS } from './merge/mergeRules';
import type { Me } from './types';
import { BOOST, POINTS as RUN_POINTS, START_LIVES, START_TIME_MS, TIMER_BONUS_MS } from './run/runStage';
import { POINTS as SMASH_POINTS, SPEED_STEP_MS as SMASH_STEP_MS, START_LIVES as SMASH_LIVES, WINDOW as SMASH_WINDOW } from './smash/smashEngine';
import { MAX_LIVES as BASKET_MAX, POINTS as BASKET_POINTS, STAGE_MS as BASKET_STAGE_MS, START_LIVES as BASKET_LIVES } from './basket/basketEngine';
import { BAKE_START_MS, CLOCK_BONUS_MS, MISS_PENALTY_MS, POINTS as BAKE_POINTS } from './bake/bakeEngine';

export type HelpTopic = 'claw' | 'claw3d' | 'catch' | 'merge' | 'run' | 'bake' | 'smash' | 'basket';

interface HelpSection {
  title: string;
  lines: string[];
}

/** 게임별 규칙·기능 설명. 점수·단계는 게임 코드의 상수에서 가져와 설명과 실제가 어긋나지 않게 한다. */
export function helpContent(topic: HelpTopic, me: Me | null): HelpSection[] {
  const rates = me?.guide.rates;
  const catchPlays = me?.games?.catch?.dailyPlays ?? 3;
  const mergePlays = me?.games?.merge?.dailyPlays ?? 3;
  switch (topic) {
    case 'claw3d': {
      const [, ...rest] = helpContent('claw', me);
      return [
        { title: '이렇게 해요 (3D 인형뽑기)', lines: [
          '조이스틱 손잡이를 끌거나 방향키로 집게를 앞뒤·좌우로 옮겨요. 위 = 안쪽, 아래 = 앞쪽.',
          '내리기 버튼(스페이스)을 누르면 집게가 내려가 캡슐을 집어요. 바닥의 주황 고리가 집게 바로 아래예요.',
          '캡슐 가운데를 잘 맞추면 꽉 잡혀("잡았다!") 출구로 옮겨 떨어뜨려요("획득!"). 조금 빗나가면 들다 놓치고("아깝다!"), 많이 빗나가면 빈 집게("다시!").',
          '놓쳐도 기회는 그대로예요. 집게는 움직이는 시간(30초) 안에 몇 번이든 다시 내릴 수 있어요. 시간이 끝나면 가장 가까운 캡슐을 자동으로 집어요(꽝 없음).',
          '앞뒤 거리가 헷갈리면 "옆에서 보기"로 시점을 바꿔 보세요. 집게는 줄에 매달려 있어서 급히 움직이면 흔들려요.',
        ] },
        ...rest,
      ];
    }
    case 'claw':
      return [
        { title: '이렇게 해요', lines: [
          '캡슐은 투명해서 안에 든 인형이 보여요. NEW 표시는 내 도감에 아직 없는 인형이에요.',
          '집게가 좌우로 움직이며 바로 아래 캡슐에 주황 고리를 보여 줘요. 원하는 캡슐 위에 왔을 때 "지금!"을 누르세요.',
          '집게가 그 캡슐을 집어("잡았다!") 출구로 옮겨 떨어뜨리면("획득!") 내 것이 돼요. 꽝은 없어요.',
        ] },
        { title: '무엇이 나오나요', lines: [
          rates ? `등급 확률: 일반 ${rates.common}% · 희귀 ${rates.rare}% · 전설 ${rates.legend}%` : '등급은 일반·희귀·전설 세 가지예요.',
          '진열되는 캡슐 구성은 매번 서버가 확률표로 정해요. 그중 무엇을 집을지는 내 타이밍!',
          '같은 인형이 계속 겹치면 NEW 캡슐이, 오래 안 나오면 희귀 이상 캡슐이 반드시 진열되도록 보장해요.',
        ] },
        { title: '도감판과 빙고', lines: [
          '뽑은 인형은 지금 고른 도감판의 칸에 들어가요. 홈의 도감판에서 판을 바꿀 수 있어요.',
          '가로·세로·대각선 한 줄을 채우면 빙고! 판을 모두 채우면 완성 보상이 있어요.',
          '모은 칸을 누르면 건강·복약 정보 카드가 열려요.',
        ] },
        { title: '기회 얻기', lines: [
          '하루 첫 접속(출석) +1, 결과 화면의 "오늘의 상품" 보러 가기 +1, 세균 잡기에서 황금 세균를 처음 잡으면 +1.',
          '남은 기회는 다음 날로 넘어가지 않아요. 버튼을 누른 뒤 창을 닫아도 결과는 저장돼요.',
        ] },
      ];
    case 'catch':
      return [
        { title: '이렇게 해요', lines: [
          `${CATCH_DURATION_MS / 1000}초 동안 3×3 구멍에서 튀어나오는 친구를 눌러 잡아요. 3·2·1 뒤에 시작해요.`,
          '시간이 갈수록 친구가 더 빨리 나타났다 사라져요.',
        ] },
        { title: '점수', lines: [
          `세균 +${POINTS.normal}점`,
          `황금 세균 +${POINTS.special}점: 한 판에 0~2번, 약 ${SPECIAL_VISIBLE_MS / 1000}초만 반짝 나타나요. 하루 ${catchPlays}판 중 최소 한 번은 나와요.`,
          `분홍 유산균(착한 균)은 잡으면 −${POINTS.sleepyPenalty}점. 조심하세요!`,
        ] },
        { title: '보상과 랭킹', lines: [
          '그날 처음 황금 세균를 잡으면 뽑기 기회 +1.',
          '판이 끝나면 이번 주·이번 달 최고 점수와 순위가 나와요.',
          '월간 랭킹은 세균 잡기 이번 달 최고 점수로 정하고, 1~3위에 보상이 있어요(사이트 정책에 따름).',
        ] },
        { title: '알아 두세요', lines: [
          `하루 ${catchPlays}판까지 할 수 있어요. 도중에 나가면 그 판은 무효이고 판수는 줄지 않아요.`,
          '점수는 서버가 다시 확인해요. 비정상 기록은 랭킹에 반영되지 않아요.',
        ] },
      ];
    case 'run':
      return [
        { title: '이렇게 해요', lines: [
          '약사님은 저절로 앞으로 달려요. 키보드: 스페이스·↑ 점프, ↓ 누르고 있기 슬라이드.',
          '휴대폰: 게임 화면 오른쪽을 누르면 점프, 왼쪽을 누르고 있으면 슬라이드. 길게 누르면 높이, 짧게 누르면 낮게 뛰어요.',
          '빨강·흰 줄무늬 낮은 막대는 슬라이드로 밑을 지나가요. 서서 부딪히면 목숨이 줄어요.',
          '공중에서 한 번 더 누르면 이단 점프! 세균을 밟으면 이단 점프가 다시 채워져요.',
          '벽이나 계단에 막혀 멈추면 화면에 밀려요. 화면 왼쪽 끝에 닿으면 목숨이 줄어요(가까워지면 왼쪽이 붉게 깜빡여요).',
          '약국 문에 닿으면 다음 스테이지로! 점수는 계속 더해지고, 스테이지가 오를수록 확 빨라지고 세균·막대가 많아져요.',
          `초록 스피드 물약을 먹으면 ${BOOST.ms / 1000}초 동안 대시! 그동안 부딪힌 세균과 막대는 부숴요.`,
        ] },
        { title: '목숨과 시간', lines: [
          `목숨 ${START_LIVES}개로 시작해요. 세균에 옆으로 닿거나 구멍에 빠지면 목숨 1개가 줄고 그 근처에서 다시 달려요.`,
          '반짝이는 특별 약봉투를 먹으면 목숨 +1!',
          `기본 ${START_TIME_MS / 1000}초. 길에 있는 시계를 먹으면 +${TIMER_BONUS_MS / 1000}초!`,
          '목숨을 모두 잃거나 시간이 끝나면 그때까지의 점수로 끝나요.',
        ] },
        { title: '점수', lines: [
          `비타민 +${RUN_POINTS.coin}점 · 십자 상자를 아래에서 치면 비타민이 나와요.`,
          `세균을 위에서 밟으면 +${RUN_POINTS.stomp}점.`,
          `스테이지를 깰 때마다 +${RUN_POINTS.clear}점.`,
          '마스크를 쓰면 세균에 한 번 닿아도 목숨이 줄지 않아요.',
          '점수는 서버가 다시 확인하고, 달리기만의 주간·월간 랭킹에 올라가요.',
        ] },
      ];
    case 'basket':
      return [
        { title: '이렇게 해요', lines: [
          '약사님이 머리에 인 바구니로 떨어지는 약을 받아요. 세균은 피하세요! 바구니뿐 아니라 몸에 닿아도 목숨 −1이에요.',
          '키보드 ← → (A·D)로 움직여요. 휴대폰은 화면을 누른 채 좌우로 끌면 약사님이 손가락을 따라가요.',
          `목숨(하트)은 ${BASKET_LIVES}개로 시작해요. 세균을 받으면 −1, 다 잃으면 끝!`,
          `떨어지는 하트를 받으면 목숨 +1(최대 ${BASKET_MAX}개).`,
          `${BASKET_STAGE_MS / 1000}초마다 스테이지가 올라가요. 올라갈수록 빨라지고 세균이 많아져요.`,
        ] },
        { title: '점수', lines: [
          `약 +${BASKET_POINTS.pill}점 · 반짝이는 황금 약 +${BASKET_POINTS.gold}점`,
          '약을 이어서 받으면 콤보! 약을 놓치거나 세균을 받으면 콤보가 0이 돼요(점수는 그대로).',
          '점수는 서버가 다시 확인하고, 약 바구니만의 주간·월간 랭킹에 올라가요.',
        ] },
      ];
    case 'smash':
      return [
        { title: '이렇게 해요', lines: [
          '세균이 왼쪽·오른쪽 두 줄로 떨어져요. 아래 점선(동그라미)에 닿는 순간 ← 또는 → 를 눌러 팡!',
          '휴대폰은 화면 왼쪽·오른쪽을 누르면 돼요. 띠로 이어진 두 세균은 ← → 를 같이 눌러요(휴대폰은 두 손가락).',
          '세균이 선에 닿는 순간 "틱" 소리가 나요(왼쪽은 낮은 음, 오른쪽은 높은 음). 소리에 맞춰 누르면 쉬워요. 🔊 버튼으로 끌 수 있어요.',
          `세균을 놓치면 목숨 −1. 목숨 ${SMASH_LIVES}개를 다 잃으면 끝! ${SMASH_STEP_MS / 1000}초마다 한 단계씩 빨라져요.`,
        ] },
        { title: '조심! 폭탄·줄줄이·함정', lines: [
          '💣 폭탄은 누르면 펑! 목숨 −1. 그냥 보내면 괜찮아요. 폭탄은 "틱" 소리도 나지 않아요.',
          '"줄줄이!" 표시가 붙은 세균들은 보통보다 훨씬 빠르게, 짧은 간격으로 쏟아져요. 한 줄로 계속, 번갈아, 섞여서 와요.',
          '마구 누르는 게 아니라, 한 마리가 선에 닿을 때마다 그 줄을 한 번씩 차례로 눌러요.',
          '20초가 지나면 함정도 나와요: 한 줄은 세균, 반대 줄은 폭탄이 같은 때에 와요. 띠가 없으면 같이 누르지 마세요.',
        ] },
        { title: '마구 누르면 안 돼요', lines: [
          `세균이 닿기 전 너무 일찍(${SMASH_WINDOW.good / 1000}초보다 먼저) 누르면 "너무 빨라요!" — 그 세균은 놓친 것이 돼요(목숨 −1).`,
          '아무것도 오지 않는 줄을 누르면 콤보가 끊기고 그 줄이 잠깐 잠겨요. 띠로 이어진 때가 아닌데 ← → 를 같이 눌러도 마찬가지예요.',
        ] },
        { title: '캡슐(비타민)', lines: [
          `캡슐도 선에 닿을 때 눌러서 먹어요. 목숨이 줄어 있으면 목숨 +1, 가득하면 +${SMASH_POINTS.vitamin}점.`,
          '캡슐을 그냥 보내도 벌점은 없어요. 콤보도 그대로예요.',
        ] },
        { title: '콤보', lines: [
          '세균·황금 세균·캡슐을 맞힐 때마다 콤보 +1. 숫자는 판 가운데 위에 계속 보여요.',
          '콤보가 0이 되는 때: 세균을 놓쳤을 때, 폭탄을 눌렀을 때, 너무 일찍 눌렀을 때, 빈 줄을 눌렀을 때. 20콤보마다 피버!',
        ] },
        { title: '점수', lines: [
          `딱 맞춰(±${SMASH_WINDOW.perfect / 1000}초) PERFECT +${SMASH_POINTS.perfect}점 · 조금 어긋나면(±${SMASH_WINDOW.good / 1000}초) GOOD +${SMASH_POINTS.good}점`,
          `반짝이는 황금 세균 +${SMASH_POINTS.gold}점 · 캡슐 +${SMASH_POINTS.vitamin}점`,
          '점수는 서버가 다시 확인하고, 세균 팡팡만의 주간·월간 랭킹에 올라가요.',
        ] },
      ];
    case 'bake':
      return [
        { title: '이렇게 해요', lines: [
          '빈 틀을 누르면 고른 소(팥·슈크림·고구마)를 넣은 반죽을 부어요.',
          '틀 둘레의 바늘이 흰 칸에 오면 눌러서 뒤집고, 다른 면도 흰 칸에서 한 번 더 눌러 꺼내요.',
          '너무 일찍 꺼내면 덜 익고, 빨간 칸까지 두면 타요. 탄 빵은 눌러서 버려요.',
          `기본 ${BAKE_START_MS / 1000}초. 철판 위에 가끔 나오는 시계를 누르면 +${CLOCK_BONUS_MS / 1000}초!`,
          `빵을 태우거나 덜 익은 채로 꺼내면 시간이 ${MISS_PENALTY_MS / 1000}초 줄어요.`,
        ] },
        { title: '점수', lines: [
          `두 면 모두 흰 칸 = 완벽 +${BAKE_POINTS.perfect}점 · 한 면이라도 살짝 벗어나면 좋아요 +${BAKE_POINTS.good}점`,
          `손님이 주문한 소로 개수를 채우면 주문 완료 +${BAKE_POINTS.order}점`,
          `탄 빵은 −${BAKE_POINTS.burntPenalty}점, 덜 익은 빵은 0점이에요.`,
          '완벽을 이어 가면 콤보, 5콤보마다 피버!',
        ] },
        { title: '알아 두세요', lines: [
          '도중에 나가면 그 판은 무효이고 판수는 줄지 않아요.',
          '점수는 서버가 다시 확인하고, 새로빵 굽기만의 주간·월간 랭킹에 올라가요.',
        ] },
      ];
    case 'merge':
      return [
        { title: '이렇게 해요', lines: [
          '용기 위에서 원하는 위치를 누르면 알약이 떨어져요. 위쪽 오른편에 다음 알약이 보여요.',
          '같은 모양 두 개가 닿으면 합쳐져 다음 단계로 변신해요.',
          `변신 순서: ${TIERS.map((t) => t.name).join(' → ')}`,
        ] },
        { title: '점수', lines: [
          `합칠 때마다 점수: 단계가 높을수록 커요(분할 정제 +${MERGE_POINTS[1]} … 새로 캡슐 +${MERGE_POINTS[MERGE_POINTS.length - 1]}).`,
          `새로 캡슐 두 개가 만나면 둘 다 사라지며 보너스 +${TOP_BONUS}점!`,
        ] },
        { title: '끝나는 때', lines: [
          '멈춰 있는 알약이 회색 선을 2초 넘게 넘으면 끝나요(선이 빨개지면 위험!).',
          '"여기서 끝내기"로 지금 점수로 끝낼 수도 있어요.',
        ] },
        { title: '랭킹', lines: [
          `하루 ${mergePlays}판까지 할 수 있어요. 도중에 나가면 그 판은 무효이고 판수는 줄지 않아요.`,
          '알약 합치기만의 이번 주·이번 달·전체 순위가 따로 있어요.',
        ] },
      ];
  }
}

/**
 * 제목 옆 "?" 버튼과 펼침 설명. 버튼을 누르면 설명이 열리고 닫힌다.
 * 반환: [버튼, 설명 패널] — 버튼은 머리말에, 패널은 머리말 바로 아래에 넣는다.
 */
export function helpToggle(topic: HelpTopic, me: Me | null): [HTMLButtonElement, HTMLElement] {
  const panel = el('section', { className: 'help-panel', 'aria-label': '게임 설명' });
  panel.hidden = true;
  for (const s of helpContent(topic, me)) {
    const list = el('ul', {});
    s.lines.forEach((line) => list.append(el('li', {}, line)));
    panel.append(el('h3', {}, s.title), list);
  }
  const closeBtn = el('button', { className: 'help-close' }, '설명 닫기');
  panel.append(closeBtn);
  const btn = el('button', { className: 'help-btn', 'aria-label': '게임 설명 보기', 'aria-expanded': 'false', 'data-action': 'help' }, '?');
  const toggle = () => {
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
    btn.classList.toggle('on', !panel.hidden);
  };
  btn.addEventListener('click', toggle);
  closeBtn.addEventListener('click', toggle);
  return [btn, panel];
}
