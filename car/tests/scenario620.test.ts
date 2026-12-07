// 6.2.0 회사 성향과 시나리오: 성향 가산, 성향 없음 = 변화 0, 옛 판 한 번 고르기, 시나리오 시작 상태·판 조건(위임 포함)·목표 판정·기한 뒤 계속, 달성 기록, 저장 형식 21, 결정론
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { capacityOf } from '../src/sim/company';
import { weeklyResearchPoints } from '../src/sim/research';
import { SCENARIOS, lockReason, scenInfo, scenDef, startCash } from '../src/sim/start';
import { TRAITS, traitAdd, traitInfo } from '../src/sim/trait';
import { yearOf } from '../src/sim/time';
import { loadScenBest, recordScen } from '../src/io/pastnames';
import type { CarState, GameEvent } from '../src/sim/types';
import { ok, SPEC } from './util';

vi.setConfig({ testTimeout: 600_000 });
const raw = (v: number) => JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState;
const months = (g: Game, n: number) => { const ev: GameEvent[] = []; for (let i = 0; i < n; i++) { do ev.push(...g.tick()); while (g.state.week % 4 !== 0); } return ev; };
const botRun = (g: Game, years: number, extra = {}) => { const b = steadyExec({ best: true, world: true, world2: true, subs: true, ...extra }); for (let w = 0; w < years * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); } return g; };
const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
afterEach(() => vi.unstubAllGlobals());

describe('6.2.0 회사 성향', () => {
  it('성향 8종, 가산은 장점만(0보다 큼), 이정표 두 개씩', () => {
    expect(TRAITS.length).toBe(8);
    for (const id of TRAITS) {
      const d = config.trait.list[id];
      expect(Object.keys(d.add).length).toBeGreaterThanOrEqual(2); expect(Object.keys(d.add).length).toBeLessThanOrEqual(3);
      for (const v of Object.values(d.add)) expect(v).toBeGreaterThan(0);
      expect(d.miles.length).toBe(2);
    }
  });
  it('가산이 실제 계산에 들어간다: 대량 생산 = 공장 한도, 기술 중심 = 연구 속도', () => {
    const a = Game.create({ seed: 1, difficulty: 'normal' }), m = Game.create({ seed: 1, difficulty: 'normal', trait: 'mass' }), t = Game.create({ seed: 1, difficulty: 'normal', trait: 'tech' });
    expect(capacityOf(m.state)).toBeCloseTo(capacityOf(a.state) * (1 + config.trait.list.mass.add.capacity));
    expect(weeklyResearchPoints(t.state)).toBeCloseTo(weeklyResearchPoints(a.state) * (1 + config.trait.list.tech.add.research));
    expect(traitAdd(a.state, 'capacity')).toBe(0); expect(traitAdd(m.state, 'research')).toBe(0);
  });
  it('성향 없음·자유 판은 6.1.0과 같은 판(옵션 생략과 3년 결과가 같다)', () => {
    const a = botRun(Game.create({ seed: 2, difficulty: 'normal' }), 3), b = botRun(Game.create({ seed: 2, difficulty: 'normal', trait: 'none', scenario: 'free' }), 3);
    expect(JSON.stringify(b.toJSON())).toBe(JSON.stringify(a.toJSON()));
    expect(a.state.trait).toBeUndefined(); expect(a.state.start).toBeUndefined();
  });
  it('이정표: 기준에 닿으면 칭호 뉴스와 평판 +3이 한 번', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal', trait: 'talent' });
    for (let i = 0; i < 26; i++) g.state.staff.push({ ...g.state.staff[0], id: 1000 + i });
    const r0 = g.state.reputation, ev = months(g, 1);
    expect(ev.some((e) => e.kind === 'news' && e.text.includes('「일하고 싶은 회사」'))).toBe(true);
    expect(g.state.trait!.got).toContain('talent2'); expect(g.state.reputation).toBeGreaterThanOrEqual(r0 + config.trait.milestoneRep - 1); // 다른 평판 변화는 작다
    const ev2 = months(g, 1); expect(ev2.some((e) => e.text.includes('「일하고 싶은 회사」'))).toBe(false);
    expect(traitInfo(g.state).miles.find((x) => x.title === '일하고 싶은 회사')!.got).toBe(true);
  });
  it('새 게임에서 고른 성향은 바꿀 수 없다', () => {
    const g = Game.create({ seed: 1, trait: 'design' });
    expect(g.command({ type: 'pickTrait', trait: 'tech' }).ok).toBe(false); expect(g.state.trait!.id).toBe('design');
  });
});

describe('6.2.0 저장 형식 21', () => {
  it('형식 20 픽스처(6.1.0 코드): 성향 없음으로 열리고 한 번만 고를 수 있다, 안내는 확인할 때까지', () => {
    const r = raw(20); expect(r.saveVersion).toBe(20); expect(SAVE_VERSION).toBe(28);
    const g = Game.fromJSON(r), s = g.state;
    expect(s.saveVersion).toBe(28); expect(s.trait).toBeUndefined(); expect(traitInfo(s)).toMatchObject({ id: 'none', canPick: true, notice: true }); expect(scenInfo(s)).toBeNull();
    ok(g.command({ type: 'ackTrait' })); expect(traitInfo(s).notice).toBe(false); expect(traitInfo(s).canPick).toBe(true);
    const w0 = s.week; ok(g.command({ type: 'pickTrait', trait: 'quality' }));
    expect(s.trait).toEqual({ id: 'quality', since: w0, got: [] }); expect(traitInfo(s).canPick).toBe(false);
    expect(g.command({ type: 'pickTrait', trait: 'tech' }).ok).toBe(false); // 한 번뿐
    months(g, 3); expect(s.status).toBe('playing');
    const back = Game.fromJSON(g.toJSON()); expect(back.state.trait!.id).toBe('quality'); expect(back.state.traitPick).toBeUndefined();
  });
  it('형식 8~20이 모두 열리고 1년 이어진다', () => {
    for (let v = 8; v <= 20; v++) {
      const g = Game.fromJSON(raw(v)); expect(g.state.saveVersion).toBe(28); expect(g.state.traitPick).toBeDefined();
      months(g, 12); expect(g.state.status).toBe('playing');
    }
  });
});

describe('6.2.0 시나리오', () => {
  it('시나리오 8종의 시작 상태(연도·현금·평판·빚·본사·위기)', () => {
    expect(SCENARIOS.length).toBe(8);
    for (const id of SCENARIOS) {
      const d = scenDef(id), g = Game.create({ seed: 3, difficulty: 'normal', scenario: id, startYear: 1970 }), s = g.state;
      expect(yearOf(s.week)).toBe(d.year); expect(s.start!.scen).toEqual({ id, tier: 0, at: [] });
      const base = startCash({ difficulty: 'normal', start: { year: d.year, condition: 'normal', challenges: [] } });
      expect(s.cash).toBe(Math.round(base * d.cash));
      if (d.rep !== undefined) expect(s.reputation).toBe(d.rep);
      expect(s.loan.balance).toBe(d.debt ? Math.round(base * d.debt) : 0);
      if (d.hq) expect(s.hqLevel).toBe(d.hq);
      expect(s.crisis?.mode ?? 'off').toBe(d.crisis ?? 'off');
    }
  });
  it('판 조건: 명령·잠긴 선택지·위임이 모두 막는다(이유 표시)', () => {
    const ev = Game.create({ seed: 1, scenario: 'evOnly' });
    const r = ev.command({ type: 'startProject', ...SPEC, powertrain: 'gasoline' }); expect(r.ok).toBe(false); expect((r as { reason: string }).reason).toContain('시나리오 조건');
    expect(lockReason(ev.state, 'powertrain', 'gasoline')).toBeTruthy(); expect(lockReason(ev.state, 'powertrain', 'ev')).toBeNull();
    const big = Game.create({ seed: 1, scenario: 'bigOnly' });
    expect(lockReason(big.state, 'body', 'sedanS')).toBeTruthy(); expect(lockReason(big.state, 'body', 'sedanL')).toBeNull();
    expect(big.command({ type: 'startProject', ...SPEC }).ok).toBe(false);
    const sm = Game.create({ seed: 1, scenario: 'small' }); sm.state.cash = 1e12; sm.state.hqLevel = 2;
    const run = (sm as unknown as { execCtx(): { run(c: unknown): { ok: boolean; reason?: string } } }).execCtx().run({ type: 'upgradeHQ' }); // 위임이 쓰는 길
    expect(run.ok).toBe(false); expect(run.reason).toContain('시나리오 조건');
    const dm = Game.create({ seed: 1, scenario: 'domestic' }); expect((dm.command({ type: 'openRegion', region: 'na' }) as { reason: string }).reason).toContain('시나리오 조건');
    const cr = Game.create({ seed: 1, scenario: 'crisis' }); expect(cr.command({ type: 'setCrisisMode', mode: 'off' }).ok).toBe(false); expect(cr.state.crisis!.mode).toBe('often');
  });
  it('위임·봇으로 몇 해 돌려도 판 조건이 지켜진다', () => {
    const ev = botRun(Game.create({ seed: 1, difficulty: 'normal', scenario: 'evOnly' }), 6);
    expect(ev.state.nameplates.length).toBeGreaterThan(0);
    for (const n of ev.state.nameplates) for (const x of n.generations) expect(x.powertrain).toBe('ev');
    const big = botRun(Game.create({ seed: 1, difficulty: 'normal', scenario: 'bigOnly' }), 6);
    expect(big.state.nameplates.length).toBeGreaterThan(0);
    for (const n of big.state.nameplates) for (const x of n.generations) expect(config.scenario.bigBodies).toContain(x.body);
    const sm = botRun(Game.create({ seed: 1, difficulty: 'normal', scenario: 'small' }), 12);
    expect(sm.state.hqLevel).toBeLessThanOrEqual(2); expect(sm.state.nameplates.length).toBeLessThanOrEqual(3);
  });
  it('목표 판정: 단계마다 알림 한 번, 기록은 가장 높은 단계만(이 기기)', () => {
    vi.stubGlobal('localStorage', memStore());
    const g = Game.create({ seed: 1, difficulty: 'normal', scenario: 'late' }), d = scenDef('late');
    g.state.reputation = d.goal.at[1] + 1;
    const ev = months(g, 1), notes = ev.filter((e) => e.kind === 'company' && e.text.startsWith('시나리오'));
    expect(g.state.start!.scen!.tier).toBe(2); expect(notes.length).toBe(2); expect(notes[1].text).toContain("'우수'");
    expect(g.state.events.pending.length).toBe(0); // 결정이 아니라 알림
    recordScen(g.state); expect(loadScenBest()).toEqual({ late: 2 });
    g.state.start!.scen!.tier = 1; recordScen(g.state); expect(loadScenBest()).toEqual({ late: 2 }); // 낮은 단계는 덮지 않는다
    const info = scenInfo(g.state)!; expect(info.goals.map((x) => x.got)).toEqual([true, false, false]);
  });
  it('기한이 지나면 결과를 한 번 알리고 판은 이어진다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal', scenario: 'evOnly' }), d = scenDef('evOnly');
    g.state.week += (d.goal.years - 1) * 48 + 44; // 기한 해 12월 직전
    months(g, 1); expect(g.state.start!.scen!.over).toBeUndefined();
    const ev = months(g, 1); expect(ev.some((e) => e.text.includes('기한') && e.text.includes('이어집니다'))).toBe(true);
    expect(g.state.start!.scen!.over).toBe(true); expect(scenInfo(g.state)!.over).toBe(true);
    g.state.reputation = 999; const t0 = g.state.start!.scen!.tier; months(g, 12);
    expect(g.state.status).toBe('playing'); expect(g.state.start!.scen!.tier).toBe(t0); // 기한 뒤에는 단계가 오르지 않는다
  });
  it('결정론: 같은 시드·시나리오·성향이면 같은 판, 저장 후 다시 열어도 같다', () => {
    const mk = () => botRun(Game.create({ seed: 5, difficulty: 'normal', scenario: 'crisis', trait: 'quality' }), 3, { crisis: 'delegate' });
    const a = mk(), b = mk(); expect(JSON.stringify(a.toJSON())).toBe(JSON.stringify(b.toJSON()));
    const c = Game.fromJSON(a.toJSON()); botRun(a, 1, { crisis: 'delegate' }); botRun(c, 1, { crisis: 'delegate' });
    expect(JSON.stringify(c.toJSON())).toBe(JSON.stringify(a.toJSON()));
  });
});
