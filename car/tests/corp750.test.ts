// 7.5.0 판매 법인 4등급: 조건·비용·상한, 등급별 배열 범위, 올리지 않으면 7.4.0과 같은 결과, 늘어난 상한이 실제 판매에 쓰임, 시나리오 제한, 옛 저장에서 승급,
// 그리고 화면 쿼리를 매주 불러도 진행이 같다(권역 경쟁 몫 캐시 키)
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { REGIONS, regionById } from '../src/data';
import { Game, allGens } from '../src/sim/game';
import { steady, steadyExec } from '../src/sim/bots';
import * as Q from '../src/sim/queries';
import * as WD from '../src/sim/world';
import * as ST from '../src/sim/street';
import * as FT from '../src/sim/fit';
import * as PT from '../src/sim/ptshare';
import { chronicle } from '../src/sim/museum';
import { monthOf } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { cut780, ok, oldBodies, oldOffice, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 600_000 });
const W = config.world, O = W.office;
const FIX = 'car/tests/fixtures/save-v22.json'; // 6.3.1로 만든 2024년 판: 본사 7등급, 3권역 판매 법인 3등급(권역 평판 141·150·151), 현금 26조
const load = () => Game.fromJSON(JSON.parse(readFileSync(FIX, 'utf8')) as CarState);
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
// 7.7.0 기록 칸(고객층별 판매 segSold·개발 시작 주 devFrom)은 결과를 바꾸지 않으므로 빼고 7.6.0 기준값과 비교한다
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };

describe('7.5.0 판매 법인 4등급 표', () => {
  it('상한 50%, 투자비·유지비는 3등급보다 크게(수조 원대), 인지도 가산·수렴은 등급 추세대로, 조건은 4등급만', () => {
    expect(O.cost.length).toBe(4); expect(O.upkeep.length).toBe(4); expect(O.hq.length).toBe(4); expect(O.rep.length).toBe(4);
    expect(W.capShare.length).toBe(5); expect(O.aw.length).toBe(5); expect(O.rate.length).toBe(5); // 0등급(법인 없음) 포함
    expect(W.capShare[4]).toBe(0.5); expect(W.capShare[4]).toBeGreaterThan(W.capShare[3]);
    expect(O.cost[3]).toBeGreaterThanOrEqual(O.cost[2] * 5); expect(O.upkeep[3]).toBeGreaterThan(O.upkeep[2] * 2);
    for (const R of REGIONS) expect(WD.officeCost(R.id, 4)).toBeGreaterThanOrEqual(1e8); // 1조 원(1억 만원) 이상
    expect(O.aw[4]).toBeGreaterThan(O.aw[3]); expect(O.rate[4]).toBeGreaterThan(O.rate[3]);
    expect(O.hq.slice(0, 3)).toEqual([0, 0, 0]); expect(O.rep.slice(0, 3)).toEqual([0, 0, 0]); expect(O.hq[3]).toBe(7); expect(O.rep[3]).toBe(120);
  });
  it('조건 문구: 본사 등급·권역 평판·현금, 최고 등급', () => {
    const s = load().state, eu = WD.regionOf(s, 'eu')!;
    expect(WD.officeError(s, 'eu')).toBeNull();
    s.hqLevel = 6; expect(WD.officeError(s, 'eu')).toBe('판매 법인 4등급은 본사 7등급부터 세울 수 있습니다(지금 6등급).'); s.hqLevel = 7;
    const rep = eu.rep; eu.rep = 119.5; expect(WD.officeError(s, 'eu')).toBe('판매 법인 4등급은 유럽 평판 120 이상이 필요합니다(지금 119).'); eu.rep = rep;
    const cash = s.cash; s.cash = WD.officeCost('eu', 4) - 1; expect(WD.officeError(s, 'eu')).toContain('모자랍니다'); s.cash = cash;
    eu.office = 4; expect(WD.officeError(s, 'eu')).toBe('판매 법인이 이미 가장 높은 등급입니다.');
    const v = WD.regionViews(s).find((x) => x.id === 'eu')!; expect(v.officeNext).toBeNull(); expect(v.capShare).toBe(0.5);
    eu.office = 2; expect(WD.officeError(s, 'eu')).toBeNull(); s.hqLevel = 3; expect(WD.officeError(s, 'eu')).toBeNull(); // 1~3등급은 조건이 그대로(현금만)
  });
  it('투자: 투자비·유지비·상한·뉴스·연대기·화면 안내 값', () => {
    const g = load(), s = g.state, na = WD.regionOf(s, 'na')!, c0 = s.cash, m = monthOf(s.week);
    const v0 = WD.regionViews(s).find((x) => x.id === 'na')!;
    expect(v0.officeNext).toMatchObject({ level: 4, cost: WD.officeCost('na', 4), capShare: 0.5, hq: 7, rep: 120, error: null });
    expect(WD.regionOrders(s, 'na')).toBeGreaterThan(0);
    const cap3 = WD.regionCap(s, na, m);
    ok(g.command({ type: 'investOffice', region: 'na' }));
    expect(c0 - s.cash).toBe(Math.round(O.cost[3] * regionById('na').officeMult)); expect(na.office).toBe(4);
    expect(WD.regionCap(s, na, m) / cap3).toBeCloseTo(0.5 / 0.3, 6);
    months(g, 1);
    expect(s.ledger.at(-1)!.world!.na.upkeep).toBe(WD.officeUpkeep('na', 4) + WD.plantUpkeep('na', WD.plantLevel(na)));
    expect(s.events.news.some((n) => n.text.includes('북미 판매 법인 4등급') && n.text.includes('50%'))).toBe(true);
    expect(chronicle(s).some((x) => x.text === '북미 판매 법인 4등급' && x.w === 2)).toBe(true);
  });
});

describe('7.5.0 늘어난 상한은 실제 판매에 쓰인다', () => {
  it('2024년 판(국내 공장을 10등급으로 두어 생산이 막지 않게): 북미가 3등급 상한에 막혀 있고, 4등급이면 북미 판매가 늘며 새 상한을 넘지 않는다(7.8.0 새 칸은 자른다: 시장이 커지면 상한도 커져 3등급이 덜 막힌다)', () => cut780(() => {
    const a = load(), b = load();
    for (const g of [a, b]) { g.state.factory.level = 10; g.state.hqLevel = 8; }
    ok(b.command({ type: 'investOffice', region: 'na' }));
    months(a, 3); months(b, 3);
    const na = (g: Game) => WD.regionOf(g.state, 'na')!, m = monthOf(a.state.week) - 1;
    expect(na(a).sold).toBeGreaterThanOrEqual(WD.regionCap(a.state, na(a), m) * 0.97); // 3등급은 상한에 막힘
    expect(na(b).sold).toBeGreaterThan(na(a).sold * 1.1);
    expect(na(b).sold).toBeLessThanOrEqual(WD.regionCap(b.state, na(b), m) + 1);
  }));
});

describe('7.5.0 시나리오·옛 저장', () => {
  it("'수출 없이'는 진출부터 막혀 판매 법인도 없다, '작은 회사'(본사 2등급까지)는 4등급 조건(본사 7등급)에 막힌다", () => {
    const g = Game.create({ seed: 3, difficulty: 'normal', scenario: 'domestic' }), s = g.state; s.hqLevel = 7; s.reputation = 999; s.cash = 1e12;
    expect(WD.openError(s, 'na')).toContain(config.scenario.ruleText.noExport);
    expect(g.command({ type: 'investOffice', region: 'na' }).ok).toBe(false);
    const t = load().state; t.start = { ...(t.start ?? { year: 1970, condition: 'normal', challenges: [] }), scen: { id: 'small' } } as CarState['start']; t.hqLevel = 2;
    expect(WD.officeError(t, 'na')).toContain('본사 7등급');
  });
  it('형식 22 저장(판매 법인 3등급)이 열리고 4등급으로 올릴 수 있다, 저장 왕복 뒤 같은 결과', () => {
    const g = load(); expect(g.state.world!.regions.every((r) => r.office === 3)).toBe(true);
    ok(g.command({ type: 'investOffice', region: 'eu' })); months(g, 2);
    const back = Game.fromJSON(g.toJSON()); months(g, 12); months(back, 12);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON())); expect(WD.regionOf(g.state, 'eu')!.office).toBe(4);
  });
});

describe('7.5.0 올리지 않으면 7.4.0과 같다', () => {
  it('임원 없는 봇 40년(시드 2): 7.3.0 테스트와 같은 해시(봇은 판매 법인을 3등급에서 멈춘다. 7.8.0 새 차체는 자른다)', () => cut780(() => {
    const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steady({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 40 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
    expect(g.state.world!.regions.every((r) => r.office <= 3)).toBe(true);
    expect(hash(g)).toBe('45ebcf674021d72bf429bc967dc148b062698c11'); // 7.6.0 권역 평판 공식으로 다시 잼
  }));
  it('임원 봇 60년(시드 1, 공장 8등급까지, 4등급을 자른 표): 7.4.0 코드로 잰 상태 해시', () => {
    const back = oldOffice(), cut = oldBodies();
    try {
      const g = Game.create({ seed: 1, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true, facMax: 8 });
      for (let w = 0; w < 60 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
      expect(hash(g).slice(0, 12)).toBe('6dbd0581751c'); // 7.4.0(= 7.3.0) 코드로 잰 값을 7.6.0 권역 평판 공식으로 다시 잼
    } finally { cut(); back(); }
  });
});

describe('7.5.0 화면 쿼리를 불러도 진행이 같다(권역 경쟁 몫 캐시)', () => {
  // 화면이 부르는 조회(queries·world 조회·거리·궁합)를 달 중간마다 모두 부른 판과 아무것도 안 부른 판의 상태 해시를 비교한다.
  // 7.4.0 코드는 권역 수요 어림(regionDemandOf 등)을 달 중간에 부르면 캐시가 월말에 바뀌기 전 경쟁 모델 값으로 채워져 진행이 달라졌다
  const STEP = new Set(['worldPrep', 'settleGen', 'worldSettle', 'noteLoss', 'worldCommand', 'worldMonthStart', 'applyTradeChoice']); // 월 결산·명령 단계(화면이 부르지 않는다)
  function look(s: CarState): void {
    const gens = allGens(s).filter((x) => x.status !== 'discontinued').slice(-3).map((x) => x.id), ids = [...gens, 'domestic', ...REGIONS.map((r) => r.id), ...(s.subs ?? []).map((x) => x.id)];
    for (const M of [Q, WD, ST, FT, PT] as unknown as Record<string, unknown>[]) for (const [k, f] of Object.entries(M)) {
      if (typeof f !== 'function' || STEP.has(k) || /^[A-Z]/.test(k)) continue;
      for (const a of f.length <= 1 ? [[s]] : ids.map((x) => [s, x])) try { (f as (...x: unknown[]) => unknown)(...a); } catch { /* 맞지 않는 인자 */ }
    }
  }
  it('임원 봇 30년(시드 2, 수출·현지 공장·자회사·경쟁 2부): 매달 둘째 주에 모든 조회를 부른 판 = 안 부른 판', () => {
    const run = (peek: boolean) => { const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true, rivalry: true });
      for (let w = 0; w < 30 * 48 && g.state.status === 'playing'; w++) { b.step(g); if (peek && w % 4 === 1) look(g.state); g.tick(); } return g; };
    const a = run(false), b = run(true);
    expect(a.state.world?.regions.length).toBeGreaterThan(0);
    expect(hash(b)).toBe(hash(a));
  });
});
