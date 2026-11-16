import { character, clear, el, RARITY_LABEL } from '../dom';
import { BINGO_LINES, type BoardView } from '../types';
import { renderInfo } from './info';

export interface BoardHandlers {
  onSelect: (boardId: number) => void;
  onBack: () => void;
  isActive: boolean;
}

export function renderBoard(root: HTMLElement, view: BoardView, h: BoardHandlers) {
  clear(root);
  const bingoPositions = new Set<number>();
  for (const line of view.bingoLines) {
    BINGO_LINES[line]?.forEach((p) => bingoPositions.add(p));
  }
  const owned = view.cells.filter((c) => c.owned).length;

  const back = el('button', { className: 'icon-btn', 'data-action': 'back', 'aria-label': '뒤로' }, '←');
  back.addEventListener('click', h.onBack);
  const header = el('header', { className: 'top' }, back,
    el('h2', {}, view.name),
    el('span', { className: 'chip' }, `${owned}/9 · 빙고 ${view.bingoLines.length}`));

  const grid = el('div', { className: 'bingo-grid', role: 'grid' });
  const infoSlot = el('div', { className: 'info-slot' });
  for (const cell of [...view.cells].sort((a, b) => a.position - b.position)) {
    const classes = ['cell', cell.owned ? 'owned' : 'locked', `rarity-${cell.rarity.toLowerCase()}`];
    if (bingoPositions.has(cell.position)) {
      classes.push('bingo');
    }
    const node = el('button', {
      className: classes.join(' '),
      'data-pos': cell.position,
      'aria-label': cell.owned ? `${cell.name} (${RARITY_LABEL[cell.rarity] ?? cell.rarity})` : '아직 못 만난 칸',
    }, character(cell.imageUrl, cell.tint, 52, cell.owned),
      cell.count > 1 ? el('span', { className: 'count' }, `×${cell.count}`) : null);
    node.addEventListener('click', () => {
      if (cell.owned && cell.info) {
        renderInfo(infoSlot, cell.name, cell.info);
      }
    });
    grid.append(node);
  }

  const select = el('button', { className: h.isActive ? 'cta ghost' : 'cta', 'data-action': 'select', disabled: h.isActive },
    h.isActive ? '지금 도전 중인 판' : '이 판에 도전하기');
  select.addEventListener('click', () => h.onSelect(view.id));

  root.append(header, grid,
    el('p', { className: 'hint' }, '모은 칸을 누르면 정보 카드가 열려요. 한 줄을 맞추면 빙고!'),
    select, infoSlot);
}
