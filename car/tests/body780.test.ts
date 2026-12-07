// 7.8.0 새 차체 6종(준중형 세단·정통 오프로더·상용 밴·컨버터블·크로스오버·슈퍼카), 동력별 점유, 자회사 모델 상한 설명
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { BODIES, COMPAT, MARKET, REGIONS, RIVALS, SEGMENTS, TECHS, VARIANTS, bodyById } from '../src/data';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { researchError, unlockedBodies } from '../src/sim/research';
import { subCapWhy, subModelCap, areaBodies } from '../src/sim/subs';
import { ptShareView, ptYears, rivalPtMix } from '../src/sim/ptshare';
import { cellMonthly } from '../src/sim/market';
import { grant, ok, toMonthEnd, cut780 } from './util';
import type { Subsidiary } from '../src/sim/types';

vi.setConfig({ testTimeout: 600_000 });
const NEW = config.rivals.bodies780, OLD = BODIES.map((b) => b.id).filter((id) => !NEW.includes(id));
const fixture = (v: number) => Game.fromJSON(JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')));
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };

describe('7.8.0 새 차체 6종 자료', () => {
  it('연도·값 자리·원가, 연구로 열림, 궁합 6칸, 시장 비중·고객층 구성비·유행, 권역 비중', () => {
    expect(BODIES).toHaveLength(18);
    const b = (id: string) => bodyById(id);
    expect(NEW.map((id) => b(id).year)).toEqual([1975, 1983, 1984, 1988, 2006, 2010]);
    expect(b('sedanC').basePrice).toBeGreaterThan(b('sedanS').basePrice); expect(b('sedanC').basePrice).toBeLessThan(b('sedanM').basePrice);
    expect(Math.abs(b('offroader').basePrice / b('suv').basePrice - 1)).toBeLessThan(0.1);
    expect(b('van').basePrice).toBeLessThan(b('minivan').basePrice);
    expect(b('roadster').basePrice).toBeGreaterThan(b('coupe').basePrice);
    expect(b('cuv').basePrice).toBeGreaterThan(b('suvS').basePrice); expect(b('cuv').basePrice).toBeLessThan(b('sedanM').basePrice);
    expect(b('super').basePrice).toBeGreaterThanOrEqual(2 * b('sports').basePrice);
    expect(b('van').cost / b('van').basePrice).toBeGreaterThan(b('minivan').cost / b('minivan').basePrice); // 이익률 낮음
    for (const id of NEW) {
      const t = TECHS.find((x) => x.effects.some((e) => e.type === 'body' && e.id === id))!;
      expect(t.year).toBe(b(id).year);
      for (const s of SEGMENTS) expect([1.2, 1, 0.8, 0.6]).toContain(COMPAT[id][s.id]);
      const M = MARKET.domestic;
      expect(M.bodyShare[id]).toHaveLength(M.years.length);
      expect(SEGMENTS.reduce((a, s) => a + (M.mix[id][s.id] ?? NaN), 0)).toBeCloseTo(1, 9);
      for (const R of REGIONS) expect(R.bodyShare[id]).toHaveLength(R.years.length);
    }
    expect(Object.keys(COMPAT)).toHaveLength(18);
    expect(MARKET.domestic.trend!.cuv.at(-1)).toBeGreaterThan(1); // 크로스오버는 2010년대 뒤 자란다
  });
  it('새 수요를 얹는다: 기존 12칸의 비중(국내·권역)은 해마다 합 1 그대로, 새 칸 규모는 현실 비례(준중형·크로스오버 큼 > 밴 > 오프로더 > 컨버터블·슈퍼카)', () => {
    for (const M of [MARKET.domestic, ...REGIONS]) M.years.forEach((_, i) => expect(OLD.reduce((a, id) => a + M.bodyShare[id][i], 0)).toBeCloseTo(1, 9));
    const at = (id: string, y: number) => cellMonthly(id, y);
    expect(at('sedanC', 2000)).toBeGreaterThan(at('van', 2000)); expect(at('cuv', 2025)).toBeGreaterThan(at('van', 2025));
    expect(at('van', 2000)).toBeGreaterThan(at('offroader', 2000)); expect(at('offroader', 2000)).toBeGreaterThan(at('roadster', 2000));
    expect(at('super', 2025)).toBeLessThan(at('roadster', 2025));
    for (const R of ['na', 'mea']) expect(REGIONS.find((x) => x.id === R)!.bodyShare.offroader[4]).toBeGreaterThan(MARKET.domestic.bodyShare.offroader[4]); // 오프로더는 북미·중동·아프리카에서 강함(7.10.0 전에는 신흥 시장)
  });
  it('경쟁사가 새 칸마다 둘 이상 모델을 내고(이름은 경쟁사마다 다름), 새 게임 첫 달부터 그 칸에 경쟁 모델이 있다', () => {
    for (const id of NEW) expect(RIVALS.filter((r) => r.cells[id] !== undefined && r.models[id]).length, id).toBeGreaterThanOrEqual(2);
    const g = Game.create({ seed: 5, difficulty: 'normal' });
    for (const id of NEW) expect(g.state.rivals.filter((r) => r.models[id]).length, id).toBeGreaterThanOrEqual(2);
    const names = RIVALS.flatMap((r) => NEW.map((id) => r.models[id]).filter(Boolean));
    expect(new Set(names).size).toBe(names.length);
  });
  it('파생 바탕 조건·자회사 맡는 차급·시상식 부문', () => {
    const v = (id: string) => VARIANTS.find((x) => x.id === id)!.bodies;
    expect(v('wagon')).toContain('sedanC'); expect(v('taxi')).toContain('sedanC'); expect(v('cabrio')).toContain('sedanC');
    expect(v('cabrio')).not.toContain('roadster'); // 컨버터블 차체에는 컨버터블판 없음
    expect(v('offroad')).toEqual(expect.arrayContaining(['offroader', 'cuv'])); expect(v('taxi')).toContain('van');
    expect(v('ev')).toEqual(expect.arrayContaining(NEW));
    const K = config.subs.kinds;
    expect(K.premium.bodies).toEqual(expect.arrayContaining(['roadster', 'cuv', 'super']));
    expect(K.value.bodies).toEqual(expect.arrayContaining(['sedanC', 'van', 'cuv']));
    expect(K.acquired.bodies).toEqual(expect.arrayContaining(NEW));
    const cats = config.rivalry.awards.cats.filter((c) => c.bodies);
    for (const id of NEW) expect(cats.some((c) => c.bodies!.includes(id)), id).toBe(true);
  });
});

describe('7.8.0 옛 판과 같다·옛 저장', () => {
  it('새 차체를 잘라 낸 판(7.7.0 표) = 7.7.0 코드의 해시(위임 봇 10년, 시드 3)', () => cut780(() => {
    const g = Game.create({ seed: 3, difficulty: 'normal' }), b = steadyExec({ best: true });
    for (let w = 0; w < 120 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
    expect(hash(g)).toBe('73c10c3bfb08b48c7224685054ae8a1a07b9f279'); // variant770과 같은 기준
  }));
  it('옛 저장(형식 26·25)은 형식 27로 열리고, 지난 연도의 새 차체 연구가 바로 가능하며 경쟁사 새 칸이 찬다', () => {
    for (const [v, open] of [[26, ['bd_sedanC', 'bd_offroader', 'bd_van', 'bd_roadster']], [25, ['bd_sedanC', 'bd_offroader', 'bd_van', 'bd_roadster', 'bd_cuv', 'bd_super']]] as const) {
      const g = fixture(v), s = g.state; s.cash = 1e12;
      expect(s.saveVersion).toBe(SAVE_VERSION);
      for (const t of open) expect(researchError(s, t) ?? '', `${v} ${t}`).not.toMatch(/년부터|없는 기술/);
      for (const r of s.rivals) for (const id of NEW) if (RIVALS.find((x) => x.id === r.id)!.cells[id] !== undefined) expect(r.models[id], `${v} ${r.id} ${id}`).toBeDefined();
      grant(g, 'bd_sedanC'); expect(unlockedBodies(s).some((b) => b.id === 'sedanC')).toBe(true);
      const back = Game.fromJSON(g.toJSON()); toMonthEnd(g); toMonthEnd(back);
      expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
    }
  });
  it('새 차체로 개발·출시할 수 있다(준중형 세단, 1976년)', () => {
    const g = Game.create({ seed: 4, difficulty: 'normal' }); g.state.cash = 1e9; grant(g, 'bd_sedanC');
    ok(g.command({ type: 'startProject', name: '준중형', body: 'sedanC', segment: 'family', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1] }));
    expect(g.state.projects[0].body).toBe('sedanC');
  });
});

describe('7.8.0 동력별 점유', () => {
  const run = () => { const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true }); for (let w = 0; w < 50 * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); } return g; };
  it('비중 합 1, 해마다 다시 셈한 값, 결정론(같은 시드 두 판이 같고 조회가 상태를 바꾸지 않는다), 내 몫 계산', () => {
    const a = run(), b = run(), h0 = hash(a);
    for (const rid of ['domestic', ...REGIONS.map((r) => r.id)]) {
      const v = ptShareView(a.state, rid);
      expect(Object.values(v.share).reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
      expect(v.history[0].year).toBe(1970); expect(v.history.at(-1)!.year).toBe(v.year);
      for (const r of v.rivals) expect(Object.values(r.share).reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
      expect(JSON.stringify(v)).toBe(JSON.stringify(ptShareView(b.state, rid)));
      const y = ptYears(a.state, rid).at(-1)!;
      if (v.mine && y.mine && y.by.ev > 0) expect(v.mine.evOfMarket).toBeCloseTo((y.mine.ev ?? 0) / y.by.ev, 9);
    }
    expect(hash(a)).toBe(h0);
    const d = ptShareView(a.state);
    expect(d.share.ev).toBeGreaterThan(0.03); // 2020년: 충전 인프라가 퍼져 전기차가 몇 %
    expect(d.history.find((x) => x.year === 1990)!.share.ev).toBe(0);
    const mine = a.state.nameplates.flatMap((n) => n.generations).filter((g) => g.launchMonth <= (d.year - 1970) * 12 + 11);
    if (mine.length) expect(d.mine).not.toBeNull();
  });
  it('경쟁사 성격: 전기차 전문 회사는 전기 100%, 하이브리드에 강한 회사가 시장 평균보다 하이브리드가 많다. 동력 종류는 자료에서 읽는다', () => {
    const m = (2020 - 1970) * 12;
    expect(rivalPtMix(1, 'domestic', m, 'tesler').ev).toBe(1);
    expect(rivalPtMix(1, 'domestic', m, 'toyoda').hybrid).toBeGreaterThan(rivalPtMix(1, 'domestic', m).hybrid);
    expect(Object.keys(rivalPtMix(1, 'eu', m))).toEqual(['gasoline', 'diesel', 'lpg', 'hybrid', 'phev', 'ev']); // 7.9.0 LPG·플러그인 하이브리드
    expect(rivalPtMix(1, 'eu', (2000 - 1970) * 12).diesel).toBeGreaterThan(rivalPtMix(1, 'na', (2000 - 1970) * 12).diesel); // 유럽 디젤
  });
});

describe('7.8.0 자회사 모델 상한 설명', () => {
  it('상한 = max(1, min(자본 기준, 차급 기준)), 설명 값이 같은 규칙에서 나온다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state;
    grant(g, 'bd_sedanM', 'bd_sedanL', 'bd_coupe');
    const sub = { capital: 5 * config.subs.capitalPerModel + 1, bodies: [...config.subs.kinds.premium.bodies] } as unknown as Subsidiary;
    const w = subCapWhy(s, sub);
    expect(w).toEqual({ capital: 5, bodies: areaBodies(s, sub).length, area: sub.bodies.length, locked: sub.bodies.filter((b) => !areaBodies(s, sub).includes(b)) });
    expect(w.bodies).toBe(3); expect(subModelCap(s, sub)).toBe(3);
    sub.capital = 2 * config.subs.capitalPerModel; expect(subModelCap(s, sub)).toBe(Math.max(1, Math.min(subCapWhy(s, sub).capital, w.bodies)));
  });
});
