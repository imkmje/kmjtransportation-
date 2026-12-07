// 7.9.0 새 동력 2종(LPG·플러그인 하이브리드), 자회사 영역 보정, 7.8.0 판과 같음
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { POWERTRAINS, REGIONS, TECHS } from '../src/data';
import { Game } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { ptLevel, ptCostAdd, unlockedPowertrains } from '../src/sim/research';
import { chargingInfra, ptInfraMult } from '../src/sim/events';
import { ptSeg } from '../src/sim/market';
import { rivalPtMix } from '../src/sim/ptshare';
import { grant, ok, toMonthEnd, cut790 } from './util';
import { baseGone, sellingDerivs } from '../src/sim/derive';

vi.setConfig({ testTimeout: 600_000 });
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };
const pt = (id: string) => POWERTRAINS.find((p) => p.id === id)!;
const M = (y: number) => (y - config.time.startYear) * 12;

describe('7.9.0 새 동력 자료·연구', () => {
  it('LPG 1982년·플러그인 하이브리드 2012년, 연구로 열리고 단계는 가솔린·하이브리드 연구를 따른다', () => {
    expect(POWERTRAINS.map((p) => p.id)).toEqual(['gasoline', 'diesel', 'lpg', 'hybrid', 'phev', 'ev']);
    expect([pt('lpg').year, pt('phev').year]).toEqual([1982, 2012]);
    expect(pt('lpg').costAdd).toBeLessThan(pt('diesel').costAdd); // 원가는 가솔린보다 조금 비쌀 뿐
    expect(pt('phev').costAdd).toBeGreaterThan(pt('hybrid').costAdd);
    expect(pt('phev').costAdd).toBeLessThan(pt('ev').costAdd);
    const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state;
    expect(unlockedPowertrains(s).map((p) => p.id)).not.toContain('lpg');
    const lpgTech = TECHS.find((t) => t.effects.some((e) => e.type === 'powertrain' && e.id === 'lpg'))!, phevTech = TECHS.find((t) => t.effects.some((e) => e.type === 'powertrain' && e.id === 'phev'))!;
    expect([lpgTech.year, phevTech.year]).toEqual([1982, 2012]);
    grant(g, lpgTech.id); expect(unlockedPowertrains(s).map((p) => p.id)).toContain('lpg');
    const lv = ptLevel(s, 'lpg');
    const up = TECHS.find((t) => !s.research.done.includes(t.id) && t.effects.some((e) => e.type === 'ptLevel' && e.id === 'gasoline'))!;
    grant(g, up.id); expect(ptLevel(s, 'lpg')).toBe(lv + 1);
    expect(ptCostAdd(s, 'lpg')).toBe(pt('lpg').costAdd);
  });
  it('고객층 궁합: LPG는 법인·택시에 강하고 부유층·마니아에 약하다, 나머지 동력은 1', () => {
    expect(ptSeg('lpg', 'fleet')).toBeGreaterThan(1); expect(ptSeg('lpg', 'rich')).toBeLessThan(1); expect(ptSeg('lpg', 'enthusiast')).toBeLessThan(1);
    expect(ptSeg('gasoline', 'fleet')).toBe(1); expect(ptSeg('phev', 'rich')).toBe(1); expect(ptSeg(undefined, 'fleet')).toBe(1);
  });
  it('권역: LPG는 북미에서 거의 없고 인도권(7.10.0 전에는 신흥 시장)에서 강하다', () => {
    const R = (id: string) => REGIONS.find((r) => r.id === id)!.pt;
    expect(Math.max(...R('na').lpg)).toBeLessThan(0.1);
    expect(Math.min(...R('ind').lpg)).toBeGreaterThan(Math.max(...R('eu').lpg));
  });
  it('충전 인프라: 전기차 = 인프라, 플러그인 하이브리드는 인프라가 낮을 때 전기차보다 덜 깎이고, 전기차가 주류가 되면 줄어든다', () => {
    for (const seed of [1, 2, 3]) for (const y of [2012, 2018, 2025, 2035, 2050]) {
      const m = M(y), inf = chargingInfra(seed, m);
      expect(ptInfraMult(seed, m, 'ev')).toBe(inf);
      expect(ptInfraMult(seed, m, 'gasoline')).toBe(1);
      if (inf < 0.5) expect(ptInfraMult(seed, m, 'phev')).toBeGreaterThan(inf);
    }
    expect(ptInfraMult(1, M(2060), 'phev')).toBeLessThan(ptInfraMult(1, M(2024), 'phev') * 0.75);
  });
  it('동력별 점유: 새 동력이 시장 평균에 들어가고 비중 합 1, 북미 LPG는 거의 없다', () => {
    const d = rivalPtMix(1, 'domestic', M(1995)), e = rivalPtMix(1, 'domestic', M(2020));
    expect(Object.keys(d)).toEqual(POWERTRAINS.map((p) => p.id));
    expect(d.lpg).toBeGreaterThan(0.02); expect(e.phev).toBeGreaterThan(0.02);
    for (const x of [d, e]) expect(Object.values(x).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(rivalPtMix(1, 'na', M(1995)).lpg).toBeLessThan(d.lpg / 5);
  });
});

describe('7.9.0 옛 판·옛 저장', () => {
  it('새 동력을 잘라 낸 판 = 7.8.0 코드의 해시(시드 3 위임 봇 10년, 시드 2 해외·자회사 봇 15년)', () => cut790(() => {
    for (const [seed, years, opt, h] of [[3, 10, { best: true }, 'b9172088851561d2408818822d415ccefe3f243b'], [2, 15, { best: true, world: true, world2: true, subs: true }, '282341712536303fa09d0aa515f5302d747e2750']] as const) {
      const g = Game.create({ seed, difficulty: 'normal' }), b = steadyExec(opt);
      for (let w = 0; w < years * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
      expect(hash(g), `${seed}`).toBe(h);
    }
  }));
  it('7.8.0 전 저장(형식 25): 기본 영역 그대로인 고급·실속 자회사와 인수 브랜드에 새 차체가 들어가고, 저장 왕복이 같다', () => {
    const raw = JSON.parse(readFileSync('car/tests/fixtures/save-v25.json', 'utf8'));
    const g = Game.fromJSON(raw), sub = (k: string) => g.state.subs!.find((x) => x.kind === k)!;
    expect(sub('premium').bodies).toEqual(expect.arrayContaining(['roadster', 'super', 'cuv']));
    expect(sub('value').bodies).toEqual(expect.arrayContaining(['sedanC', 'cuv', 'van']));
    expect(sub('acquired').bodies.some((b) => config.rivals.bodies780.includes(b))).toBe(true);
    expect(sub('parts').bodies).toEqual([]);
    const back = Game.fromJSON(g.toJSON()); toMonthEnd(g); toMonthEnd(back);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('LPG 차를 개발할 수 있고 같은 명령이면 같은 결과다', () => {
    const run = () => {
      const g = Game.create({ seed: 4, difficulty: 'normal' }); g.state.cash = 1e9; g.state.week = (1983 - 1970) * 48; grant(g, 'pw_lpg', 'bd_sedanM');
      ok(g.command({ type: 'startProject', name: '택시', body: 'sedanM', segment: 'fleet', powertrain: 'lpg', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1] }));
      for (let w = 0; w < 48; w++) g.tick();
      return g;
    };
    const a = run(), b = run();
    expect(a.state.projects[0]?.powertrain ?? a.state.nameplates.at(-1)!.generations.at(-1)!.powertrain).toBe('lpg');
    expect(hash(a)).toBe(hash(b));
  });
});

describe('7.9.0 바탕 차 단종과 파생 모델', () => {
  const setup = () => {
    const g = Game.fromJSON(JSON.parse(readFileSync('car/tests/fixtures/save-v26.json', 'utf8'))), s = g.state;
    const d = s.nameplates.find((n) => n.baseOf !== undefined && n.generations.some((x) => x.status === 'onSale'))!, b = s.nameplates.find((n) => n.id === d.baseOf)!;
    return { g, s, d, base: b.generations.find((x) => x.status === 'onSale')!, kid: d.generations.find((x) => x.status === 'onSale')! };
  };
  it('기본(위임·봇과 같음): 바탕 차를 단종하면 판매 중인 파생도 함께 단종', () => {
    const { g, s, base, kid } = setup();
    expect(sellingDerivs(s, base.id).map((x) => x.id)).toEqual([kid.id]);
    ok(g.command({ type: 'discontinue', generationId: base.id }));
    expect([base.status, kid.status]).toEqual(['ending', 'ending']);
  });
  it('파생은 계속 판매: 바탕 차만 끝나고, 파생은 벌칙 없이 계속 팔리며 바탕 차 단종 상태로 보인다. 저장 왕복이 같다', () => {
    const { g, s, d, base, kid } = setup();
    ok(g.command({ type: 'discontinue', generationId: base.id, derivatives: false }));
    expect([base.status, kid.status]).toEqual(['ending', 'onSale']);
    toMonthEnd(g); toMonthEnd(g);
    expect(base.status).toBe('discontinued'); expect(kid.status).toBe('onSale'); expect(baseGone(s, d)).toBe(true);
    expect(kid.sales.at(-1)).toBeGreaterThan(0);
    expect(JSON.stringify(Game.fromJSON(g.toJSON()).toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
});
