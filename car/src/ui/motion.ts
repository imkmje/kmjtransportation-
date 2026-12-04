// 7.2.1 화면 움직임. 화면은 시간이 흐를 때마다 통째로 다시 그려지므로(innerHTML), 움직임은 "바뀐 때만" 붙인다:
// 화면 키가 바뀐 때만 진입 움직임, 같은 칸의 숫자가 바뀐 때만 굴리기. 시간 흐름으로 같은 화면을 다시 그릴 때는 진입을 다시 하지 않는다.
import { config } from '../config';

export const MOTION_KEY = 'car-company-motion'; // 기기 저장소: '0'이면 움직임 줄이기 켬(공개 장면 설정과 같은 방식)
const M = config.motion;

/** 움직임을 끌지: 설정 '움직임 줄이기'(저장값 '0') 또는 기기의 동작 줄이기 */
export const motionOff = (stored: string | null, reduce: boolean): boolean => stored === '0' || reduce;
/** 감속 곡선(ease-out, 0~1) */
export const easeOut = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
/** 화면 키 비교: 처음 본 키는 false, 그 뒤로는 키가 바뀐 때만 true */
export function keyWatch(): (key: string) => boolean {
  let prev: string | null = null;
  return (key) => { const c = prev !== null && prev !== key; prev = key; return c; };
}

const NUM = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(\D*)$/;
/** 숫자 하나가 든 글자 a → b를 t(0~1)만큼 굴린 글자. 앞뒤 글자(부호·단위)가 다르거나 숫자가 하나가 아니면 null(바로 바꾼다) */
export function rollText(a: string, b: string, t: number): string | null {
  const x = NUM.exec(a), y = NUM.exec(b);
  if (!x || !y || x[1] !== y[1] || x[3] !== y[3]) return null;
  if (t >= 1) return b;
  const va = Number(x[2].replace(/,/g, '')), vb = Number(y[2].replace(/,/g, '')), dec = (y[2].split('.')[1] ?? '').length;
  const v = va + (vb - va) * easeOut(t);
  return y[1] + v.toLocaleString('ko-KR', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: x[2].includes(',') || y[2].includes(',') }) + y[3];
}

/** CSS 변수(길이·곡선)를 config 값으로(한곳에서 정하게) */
export function applyMotionVars(root: HTMLElement): void {
  for (const k of ['enter', 'flip', 'flash', 'grow', 'fold', 'press'] as const) root.style.setProperty(`--m-${k}`, `${M[k]}ms`);
  root.style.setProperty('--m-ease', M.ease); root.style.setProperty('--m-shift', `${M.shift}px`);
}

/** 숫자 굴리기: 칸(key)마다 마지막 값을 기억하고, 값이 바뀐 때만 이전 값에서 새 값으로 굴린다. 다시 그려 칸이 새로 만들어져도 key로 이어 간다 */
export function createRoller(now: () => number) {
  type Roll = { node: Text; from: string; to: string; t0: number };
  const rolls = new Map<string, Roll>(), last = new Map<string, string>();
  let raf = 0;
  const at = (r: Roll) => rollText(r.from, r.to, (now() - r.t0) / M.roll) ?? r.to;
  const step = () => {
    raf = 0;
    for (const [k, r] of rolls) { if (!r.node.isConnected || now() - r.t0 >= M.roll) { r.node.data = r.to; rolls.delete(k); } else r.node.data = at(r); }
    if (rolls.size) raf = requestAnimationFrame(step);
  };
  return {
    /** el 안의 첫 숫자 글자를 본다. on=false면 기억만 하고 바로(굴리는 중이면 끝 값으로) */
    see(key: string, el: Element | null, on: boolean): void {
      const node = el && [...el.childNodes].find((n): n is Text => n.nodeType === 3 && /\d/.test((n as Text).data));
      if (!node) return;
      const r = rolls.get(key);
      if (r && r.node === node) { if (!on) { node.data = r.to; rolls.delete(key); } return; } // 굴리는 중인 칸(지금 글자는 내가 쓴 값)
      const to = node.data, from = r ? at(r) : last.get(key);
      last.set(key, to);
      if (r && r.to === to && on) { r.node = node; node.data = from!; return; } // 다시 그려졌지만 목표는 그대로: 이어 굴린다
      rolls.delete(key);
      if (!on || from === undefined || from === to || rollText(from, to, 0) === null) return;
      rolls.set(key, { node, from, to, t0: now() }); node.data = from;
      if (!raf) raf = requestAnimationFrame(step);
    },
    /** key가 prefix로 시작하는 기억을 지운다(화면이 바뀌면 그 화면 숫자는 굴리지 않고 새로 시작) */
    forget(prefix = ''): void { for (const m of [rolls, last]) for (const k of [...m.keys()]) if (k.startsWith(prefix)) { const r = rolls.get(k); if (r) r.node.data = r.to; m.delete(k); } },
    get busy() { return rolls.size; },
  };
}
