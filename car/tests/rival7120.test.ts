// 7.12.0 경쟁사 다양화(새 회사 6곳·본거지·세력 곡선·회사 카드·권역/차급 강자)와 경쟁사 협력(엔진 공급·차 공동 개발·공동 연구·기술 빌려주기), 저장 형식 30
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { REGIONS, RIVALS, techById } from '../src/data';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { costMultOf } from '../src/sim/company';
import { weeklyDevCost } from '../src/sim/dev';
import { rivalCellA } from '../src/sim/market';
import { unlockedIds } from '../src/sim/research';
import * as Q from '../src/sim/queries';
import { coopPlan } from '../src/sim/coop';
import { SPEC, cut7120, grant, ok, toMonthEnd } from './util';
import { newNemesis } from '../src/sim/nemesis';

vi.setConfig({ testTimeout: 600_000 });
const M = (y: number, mo = 1) => (y - config.time.startYear) * 12 + mo - 1;
const W = (y: number, mo = 1) => M(y, mo) * config.time.weeksPerMonth;
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j)).digest('hex'); };
const NEW = ['mercena', 'suzuky', 'ferraro', 'isuzoo', 'landrobin', 'byado'];
/** 협력을 쓸 수 있는 2000년 판(본사·평판·현금 넉넉, 숙적 없음) */
const rich = (y = 2000) => { const g = Game.create({ seed: 1, difficulty: 'normal' }), s = g.state; s.week = W(y); s.cash = 1e12; s.hqLevel = 7; s.reputation = 200; toMonthEnd(g); return g; };

describe('7.12.0 옛 판과 같음', () => {
  it('다양화·협력을 끈 판 = 7.11.0 코드의 해시(시드 3 12년, 시드 2 경쟁 2부까지 35년)', () => cut7120(() => {
    for (const [seed, years, opt, h] of [
      [3, 12, { best: true }, '1f4d1d07f5969405fbfd28201bcf6f7ab3b5aaa0'],
      [2, 35, { best: true, world: true, world2: true, subs: true, facMax: 10, corpMax: 4, hq8: true, rivalry: true }, '6911a1ac803252abcbc1fe3568062814bb0aac3d'],
    ] as const) {
      const g = Game.create({ seed, difficulty: 'normal' }), b = steadyExec(opt);
      for (let w = 0; w < years * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); }
      expect(hash(g), `${seed}`).toBe(h);
    }
  }));
  it('첫 10년(1970~1979)은 7.11.0 판과 결과가 같다: 현금·평판·장부', () => {
    const BOT = { best: true, world: true, world2: true, subs: true, facMax: 10, corpMax: 4, hq8: true } as const;
    const run = () => { const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec(BOT); for (let w = 0; w < 10 * 12 * config.time.weeksPerMonth; w++) { b.step(g); g.tick(); } return g.state; };
    const a = run(), o = cut7120(run);
    expect(a.cash).toBe(o.cash); expect(a.reputation).toBe(o.reputation);
    expect(JSON.stringify(a.ledger)).toBe(JSON.stringify(o.ledger));
  });
});

describe('7.12.0 경쟁사 다양화', () => {
  it('새 회사 6곳: 본거지·진출 연도·세력 곡선·주기가 있고, 실제 회사·차 이름과 겹치지 않는다', () => {
    expect(RIVALS.map((r) => r.id)).toEqual(['hyundae', 'porty', 'toyoda', 'bmv', 'hondi', 'tesler', ...NEW]);
    for (const id of NEW) { const d = RIVALS.find((r) => r.id === id)!; expect(d.home).toBeTruthy(); expect(d.from).toBeGreaterThan(1980); expect(d.cycle![0]).toBeLessThan(d.cycle![1]); expect(d.power?.years.length).toBe(d.power?.vals.length); }
    const REAL = ['머스탕', '시엔나', '코로나', '코로나도', '캠리', '코롤라', '시빅', '어코드', '벤츠', '메르세데스', '스즈키', '페라리', '이스즈', '랜드로버', '레인지로버', '디펜더', '스위프트', '짐니', '알토', '비와이디', '테슬라', '포르쉐', '토요타', '혼다', '현대', '보유에', '싱유에', '싱루이', '주아라', '바르도'];
    const names = [...RIVALS.flatMap((r) => [r.name, ...Object.values(r.models)]), ...REGIONS.flatMap((g) => (g.makers ?? []).flatMap((m) => [m.name, ...Object.values(m.models)]))];
    for (const n of names) expect(REAL, n).not.toContain(n);
  });
  it('진출: 1979년엔 처음 다섯 곳만, 그 뒤 해마다 차례로 들어와 2020년엔 12곳', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' });
    g.state.week = W(1979, 6); toMonthEnd(g);
    expect(g.state.rivals.map((r) => r.id)).toEqual(['hyundae', 'porty', 'toyoda', 'bmv', 'hondi']);
    g.state.week = W(2020); for (let i = 0; i < 8; i++) toMonthEnd(g);
    expect(g.state.rivals.map((r) => r.id).sort()).toEqual([...RIVALS.map((r) => r.id)].sort());
  });
  it('회사 카드·권역/차급 강자: 진출 전 회사는 본거지 현지 업체로 보이고, 진출 뒤 주요 경쟁사로', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }); g.state.week = W(1979, 6); toMonthEnd(g);
    const c = Q.companyCards(g.state);
    expect(c.find((x) => x.id === 'mercena')!.kind).toBe('soon');
    expect(c.find((x) => x.id === 'byado')!.kind).toBe('later');
    g.state.week = W(2020); for (let i = 0; i < 8; i++) toMonthEnd(g);
    const d = Q.companyCards(g.state);
    for (const id of NEW) expect(d.find((x) => x.id === id)!.kind).toBe('major');
    expect(Q.strongByBody(g.state).every((r) => r.rows.length > 0)).toBe(true);
  });
});

describe('7.12.0 경쟁사 협력', () => {
  it('조건: 1980년 전·본사 3등급 미만·숙적은 안 된다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' });
    expect(Q.coopError(g.state, 'hyundae')).toContain('1980년');
    const h = rich(); h.state.hqLevel = 2;
    expect(Q.coopError(h.state, 'hyundae')).toContain('본사');
    h.state.hqLevel = 7; h.state.nemesis = { ...newNemesis(), id: 'hyundae' };
    expect(Q.coopError(h.state, 'hyundae')).toContain('숙적');
    expect(Q.coopError(h.state, 'toyoda')).toBeNull();
  });
  it('엔진 팔기: 달마다 대금이 장부 coop로 들어오고, 끝내도 손해가 없다', () => {
    const g = rich(), s = g.state; s.research.done.push('ec_hybrid');
    ok(g.command({ type: 'coopEngine', rivalId: 'toyoda', pt: 'hybrid', buy: false }));
    const fee = Q.engineFee(s, 'hybrid'); expect(fee).toBeGreaterThan(0);
    toMonthEnd(g); expect(s.ledger.at(-1)!.coop).toBe(fee);
    const cash = s.cash;
    ok(g.command({ type: 'coopEnd', kind: 'eng', rivalId: 'toyoda', pt: 'hybrid' }));
    expect(s.cash).toBe(cash); expect(s.coop!.eng.length).toBe(0);
  });
  it('엔진 사 오기: 연구 없이 동력이 열리고 대당 원가 +8%, 직접 연구를 마치면 저절로 끝', () => {
    const g = rich(2015), s = g.state, before = costMultOf(s, 'ev');
    expect(unlockedIds(s, 'powertrain').has('ev')).toBe(false);
    ok(g.command({ type: 'coopEngine', rivalId: 'hondi', pt: 'ev', buy: true }));
    expect(unlockedIds(s, 'powertrain').has('ev')).toBe(true);
    expect(costMultOf(s, 'ev') / before).toBeCloseTo(1 + config.coop.engine.buyCost, 9);
    s.research.done.push('ec_ev'); toMonthEnd(g);
    expect(s.coop!.eng.length).toBe(0);
  });
  it('차 공동 개발: 주간 개발비 −30%, 출시하면 상대 회사의 그 차급에 자매 모델(+5%)', () => {
    const g = rich(), s = g.state; grant(g, 'bd_abs', 'bd_airbag');
    ok(g.command({ type: 'startProject', ...SPEC }));
    const p = s.projects[0], full = weeklyDevCost(s, p);
    ok(g.command({ type: 'coopDev', rivalId: 'bmv', projectId: p.id }));
    expect(weeklyDevCost(s, p)).toBeCloseTo(full * (1 - config.coop.dev.share), 6);
    while (p.phase === 'design' || p.testWeeks < config.dev.minTestWeeks) { if (p.waiting) break; g.tick(); }
    expect(s.coop!.sum.dev).toBeGreaterThan(0);
    const r = s.rivals.find((x) => x.id === 'bmv')!, m = Math.floor(s.week / config.time.weeksPerMonth), a0 = rivalCellA(s.rivals, s.seed, r, SPEC.body, m);
    ok(g.command({ type: 'launch', projectId: p.id, price: 2000, marketing: 1, color: 'red', wheels: 0 }));
    expect(r.sis![SPEC.body]).toBe(m + config.coop.dev.months);
    expect(rivalCellA(s.rivals, s.seed, r, SPEC.body, m) / a0).toBeCloseTo(1 + config.coop.dev.boost, 6);
  });
  it('기술 제휴 중: 공동 연구는 한 번(남은 연구량 −30%·환급), 기술 빌려주기는 달마다 사용료', () => {
    const g = rich(2005), s = g.state;
    ok(g.command({ type: 'allyRival', rivalId: 'toyoda' }));
    const t = Q.coopView(s, 'toyoda');
    expect(t.allied).toBe(true);
    grant(g, ...techById('ec_hybrid').pre); ok(g.command({ type: 'startResearch', techId: 'ec_hybrid' }));
    const act = s.research.active.find((x) => x.techId === 'ec_hybrid')!, left = act.need - act.points;
    ok(g.command({ type: 'coopJoint', rivalId: 'toyoda', techId: 'ec_hybrid' }));
    expect(act.need - act.points).toBeCloseTo(left * (1 - config.coop.joint.cut), 0);
    expect(g.command({ type: 'coopJoint', rivalId: 'toyoda', techId: 'ec_hybrid' }).ok).toBe(false);
    s.research.done.push('pw_diesel');
    const lic = Q.coopView(s, 'toyoda').licOpen;
    if (lic.length) ok(g.command({ type: 'coopLicense', rivalId: 'toyoda', techId: lic[0].techId }));
    toMonthEnd(g);
    expect(s.ledger.at(-1)!.coop).toBeGreaterThanOrEqual(s.coop!.sum.joint);
    expect(s.coop!.sum.joint).toBeGreaterThan(0);
  });
  it('기획 임원 위임: 맺을 수 있는 협력을 계획대로 맺는다(봇 계획과 같은 함수)', () => {
    const g = rich(), s = g.state; s.research.done.push('ec_hybrid');
    expect(coopPlan(s).some((c) => c.type === 'coopEngine' && !c.buy)).toBe(true);
    for (const c of coopPlan(s)) ok(g.command(c));
    expect(s.coop!.eng.filter((d) => !d.buy).length).toBeGreaterThan(0);
  });
  it('저장 왕복: 협력 중인 판을 저장 → 불러오기 해도 이어서 같은 결과', () => {
    const g = rich(), s = g.state; s.research.done.push('ec_hybrid');
    ok(g.command({ type: 'coopEngine', rivalId: 'toyoda', pt: 'hybrid', buy: false }));
    const h = Game.fromJSON(g.toJSON());
    for (let i = 0; i < 3; i++) { toMonthEnd(g); toMonthEnd(h); }
    expect(hash(h)).toBe(hash(g));
  });
});

describe('7.12.0 저장 형식 30', () => {
  const raw = () => JSON.parse(readFileSync('car/tests/fixtures/save-v29.json', 'utf8'));
  it('형식 29(2005년 판) → 30: 협력 없음, 시상식의 옛 차 이름은 새 이름, 숙적·경쟁 기록 유지, 지난 새 회사는 다음 달부터 한 곳씩', () => {
    const old = raw(), g = Game.fromJSON(old), s = g.state;
    expect(SAVE_VERSION).toBe(30); expect(s.saveVersion).toBe(30);
    expect(s.coop).toBeUndefined();
    const cars = s.rivalry!.awards.filter((a) => a.who === 'rival').map((a) => a.car);
    expect(cars).not.toContain('시엔나'); expect(old.rivalry.awards.some((a: { car: string }) => a.car === '시엔나')).toBe(true);
    expect(cars).toContain('시엔노');
    expect(s.rivalry!.awards.length).toBe(old.rivalry.awards.length);
    expect(s.rivalry!.log.length).toBe(old.rivalry.log.length);
    expect(JSON.stringify(s.nemesis)).toBe(JSON.stringify(old.nemesis));
    expect(s.rivals.length).toBe(old.rivals.length);
    toMonthEnd(g); expect(s.rivals.length).toBe(old.rivals.length + 1);
    for (let i = 0; i < 6; i++) toMonthEnd(g);
    for (const id of ['mercena', 'suzuky', 'ferraro', 'isuzoo', 'landrobin']) expect(s.rivals.map((r) => r.id)).toContain(id);
    expect(s.rivals.map((r) => r.id)).not.toContain('byado');
  });
});
