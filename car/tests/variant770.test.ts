// 7.7.0 파생 4종(컨버터블판·롱바디판·오프로드판·택시·법인판), 보조 겨냥 고객층, 고객층별 판매 기록, 손익 이력, 저장 형식 27
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { VARIANTS, SEGMENTS } from '../src/data';
import { Game, SAVE_VERSION, allGens, sellingGens } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { derivativeOptions, derivativePlan, genCostMult } from '../src/sim/derive';
import { carBasePrice, basePriceOf, scoreA, toSaleCar, variantPrice, variantSeg, type SaleCar } from '../src/sim/market';
import * as Q from '../src/sim/queries';
import { monthOf } from '../src/sim/time';
import { costMultOf } from '../src/sim/company';
import type { CarState } from '../src/sim/types';
import { cut780 } from './util';

const raw = (v: number) => JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState;
const load = (v: number) => Game.fromJSON(raw(v));
const run = (g: Game, months: number, bot = steadyExec({ best: true })) => { for (let w = 0; w < months * config.time.weeksPerMonth && g.state.status === 'playing'; w++) { bot.step(g); g.tick(); } return g; };
const NEW = ['cabrio', 'long', 'offroad', 'taxi'] as const;

describe('7.7.0 파생 4종', () => {
  it('자료: 8종, 새 4종의 바탕 차체·값·원가·개발비·고객층', () => {
    expect(VARIANTS.map((v) => v.id)).toEqual(['wagon', 'coupe', 'gt', 'ev', ...NEW]);
    const V = Object.fromEntries(VARIANTS.map((v) => [v.id, v]));
    const b = (id: string) => V[id].bodies.filter((x) => !config.rivals.bodies780.includes(x)); // 7.8.0 새 차체는 body780에서
    expect(b('cabrio')).toEqual(['coupe', 'sports', 'sedanS', 'sedanM']);
    expect(b('long')).toEqual(['sedanM', 'sedanL', 'suvL']);
    expect(b('offroad')).toEqual(['suvS', 'suv', 'suvL', 'pickup']);
    expect(b('taxi')).toEqual(['sedanS', 'sedanM', 'minivan']);
    expect(V.cabrio.price).toBeGreaterThan(1); expect(V.cabrio.cost).toBeGreaterThan(1); expect(V.long.price).toBeGreaterThan(1);
    expect(V.taxi.price).toBeLessThan(1); expect(V.taxi.cost).toBeLessThan(1);
    // 택시판은 원가 배수가 값 배수보다 커서 한 대 이익률이 바탕 차보다 낮다(바탕 원가 = 기준가의 약 82%)
    expect(V.taxi.price - V.taxi.cost * 0.82).toBeLessThan((1 - 0.82) * V.taxi.price);
    for (const id of NEW) { const v = V[id]; expect(v.devShare).toBeGreaterThan(0); expect(v.devShare).toBeLessThanOrEqual(0.45); expect(SEGMENTS.some((x) => x.id === v.segment)).toBe(true); expect(Object.keys(v.segs!).sort()).toEqual(SEGMENTS.map((x) => x.id).sort()); }
    expect(V.cabrio.segs!.enthusiast).toBeGreaterThan(1); expect(V.cabrio.segs!.rich).toBeGreaterThan(1); expect(V.cabrio.segs!.youth).toBeGreaterThan(1); expect(V.cabrio.mult.U).toBeLessThan(1);
    expect(V.long.segs!.rich).toBeGreaterThan(1); expect(V.long.segs!.fleet).toBeGreaterThan(1);
    expect(V.offroad.segs!.enthusiast).toBeGreaterThan(1); expect(V.offroad.segs!.family).toBeGreaterThan(1);
    expect(V.taxi.segs!.fleet).toBeGreaterThan(1.2); expect(V.taxi.segment).toBe('fleet');
    for (const id of ['wagon', 'coupe', 'gt', 'ev']) expect(V[id].segs).toBeUndefined(); // 기존 4종은 그대로
  });
  it('바탕 조건: 차체가 맞는 판매 중 세대만, 기존 파생으로 다시 파생 불가', () => {
    const s = load(26).state;
    for (const g of sellingGens(s).filter((x) => x.status === 'onSale')) {
      const np = Q.nameplateOf(s, g.id)!, o = Object.fromEntries(derivativeOptions(s, g.id).map((x) => [x.id, x]));
      expect(Object.keys(o)).toHaveLength(8);
      for (const id of NEW) {
        const ok = np.baseOf === undefined && VARIANTS.find((v) => v.id === id)!.bodies.includes(g.body);
        if (!ok) expect(o[id].ok).toBe(false);
        else expect(o[id].ok || /이미/.test(o[id].reason ?? '')).toBe(true);
      }
    }
  });
  it('값·원가 배수와 고객층 궁합 배수가 판매 계산에 들어간다', () => {
    const s = load(26).state, g = sellingGens(s).find((x) => x.status === 'onSale')!;
    expect(carBasePrice(s, { body: 'sedanM', segment: 'fleet', variant: 'taxi' }) / carBasePrice(s, { body: 'sedanM', segment: 'fleet' })).toBeCloseTo(0.92, 6);
    expect(variantPrice('cabrio')).toBe(1.16);
    expect(genCostMult(s, { powertrain: 'gasoline', variant: 'taxi' }) / costMultOf(s, 'gasoline')).toBeCloseTo(0.94, 9);
    const c: SaleCar = { ...toSaleCar(g, monthOf(s.week)), body: 'sedanM', price: basePriceOf(s, 'sedanM') }, y = 1990;
    for (const seg of SEGMENTS.map((x) => x.id)) {
      const a0 = scoreA(c, seg, y), a1 = scoreA({ ...c, variant: 'taxi' }, seg, y);
      expect(variantSeg('taxi', seg)).toBe(VARIANTS.find((v) => v.id === 'taxi')!.segs![seg]);
      if (variantSeg('taxi', seg) > 1) expect(a1).toBeGreaterThan(a0); else if (variantSeg('taxi', seg) < 1) expect(a1).toBeLessThan(a0); else expect(a1).toBe(a0);
    }
    expect(scoreA({ ...c, variant: 'wagon' }, 'family', y)).toBe(scoreA(c, 'family', y)); // 기존 종류는 궁합 배수 없음
  });
  it('새 파생 개발 → 출시: 종류·고객층·값 배수가 세대에 남는다', () => {
    const g = load(26), s = g.state, base = sellingGens(s).find((x) => x.status === 'onSale' && ['sedanS', 'sedanM', 'minivan'].includes(x.body) && Q.nameplateOf(s, x.id)!.baseOf === undefined);
    if (!base) return expect.fail('픽스처에 택시판 바탕 차가 없다');
    const p = derivativePlan(s, base.id, 'taxi'); expect(typeof p).not.toBe('string');
    for (const x of s.staff) x.projectId = null;
    const r = g.command({ type: 'startDerivative', generationId: base.id, variant: 'taxi', segment2: 'worker' });
    expect(r.ok).toBe(true);
    const pr = s.projects.at(-1)!; expect(pr.variant).toBe('taxi'); expect(pr.segment).toBe('fleet'); expect(pr.segment2).toBe('worker');
  });
});

describe('7.7.0 보조 겨냥 고객층', () => {
  it('보조 겨냥 층의 인지도만 +12%(겨냥 +25%는 그대로)', () => {
    expect(config.market.primaryBoost).toBe(1.25); expect(config.market.secondaryBoost).toBeGreaterThanOrEqual(1.08); expect(config.market.secondaryBoost).toBeLessThanOrEqual(1.12);
    const s = load(26).state, g = sellingGens(s).find((x) => x.status === 'onSale')!, c: SaleCar = { ...toSaleCar(g, monthOf(s.week)), awareness: 0.4 }, y = 1990;
    const other = SEGMENTS.map((x) => x.id).find((x) => x !== c.segment)!, third = SEGMENTS.map((x) => x.id).find((x) => x !== c.segment && x !== other)!;
    expect(scoreA({ ...c, segment2: other }, other, y) / scoreA(c, other, y)).toBeCloseTo(config.market.secondaryBoost, 9);
    expect(scoreA({ ...c, segment2: other }, c.segment, y)).toBe(scoreA(c, c.segment, y));
    expect(scoreA({ ...c, segment2: other }, third, y)).toBe(scoreA(c, third, y));
  });
  it('겨냥과 같은 층이나 없는 층은 보조로 고를 수 없다', () => {
    const g = Game.create({ seed: 4 }), s = g.state, spec = { name: '시험', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal' as const, designWeeks: config.dev.designWeeks[1] };
    expect(g.command({ type: 'startProject', ...spec, segment2: 'worker' }).ok).toBe(false);
    expect(g.command({ type: 'startProject', ...spec, segment2: 'nobody' }).ok).toBe(false);
    expect(g.command({ type: 'startProject', ...spec, segment2: 'youth' }).ok).toBe(true);
    expect(s.projects[0].segment2).toBe('youth');
  });
  it('안 고르면 7.6.0과 같은 결과(봇 10년 시드 3, 기록 칸을 뺀 상태 해시를 7.6.0 코드로 잼. 7.8.0 새 차체는 자른다)', () => cut780(() => {
    const g = run(Game.create({ seed: 3, difficulty: 'normal' }), 120), j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion;
    expect(createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex')).toBe('73c10c3bfb08b48c7224685054ae8a1a07b9f279');
    expect(allGens(g.state).every((x) => x.segment2 === undefined)).toBe(true);
  }));
  it('보조를 고르는 봇: 보조가 붙고 풀체인지·위임이 물려받는다', () => {
    const g = run(Game.create({ seed: 3, difficulty: 'normal' }), 120, steadyExec({ best: true, seg2: true })), G = allGens(g.state);
    expect(G.length).toBeGreaterThan(2); expect(G.every((x) => x.segment2 && x.segment2 !== x.segment)).toBe(true);
    const n = g.state.nameplates.find((x) => x.generations.length)!;
    expect(Q.nextGenSpec(g.state, n.id)!.segment2).toBe(n.generations.at(-1)!.segment2);
  });
});

describe('7.7.0 고객층별 판매 기록', () => {
  it('지난달 층별 판매의 합 = 그달 국내 판매, 누적 합 = 기록 뒤 판매 합', () => {
    const g = run(Game.create({ seed: 2, difficulty: 'normal' }), 72);
    const G = allGens(g.state).filter((x) => x.segSold);
    expect(G.length).toBeGreaterThan(0);
    for (const x of G) {
      const last = Object.values(x.segSold!.last).reduce((a, v) => a + v, 0), tot = Object.values(x.segSold!.tot).reduce((a, v) => a + v, 0);
      if (x.status !== 'discontinued') expect(last).toBeCloseTo(x.sales.at(-1) ?? 0, 6);
      expect(tot).toBeCloseTo(x.totalSold, 4); // 새 판은 출시 달부터 기록
      const B = Q.genBuyers(x)!;
      if (B.tot.length) expect(B.tot.reduce((a, y) => a + y.share, 0)).toBeCloseTo(1, 9);
    }
  });
  it('예상 구매층: 몫의 합 1, 겨냥 순위, 아직 모르는 궁합은 보통으로(궁합을 바꿔도 결과가 같다)', () => {
    const s = load(26).state, g = sellingGens(s).find((x) => x.status === 'onSale')!;
    const spec = { body: g.body, segment: g.segment, powertrain: 'gasoline', options: [] as string[] }, st = Q.planPreview(s, { ...spec, name: '', tier: 2, direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: 24 }).stats;
    const B = Q.buyerMix(s, spec, st);
    expect(B.mix.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 9);
    expect(B.rank).toBeGreaterThan(0);
    for (const seg of B.guessed) expect(s.knownCombos).not.toContain(`${g.body}:${seg}`);
    const known = { ...s, knownCombos: [] }; // 모두 모르는 조합이면 궁합 정보가 빠진다
    const B2 = Q.buyerMix(known as CarState, spec, st);
    expect(B2.guessed).toHaveLength(SEGMENTS.length);
    const before = JSON.stringify(s); Q.buyerMix(s, { ...spec, segment2: SEGMENTS.find((x) => x.id !== spec.segment)!.id }, st); expect(JSON.stringify(s)).toBe(before); // 읽기 전용
  });
});

describe('7.7.0 손익 이력', () => {
  it('합 = 장부 값(매출·원가), 꺾은선 끝 = 개발비 뺀 이익, 본전 달 = 꺾은선이 0을 넘은 달', () => {
    const g = run(Game.create({ seed: 1, difficulty: 'normal' }), 96), s = g.state;
    let checked = 0;
    for (const x of allGens(s)) {
      const H = Q.pnlHistory(s, x.id)!;
      const P0 = Q.modelPnL(s, x.id)!; // 장부(최근 24개월)의 그 차 줄 = 손익 이력의 그달 이익(국내만 파는 판)
      for (const e of s.ledger) for (const r of (e.cars ?? []).filter((y) => y.id === x.id)) expect(P0.monthly[e.month - x.launchMonth]).toBeCloseTo(r.revenue - r.cogs - r.marketing - r.recall, 0);
      expect(H.revenue).toBe(x.pnl!.rev); expect(H.sold).toBe(x.totalSold); expect(H.profit).toBe(x.profit);
      expect(H.line.at(-1)!.v).toBeCloseTo(H.net, 0);
      expect(H.devStart).not.toBeNull(); expect(H.line[0].month).toBe(H.devStart); expect(H.line[0].v).toBe(0);
      const P = Q.modelPnL(s, x.id)!;
      if (H.breakeven !== null) { const i = H.line.findIndex((p) => p.month === H.breakeven); expect(H.line[i].v).toBeGreaterThanOrEqual(0); expect(H.line.slice(i).every((p) => p.v >= 0)).toBe(true); if (i > 0) expect(H.line[i - 1].v).toBeLessThan(0); }
      if (!P.dev.lift && !P.dev.fix && P.paybackMonths !== null && H.breakeven !== null) { expect(H.breakeven - H.launchMonth + 1).toBe(P.paybackMonths); checked++; }
    }
    expect(checked).toBeGreaterThan(0);
    const n = s.nameplates.find((x) => x.generations.length > 1);
    if (n) { const N = Q.nameplateHistory(s, n.id)!; expect(N.line.at(-1)!.v).toBeCloseTo(N.gens.reduce((a, h) => a + h.line.at(-1)!.v, 0), 0); }
  });
  it('본전 예상 달: 아직 본전 전이면 최근 6개월 평균 이익으로 어림', () => {
    const g = run(Game.create({ seed: 1, difficulty: 'normal' }), 30), s = g.state;
    for (const x of allGens(s)) { const H = Q.pnlHistory(s, x.id)!; if (H.breakeven === null && H.eta !== null) { const P = Q.modelPnL(s, x.id)!, avg = P.monthly.slice(-6).reduce((a, v) => a + v, 0) / Math.min(6, P.monthly.length); expect(H.eta).toBe(H.line.at(-1)!.month + Math.ceil(-H.line.at(-1)!.v / avg)); } }
  });
});

describe('7.7.0 저장 형식 27', () => {
  it('형식 26 저장을 열면 27, 보조 없음·기록 없음, 한 달 뒤부터 쌓인다. 손익 이력은 출시 달부터', () => {
    const r = raw(26); expect(r.saveVersion).toBe(26); expect(SAVE_VERSION).toBe(29);
    const g = Game.fromJSON(r), s = g.state; expect(s.saveVersion).toBe(29);
    expect(allGens(s).every((x) => x.segment2 === undefined && x.segSold === undefined && x.devFrom === undefined)).toBe(true);
    const x = sellingGens(s).find((y) => y.status === 'onSale')!, H = Q.pnlHistory(s, x.id)!;
    expect(H.devStart).toBeNull(); expect(H.line[0].month).toBe(x.launchMonth);
    expect(Q.genBuyers(x)).toBeNull();
    const m0 = monthOf(s.week); run(g, 2);
    const B = Q.genBuyers(x)!; expect(B.since).toBeGreaterThanOrEqual(m0); expect(B.last.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(g.toJSON())).saveVersion).toBe(29);
    const back = Game.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 26 → 27 뒤 같은 진행(결정론)', () => {
    const a = run(load(26), 6), b = run(load(26), 6);
    expect(JSON.stringify(a.toJSON())).toBe(JSON.stringify(b.toJSON()));
  });
});
