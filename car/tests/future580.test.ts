// 5.8.0 미래 기술 대형 과제(설계서 10.5): 열림 조건, 투자 단계별 기간(적게 넣으면 길어질 뿐 반드시 끝남), 멈춤·재개, 현금 보호(파산 없음), 단계 이득,
// 먼저 끝낸 가산과 경쟁사 따라옴, 가속 요소, 위임(0·멈춤 없음), 저장 형식 17과 구형 변환 뒤 수익 불변
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { annualOf, eta, futureById, futureCritic, futureDemandMult, futureEliteBusy, futureInfo, futureOpenError, futurePtCut, futureState, rivalYear, speedOf } from '../src/sim/future';
import { ptCostAdd } from '../src/sim/research';
import { monthlyFixed } from '../src/sim/execs';
import { todoItems } from '../src/sim/todo';
import { monthOf, yearOf } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { grant, ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 180_000 });
const F = config.future;
const FIX = 'car/tests/fixtures/save-v16.json'; // 5.7.5 코드로 형식 15 픽스처를 6개월 이어 돌린 2006년 판: 본사 5등급, 2세대 하이브리드 연구 완료(수소 연료 전지 열림), 현금 약 3.3조
const raw = (f = FIX) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw());
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
const H2 = futureById('h2')!, AUTO = futureById('auto')!, SOLID = futureById('solid')!;
const total = (d: typeof H2) => d.stages.reduce((a, x) => a + x.cost, 0);
/** 그 과제를 끝낼 때까지 달 수(현금은 넉넉히 채운다) */
function monthsToFinish(g: Game, id: string, cap = 400): number {
  for (let n = 1; n <= cap; n++) { g.state.cash = Math.max(g.state.cash, 5e9); toMonthEnd(g); if ((g.state.future?.p[id]?.stage ?? 0) >= futureById(id)!.stages.length) return n; }
  return Infinity;
}

describe('5.8.0 저장 형식 17', () => {
  it('형식 16 픽스처: 17(5.9.0부터 18)로 올라오고 미래 기술은 없음(future 없음), 저장 왕복 뒤 같은 결과', () => {
    expect(raw().saveVersion).toBe(16); expect(SAVE_VERSION).toBe(29);
    const g = load(); expect(g.state.saveVersion).toBe(29); expect(g.state.future).toBeUndefined();
    ok(g.command({ type: 'setFuture', project: 'h2', level: 2 }));
    const back = Game.fromJSON(g.toJSON()); months(g, 3); months(back, 3);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 8~15 픽스처도 모두 17(5.9.0부터 18)로 열리고 이어서 돌아간다', () => {
    for (const v of [8, 9, 10, 11, 12, 13, 14, 15]) {
      const g = Game.fromJSON(raw(`car/tests/fixtures/save-v${v}.json`)); expect(g.state.saveVersion).toBe(29);
      months(g, 2); expect(g.state.status).toBe('playing'); expect(g.state.future).toBeUndefined();
    }
  });
  it('변환 뒤 수익 불변: 아무것도 안 건드린 형식 16 판의 12개월은 미래 기술을 끈 것과 상태가 같다(열린 과제가 있어도 돈이 나가지 않는다)', () => {
    const a = load(); months(a, 12);
    F.on = false; let b: Game;
    try { b = load(); months(b, 12); } finally { F.on = true; }
    expect(a.state.future).toBeUndefined(); expect(a.state.ledger.every((e) => e.future === undefined)).toBe(true);
    expect(JSON.stringify(a.toJSON())).toBe(JSON.stringify(b!.toJSON()));
  });
});

describe('5.8.0 열림 조건', () => {
  it('1970년 새 게임은 세 과제 모두 닫혀 있고 이유(연도)가 보인다. 닫힌 과제는 시작할 수 없다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' });
    for (const d of F.projects) expect(futureOpenError(g.state, d.id)).toContain(`${d.open.year}년부터`);
    const r = g.command({ type: 'setFuture', project: 'auto', level: 0 }); expect(r.ok).toBe(false);
    expect(g.state.future).toBeUndefined();
  });
  it('2006년 픽스처: 수소 연료 전지만 열리고, 본사 등급·선행 기술이 모자라면 그 이유', () => {
    const g = load(), s = g.state;
    expect(futureOpenError(s, 'h2')).toBeNull();
    expect(futureOpenError(s, 'auto')).toContain('2015년'); expect(futureOpenError(s, 'solid')).toContain('2020년');
    s.hqLevel = 4; expect(futureOpenError(s, 'h2')).toContain('본사 5등급'); s.hqLevel = 5;
    s.research.done = s.research.done.filter((id) => id !== 'ec_hybrid2'); expect(futureOpenError(s, 'h2')).toContain('2세대 하이브리드');
  });
  it('열리면 오늘 탭에 정할 일, 시작하면 사라진다(위임이면 뜨지 않는다)', () => {
    const g = load();
    expect(todoItems(g.state).some((t) => t.key === 'future:h2')).toBe(true);
    ok(g.command({ type: 'setFuture', project: 'h2', level: 1 }));
    expect(todoItems(g.state).some((t) => t.key === 'future:h2')).toBe(false);
  });
});

describe('5.8.0 투자 단계와 기간', () => {
  it('낮음도 반드시 끝난다. 기간은 투자 몫에 반비례(전력 약 5~6년, 낮음 약 14년), 진척 금액만큼 낸다', () => {
    const lo = load(), hi = load();
    ok(lo.command({ type: 'setFuture', project: 'h2', level: 0 })); ok(hi.command({ type: 'setFuture', project: 'h2', level: 3 }));
    const nLo = monthsToFinish(lo, 'h2'), nHi = monthsToFinish(hi, 'h2');
    expect(Number.isFinite(nLo)).toBe(true);
    expect(nHi).toBeGreaterThanOrEqual(5 * 12); expect(nHi).toBeLessThanOrEqual(7 * 12);
    expect(nLo).toBeGreaterThan(nHi * 2); expect(nLo).toBeLessThanOrEqual(15 * 12);
    for (const g of [lo, hi]) { const p = g.state.future!.p.h2; expect(p.stage).toBe(3); expect(p.lv).toBeNull(); expect(p.spent).toBeGreaterThanOrEqual(total(H2) - 1); expect(p.spent).toBeLessThan(total(H2) + H2.full / 12 + 1); }
  });
  it('멈추면 돈도 진척도 그대로, 다시 올리면 이어서 쌓인다', () => {
    const g = load(); ok(g.command({ type: 'setFuture', project: 'h2', level: 3 })); months(g, 6);
    const p = g.state.future!.p.h2, a = { prog: p.prog, stage: p.stage, spent: p.spent };
    expect(a.prog + a.stage).toBeGreaterThan(0);
    ok(g.command({ type: 'setFuture', project: 'h2', level: null })); months(g, 6);
    expect({ prog: p.prog, stage: p.stage, spent: p.spent }).toEqual(a);
    expect(g.state.ledger.slice(-6).every((e) => !e.future)).toBe(true);
    ok(g.command({ type: 'setFuture', project: 'h2', level: 1 })); months(g, 1);
    expect(p.spent).toBeCloseTo(a.spent + annualOf(H2, 1) / 12, 0);
  });
  it('투자 단계 명령 검증: 범위 밖 단계, 끝낸 과제', () => {
    const g = load();
    expect(g.command({ type: 'setFuture', project: 'h2', level: 4 }).ok).toBe(false);
    expect(g.command({ type: 'setFuture', project: 'h2', level: null }).ok).toBe(false); // 시작 전 멈춤
    expect(g.command({ type: 'setFuture', project: 'zz', level: 1 }).ok).toBe(false);
    futureState(g.state).p.h2 = { lv: null, stage: 3, prog: 0, spent: 0, doneAt: [], first: [] };
    expect(g.command({ type: 'setFuture', project: 'h2', level: 1 }).ok).toBe(false);
  });
});

describe('5.8.0 현금 보호', () => {
  it('현금이 모자라면 가장 비싼 과제부터 단계를 낮추고, 낸 뒤에도 운영비 6개월 치가 남는다. 파산·마이너스 없음', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 3 }));
    s.cash = monthlyFixed(s) * F.reserveMonths - s.ledger.at(-1)!.profit + H2.full / 12 * 0.3; // 이번 달 이익을 더해도 전력 한 달 치(약 30%만)를 낼 수 없는 현금
    toMonthEnd(g);
    const p = s.future!.p.h2;
    expect(p.lv).toBeLessThan(3); expect(p.cut).toBe(monthOf(s.week) - 1);
    expect(s.events.news.some((n) => n.text.includes('현금을 지키려고'))).toBe(true);
    const L = s.ledger.at(-1)!;
    if (L.future) expect(s.cash).toBeGreaterThanOrEqual(monthlyFixed(s) * F.reserveMonths * 0.9);
    for (let i = 0; i < 24; i++) { toMonthEnd(g); expect(s.status).toBe('playing'); }
    expect(s.negMonths).toBe(0);
  });
  it('현금이 운영비 6개월 치도 안 되면 그달은 내지 않고 진척도 사라지지 않는다', () => {
    const g = load(), s = g.state; ok(g.command({ type: 'setFuture', project: 'h2', level: 0 })); months(g, 2);
    const p = s.future!.p.h2, before = p.prog;
    s.cash = -s.ledger.at(-1)!.profit; toMonthEnd(g);
    expect(p.prog).toBeGreaterThanOrEqual(before); expect(p.lv).toBe(0);
  });
});

describe('5.8.0 단계 이득', () => {
  it('끝낸 단계: 대상 차 수요·출시 평론 가산, 대상 아닌 차는 그대로, 상한', () => {
    const g = load(), s = g.state, big = { body: 'suvL', powertrain: 'hybrid', options: [] }, small = { body: 'sedanS', powertrain: 'hybrid', options: [] };
    expect(futureDemandMult(s, big, 0)).toBe(1);
    futureState(s).p.h2 = { lv: null, stage: 2, prog: 0, spent: 0, doneAt: [0, 0], first: [false, false] };
    expect(futureDemandMult(s, big, monthOf(s.week))).toBeCloseTo(1 + H2.stages[0].demand + H2.stages[1].demand, 6);
    expect(futureDemandMult(s, small, monthOf(s.week))).toBe(1);
    expect(futureCritic(s, big)).toBeCloseTo(H2.stages[0].critic + H2.stages[1].critic, 6);
    futureState(s).p.auto = { lv: null, stage: 4, prog: 0, spent: 0, doneAt: [0, 0, 0, 0], first: [true, true, true, true] };
    const adas = { body: 'suvL', powertrain: 'ev', options: ['adas'] };
    expect(futureDemandMult(s, adas, 0)).toBeLessThanOrEqual(1 + F.demandCap + 1e-9);
    expect(futureDemandMult(s, { ...adas, options: [] }, 0)).toBeCloseTo(1 + H2.stages[0].demand + H2.stages[1].demand, 6); // 주행 보조가 없으면 자율 주행 이득은 없다
  });
  it('전고체 배터리: 전기 동력 원가 가산이 끝낸 단계만큼 준다(상한 안)', () => {
    const g = load(), s = g.state; grant(g, 'ec_ev');
    const before = ptCostAdd(s, 'ev');
    futureState(s).p.solid = { lv: null, stage: 3, prog: 0, spent: 0, doneAt: [0, 0, 0], first: [false, false, false] };
    const cut = SOLID.stages.reduce((a, x) => a + x.ptCut, 0);
    expect(futurePtCut(s, 'ev')).toBeCloseTo(cut, 6);
    expect(ptCostAdd(s, 'ev')).toBeCloseTo(before * (1 - cut), 9);
    expect(ptCostAdd(s, 'gasoline')).toBe(0);
  });
  it('단계를 끝내면 평판·뉴스·정할 일, [확인] 뒤 정할 일이 사라진다', () => {
    const g = load(), s = g.state, rep0 = s.reputation;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 3 }));
    let n = 0; while (!s.future!.p.h2.stage && n++ < 60) { s.cash = Math.max(s.cash, 5e9); toMonthEnd(g); }
    expect(s.future!.p.h2.stage).toBe(1);
    expect(s.reputation).toBeGreaterThan(rep0);
    expect(Object.keys(s.years![yearOf(s.week)]?.rep ?? s.years![yearOf(s.week) - 1].rep).some((k) => k.startsWith('미래 기술')) || Object.values(s.years ?? {}).some((y) => Object.keys(y.rep).some((k) => k.startsWith('미래 기술')))).toBe(true);
    expect(todoItems(s).some((t) => t.key === 'futureDone:h2:1')).toBe(true);
    ok(g.command({ type: 'ackFuture', project: 'h2' }));
    expect(todoItems(s).some((t) => t.kind === 'futureDone')).toBe(false);
  });
});

describe('5.8.0 먼저 끝낸 가산과 경쟁사', () => {
  it('경쟁사보다 먼저 끝내면 독점(수요 + first)과 평판 가산, 경쟁사가 따라온 해부터 독점 가산이 사라진다', () => {
    const g = load(), s = g.state, big = { body: 'suvL', powertrain: 'ev', options: [] };
    const ry = rivalYear(s, H2, 0); expect(Math.abs(ry - H2.stages[0].rival)).toBeLessThanOrEqual(F.first.jitter);
    ok(g.command({ type: 'setFuture', project: 'h2', level: 3 }));
    while (!s.future!.p.h2.stage) { s.cash = Math.max(s.cash, 5e9); toMonthEnd(g); }
    const p = s.future!.p.h2; expect(yearOf(s.week)).toBeLessThan(ry); expect(p.first[0]).toBe(true);
    expect(s.events.news.some((n) => n.text.includes(`${ry}년까지`))).toBe(true);
    const mNow = monthOf(s.week), mAfter = (ry - config.time.startYear) * 12;
    expect(futureDemandMult(s, big, mNow)).toBeCloseTo(1 + H2.stages[0].demand + F.first.demand, 6);
    expect(futureDemandMult(s, big, mAfter)).toBeCloseTo(1 + H2.stages[0].demand, 6); // 따라온 뒤에도 단계 이득은 그대로(벌칙 없음)
    const I = futureInfo(s).projects.find((x) => x.id === 'h2')!; expect(I.stages[0].monopoly).toBe(true); expect(I.rivalStage).toBe(0);
  });
  it('경쟁사가 먼저 끝낸 단계·공동 개발로 끝낸 단계는 독점 없음(벌칙도 없음)', () => {
    const g = load(), s = g.state;
    futureState(s).p.h2 = { lv: 3, stage: 0, prog: total(H2) * 0, spent: 0, doneAt: [], first: [], joint: true };
    s.rivalry!.alliances.push({ rivalId: s.rivals[0].id, from: monthOf(s.week), until: monthOf(s.week) + 120, fee: 0 });
    while (!s.future!.p.h2.stage) { s.cash = Math.max(s.cash, 5e9); toMonthEnd(g); }
    expect(s.future!.p.h2.first[0]).toBe(false);
    expect(futureDemandMult(s, { body: 'suvL', powertrain: 'ev', options: [] }, monthOf(s.week))).toBeCloseTo(1 + H2.stages[0].demand, 6);
  });
});

describe('5.8.0 가속 요소', () => {
  it('공동 개발: 같은 진척에 돈은 절반(제휴가 있어야 켤 수 있다)', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 3 }));
    expect(g.command({ type: 'setFutureJoint', project: 'h2', on: true }).ok).toBe(false);
    s.rivalry!.alliances.push({ rivalId: s.rivals[0].id, from: monthOf(s.week), until: monthOf(s.week) + 120, fee: 0 });
    ok(g.command({ type: 'setFutureJoint', project: 'h2', on: true }));
    toMonthEnd(g);
    const p = s.future!.p.h2; expect(p.spent).toBeCloseTo(H2.full / 12 * F.joint.costShare, 0); expect(p.prog).toBeCloseTo(H2.full / 12, 0);
  });
  it('전용 연구소: 본사 현금으로 짓고 공사가 끝나면 진척 속도 가산, 투자하는 달만 유지비', () => {
    const g = load(), s = g.state, c0 = s.cash;
    ok(g.command({ type: 'buildFutureLab' })); expect(s.cash).toBe(c0 - F.lab.levels[0].cost);
    expect(g.command({ type: 'buildFutureLab' }).ok).toBe(false); // 공사 중
    months(g, F.lab.levels[0].months);
    expect(s.future!.lab).toBe(1); expect(speedOf(s, 'h2')).toBeCloseTo(1 + F.lab.levels[0].speed, 6);
    expect(s.ledger.at(-1)!.future).toBeUndefined(); // 과제에 투자하지 않으면 유지비도 없다
    ok(g.command({ type: 'setFuture', project: 'h2', level: 0 })); s.cash = 5e9; toMonthEnd(g);
    expect(s.ledger.at(-1)!.future).toBeCloseTo(annualOf(H2, 0) / 12 + F.lab.levels[0].upkeep, 0);
    expect(s.future!.p.h2.prog).toBeCloseTo(annualOf(H2, 0) / 12 * (1 + F.lab.levels[0].speed), 0);
  });
  it('직속 전담팀 배치: 속도 가산, 배치한 동안 차 개발 불가, 과제를 끝내면 저절로 빠진다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 3 }));
    expect(g.command({ type: 'setFutureElite', project: 'h2' }).ok).toBe(false); // 전담팀원 없음
    s.staff.filter((x) => x.projectId === null && x.role === 'engineer').slice(0, 4).forEach((x) => { x.elite = true; });
    ok(g.command({ type: 'setFutureElite', project: 'h2' }));
    expect(futureEliteBusy(s)).toBe(true); expect(speedOf(s, 'h2')).toBeCloseTo(1 + F.elite.speed * Math.min(1, s.staff.filter((x) => x.elite).length / F.elite.full), 6);
    const team = s.staff.filter((x) => x.elite).map((x) => x.id);
    const r = g.command({ type: 'startProject', name: '전담 시험', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1], team });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.reason).toContain('미래 기술');
    s.future!.p.h2.stage = 2; s.future!.p.h2.prog = H2.stages[2].cost; s.cash = 5e9; toMonthEnd(g);
    expect(s.future!.p.h2.stage).toBe(3); expect(s.future!.elite).toBeNull(); expect(futureEliteBusy(s)).toBe(false);
  });
  it('모터스포츠 우승의 연구 가산과 배터리 공장(전고체)', () => {
    const g = load(), s = g.state, m = monthOf(s.week);
    s.motor = { plan: {}, season: null, exp: {}, history: [], boosts: [{ kind: 'research', series: 'touring', value: 0.25, until: m + 12, fields: ['powertrain'] }], limited: [], spent: 0, earned: 0 };
    expect(speedOf(s, 'h2')).toBeCloseTo(1 + 0.25 * F.motor, 6);
    s.batteryPlant.level = 2; expect(speedOf(s, 'solid')).toBeCloseTo(1 + 0.25 * F.motor + 2 * F.battery, 6); expect(speedOf(s, 'h2')).toBeCloseTo(1 + 0.25 * F.motor, 6);
  });
});

describe('5.8.0 위임', () => {
  it('연구소장 위임: 열린 과제를 낮음 이상으로 정하고 달마다 진척이 쌓인다(0·멈춤 없음), 보고함에 남긴다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setDelegation', role: 'research', key: 'autoFuture', on: true }));
    expect(todoItems(s).some((t) => t.kind === 'future')).toBe(false);
    let last = -1;
    for (let i = 0; i < 36; i++) {
      toMonthEnd(g);
      const p = s.future!.p.h2; expect(p.lv).not.toBeNull(); expect(p.lv!).toBeGreaterThanOrEqual(0);
      const v = p.stage * 1e12 + p.prog; expect(v).toBeGreaterThan(last); last = v;
      expect(annualOf(H2, p.lv!)).toBeLessThanOrEqual(Math.max(annualOf(H2, 0), s.cash * F.autoShare * 1.5));
    }
    expect(s.execs!.reports.some((r) => r.kind === 'autoFuture')).toBe(true);
  });
  it('위임 중 현금이 모자란 달은 조용히 넘기지 않고 보고한다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setDelegation', role: 'research', key: 'autoFuture', on: true })); toMonthEnd(g);
    s.cash = monthlyFixed(s) * F.reserveMonths - s.ledger.at(-1)!.profit; toMonthEnd(g);
    expect(s.execs!.reports.some((r) => r.kind === 'autoFuture' && r.text.includes('현금'))).toBe(true);
  });
});

describe('5.8.0 화면 조회', () => {
  it('futureInfo: 단계별 연 금액·완료 예상, 단계 표, 경쟁사 진척, 예상 완료는 단계가 높을수록 빠르다', () => {
    const g = load(), I = futureInfo(g.state), h = I.projects.find((x) => x.id === 'h2')!;
    expect(h.open).toBe(true); expect(h.steps.map((x) => x.annual)).toEqual(F.share.map((k) => H2.full * k));
    expect(h.steps[3].etaYear!).toBeLessThan(h.steps[0].etaYear!);
    expect(I.projects.find((x) => x.id === 'auto')!.why).toContain('2015');
    expect(eta(g.state, 'h2', 3).left).toBe(total(H2));
    expect(AUTO.stages).toHaveLength(4); expect(SOLID.stages).toHaveLength(3);
  });
});
