// 7.11.0 세계 시장 확장 2부: 합작 법인, 현지 전략 모델, 현지 연구소·디자인 센터, 권역 규제(한 체계·예고), 환율 흐름, 판매 법인 이득 등급, 유지비의 lateMult 제외, 저장 형식 29
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { regionById } from '../src/data';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { fxDrift, fxEffect, fxNow, jvCost, jvPrice, lmCost, lmMonths, officeBest, officeCost, officeUpkeep, plantCost, plantUpkeep, regionBlock, regionMultOf, regionOf, regionRegs, regionRules, regionViews } from '../src/sim/world';
import { cut7110, ok, toMonthEnd } from './util';
import type { Generation } from '../src/sim/types';

vi.setConfig({ testTimeout: 600_000 });
const X = config.world.p2;
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };
const raw = () => JSON.parse(readFileSync('car/tests/fixtures/save-v28.json', 'utf8'));
const M = (y: number, mo = 1) => (y - config.time.startYear) * 12 + mo - 1;
const W = (y: number, mo = 1) => M(y, mo) * config.time.weeksPerMonth;
const BOT = { best: true, world: true, world2: true, subs: true, facMax: 10, corpMax: 4, hq8: true } as const;

describe('7.11.0 옛 판과 같음', () => {
  it('2부를 끈 판 = 7.10.0 코드의 해시(시드 3 10년, 시드 2 해외·자회사 15년, 시드 1 해외 전부 30년)', () => cut7110(() => {
    for (const [seed, years, opt, h] of [
      [3, 10, { best: true }, 'b9172088851561d2408818822d415ccefe3f243b'],
      [2, 15, { best: true, world: true, world2: true, subs: true }, '23abbc6588a0da3d854de7f5dc3c91e1d899ba64'],
      [1, 30, BOT, '310f117a2624c9babfb66c9cbe30470ea53d9f0f'],
    ] as const) {
      const g = Game.create({ seed, difficulty: 'normal' }), b = steadyExec(opt);
      for (let w = 0; w < years * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
      expect(hash(g), `${seed}`).toBe(h);
    }
  }));
  it('첫 10년(1970~1979)은 7.10.0 판과 결과가 같다: 현금·평판·장부', () => {
    const run = () => { const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec(BOT); for (let w = 0; w < 10 * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); } return g.state; };
    const a = run(), o = cut7110(run);
    expect(a.world?.regions.length).toBeGreaterThan(0);
    expect(a.cash).toBe(o.cash); expect(a.reputation).toBe(o.reputation);
    expect(JSON.stringify(a.ledger)).toBe(JSON.stringify(o.ledger));
  });
});

describe('7.11.0 먼저 고친 것', () => {
  it('lateMult는 투자비에만: 판매 법인 2등급부터·현지 공장 건설비에는 곱하고 유지비에는 곱하지 않는다(옛 저장 유지비가 오르지 않음)', () => {
    const ea = regionById('ea');
    expect(officeCost('ea', 3)).toBe(Math.round(config.world.office.cost[2] * ea.officeMult * ea.lateMult!));
    expect(officeUpkeep('ea', 3)).toBe(Math.round(config.world.office.upkeep[2] * ea.officeMult));
    expect(plantCost('ea', 2)).toBe(Math.round(config.world.plant.levels[1].cost * ea.plantMult * ea.lateMult!));
    expect(plantUpkeep('ea', 2)).toBe(Math.round(config.world.plant.levels[1].upkeep * ea.plantMult));
    const g = Game.fromJSON(raw()), r = regionOf(g.state, 'ea')!; // 형식 28 저장(동아시아 법인 3등급·공장 3등급)
    expect(regionViews(g.state).find((v) => v.id === 'ea')!.upkeep).toBe(Math.round(config.world.office.upkeep[r.office - 1] * ea.officeMult) + Math.round(config.world.plant.levels[r.plant!.level - 1].upkeep * ea.plantMult));
  });
  it('판매 법인 이득 등급: 팔 차가 없으면 지금 등급, 화면 값에 실린다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state; s.week = W(2020); s.cash = 1e12; s.hqLevel = 7; s.reputation = 200;
    ok(g.command({ type: 'openRegion', region: 'oc' }));
    expect(officeBest(s, 'oc')).toBe(0);
    const f = Game.fromJSON(raw()), V = regionViews(f.state);
    for (const v of V.filter((x) => x.open)) { expect(v.best).toBeGreaterThanOrEqual(v.office); expect(v.best).toBeLessThanOrEqual(config.world.office.cost.length); }
  });
  it('관세 높은 권역 표시: 인도권·남미는 진출 화면에 high, 북미는 아님', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }); g.state.week = W(1995);
    const V = regionViews(g.state);
    expect(V.find((v) => v.id === 'ind')!.high).toBe(true); expect(V.find((v) => v.id === 'sa')!.high).toBe(true); expect(V.find((v) => v.id === 'na')!.high).toBe(false);
    expect(V.find((v) => v.id === 'ind')!.jv).toBeTruthy();
  });
});

describe('7.11.0 합작 법인', () => {
  it('수출만 하던 인도권(형식 28 저장)을 합작으로: 판매 법인 1등급, 관세 0·국내 공장 한도 밖, 손익 절반이 상대 몫', () => {
    const g = Game.fromJSON(raw()), s = g.state, r0 = regionOf(s, 'ind')!;
    expect(r0.office).toBe(0); expect(r0.sold).toBe(0);
    const cash = s.cash, cost = jvCost(s, 'ind');
    expect(cost).toBe(Math.round(officeCost('ind', 1) * X.jv.cost)); // 진출한 권역이면 진출비는 없다
    ok(g.command({ type: 'formJV', region: 'ind' }));
    expect(s.cash).toBe(cash - cost);
    const r = regionOf(s, 'ind')!; expect(r.office).toBe(1); expect(r.jv).toEqual({ share: X.jv.share, since: Math.floor(s.week / 4), basis: Math.round(cost / (1 - X.jv.share)) });
    expect(g.command({ type: 'formJV', region: 'ind' }).ok).toBe(false);
    expect(g.command({ type: 'buildPlant', region: 'ind' }).ok).toBe(false);
    for (let i = 0; i < 3; i++) toMonthEnd(g);
    const e = s.ledger.at(-1)!.world!.ind;
    expect(e.sold).toBeGreaterThan(0); expect(e.tariff).toBe(0); expect(e.ship).toBe(0);
    expect(e.jv).toBeCloseTo((e.profit + e.jv!) * X.jv.share, 6);
    expect(s.ledger.at(-1)!.jv).toBeCloseTo(e.jv!, 6);
    const gens = allGens(s).filter((x) => x.world?.ind?.sold);
    for (const x of gens) expect(x.world!.ind.loc).toBe(x.world!.ind.sold); // 모두 상대 공장에서
  });
  it('진출 전 권역에 바로 합작(진출비 포함 투자비 × 60%), 진출 시기 전에는 막힘', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state; s.cash = 1e10; s.hqLevel = 5; s.reputation = 80;
    s.week = W(1984); expect(g.command({ type: 'formJV', region: 'sa' }).ok).toBe(false);
    s.week = W(1986); const c = jvCost(s, 'sa');
    expect(c).toBe(Math.round((regionById('sa').entry + officeCost('sa', 1)) * X.jv.cost));
    ok(g.command({ type: 'formJV', region: 'sa' }));
    expect(regionOf(s, 'sa')!.office).toBe(1); expect(regionOf(s, 'sa')!.jv).toBeTruthy();
  });
  it('지분 인수: 값 = 지분 × max(투자 가치, 12개월 이익 × 4년), 사면 단독 법인·현지 공장 2등급', () => {
    const g = Game.fromJSON(raw()), s = g.state;
    ok(g.command({ type: 'formJV', region: 'ind' }));
    for (let i = 0; i < 12; i++) toMonthEnd(g);
    const r = regionOf(s, 'ind')!, gross = s.ledger.slice(-12).reduce((a, e) => a + (e.world?.ind ? e.world.ind.profit + (e.world.ind.jv ?? 0) : 0), 0);
    const price = jvPrice(s, r); expect(price).toBe(Math.round(X.jv.share * Math.max(r.jv!.basis, gross * X.jv.buyYears)));
    s.cash = price + 1e6; ok(g.command({ type: 'buyoutJV', region: 'ind' }));
    expect(r.jv).toBeUndefined(); expect(r.plant!.level).toBe(X.jv.plant); expect(s.cash).toBe(1e6);
    toMonthEnd(g); expect(s.ledger.at(-1)!.world!.ind.jv).toBeUndefined();
  });
});

describe('7.11.0 현지 전략 모델·현지 연구소', () => {
  const pick = (g: Game, rid: string): Generation => allGens(g.state).filter((x) => x.status === 'onSale' && x.world?.[rid]?.on).sort((a, b) => b.world![rid].sold - a.world![rid].sold)[0];
  it('전략형: 판매 법인 2등급 권역, 개발비 = 세대 개발비 × 30%, 6개월 뒤 그 권역 수요 +15%, 두 번은 못 만든다', () => {
    const g = Game.fromJSON(raw()), s = g.state, car = pick(g, 'na'), m = Math.floor(s.week / 4);
    expect(lmCost(car)).toBe(Math.max(X.lm.min, Math.round((car.devCost * X.lm.share) / 10) * 10));
    expect(g.command({ type: 'startLocalModel', generationId: car.id, region: 'ind' }).ok).toBe(false); // 인도권은 판매 법인 0등급
    const cash = s.cash; ok(g.command({ type: 'startLocalModel', generationId: car.id, region: 'na' }));
    expect(s.cash).toBe(cash - lmCost(car)); expect(car.world!.na.lm).toBe(m + X.lm.months);
    expect(g.command({ type: 'startLocalModel', generationId: car.id, region: 'na' }).ok).toBe(false);
    const r = regionOf(s, 'na')!;
    expect(regionMultOf(car, r, m)).toBe(1); expect(regionMultOf(car, r, m + X.lm.months)).toBeCloseTo(1 + X.lm.sales, 9);
    for (let i = 0; i < X.lm.months; i++) toMonthEnd(g);
    expect(s.events.news.some((n) => n.text.includes('북미 전략형 개발을 마쳤습니다'))).toBe(true);
  });
  it('현지 연구소: 판매 법인 2등급부터, 등급마다 수요·평판·전략형 개발 기간', () => {
    const g = Game.fromJSON(raw()), s = g.state; s.cash = 1e12;
    expect(g.command({ type: 'investLab', region: 'ind' }).ok).toBe(false);
    const R = regionById('na'), cash = s.cash;
    ok(g.command({ type: 'investLab', region: 'na' }));
    expect(s.cash).toBe(cash - Math.round(X.lab.cost[0] * R.officeMult * (R.lateMult ?? 1)));
    const r = regionOf(s, 'na')!, car = pick(g, 'na'), m = Math.floor(s.week / 4);
    expect(r.lab).toBe(1); expect(regionMultOf(car, r, m)).toBeCloseTo(1 + X.lab.demand[0], 9);
    expect(lmMonths(s, 'na')).toBe(Math.round(X.lm.months * (1 - X.lab.speed[0])));
    ok(g.command({ type: 'investLab', region: 'na' })); ok(g.command({ type: 'investLab', region: 'na' }));
    expect(g.command({ type: 'investLab', region: 'na' }).ok).toBe(false);
    toMonthEnd(g); expect(s.ledger.at(-1)!.world!.na.upkeep).toBe(officeUpkeep('na', r.office) + plantUpkeep('na', r.plant?.level ?? 0) + Math.round(X.lab.upkeep[2] * R.officeMult));
  });
});

describe('7.11.0 권역 규제(한 체계)·환율', () => {
  it('규제 목록: 국내 규제를 regLead년 당긴 것 + 유럽 내연기관 규제 + 권역 기준, 시행 뒤 장비 없는 차는 막힘', () => {
    const eu = regionRules(1, 'eu');
    expect(eu.some((x) => x.powertrains?.includes('gasoline'))).toBe(true);
    expect(eu.some((x) => x.options?.includes('adas') && x.at === M(2022, 7))).toBe(true);
    expect(regionRules(1, 'na').some((x) => x.options?.includes('abs'))).toBe(true);
    expect(cut7110(() => regionRules(1, 'eu').some((x) => x.options?.includes('adas')))).toBe(false);
    const g = Game.fromJSON(raw()), s = g.state, car = allGens(s).find((x) => x.status === 'onSale' && !x.editions.at(-1)!.options.includes('rearCamera'))!;
    expect(regionBlock(s, car, 'na', M(2018, 4))).toBeNull();
    expect(regionBlock(s, car, 'na', M(2018, 5))).toContain('후방 카메라');
  });
  it('규제 예고: 3년 안이면 화면에 걸리는 차와 맞추는 방법, 시행 3년 전 달에 뉴스', () => {
    const g = Game.fromJSON(raw()), s = g.state; s.week = W(2015, 4);
    expect(regionRegs(s, 'na').some((y) => y.what.includes('후방 카메라'))).toBe(false); // 37개월 전
    while (Math.floor(s.week / 4) < M(2015, 5) + 1) g.tick();
    expect(s.events.news.some((n) => n.text.startsWith('[규제 예고] 북미') && n.text.includes('2018년 5월'))).toBe(true);
    const x = regionRegs(s, 'na').find((y) => y.what.includes('후방 카메라'))!; expect(x.cars.length).toBeGreaterThan(0); expect(x.cars[0].fix).toContain('페이스리프트');
  });
  it('환율 흐름: 1980년 전에는 0, 폭 안, 1990~2059년 평균은 거의 0, 현지 생산이 있으면 절반', () => {
    for (const seed of [1, 2, 3]) for (const rid of ['na', 'sa', 'ind']) {
      expect(fxDrift(seed, rid, M(1979, 12))).toBe(0);
      const xs = Array.from({ length: 70 * 12 }, (_, k) => fxDrift(seed, rid, M(1990) + k)), amp = X.fx.amp[rid] ?? X.fx.base;
      expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(amp + 1e-9);
      expect(Math.abs(xs.reduce((a, b) => a + b, 0) / xs.length)).toBeLessThan(amp * 0.1);
    }
    expect(fxDrift(1, 'sa', M(2000))).toBe(fxDrift(1, 'sa', M(2000))); expect(fxDrift(1, 'sa', M(2000))).not.toBe(fxDrift(2, 'sa', M(2000)));
    const g = Game.fromJSON(raw()), s = g.state, m = Math.floor(s.week / 4);
    expect(fxEffect(s, 'ea', m)).toBeCloseTo(fxDrift(s.seed, 'ea', m) * (1 - X.fx.local), 12); // 동아시아는 현지 공장이 있다
    expect(fxEffect(s, 'mea', m)).toBe(fxDrift(s.seed, 'mea', m));
    expect(fxNow(s, 'mea', m)).toBeCloseTo((1 + fxDrift(s.seed, 'mea', m)) * (s.world!.trade ?? []).filter((t) => t.region === 'mea' && m < t.until && t.kind.startsWith('fx')).reduce((a, t) => a * t.value, 1), 12);
    expect(regionViews(s).find((v) => v.id === 'mea')!.fxTrend).toHaveLength(40);
  });
});

describe('7.11.0 옛 저장(형식 28)·봇·임원', () => {
  it('형식 28 → 29: 새 칸 없음, 왕복이 같고 이어서 돌아간다', () => {
    const d = raw(); expect(d.saveVersion).toBe(28);
    const g = Game.fromJSON(raw()), s = g.state; expect(s.saveVersion).toBe(SAVE_VERSION); expect(SAVE_VERSION).toBe(30);
    expect(s.world!.regions.some((r) => r.jv || r.lab)).toBe(false);
    const back = Game.fromJSON(g.toJSON());
    for (let i = 0; i < 3; i++) { toMonthEnd(g); toMonthEnd(back); }
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('옛 저장을 연 때 이미 지난 권역 자료 규제(2024년 판의 유럽 ADAS)는 연 달부터 3년 뒤 시행, 그 사이 예고에 걸린다', () => {
    const g = Game.fromJSON(JSON.parse(readFileSync('car/tests/fixtures/save-v22.json', 'utf8'))), s = g.state, m = Math.floor(s.week / 4), N = X.reg.notice * 12;
    expect(s.world!.regFrom).toBe(m); expect(m).toBeGreaterThan((2022 - 1970) * 12 + 6);
    const car = allGens(s).find((x) => x.status === 'onSale' && x.world?.eu?.on && !regionBlock(s, x, 'eu', m) && regionBlock(s, x, 'eu', m + N))!;
    expect(car).toBeTruthy(); expect(regionBlock(s, car, 'eu', m + N)).toMatch(/유럽 안전 기준 강화/);
    expect(regionRegs(s, 'eu').find((x) => x.name === '유럽 안전 기준 강화')!.at).toBe(m + N);
    expect(Game.create({ seed: 1, difficulty: 'normal' }).state.world?.regFrom).toBeUndefined(); // 새 판은 자료의 해 그대로
  });
  it('해외 임원: 관세 높은 인도권(수출 실적 0)에 합작 법인을 제안한다', () => {
    const g = Game.fromJSON(raw()), s = g.state; s.cash = 1e12;
    expect(s.execs!.seats.world).toBeDefined();
    for (let i = 0; i < 6; i++) toMonthEnd(g);
    expect(s.execs!.reports.some((r) => r.kind === 'worldJV' && (r.key === 'ind' || r.key === 'sa'))).toBe(true);
  });
  it('봇 42년(시드 1): 관세 높은 권역에 합작으로 들어가고, 전략형·현지 연구소를 쓴다', () => { // 7.12.0 40 → 42년: 경쟁사가 늘어 경로가 바뀌어 첫 연구소가 2007 → 2011년
    const g = Game.create({ seed: 1, difficulty: 'normal' }), b = steadyExec(BOT);
    for (let w = 0; w < 42 * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
    const s = g.state, R = s.world!.regions;
    expect(s.history.some((h) => h.cmd.type === 'formJV')).toBe(true);
    expect(R.find((r) => r.id === 'ind')).toBeTruthy();
    expect(allGens(s).some((x) => Object.values(x.world ?? {}).some((w) => w.lm !== undefined))).toBe(true);
    expect(R.some((r) => (r.lab ?? 0) > 0)).toBe(true);
  });
});
