// 7.10.0 세계 시장 확대 1부: 해외 권역 8곳(신흥 시장 → 동아시아 + 새 권역 5곳), 권역 성격(진출 시기·충전 인프라), 저장 형식 28 변환, 7.9.0 판과 같음
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { BODIES, POWERTRAINS, REGIONS, RIVALS, regionById } from '../src/data';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { chargingInfra, regionInfra } from '../src/sim/events';
import { officeCost, officeUpkeep, openError, plantUpkeep, regionOf, regionViews } from '../src/sim/world';
import { EM790, cut7100, cut7110, ok, toMonthEnd } from './util';
import type { RegionDef } from '../src/sim/types';

vi.setConfig({ testTimeout: 600_000 });
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };
const OLD = JSON.parse(readFileSync('car/tests/fixtures/regions-v790.json', 'utf8')) as RegionDef[];
const M = (y: number) => (y - config.time.startYear) * 12;
const W = (y: number) => M(y) * config.time.weeksPerMonth;
const interp = (ys: number[], v: number[], t: number) => { const i = ys.findIndex((y) => t < y); if (i === 0) return v[0]; if (i < 0) return v[v.length - 1]; return v[i - 1] + ((v[i] - v[i - 1]) * (t - ys[i - 1])) / (ys[i] - ys[i - 1]); };
// 한 해 시장(전 차체): annual은 7.8.0 전 12칸 기준이고 새 6칸은 그 위에 얹힌다
const total = (list: RegionDef[], y: number) => list.reduce((a, r) => a + interp(r.years, r.annual, y) * Object.values(r.bodyShare).reduce((b, v) => b + interp(r.years, v, y), 0), 0);
/** 상태 JSON 안의 'em' 흔적(키·권역 ID·명령의 권역) */
function emLeft(o: unknown, path = ''): string[] {
  if (Array.isArray(o)) return o.flatMap((x) => emLeft(x, `${path}[]`));
  if (!o || typeof o !== 'object') return [];
  return Object.entries(o).flatMap(([k, v]) => [...(k === 'em' ? [`${path}.${k}`] : []), ...((k === 'id' || k === 'region') && v === 'em' ? [`${path}.${k}`] : []), ...emLeft(v, `${path}.${k}`)]);
}

describe('7.10.0 권역 자료', () => {
  it('해외 권역 8곳: 북미·유럽은 7.9.0 그대로, 신흥 시장 자리에 동아시아, 새 권역 5곳은 진출 시기가 있다', () => {
    expect(REGIONS.map((r) => r.id)).toEqual(['na', 'eu', 'ea', 'sea', 'ind', 'sa', 'mea', 'oc']);
    expect(REGIONS.map((r) => r.name)).toEqual(['북미', '유럽', '동아시아', '동남아', '인도권', '남미', '중동·아프리카', '오세아니아']);
    expect(REGIONS.slice(0, 2)).toEqual(OLD.slice(0, 2));
    for (const r of REGIONS.slice(3)) { expect(r.from).toBeGreaterThanOrEqual(1980); expect(r.from).toBeLessThan(2000); }
    for (const r of REGIONS) {
      expect(Object.keys(r.bodyShare).sort()).toEqual(BODIES.map((b) => b.id).sort());
      expect(Object.keys(r.pt).sort()).toEqual(POWERTRAINS.slice(1).map((p) => p.id).sort());
      for (const v of [...Object.values(r.bodyShare), ...Object.values(r.pt), r.annual, r.tariff, ...(r.infra ? [r.infra] : [])]) expect(v).toHaveLength(r.years.length);
      for (const x of r.makers) for (const b of Object.keys(x.cells)) expect(x.models[b], `${r.id} ${x.id} ${b}`).toBeTruthy();
      for (const x of RIVALS) expect(x.regions[r.id], `${x.id} ${r.id}`).toBeGreaterThan(0);
    }
    expect(new Set(REGIONS.flatMap((r) => r.makers.map((x) => x.id))).size).toBe(REGIONS.length); // 권역마다 다른 현지 경쟁사 하나
  });
  it('동아시아는 1980년까지 옛 신흥 시장과 같다(진출할 수 있는 첫 10년의 결과가 그대로)', () => {
    const ea = regionById('ea'), em = OLD[2];
    for (const k of ['w', 'eps', 'priceMult', 'ship', 'local', 'regLead', 'rep', 'entry', 'officeMult', 'plantMult', 'tariffBody', 'years'] as const) expect(ea[k], k).toEqual(em[k]);
    expect(ea.annual.slice(0, 2)).toEqual(em.annual.slice(0, 2)); expect(ea.tariff.slice(0, 2)).toEqual(em.tariff.slice(0, 2));
    for (const b of Object.keys(em.bodyShare)) expect(ea.bodyShare[b].slice(0, 2), b).toEqual(em.bodyShare[b].slice(0, 2));
    for (const p of Object.keys(em.pt)) expect(ea.pt[p].slice(0, 2), p).toEqual(em.pt[p].slice(0, 2));
    expect(ea.from).toBeUndefined();
    for (const x of RIVALS) if (!x.from) expect(x.regions.ea, x.id).toBe(EM790[x.id]); // 처음부터 있던 경쟁사의 권역 배수는 em 값 그대로(2010년에 나오는 전기차 회사만 바꿈)
  });
  it('해외 합계 시장: 1980년까지 진출할 수 있는 권역은 같고, 2000년대부터 뚜렷이 크다', () => {
    const open80 = REGIONS.filter((r) => !r.from || r.from <= 1980);
    for (const y of [1970, 1975, 1980]) expect(total(open80, y)).toBeCloseTo(total(OLD, y), 6);
    for (const [y, k] of [[2000, 1.25], [2010, 1.4], [2020, 1.4], [2030, 1.4]] as const) expect(total(REGIONS, y), `${y}`).toBeGreaterThan(total(OLD, y) * k);
  });
  it('충전 인프라: 국내·북미·유럽은 전국 보급률 그대로, 인도권·중동·아프리카는 낮고 동아시아는 2020년대에 앞선다(1에서 자름)', () => {
    for (const seed of [1, 2]) for (const y of [2012, 2020, 2030, 2045]) {
      const m = M(y), c = chargingInfra(seed, m);
      for (const id of ['domestic', 'na', 'eu']) expect(regionInfra(seed, m, id)).toBe(c);
      if (c > 0) { expect(regionInfra(seed, m, 'ind')).toBeLessThan(c); expect(regionInfra(seed, m, 'mea')).toBeLessThan(c); }
      for (const r of REGIONS) expect(regionInfra(seed, m, r.id)).toBeLessThanOrEqual(1);
      if (y >= 2020 && c > 0 && c < 0.75) expect(regionInfra(seed, m, 'ea')).toBeGreaterThan(c);
    }
  });
});

describe('7.10.0 진출 시기·화면 값', () => {
  it('새 권역은 정해진 해 전에는 진출할 수 없고, 그해부터는 다른 조건만 본다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state; s.cash = 1e9; s.hqLevel = 5; s.reputation = 80;
    const R = regionById('ind');
    s.week = W(R.from! - 1);
    expect(openError(s, 'ind')).toContain(`${R.from}년부터`);
    expect(g.command({ type: 'openRegion', region: 'ind' }).ok).toBe(false);
    s.week = W(R.from!);
    expect(openError(s, 'ind')).toBeNull();
    ok(g.command({ type: 'openRegion', region: 'ind' }));
    expect(regionOf(s, 'ind')).toBeTruthy();
  });
  it('권역 화면 값: 성장·선호 차체 2개·선호 동력 2개·인프라', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state; s.week = W(2015);
    const V = regionViews(s);
    expect(V.map((v) => v.id)).toEqual(REGIONS.map((r) => r.id));
    for (const v of V) { expect(v.topBodies).toHaveLength(2); expect(v.topPts.length).toBeGreaterThan(0); expect(Number.isFinite(v.growth)).toBe(true); }
    expect(V.find((v) => v.id === 'ind')!.growth).toBeGreaterThan(V.find((v) => v.id === 'na')!.growth);
    expect(V.find((v) => v.id === 'mea')!.topBodies).toEqual(expect.arrayContaining(['pickup']));
  });
});

describe('7.10.0 옛 저장(형식 27)', () => {
  const raw = () => JSON.parse(readFileSync('car/tests/fixtures/save-v27.json', 'utf8'));
  it('신흥 시장의 진출·판매 법인·현지 공장·평판·판매 기록을 동아시아로 옮기고 em 흔적이 남지 않는다', () => {
    const d = raw(); expect(d.saveVersion).toBe(27);
    const em = d.world.regions.find((r: { id: string }) => r.id === 'em');
    const g = Game.fromJSON(raw()), s = g.state;
    expect(s.saveVersion).toBe(SAVE_VERSION); expect(SAVE_VERSION).toBe(31);
    expect(emLeft(s)).toEqual([]);
    expect(s.world!.regions.map((r) => r.id)).toEqual(d.world.regions.map((r: { id: string }) => (r.id === 'em' ? 'ea' : r.id)));
    expect(regionOf(s, 'ea')).toEqual({ ...em, id: 'ea' });
    for (const id of ['sea', 'ind', 'sa', 'mea', 'oc']) expect(regionOf(s, id)).toBeUndefined();
    const gens = s.nameplates.flatMap((n) => n.generations), oldGens = d.nameplates.flatMap((n: { generations: unknown[] }) => n.generations) as { id: number; world?: Record<string, unknown> }[];
    for (const og of oldGens) if (og.world?.em) expect(gens.find((x) => x.id === og.id)!.world!.ea).toEqual(og.world.em);
    expect(s.ledger.filter((e) => e.world?.ea).length).toBe(d.ledger.filter((e: { world?: Record<string, unknown> }) => e.world?.em).length);
    expect(s.years![1999].world!.ea).toEqual(d.years[1999].world.em);
    expect((s.subs ?? []).filter((x) => x.abroad?.ea).length).toBe(d.subs.filter((x: { abroad?: Record<string, unknown> }) => x.abroad?.em).length);
    expect(s.world!.lastTrade!.ea).toBe(d.world.lastTrade.em);
    expect(s.history.filter((h) => (h.cmd as { region?: string }).region === 'ea').length).toBe(d.history.filter((h: { cmd: { region?: string } }) => h.cmd.region === 'em').length);
    expect(s.execs!.reports.filter((r) => r.role === 'world' && r.key.startsWith('ea:')).length).toBe(d.execs.reports.filter((r: { role: string; key: string }) => r.role === 'world' && r.key.startsWith('em:')).length);
  });
  it('바꾼 저장은 왕복이 같고, 이어서 돌리면 동아시아에서 팔리며 공사 중인 현지 공장도 이어진다', () => {
    const g = Game.fromJSON(raw()), back = Game.fromJSON(g.toJSON());
    for (let i = 0; i < 3; i++) { toMonthEnd(g); toMonthEnd(back); }
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
    const ea = regionOf(g.state, 'ea')!;
    expect(ea.sold).toBeGreaterThan(0); expect(ea.plant?.level).toBeGreaterThanOrEqual(1);
  });
  it('해외 임원 진출 제안은 시장이 큰 2곳까지(권역 8곳이 보고함을 채우지 않게)', () => {
    const g = Game.fromJSON(raw()), s = g.state; s.cash = 1e12; s.reputation = 999;
    expect(s.execs!.seats.world).toBeDefined();
    const can = regionViews(s).filter((v) => !v.open && !v.error);
    expect(can.length).toBeGreaterThan(2);
    for (let i = 0; i < 12; i++) toMonthEnd(g);
    const keys = new Set(s.execs!.reports.filter((r) => r.kind === 'worldOpen').map((r) => r.key));
    expect(keys.size).toBeGreaterThan(0); expect(keys.size).toBeLessThanOrEqual(config.exec.worldOpenMax);
    const big = [...can].sort((a, b) => b.market - a.market).slice(0, config.exec.worldOpenMax).map((v) => v.id);
    for (const k of keys) expect(big).toContain(k);
  });
});

describe('7.10.0 비용 배수(lateMult)', () => {
  it('판매 법인 1등급은 officeMult만, 2등급부터와 현지 공장은 lateMult를 더 곱한다(없으면 1). 7.11.0부터 유지비에는 곱하지 않아 2부를 끈 판으로 본다', () => cut7110(() => {
    const ea = regionById('ea'), na = regionById('na');
    expect(ea.lateMult).toBeGreaterThan(1); expect(na.lateMult).toBeUndefined();
    expect(officeCost('ea', 1)).toBe(Math.round(config.world.office.cost[0] * ea.officeMult));
    expect(officeCost('ea', 2)).toBe(Math.round(config.world.office.cost[1] * ea.officeMult * ea.lateMult!));
    expect(officeUpkeep('ea', 4)).toBe(Math.round(config.world.office.upkeep[3] * ea.officeMult * ea.lateMult!));
    expect(plantUpkeep('ea', 1)).toBe(Math.round(config.world.plant.levels[0].upkeep * ea.plantMult * ea.lateMult!));
    expect(officeCost('na', 4)).toBe(Math.round(config.world.office.cost[3] * na.officeMult));
  }));
});

describe('7.10.0 옛 판과 같음·봇', () => {
  it('새 권역을 잘라 낸 판 = 7.9.0 코드의 해시(시드 3 10년, 시드 2 해외·자회사 15년, 시드 1 해외 전부 30년)', () => cut7100(() => {
    for (const [seed, years, opt, h] of [
      [3, 10, { best: true }, 'b9172088851561d2408818822d415ccefe3f243b'],
      [2, 15, { best: true, world: true, world2: true, subs: true }, 'b0cb61c8961626753121506575f26a409fe9690a'],
      [1, 30, { best: true, world: true, world2: true, subs: true, facMax: 10, corpMax: 4, hq8: true }, '0420d98cfbd33165b652d0c9a3b1fcacdc39da65'],
    ] as const) {
      const g = Game.create({ seed, difficulty: 'normal' }), b = steadyExec(opt);
      for (let w = 0; w < years * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
      expect(hash(g), `${seed}`).toBe(h);
    }
  }));
  it('첫 10년(1970~1979)은 7.9.0 판과 결과가 같다: 현금·평판·장부(권역 이름만 다름)', () => {
    const run = () => { const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true }); for (let w = 0; w < 10 * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); } return g.state; };
    const a = run(), o = cut7100(run);
    expect(a.world?.regions.length).toBeGreaterThan(0);
    expect(a.cash).toBe(o.cash); expect(a.reputation).toBe(o.reputation);
    expect(JSON.stringify(a.ledger)).toBe(JSON.stringify(o.ledger).replaceAll('"em":', '"ea":'));
  });
  it('봇(해외 진출)이 새 권역에 진출 시기 뒤에 들어간다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 30 * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
    const R = g.state.world!.regions, fresh = R.filter((r) => regionById(r.id).from);
    expect(fresh.length).toBeGreaterThan(0);
    for (const r of fresh) expect(Math.floor(r.since / 12) + config.time.startYear).toBeGreaterThanOrEqual(regionById(r.id).from!);
  });
});
