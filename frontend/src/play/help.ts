import { CATCH_DURATION_MS, POINTS, SPECIAL_VISIBLE_MS } from './catch/catchEngine';
import { el } from './dom';
import { MERGE_POINTS, TIERS, TOP_BONUS } from './merge/mergeRules';
import type { Me } from './types';
import { POINTS as RUN_POINTS, TIME_LIMIT_MS } from './run/runStage';

export type HelpTopic = 'claw' | 'claw3d' | 'catch' | 'merge' | 'run';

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
          '하루 첫 접속(출석) +1, 결과 화면의 "오늘의 상품" 보러 가기 +1, 친구 잡기에서 황금 친구를 처음 잡으면 +1.',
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
          `노란 친구 +${POINTS.normal}점`,
          `황금 친구 +${POINTS.special}점: 한 판에 0~2번, 약 ${SPECIAL_VISIBLE_MS / 1000}초만 반짝 나타나요. 하루 ${catchPlays}판 중 최소 한 번은 나와요.`,
          `눈 감은 졸린 친구는 잡으면 −${POINTS.sleepyPenalty}점. 조심하세요!`,
        ] },
        { title: '보상과 랭킹', lines: [
          '그날 처음 황금 친구를 잡으면 뽑기 기회 +1.',
          '판이 끝나면 이번 주·이번 달 최고 점수와 순위가 나와요.',
          '월간 랭킹은 친구 잡기 이번 달 최고 점수로 정하고, 1~3위에 보상이 있어요(사이트 정책에 따름).',
        ] },
        { title: '알아 두세요', lines: [
          `하루 ${catchPlays}판까지 할 수 있어요. 도중에 나가면 그 판은 무효이고 판수는 줄지 않아요.`,
          '점수는 서버가 다시 확인해요. 비정상 기록은 랭킹에 반영되지 않아요.',
        ] },
      ];
    case 'run':
      return [
        { title: '이렇게 해요 (맛보기 1스테이지)', lines: [
          '◀ ▶ 버튼으로 달리고, 점프 버튼으로 뛰어요. 길게 누르면 높이, 짧게 누르면 낮게 뛰어요. PC는 방향키와 스페이스.',
          `${TIME_LIMIT_MS / 1000}초 안에 스테이지 끝의 약국 문에 도착하면 클리어!`,
        ] },
        { title: '점수', lines: [
          `비타민 +${RUN_POINTS.coin}점 · 십자 상자를 아래에서 치면 비타민이 나와요.`,
          `세균을 위에서 밟으면 +${RUN_POINTS.stomp}점. 옆에서 닿으면 끝나요.`,
          `클리어 보너스 +${RUN_POINTS.clear}점, 남은 시간 1초마다 +${RUN_POINTS.timeBonusPerSec}점.`,
        ] },
        { title: '알아 두세요', lines: [
          '마스크를 쓰면 세균에 한 번 닿아도 버틸 수 있어요.',
          '구멍에 떨어지거나 시간이 끝나면 그때까지의 점수로 끝나요.',
          '점수는 서버가 다시 확인하고, 달리기만의 주간·월간 랭킹에 올라가요.',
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
          '멈춰 있는 알약이 주황색 선을 2초 넘게 넘으면 끝나요(선이 빨개지면 위험!).',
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
