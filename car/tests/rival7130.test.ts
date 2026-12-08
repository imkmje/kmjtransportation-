// 7.13.0 경쟁 현실화(경쟁 세기 약함·보통·강함, 몫 다툼·경쟁사 기세·철수·세대교체 앞당김·전기차 신흥 업체), 저장 형식 31
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { rivalCellA } from '../src/sim/market';
import { competeLevel, competeLine, competeMonth, competeOn } from '../src/sim/compete';
import { activeRivals } from '../src/sim/rivals';
import { RIVALS } from '../src/data';
import { cut7130, launched, ok } from './util';

vi.setConfig({ testTimeout: 600_000 });
const M = (y: number, mo = 1) => (y - config.time.startYear) * 12 + mo - 1;
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j)).digest('hex'); };
const BOT = { best: true, world: true, world2: true, subs: true, facMax: 10, corpMax: 4, hq8: true } as const;
const at = (y: number, difficulty: 'easy' | 'normal' | 'hard' = 'normal') => { const g = Game.create({ seed: 1, difficulty }); g.state.week = M(y) * config.time.weeksPerMonth; return g; };

describe('7.13.0 옛 판과 같음', () => {
  it('경쟁 현실화를 끈 판(= 약함) = 7.12.0 코드의 해시(시드 3 12년, 시드 2 경쟁 2부까지 35년)', () => cut7130(() => {
    for (const [seed, years, opt, h] of [
      [3, 12, { best: true }, '203ae9657db2aed9960029c95825ade3fce4e3c3'],
      [2, 35, { ...BOT, rivalry: true }, 'a3697de7afb9b1b507ae7c120829c7fb44b69c3e'],
    ] as const) {
      const g = Game.create({ seed, difficulty: 'normal' }), b = steadyExec(opt);
      for (let w = 0; w < years * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
      expect(hash(g), `${seed}`).toBe(h);
    }
  }));
  it('첫 10년(1970~1979)은 끈 판과 같고, 쉬움(약함)은 끝까지 판매 계산 배수가 없다', () => {
    const run = (d: 'normal' | 'easy', years: number) => { const g = Game.create({ seed: 2, difficulty: d }), b = steadyExec(BOT); for (let w = 0; w < years * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); } return g; };
    expect(hash(run('normal', 10))).toBe(cut7130(() => hash(run('normal', 10))));
    const e = run('easy', 30);
    expect(competeLevel(e.state)).toBe('weak');
    expect(e.state.rivals.every((r) => r.f === undefined && r.form === undefined)).toBe(true);
  });
});

describe('7.13.0 경쟁 세기', () => {
  it('난이도에서 정하고(쉬움 약함·보통 보통·어려움 강함), 설정으로 바꾼다', () => {
    expect(['easy', 'normal', 'hard'].map((d) => competeLevel(Game.create({ seed: 1, difficulty: d as 'easy' }).state))).toEqual(['weak', 'normal', 'strong']);
    const g = Game.create({ seed: 1, difficulty: 'normal' });
    ok(g.command({ type: 'setCompete', level: 'strong' })); expect(competeLevel(g.state)).toBe('strong');
    expect(g.command({ type: 'setCompete', level: 'x' as 'weak' }).ok).toBe(false);
  });
  it('1980년 전에는 꺼져 있고 1990년에 다 켜진다(늦게 시작한 판은 시작 + 10년부터)', () => {
    const g = at(1979);
    expect(competeOn(g.state, M(1979, 12))).toBe(0); expect(competeOn(g.state, M(1985))).toBeCloseTo(0.5, 6); expect(competeOn(g.state, M(1990))).toBe(1);
  });
  it('몫 다툼: 회사가 6곳보다 많으면 경쟁 몫 합이 커지고(보통 < 강함), 전기차 신흥 업체는 충전 인프라만큼 더 크다', () => {
    const late = Game.create({ seed: 1, difficulty: 'normal', startYear: 2015 }).state, lh = Game.create({ seed: 1, difficulty: 'hard', startYear: 2000 }).state;
    expect(competeLevel(late)).toBe('weak'); expect(competeLevel(lh)).toBe('weak'); expect(competeLevel(Game.create({ seed: 1, difficulty: 'hard', startYear: 1985 }).state)).toBe('strong'); // 2000년부터 시작한 판은 약함
    late.compete = { level: 'normal' }; // 고른 세기는 그대로, 늦게 시작한 판도 첫 10년은 보호
    expect(competeOn(late, M(2024, 12))).toBe(0); expect(competeOn(late, M(2030))).toBeCloseTo(0.5, 6);
    const K = config.compete, was = K.protect; K.protect = 0; // 아래는 보호 없이 몫 다툼 계산만 본다
    const run = (d: 'normal' | 'hard') => { const g = Game.create({ seed: 1, difficulty: d, startYear: 2015 }); g.command({ type: 'setCompete', level: d === 'hard' ? 'strong' : 'normal' }); g.state.cash = 1e12; for (let i = 0; i < 30 * config.time.weeksPerMonth; i++) g.tick(); return g.state; };
    let n, h; try { n = run('normal'); h = run('hard'); } finally { K.protect = was; }
    expect(activeRivals(n).length).toBeGreaterThan(config.compete.refN);
    const base = (s: typeof n) => s.rivals.filter((r) => r.id === 'hyundae').map((r) => r.f! / (r.form ?? 1))[0];
    expect(base(n)).toBeGreaterThan(1); expect(base(h)).toBeGreaterThan(base(n));
    const ev = n.rivals.find((r) => r.id === 'byado')!, hy = n.rivals.find((r) => r.id === 'hyundae')!;
    expect(ev.f! / (ev.form ?? 1)).toBeGreaterThan(hy.f! / (hy.form ?? 1));
    const r = n.rivals.find((x) => Object.keys(x.models).length)!, b = Object.keys(r.models)[0], m = Math.floor(n.week / config.time.weeksPerMonth);
    const f = r.f!; r.f = 1; const a1 = rivalCellA(n.rivals, n.seed, r, b, m); r.f = f;
    expect(rivalCellA(n.rivals, n.seed, r, b, m)).toBeCloseTo(a1 * f, 9);
  });
  it('기세: 1월에 실적으로 오르내리고(범위 안), 아주 밀린 회사는 가장 약한 차급을 접고 뉴스를 낸다', () => {
    const g = at(1995), s = g.state, P = config.compete.levels.normal!;
    const r = s.rivals.find((x) => Object.keys(x.models).length > config.compete.fold.keep)!;
    r.form = P.form.min; const n0 = Object.keys(r.models).length;
    for (const b of Object.keys(r.models)) r.cells[b] = 1e-6; // 판매가 거의 없는 회사
    competeMonth(s, [], M(1995));
    expect(Object.keys(r.models).length).toBe(n0 - 1);
    expect(s.events.news.some((x) => x.text.startsWith(`${r.name}, `) && x.text.includes('철수'))).toBe(true);
    for (const x of s.rivals) if (x.form !== undefined) { expect(x.form).toBeGreaterThanOrEqual(P.form.min); expect(x.form).toBeLessThanOrEqual(P.form.max); }
    expect(s.compete?.hist?.[1994]).toBeDefined();
    const gone = Object.keys(RIVALS.find((x) => x.id === r.id)!.cells).find((b) => !r.models[b])!, back = Game.fromJSON(g.toJSON()).state.rivals.find((x) => x.id === r.id)!; // 불러와도 철수한 차급이 되살아나지 않는다
    expect(r.gone).toContain(gone); expect(back.models[gone]).toBeUndefined();
  });
  it('반응: 내가 장악한 차급은 가장 센 경쟁 모델이 새 모델을 앞당긴다(차급마다 쿨다운)', () => {
    const { g, gen } = launched(1);
    const s = g.state; s.week = M(1995) * config.time.weeksPerMonth; gen.sales.push(1e7);
    const rs = s.rivals.filter((r) => r.models[gen.body]);
    for (const r of rs) r.models[gen.body] = { ...r.models[gen.body], start: M(1995) - 40, cycle: 60 };
    competeMonth(s, [], M(1995));
    expect(rs.filter((r) => r.models[gen.body].cycle === 40)).toHaveLength(1);
    expect(s.compete?.acc?.[gen.body]).toBe(M(1995));
    competeMonth(s, [], M(1995, 2));
    expect(rs.filter((r) => r.models[gen.body].cycle !== 60)).toHaveLength(1);
  });
  it('차 상세 한 줄: 경쟁 대수·가장 센 상대·내 몫, 지난해보다 크게 줄면 뺏기는 중과 대응 방법', () => {
    const { g, gen } = launched(1);
    const s = g.state, L0 = competeLine(s, gen);
    expect(L0.n).toBeGreaterThan(0); expect(L0.top).not.toBeNull(); expect(L0.prev).toBeNull(); expect(L0.losing).toBe(false);
    s.compete = { hist: { 1970: { [gen.body]: L0.share + 0.2 } } };
    const L = competeLine(s, gen);
    expect(L.losing).toBe(true); expect(L.delta!).toBeLessThan(0); expect(L.advice.join()).toContain('세대교체');
  });
});

describe('7.13.0 저장 형식 31', () => {
  it('형식 30 fixture: 31로 올라오고, 보통 난이도라 경쟁 세기 보통 + 안내 한 줄, 확인하면 사라지고 왕복이 같다', () => {
    const raw = JSON.parse(readFileSync('car/tests/fixtures/save-v30.json', 'utf8'));
    expect(raw.saveVersion).toBe(30); expect(raw.compete).toBeUndefined();
    const g = Game.fromJSON(raw);
    expect(SAVE_VERSION).toBe(31); expect(g.state.saveVersion).toBe(31);
    expect(competeLevel(g.state)).toBe('normal'); expect(g.state.compete?.notice).toBe(true);
    ok(g.command({ type: 'ackCompete' })); expect(g.state.compete?.notice).toBeUndefined();
    const b = Game.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    for (let i = 0; i < 96; i++) { g.tick(); b.tick(); }
    expect(JSON.stringify(b.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('쉬움 저장은 약함이라 안내가 없다', () => {
    const raw = JSON.parse(readFileSync('car/tests/fixtures/save-v30.json', 'utf8'));
    raw.difficulty = 'easy';
    const g = Game.fromJSON(raw);
    expect(competeLevel(g.state)).toBe('weak'); expect(g.state.compete).toBeUndefined();
  });
});
