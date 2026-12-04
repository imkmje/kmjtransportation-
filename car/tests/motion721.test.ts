// 7.2.1 화면 움직임의 순수 함수: 화면 키 비교(바뀐 때만 진입), 숫자 굴리기 보간, 움직임 줄이기 판단
import { describe, expect, it } from 'vitest';
import { easeOut, keyWatch, motionOff, rollText } from '../src/ui/motion';
import { config } from '../src/config';

describe('7.2.1 화면 움직임', () => {
  it('화면 키: 처음은 진입 아님, 같은 키로 다시 그리면 진입 아님, 바뀐 때만 진입', () => {
    const w = keyWatch();
    expect(w('today|today||')).toBe(false);
    expect(w('today|today||')).toBe(false); // 시간 흐름으로 같은 화면 다시 그리기
    expect(w('fin|fin||')).toBe(true);
    expect(w('fin|fin||')).toBe(false);
    expect(w('group|company|hqstaff|')).toBe(true);
  });
  it('움직임 줄이기: 설정 켬(저장값 0) 또는 기기 동작 줄이기면 끔', () => {
    expect(motionOff(null, false)).toBe(false);
    expect(motionOff('1', false)).toBe(false);
    expect(motionOff('0', false)).toBe(true);
    expect(motionOff(null, true)).toBe(true);
  });
  it('감속 곡선: 0 → 0, 1 → 1, 앞쪽이 빠름, 범위 밖은 잘림', () => {
    expect(easeOut(0)).toBe(0); expect(easeOut(1)).toBe(1); expect(easeOut(2)).toBe(1); expect(easeOut(-1)).toBe(0);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
  });
  it('숫자 굴리기: 단위·부호가 같으면 중간 값, 끝은 정확히 새 값', () => {
    expect(rollText('30억', '42.3억', 0)).toBe('30.0억');
    expect(rollText('30억', '42.3억', 1)).toBe('42.3억');
    const m = rollText('30억', '42.3억', 0.5)!; expect(m.endsWith('억')).toBe(true);
    const v = Number(m.replace('억', '')); expect(v).toBeGreaterThan(30); expect(v).toBeLessThan(42.3);
    expect(rollText('1,200만원', '9,800만원', 0.5)).toMatch(/^\d,\d{3}만원$/); // 자리 쉼표 유지
    expect(rollText('▲3.4억', '▲1.1억', 0.99)).toMatch(/^▲1\.\d억$/);
    expect(rollText('12', '15', 1)).toBe('15');
  });
  it('숫자 굴리기: 단위·부호가 바뀌거나 숫자가 둘이면 굴리지 않음(null → 바로)', () => {
    expect(rollText('▲3.4억', '▼1.1억', 0.5)).toBeNull();
    expect(rollText('9,800만원', '1.2억', 0.5)).toBeNull();
    expect(rollText('1조 2,345억', '1조 2,400억', 0.5)).toBeNull();
    expect(rollText('없음', '3', 0.5)).toBeNull();
  });
  it('길이는 지시 범위(전환 150~250ms, 숫자 300~500ms)', () => {
    const M = config.motion;
    for (const x of [M.enter, M.flip, M.fold]) { expect(x).toBeGreaterThanOrEqual(150); expect(x).toBeLessThanOrEqual(250); }
    expect(M.roll).toBeGreaterThanOrEqual(300); expect(M.roll).toBeLessThanOrEqual(500);
  });
});
