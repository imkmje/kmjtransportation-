// 7.3.0 공장 등급 확장: 국내 공장 8~10등급·현지 공장 4등급의 조건·비용·능력, 등급별 배열 범위, 올리지 않으면 7.2.1과 같은 결과,
// 생산 임원 제안·현금 조건, 시나리오 상한, 늘어난 생산이 수출로 흘러감, 옛 저장에서 승급
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { Game } from '../src/sim/game';
import { steady, steadyExec } from '../src/sim/bots';
import { capacityOf, factoryExpandError, linesOf } from '../src/sim/company';
import { factoryInfo } from '../src/sim/queries';
import { plantCapOf, plantCost, plantError, regionViews } from '../src/sim/world';
import { chronicle } from '../src/sim/museum';
import { crisisWeights } from '../src/sim/crisis';
import { monthOf } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { cut780, ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 600_000 });
const F = config.factory.levels, P = config.world.plant.levels;
const FIX = 'car/tests/fixtures/save-v22.json'; // 6.3.1로 만든 2024년 판: 공장 7등급, 본사 7등급, 평판 552, 현금 26조, 3권역 판매 법인 3등급·현지 공장 3등급
const load = () => Game.fromJSON(JSON.parse(readFileSync(FIX, 'utf8')) as CarState);
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
// 7.7.0 기록 칸(고객층별 판매 segSold·개발 시작 주 devFrom)은 결과를 바꾸지 않으므로 빼고 7.6.0 기준값과 비교한다
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };

describe('7.3.0 국내 공장 8~10등급', () => {
  it('등급 표: 한도·라인·유지비가 늘고 승급비가 크게 뛴다, 조건은 본사 7·7(+평판)·8등급', () => {
    expect(F.length).toBe(10);
    for (let i = 7; i < 10; i++) {
      expect(F[i].capacity).toBeGreaterThan(F[i - 1].capacity); expect(F[i].lines).toBeGreaterThan(F[i - 1].lines);
      expect(F[i].upkeep).toBeGreaterThan(F[i - 1].upkeep); expect(F[i].cost).toBeGreaterThan(F[i - 1].cost * 1.8);
      expect(F[i].upkeep / F[i].capacity).toBeCloseTo(F[6].upkeep / F[6].capacity, 0); // 한도 1대당 유지비는 7등급과 같은 결
    }
    expect(F[7].cost).toBeGreaterThanOrEqual(4e8); expect(F[7].cost).toBeLessThanOrEqual(8e8);
    expect([F[7].hq, F[8].hq, F[9].hq]).toEqual([7, 7, 8]); expect(F[8].rep).toBeGreaterThan(0);
  });
  it('조건 문구: 본사 등급·평판·현금, 공사 중', () => {
    const s = load().state;
    s.hqLevel = 6; expect(factoryExpandError(s)).toBe('공장 8등급은 본사 7등급부터 지을 수 있습니다(지금 6등급).');
    s.hqLevel = 7; const cash = s.cash; s.cash = F[7].cost - 1; expect(factoryExpandError(s)).toBe('현금이 모자랍니다.'); s.cash = cash;
    expect(factoryExpandError(s)).toBeNull();
    s.factory.level = 8; s.reputation = F[8].rep! - 1; expect(factoryExpandError(s)).toContain(`평판 ${F[8].rep} 이상`);
    s.reputation = 999; s.factory.level = 9; expect(factoryExpandError(s)).toContain('본사 8등급');
    s.hqLevel = 8; s.cash = 1e10; expect(factoryExpandError(s)).toBeNull();
    s.factory.level = 10; expect(factoryExpandError(s)).toBe('공장이 최고 등급입니다.');
  });
  it('8등급 증설: 건설비·공사 기간, 끝나면 한도·라인이 늘고 연대기·유지비에 남는다', () => {
    const g = load(), s = g.state, c0 = s.cash;
    ok(g.command({ type: 'expandFactory' }));
    expect(c0 - s.cash).toBe(F[7].cost); expect(s.factory.build).toEqual({ level: 8, doneMonth: monthOf(s.week) + F[7].buildMonths! });
    months(g, F[7].buildMonths! + 1);
    expect(s.factory.level).toBe(8); expect(linesOf(s)).toBe(F[7].lines);
    expect(capacityOf(s)).toBeGreaterThanOrEqual(F[7].capacity);
    expect(chronicle(s).some((x) => x.text === '공장 8등급 증설 착수')).toBe(true);
    const e = s.ledger.at(-1)!; expect(e.upkeep - (e.upkeepHq ?? 0)).toBeGreaterThanOrEqual(F[7].upkeep * 0.5); // 연구 유지비 감면이 있어도 7등급보다 크다
    expect(e.upkeep - (e.upkeepHq ?? 0)).toBeGreaterThan(F[6].upkeep * 0.9);
  });
  it('등급별 배열·계산이 10등급에서 범위를 벗어나지 않는다(정보 화면, 위기 가중치)', () => {
    const s = load().state; s.factory.level = 10; s.hqLevel = 8;
    const f = factoryInfo(s); expect(f.current.capacity).toBe(F[9].capacity); expect(f.next).toBeNull(); expect(f.reason).toBe('공장이 최고 등급입니다.');
    expect(Number.isFinite(capacityOf(s))).toBe(true);
    for (const w of crisisWeights(s)) expect(Number.isFinite(w.w)).toBe(true);
    s.factory.level = 7; expect(factoryInfo(s).next).toMatchObject({ level: 8, hq: 7, capacity: F[7].capacity });
  });
  it("'작은 회사' 시나리오(본사 2등급까지)는 8등급을 지을 수 없다(본사 조건)", () => {
    const s = load().state; s.start = { ...(s.start ?? { year: 1970, condition: 'normal', challenges: [] }), scen: { id: 'small' } } as CarState['start'];
    s.hqLevel = 2; expect(factoryExpandError(s)).toContain('본사 7등급');
  });
});

describe('7.3.0 현지 공장 4등급', () => {
  it('한도 2만 대, 건설비·유지비 × 권역 배수, 판매 법인 3등급부터', () => {
    expect(P.length).toBe(4); expect(P[3].capacity).toBe(20000); expect(plantCapOf(4)).toBe(20000);
    expect(P[3].cost).toBeGreaterThan(P[2].cost * 2); expect(P[3].upkeep / P[3].capacity).toBeCloseTo(P[2].upkeep / P[2].capacity, 6);
    const g = load(), s = g.state, eu = s.world!.regions.find((r) => r.id === 'eu')!;
    expect(plantError(s, 'eu')).toBeNull();
    eu.office = 2; expect(plantError(s, 'eu')).toBe('현지 공장 4등급은 판매 법인 3등급부터 지을 수 있습니다(지금 2등급).'); eu.office = 3;
    const c0 = s.cash; ok(g.command({ type: 'buildPlant', region: 'eu' })); expect(c0 - s.cash).toBe(plantCost('eu', 4));
    months(g, P[3].months + 1); expect(eu.plant!.level).toBe(4);
    expect(plantError(s, 'eu')).toBe('현지 공장이 이미 가장 높은 등급입니다.');
    expect(regionViews(s).find((v) => v.id === 'eu')!.plant!.next).toBeNull();
  });
});

describe('7.3.0 늘어난 생산은 수출로 간다', () => {
  it('2024년 판에서 8등급(공사를 끝낸 것으로 둠)이면 국내 공장 생산과 수출이 7등급보다 많다(국내 시장은 월 약 5만 대라 늘어난 몫은 수출)', () => {
    const a = load(), b = load(); b.state.factory.level = 8;
    months(a, 6); months(b, 6);
    const made = (g: Game) => g.state.ledger.slice(-3).reduce((x, e) => x + e.sold, 0);
    const exp = (g: Game) => g.state.ledger.slice(-3).reduce((x, e) => x + Object.values(e.world ?? {}).reduce((y, w) => y + w.sold, 0), 0);
    expect(made(b)).toBeGreaterThan(made(a)); expect(exp(b)).toBeGreaterThan(exp(a)); // 이 판은 주문이 7등급 한도를 조금 넘는 정도라 늘어난 몫이 작다
  });
});

describe('7.3.0 옛 저장·임원 제안', () => {
  it('형식 22 저장(공장 7등급)이 그대로 열리고 8등급으로 올릴 수 있다, 저장 왕복 뒤 같은 결과', () => {
    const g = load(); expect(g.state.factory.level).toBe(7); expect(factoryExpandError(g.state)).toBeNull();
    ok(g.command({ type: 'expandFactory' })); months(g, 2);
    const back = Game.fromJSON(g.toJSON()); months(g, 20); months(back, 20);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON())); expect(g.state.factory.level).toBe(8);
  });
});

describe('7.3.0 올리지 않으면 7.2.1과 같다', () => {
  it('임원 없는 봇 40년(시드 2, 수출·현지 공장·자회사): 7.2.1 코드로 잰 상태 해시, 공장 7등급에서 멈춘다(7.8.0 새 차체는 자른다)', () => cut780(() => {
    const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steady({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 40 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
    expect(g.state.factory.level).toBe(7);
    expect(hash(g)).toBe('45ebcf674021d72bf429bc967dc148b062698c11'); // 7.2.1 코드로 잰 값을 7.6.0 권역 평판 공식으로 다시 잼(임원 제안이 없는 봇이라 새 등급 제안의 영향도 없다)
  }));
});

describe('7.3.0 10등급 봇: 마이너스 현금·파산 0', () => {
  it('봇 60년(시드 1, 보통, 10등급까지): 파산·월말 마이너스 현금 0, 8등급 이상을 실제로 쓴다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true, facMax: 10 });
    let neg = 0;
    for (let w = 0; w < 60 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); if (w % 4 === 3 && g.state.cash < 0) neg++; }
    expect(g.state.status).toBe('playing'); expect(neg).toBe(0); expect(g.state.factory.level).toBeGreaterThanOrEqual(8);
  });
});
