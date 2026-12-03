// 6.3.1 버그 수정: 모빌리티 현금 보호가 이번 달 개발비를 빼지 않아 월말 현금이 마이너스, 맞는 차가 없을 때 이용률 0% 표시,
// 진출 직후 카드 숫자, 맞는 차 없음 할 일의 권역별 되풀이, 시나리오 누적 판매 '0만 대'. 저장 형식 22 그대로
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { monthlyFixed } from '../src/sim/execs';
import { carsFor, mobById, mobInfo, mobPlan } from '../src/sim/mobility';
import { goalVal } from '../src/sim/start';
import { crisisWeights } from '../src/sim/crisis';
import { todoItems } from '../src/sim/todo';
import { monthOf } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 300_000 });
const load = () => Game.fromJSON(JSON.parse(readFileSync('car/tests/fixtures/save-v21.json', 'utf8')) as CarState); // 2014년, 본사 6등급, 해외 3권역 판매 법인
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };

describe('6.3.1 모빌리티', () => {
  it('저장 형식은 6.4.0에서 23으로 올랐다', () => expect(SAVE_VERSION).toBe(23));
  it('현금 보호는 이번 달 쌓인 개발비(결산 때 나감)도 빼고 본다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 }));
    s.cash = monthlyFixed(s) * 6 + 3e6; s.pendingDev = 0; // 개발비가 없으면 차를 산다
    expect(mobPlan(JSON.parse(JSON.stringify(s)), [], monthOf(s.week), () => {}).length).toBe(1);
    s.pendingDev = 3e6; // 쌓인 개발비만큼 여유가 없다
    expect(mobPlan(s, [], monthOf(s.week), () => {})).toEqual([]);
  });
  it('재현: 고급차만 · 수출 지향 · 시드 3, 모빌리티 크게 봇 5년에 월말 현금 마이너스가 없다(6.3.0에서는 2004년 10월 −31억)', () => {
    const g = Game.create({ seed: 3, difficulty: 'normal', scenario: 'bigOnly', trait: 'export', crisis: 'normal' });
    const b = steadyExec({ best: true, world: true, world2: true, subs: true, crisis: 'delegate', mobility: 'big' });
    for (let w = 0; w < 5 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
    expect(g.state.mob?.u.lease).toBeDefined();
    expect(g.state.ledger.filter((e) => e.cash < 0).length).toBe(0);
  });
  it('맞는 차가 모두 판매를 마쳐도 있는 차는 굴리고, 화면 이용률은 실제로 번 값과 같다(0%가 아니다)', () => {
    const g = load(), s = g.state, d = mobById('lease')!;
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 })); months(g, 6);
    const fit = new Set(carsFor(s, d).map((c) => c.np));
    for (const np of s.nameplates) if (fit.has(np.id)) for (const gen of np.generations) if (gen.status === 'onSale') ok(g.command({ type: 'discontinue', generationId: gen.id }));
    months(g, 2);
    expect(carsFor(s, d)).toEqual([]);
    const x = s.mob!.u.lease.domestic, row = mobInfo(s).biz[0].rows[0];
    expect(x.n).toBeGreaterThan(0); expect(x.last!.buy).toBe(0); expect(row.car).toBeNull();
    expect(x.last!.util).toBeGreaterThan(0); expect(row.util).toBe(x.last!.util);
  });
  it('진출 직후(첫 결산 전)는 지난달 손익이 없고, 차가 0대면 이용률은 예상 값', () => {
    const g = load(); ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 }));
    const r0 = mobInfo(g.state).biz[0].rows[0]; expect(r0.n).toBe(0); expect(r0.settled).toBe(false);
    months(g, 1); const r1 = mobInfo(g.state).biz[0].rows[0]; expect(r1.settled).toBe(true); expect(r1.n).toBeGreaterThan(0);
  });
  it('맞는 차가 없는 사업은 할 일 한 줄(권역마다 되풀이하지 않음)', () => {
    const g = load();
    for (const r of ['domestic', 'na', 'eu']) ok(g.command({ type: 'mobSet', biz: 'share', region: r, size: 0 }));
    const t = todoItems(g.state).filter((x) => x.kind === 'mobCar');
    expect(t.length).toBe(1); expect(t[0].title).toContain('국내·북미·유럽');
  });
});

describe('6.3.1 위기 일어난 이유 글', () => {
  it("조건 비율이 0%인 종류(디젤차 0% 등)는 '없어도 기본 확률로 일어남'을 붙인다", () => {
    const s = load().state, w = crisisWeights(s), probe = w.find((x) => x.k === 'crisisProbe')!;
    expect(s.nameplates.flatMap((n) => n.generations).some((g) => g.status === 'onSale' && g.powertrain === 'diesel')).toBe(false);
    expect(probe.why).toBe('판매 중인 디젤차 0% · 없어도 기본 확률로 일어남'); expect(probe.w).toBeGreaterThan(0);
    expect(w.find((x) => x.k === 'crisisSupply')!.why).not.toContain('기본 확률');
  });
});

describe('6.3.1 시나리오 목표 글', () => {
  it("누적 판매 1만 대 아래는 '0만 대'가 아니라 대수로", () => {
    expect(goalVal('sold', 0)).toBe('0대'); expect(goalVal('sold', 4321)).toBe('4,321대');
    expect(goalVal('sold', 300000)).toBe('30만 대'); expect(goalVal('sold', 1234567)).toBe('123만 대');
  });
});
