// 6.4.0 본사 8등급·랜드마크: 8등급 조건·이득, 랜드마크 조건·건설·이득·위임·현금 보호, 쓰지 않으면 6.3.1과 같은 결과,
// 본사 등급별 배열이 8등급에서 범위를 벗어나지 않는 것, 저장 형식 23(옛 판 변환), 결정론·마이너스 현금 0
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { hqDef, hqUpgradeError, staffCap } from '../src/sim/company';
import { eliteSeats } from '../src/sim/elite';
import { monthlyFixed, seatsOf } from '../src/sim/execs';
import { researchSlots } from '../src/sim/research';
import { chronicle } from '../src/sim/museum';
import { stepProject } from '../src/sim/dev';
import { Rng } from '../src/sim/rng';
import { LAND, landById, landInfo, landMonth, landOpenError } from '../src/sim/landmark';
import { landRegionAw, traitAdd } from '../src/sim/trait';
import { monthOf } from '../src/sim/time';
import { CAPACITY, ELITE_SEATS, EXEC_SEATS, roomFor } from '../src/ui/office/layout';
import type { CarState, GameEvent } from '../src/sim/types';
import { devReady, ok, toMonthEnd, oldTiers } from './util';

vi.setConfig({ testTimeout: 600_000 });
const LM = config.landmark;
const FIX = 'car/tests/fixtures/save-v22.json'; // 6.3.1 코드로 형식 21 픽스처를 위임 봇(모빌리티 위임 포함)으로 10년 이어 돌린 2024년 판: 본사 7등급, 평판 552, 현금 26조, 해외 3권역 판매 법인, 기획 임원 있음
const raw = (f = FIX) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw());
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
/** 완공한 것으로 둔다(이득 확인용) */
const finish = (s: CarState, id: string, region?: string) => { const m = monthOf(s.week); (s.land ??= { b: {}, spent: 0 }).b[id] = { since: m - 30, left: 0, paid: landById(id)!.cost, done: m - 1, by: 'user', ...(region ? { region } : {}) }; };

describe('6.4.0 본사 8등급', () => {
  it('8등급 「세계 본부」: 승급비·평판 조건, 정원·개발팀·연구 칸·전담팀 자리가 늘고 연대기에 남는다', () => {
    const H = config.hq.levels, h8 = H[7], h7 = H[6];
    expect(H.length).toBe(8); expect(h8.name).toBe('세계 본부');
    expect(h8.cost).toBeGreaterThanOrEqual(5e8); expect(h8.cost).toBeLessThanOrEqual(8e8); expect(h8.rep).toBeGreaterThan(h7.rep);
    expect(h8.staff).toBeGreaterThan(h7.staff); expect(h8.teams).toBe(h7.teams + 1);
    const g = load(), s = g.state; expect(s.hqLevel).toBe(7);
    const rep = s.reputation; s.reputation = h8.rep - 1; expect(hqUpgradeError(s)).toContain(`평판 ${h8.rep}`); s.reputation = rep;
    const cash = s.cash; s.cash = h8.cost - 1; expect(hqUpgradeError(s)).toContain('현금'); s.cash = cash;
    const before = { staff: staffCap(s), teams: hqDef(s).teams, slots: researchSlots(s), elite: eliteSeats(s), execs: seatsOf(s) };
    ok(g.command({ type: 'upgradeHQ' }));
    expect(s.hqLevel).toBe(8); expect(cash - s.cash).toBe(h8.cost);
    expect(staffCap(s)).toBe(h8.staff); expect(hqDef(s).teams).toBe(before.teams + 1);
    expect(researchSlots(s)).toBe(before.slots + 1); expect(eliteSeats(s)).toBeGreaterThan(before.elite); expect(seatsOf(s)).toBe(before.execs);
    expect(hqUpgradeError(s)).toBe('본사가 최고 등급입니다.');
    expect(chronicle(s).some((x) => x.text === `본사 8등급 「${h8.name}」`)).toBe(true);
    months(g, 2); expect(s.ledger.at(-1)!.upkeepHq).toBe(h8.upkeep); // 보통 난이도 배수 1
  });
  it("'작은 회사' 시나리오는 그대로 2등급까지", () => {
    const s = load().state; s.start = { ...(s.start ?? { year: 1970, condition: 'normal', challenges: [] }), scen: { id: 'small' } } as CarState['start'];
    s.hqLevel = 2; expect(hqUpgradeError(s)).toContain('2등급까지');
  });
  it('본사 등급별 배열은 8등급까지 값이 있다(연구 칸·임원·전담팀·자회사 상한·사무실 자리)', () => {
    const n = config.hq.levels.length;
    for (const a of [config.research.slots, config.exec.seats, config.elite.seats, config.subs.maxByHq]) { expect(a.length).toBe(n); for (const v of a) expect(Number.isFinite(v)).toBe(true); }
    for (let lv = 1; lv <= n; lv++) {
      const L = lv as keyof typeof CAPACITY;
      if (lv >= 6) expect(CAPACITY[L]).toBeGreaterThanOrEqual(config.hq.levels[lv - 1].staff); // 1등급(정원 6, 책상 4)은 0.5.0부터 그대로
      expect(ELITE_SEATS[L]).toBe(config.elite.seats[lv - 1]); expect(EXEC_SEATS[L]).toBe(config.exec.seats[lv - 1]);
      const rm = roomFor(lv); expect(rm.level).toBe(lv); expect(rm.seats.filter((x) => !x.elite).length).toBe(CAPACITY[L]);
    }
    const s = load().state; s.hqLevel = 8;
    for (const v of [researchSlots(s), eliteSeats(s), seatsOf(s), config.subs.maxByHq[s.hqLevel - 1]]) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('6.4.0 랜드마크 조건·건설', () => {
  it('새 판(1970)은 모두 잠김, 이유가 나온다. 2024년 7등급 판은 열린다', () => {
    const s = Game.create({ seed: 1 }).state;
    for (const d of LAND) expect(landOpenError(s, d.id)).toMatch(/년부터|본사|평판/);
    const f = load().state;
    for (const d of LAND) expect(landOpenError(f, d.id)).toBeNull();
    f.reputation = 200; expect(landOpenError(f, 'flagship')).toContain('평판 300');
    f.hqLevel = 5; expect(landOpenError(f, 'tower')).toContain('본사 6등급');
  });
  it('착공하면 다달이 나눠 내고, 기간이 끝나면 완공(평판·연대기·뉴스), 한 번에 한 곳', () => {
    const g = load(), s = g.state, d = landById('track')!, c0 = s.cash;
    ok(g.command({ type: 'landBuild', id: 'track' }));
    expect(s.cash).toBe(c0); expect(s.land!.b.track).toMatchObject({ left: d.months, paid: 0, by: 'user' });
    expect((g.command({ type: 'landBuild', id: 'hall' }) as { reason?: string }).reason).toContain('한 번에 한 곳');
    months(g, 1);
    expect(s.ledger.at(-1)!.land).toBeCloseTo(d.cost / d.months, 3); expect(s.land!.b.track.left).toBe(d.months - 1);
    months(g, d.months - 1);
    const b = s.land!.b.track; expect(b.left).toBe(0); expect(b.paid).toBeCloseTo(d.cost, 3); expect(b.done).toBe(monthOf(s.week) - 1);
    expect(s.events.news.some((n) => n.text.includes('「주행 시험장」') && n.text.includes('완공'))).toBe(true);
    expect(chronicle(s).some((x) => x.text === '랜드마크 「주행 시험장」 완공')).toBe(true);
    const y = s.years![s.ledger.at(-1)!.year]; expect(y.rep['랜드마크 「주행 시험장」 완공']).toBeCloseTo(d.rep, 5);
    months(g, 1); expect(s.ledger.at(-1)!.land).toBe(d.upkeep); // 완공 다음 달부터 유지비만
    expect((g.command({ type: 'landBuild', id: 'track' }) as { reason?: string }).reason).toContain('이미 지었습니다');
    expect(landInfo(s).built).toBe(1);
  });
  it('해외 플래그십 전시관은 판매 법인 권역을 골라야 하고, 수출 없이 판은 지을 수 없다', () => {
    const g = load(), s = g.state;
    expect(g.command({ type: 'landBuild', id: 'flagship' }).ok).toBe(false);
    expect(g.command({ type: 'landBuild', id: 'flagship', region: 'domestic' }).ok).toBe(false);
    ok(g.command({ type: 'landBuild', id: 'flagship', region: 'na' })); expect(s.land!.b.flagship.region).toBe('na');
    const t = load().state; t.start = { ...(t.start ?? { year: 1970, condition: 'normal', challenges: [] }), scen: { id: 'domestic' } } as CarState['start'];
    expect(landOpenError(t, 'flagship')).toContain('해외');
  });
});

describe('6.4.0 랜드마크 이득', () => {
  it('완공한 곳만 성향과 같은 칸에 더해진다(짓는 중은 0)', () => {
    const s = load().state;
    expect(traitAdd(s, 'defects')).toBe(0);
    (s.land = { b: { track: { since: 0, left: 3, paid: 0, by: 'user' } }, spent: 0 }); expect(traitAdd(s, 'defects')).toBe(0);
    finish(s, 'track'); finish(s, 'design'); finish(s, 'tower');
    expect(traitAdd(s, 'defects')).toBeCloseTo(LM.list.find((d) => d.id === 'track')!.add.defects, 9);
    expect(traitAdd(s, 'design')).toBeCloseTo(0.06, 9); expect(traitAdd(s, 'hire')).toBe(3); expect(traitAdd(s, 'dexp')).toBe(1);
    finish(s, 'flagship', 'eu'); expect(landRegionAw(s, 'eu')).toBeCloseTo(0.06, 9); expect(landRegionAw(s, 'na')).toBe(0);
  });
  it('주행 시험장: 개발 중 품질 점수가 오르고 결함이 준다(같은 난수)', () => {
    const run = (on: boolean) => { const { g, pid } = devReady(3, 0); const s = g.state; if (on) finish(s, 'track'); const p = s.projects.find((x) => x.id === pid)!; const q0 = p.points.Q, d0 = p.defects; p.phase = 'design'; p.weeksDone = 0; stepProject(s, p, new Rng(7)); return { q: p.points.Q - q0, d: p.defects - d0 }; };
    const a = run(false), b = run(true);
    expect(b.q / a.q).toBeCloseTo(1.04, 6); expect(b.d).toBeLessThan(a.d);
  });
  it('디자인 센터: 출시 때 디자이너 능력 +1 더, 본사 사옥 타워: 채용 후보 능력 +3(같은 난수)', () => {
    const launch = (on: boolean) => { const { g, pid } = devReady(2, 2); const s = g.state; if (on) finish(s, 'design'); for (const x of s.staff) { x.potential = 100; x.ability = Math.min(x.ability, 60); } const a0 = s.staff.map((x) => x.ability); ok(g.command({ type: 'launch', projectId: pid, price: 1200, marketing: 1, color: 'red', wheels: 0 })); return s.staff.map((x, i) => ({ role: x.role, d: x.ability - a0[i] })); };
    const a = launch(false), b = launch(true);
    a.forEach((x, i) => expect(b[i].d - x.d).toBe(x.role === 'designer' ? 1 : 0));
    const hire = (on: boolean) => { const g = load(), s = g.state; s.candidates = []; if (on) finish(s, 'tower'); while (s.staff.length >= staffCap(s)) s.staff.pop(); ok(g.command({ type: 'postJob', role: 'engineer', tier: 1 })); return s.candidates.map((c) => c.ability); };
    const h0 = hire(false), h1 = hire(true); h0.forEach((v, i) => expect(h1[i]).toBe(Math.min(100, v + 3)));
  });
  it('체험관·테마파크: 국내 수요가 오르고(가족·청년 차는 더), 해외 전시관: 그 권역 인지도가 더 오른다', () => {
    const a = load(), b = load(); finish(b.state, 'hall'); finish(b.state, 'park'); finish(b.state, 'flagship', 'eu');
    months(a, 1); months(b, 1);
    const ga = a.state.nameplates.flatMap((n) => n.generations).filter((x) => x.status === 'onSale'), gb = b.state.nameplates.flatMap((n) => n.generations).filter((x) => x.status === 'onSale');
    const fam = ga.findIndex((x) => x.segment === 'family' || x.segment === 'youth'), oth = ga.findIndex((x) => x.segment !== 'family' && x.segment !== 'youth');
    expect(fam).toBeGreaterThanOrEqual(0); expect(oth).toBeGreaterThanOrEqual(0);
    expect(gb[fam].lastDemand! / ga[fam].lastDemand!).toBeGreaterThan(gb[oth].lastDemand! / ga[oth].lastDemand!);
    expect(gb[oth].lastDemand!).toBeGreaterThan(ga[oth].lastDemand!);
    const eu = (g: Game) => g.state.world!.regions.find((r) => r.id === 'eu')!;
    months(a, 6); months(b, 6); expect(eu(b).aw).toBeGreaterThanOrEqual(eu(a).aw); expect(eu(b).rep).toBeGreaterThan(eu(a).rep); // 이 판의 유럽 인지도는 이미 목표 상한(1) 근처라 평판으로 본다
  });
});

describe('6.4.0 현금 보호·위임', () => {
  it('그달 공사비를 내면 운영비 6개월 치가 남지 않으면 쉬고(진척·지출 0), 회복되면 다시 짓는다', () => {
    const g = load(), s = g.state, d = landById('tower')!, m = monthOf(s.week), ev: GameEvent[] = [];
    ok(g.command({ type: 'landBuild', id: 'tower' }));
    const reserve = monthlyFixed(s) * LM.reserveMonths, pay = d.cost / d.months;
    const o1 = landMonth(s, ev, m, reserve + pay - 1);
    expect(o1.spend).toBe(0); expect(s.land!.b.tower).toMatchObject({ left: d.months, paid: 0, hold: true });
    expect(s.events.news.some((n) => n.text.includes('공사를 쉽니다'))).toBe(true);
    const o2 = landMonth(s, ev, m + 1, reserve + pay + 1);
    expect(o2.spend).toBeCloseTo(pay, 3); expect(s.land!.b.tower.hold).toBeUndefined(); expect(s.land!.b.tower.left).toBe(d.months - 1);
    expect(s.events.news.some((n) => n.text.includes('다시 시작했습니다'))).toBe(true);
    const c = load(); c.state.cash = 1000; expect((c.command({ type: 'landBuild', id: 'track' }) as { reason?: string }).reason).toContain('운영비');
  });
  it('기획 임원 위임: 1월에 싼 것부터 하나 착공하고 보고한다, 현금 여유 밖이면 짓지 않는다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoLandmark', on: true }));
    while (monthOf(s.week) % 12 !== 1) toMonthEnd(g);
    const b = s.land!.b.track; expect(b.by).toBe('auto'); expect(Object.keys(s.land!.b)).toEqual(['track']);
    expect(s.execs!.reports.some((r) => r.kind === 'autoLandmark' && r.text.includes('착공'))).toBe(true);
    const t = load(), u = t.state; ok(t.command({ type: 'setDelegation', role: 'product', key: 'autoLandmark', on: true }));
    u.cash = monthlyFixed(u) * LM.reserveMonths + 1e5; // 현금 여유 10억: 가장 싼 1,500억의 10배가 안 된다
    while (monthOf(u.week) % 12 !== 1) { toMonthEnd(t); u.cash = Math.min(u.cash, monthlyFixed(u) * LM.reserveMonths + 1e5); }
    expect(u.land).toBeUndefined();
  });
});

describe('6.4.0 쓰지 않은 판', () => {
  it('6.3.1 코드와 같은 결과(위임 봇 40년, 시드 2: 6.3.1에서 잰 상태 해시)', () => oldTiers(() => {
    const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 40 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
    const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion;
    expect(g.state.hqLevel).toBe(7); expect(g.state.land).toBeUndefined();
    expect(createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex')).toBe('918946158a2c3f218f6133f2979afc5f63fc164d'); // 7.6.0 권역 평판 공식으로 다시 잼. 7.7.0 기록 칸(segSold·devFrom)은 빼고 비교
  }));
});

describe('6.4.0 저장 형식 23', () => {
  it('형식 22 픽스처(6.3.1 코드): 8등급 미달·랜드마크 없음으로 열리고, 착공·저장 왕복 뒤 같은 결과', () => {
    const r = raw(); expect(r.saveVersion).toBe(22); expect(SAVE_VERSION).toBe(29);
    const g = Game.fromJSON(r); expect(g.state.saveVersion).toBe(29); expect(g.state.land).toBeUndefined(); expect(g.state.hqLevel).toBeLessThan(8);
    ok(g.command({ type: 'landBuild', id: 'hall' })); ok(g.command({ type: 'upgradeHQ' })); months(g, 2);
    const back = Game.fromJSON(g.toJSON()); months(g, 20); months(back, 20);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
    expect(g.state.land!.b.hall.left).toBe(0);
  });
  it('형식 8~22가 모두 열리고 1년 이어진다', () => {
    for (let v = 8; v <= 22; v++) {
      const g = Game.fromJSON(raw(`car/tests/fixtures/save-v${v}.json`)); expect(g.state.saveVersion).toBe(29);
      months(g, 12); expect(g.state.status).toBe('playing');
    }
  });
});

describe('6.4.0 결정론·마이너스 현금', () => {
  it('같은 판·같은 위임이면 같은 결과', () => {
    const run = () => { const g = load(); ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoLandmark', on: true })); months(g, 30); return JSON.stringify(g.toJSON()); };
    expect(run()).toBe(run());
  });
  it('8등급·랜드마크 위임 봇 60년(시드 1, 보통): 파산·월말 마이너스 현금 0, 8등급과 랜드마크를 실제로 쓴다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true, hq8: true, land: 'delegate' });
    let neg = 0;
    for (let w = 0; w < 60 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); if (w % 4 === 3 && g.state.cash < 0) neg++; }
    expect(g.state.status).toBe('playing'); expect(neg).toBe(0);
    expect(g.state.hqLevel).toBe(8); expect(Object.values(g.state.land!.b).filter((x) => x.left === 0).length).toBeGreaterThanOrEqual(4);
  });
});
