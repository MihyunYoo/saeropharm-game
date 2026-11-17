import { describe, expect, it } from 'vitest';
import { helpContent, helpToggle } from '../src/play/help';

describe('게임 설명(?)', () => {
  it('세 게임 모두 규칙 설명이 있고, 점수·단계는 게임 상수와 같다', () => {
    const catchText = helpContent('catch', null).flatMap((s) => s.lines).join(' ');
    expect(catchText).toContain('+10점');
    expect(catchText).toContain('+50점');
    expect(catchText).toContain('−5점');
    const mergeText = helpContent('merge', null).flatMap((s) => s.lines).join(' ');
    expect(mergeText).toContain('미니 정제 → 분할 정제');
    expect(mergeText).toContain('+150점');
    expect(helpContent('claw', null).flatMap((s) => s.lines).join(' ')).toContain('꽝은 없어요');
  });

  it('? 버튼을 누르면 펼쳐지고, 다시 누르거나 닫기로 접힌다', () => {
    const [btn, panel] = helpToggle('catch', null);
    expect(panel.hidden).toBe(true);
    btn.click();
    expect(panel.hidden).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    (panel.querySelector('.help-close') as HTMLButtonElement).click();
    expect(panel.hidden).toBe(true);
  });
});
