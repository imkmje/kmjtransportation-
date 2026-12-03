// 5.9.0 특별한 차(설계서 9.12): 콘셉트카·한정판 초고급차·맞춤 제작 부서. 조건, 예산 단계별 효과(실패 없음), 양산 반영, 초고급차 판매·평판·격·유산, 전담팀 가산,
// 맞춤 비율·웃돈, 특별 주문 수락·거절, 위임(0·멈춤 없음), 현금 부족(파산 없음), 저장 형식 18과 구형 변환 뒤 수익 불변
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { bespokeRate, conceptCost, conceptCritic, conceptFx, haloPlan, specialBrandVol, specialDemandMult, specialInfo, specialState } from '../src/sim/special';
import { eliteCands } from '../src/sim/elite';
import { luxParts } from '../src/sim/lux';
import { monthlyFixed } from '../src/sim/execs';
import { todoItems } from '../src/sim/todo';
import { monthOf } from '../src/sim/time';
import type { CarState, SpecialCar } from '../src/sim/types';
import { devReady, ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 180_000 });
const SP = config.special;
const FIX = 'car/tests/fixtures/save-v17.json'; // 5.8.1 코드로 형식 16 픽스처를 6개월 이어 돌린 2006년 판: 본사 5등급, 평판 321, 현금 약 3.8조, 고급 브랜드(id 408, 고급) 하나
const raw = (f = FIX) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw());
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
const BRAND = 408;
const until = (g: Game, f: () => boolean, cap = 60) => { for (let i = 0; i < cap && !f(); i++) toMonthEnd(g); return f(); };

describe('5.9.0 저장 형식 18', () => {
  it('형식 17 픽스처: 18로 올라오고 특별한 차는 없음, 쓰던 판의 저장 왕복 뒤 같은 결과', () => {
    expect(raw().saveVersion).toBe(17); expect(SAVE_VERSION).toBe(22);
    const g = load(); expect(g.state.saveVersion).toBe(22); expect(g.state.special).toBeUndefined();
    ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 1 })); ok(g.command({ type: 'buildSpecialShop' }));
    const back = Game.fromJSON(g.toJSON()); months(g, 14); months(back, 14);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 8~16 픽스처도 모두 18로 열리고 이어서 돌아간다', () => {
    for (const v of [8, 9, 10, 11, 12, 13, 14, 15, 16]) {
      const g = Game.fromJSON(raw(`car/tests/fixtures/save-v${v}.json`)); expect(g.state.saveVersion).toBe(22);
      months(g, 2); expect(g.state.status).toBe('playing'); expect(g.state.special).toBeUndefined();
    }
  });
  it('변환 뒤 수익 불변: 아무것도 안 건드린 형식 17 판의 12개월은 특별한 차를 끈 것과 상태가 같다', () => {
    const a = load(); months(a, 12);
    SP.on = false; let b: Game;
    try { b = load(); months(b, 12); } finally { SP.on = true; }
    expect(a.state.special).toBeUndefined(); expect(a.state.ledger.every((e) => e.special === undefined && e.specialRev === undefined)).toBe(true);
    expect(JSON.stringify(a.toJSON())).toBe(JSON.stringify(b!.toJSON()));
  });
});

describe('5.9.0 조건과 현금', () => {
  it('새 게임(본사 1등급)은 콘셉트카·초고급차·부서 모두 이유와 함께 막힌다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), I = specialInfo(g.state);
    expect(I.concept.why).toContain(`본사 ${SP.concept.hq}등급`); expect(I.halo.why).toContain(`본사 ${SP.halo.hq}등급`); expect(I.shop.why).toContain(`본사 ${SP.shop.hq}등급`);
    expect(g.command({ type: 'startConcept', body: 'sedanS', theme: 'future', step: 0 }).ok).toBe(false); expect(g.state.special).toBeUndefined();
  });
  it('초고급차는 평판·차급 조건, 콘셉트카·초고급차는 한 번에 한 대, 잘못된 값은 거절', () => {
    const g = load(), s = g.state;
    s.reputation = SP.halo.minRep - 1; expect(g.command({ type: 'startHalo', body: 'sedanL', step: 0 }).ok).toBe(false); s.reputation = SP.halo.minRep + 10;
    expect(g.command({ type: 'startHalo', body: 'sedanS', step: 0 }).ok).toBe(false); // 소형 세단은 초고급차 차급이 아니다
    expect(g.command({ type: 'startConcept', body: 'sedanL', theme: 'zz' as never, step: 0 }).ok).toBe(false);
    expect(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 3 }).ok).toBe(false);
    expect(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 0, brand: 999 }).ok).toBe(false);
    ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 0 }));
    expect(g.command({ type: 'startConcept', body: 'suvL', theme: 'tech', step: 0 }).ok).toBe(false);
  });
  it('현금 부족: 착수비를 내고 운영비 6개월 치가 남지 않으면 시작할 수 없다. 착수한 판도 파산·마이너스 없음', () => {
    const g = load(), s = g.state, cost = conceptCost(s, 2);
    s.cash = monthlyFixed(s) * SP.reserveMonths + cost - 1;
    const r = g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 2 }); expect(r.ok).toBe(false); expect(!r.ok && r.reason).toContain('현금');
    expect(s.special?.cars.length ?? 0).toBe(0);
    s.cash = monthlyFixed(s) * SP.reserveMonths + cost + 1; ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 2 }));
    for (let i = 0; i < 24; i++) { toMonthEnd(g); expect(s.status).toBe('playing'); }
    expect(s.negMonths).toBe(0);
  });
});

describe('5.9.0 콘셉트카', () => {
  it('예산 단계가 클수록 효과가 크다(작게도 실패 없이 공개), 착수비는 그달 결산의 특별한 차 지출', () => {
    const reps: number[] = [];
    for (const step of [0, 1, 2]) {
      const g = load(), s = g.state, rep0 = s.reputation, d0 = s.staff.filter((x) => x.role === 'designer').map((x) => x.ability).reduce((a, b) => a + b, 0);
      ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step })); const c = s.special!.cars[0]; expect(c.cost).toBe(conceptCost(s, step)); toMonthEnd(g);
      expect(s.ledger.at(-1)!.special).toBeGreaterThanOrEqual(c.cost - 1);
      expect(until(g, () => c.status === 'shown')).toBe(true);
      expect(c.done - c.start).toBeLessThanOrEqual(SP.concept.months[step]);
      const fx = conceptFx(s, 'future', step);
      expect(c.rep).toBeCloseTo(fx.rep, 6); expect(c.critic).toBe(fx.critic); expect(c.demand).toBeCloseTo(fx.demand, 6);
      expect(s.reputation).toBeGreaterThan(rep0);
      expect(specialDemandMult(s, monthOf(s.week))).toBeCloseTo(1 + fx.demand, 6);
      const d1 = s.staff.filter((x) => x.role === 'designer').map((x) => x.ability).reduce((a, b) => a + b, 0);
      expect(d1).toBeGreaterThanOrEqual(d0); // 성장 한계에 닿은 디자이너는 오르지 않는다
      reps.push(c.rep!);
      expect(todoItems(s).some((t) => t.key === `special:${c.id}`)).toBe(true);
      ok(g.command({ type: 'ackSpecial', id: c.id })); expect(todoItems(s).some((t) => t.key === `special:${c.id}`)).toBe(false);
    }
    expect(reps[0]).toBeLessThan(reps[1]); expect(reps[1]).toBeLessThan(reps[2]);
  });
  it('주제: 미래 디자인은 양산 반영이 크고 길다, 기술 시연은 미래 기술 단계를 끝냈으면 +50%, 브랜드 이름이면 유산과 브랜드 수요', () => {
    const g = load(), s = g.state;
    const fu = conceptFx(s, 'future', 1), te = conceptFx(s, 'tech', 1), br = conceptFx(s, 'brand', 1);
    expect(fu.critic).toBeGreaterThan(te.critic); expect(fu.window).toBeGreaterThan(te.window); expect(te.rep).toBeGreaterThan(fu.rep); expect(br.demand).toBeGreaterThan(fu.demand);
    s.future = { p: { h2: { lv: null, stage: 1, prog: 0, spent: 0, doneAt: [0], first: [false] } }, lab: 0, labBuild: null, elite: null, spent: 0, labSpent: 0 };
    expect(conceptFx(s, 'tech', 1).rep).toBeCloseTo(te.rep * 1.5, 6);
    const sub = s.subs!.find((x) => x.id === BRAND)!, her0 = sub.lux!.her;
    ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'brand', step: 0, brand: BRAND }));
    expect(until(g, () => s.special!.cars[0].status === 'shown')).toBe(true);
    expect(sub.lux!.her).toBeGreaterThanOrEqual(her0 + SP.concept.her[0]); expect(sub.lux!.hist.find((h) => h.kind === 'concept')?.pts).toBe(SP.concept.her[0]);
    expect(specialBrandVol(s, BRAND, monthOf(s.week))).toBeGreaterThan(1); expect(specialDemandMult(s, monthOf(s.week))).toBe(1); // 브랜드 이름이면 본사 차가 아니라 브랜드 모델
  });
  it('양산 반영: 기간 안에 같은 차급으로 출시하는 본사 신차의 평론이 오르고, 기간이 지나거나 다른 차급이면 그대로', () => {
    const launch = (c?: Partial<SpecialCar>) => {
      const { g, pid } = devReady(3, 8);
      if (c) specialState(g.state).cars.push({ id: 9999, kind: 'concept', name: '비전 테스트', body: 'sedanS', step: 2, brand: null, brandName: '', start: 0, done: 0, cost: 0, status: 'shown', chassisSeed: 1, faceSeed: 1, color: '#fff', critic: 0.7, criticUntil: monthOf(g.state.week) + 6, ...c });
      ok(g.command({ type: 'launch', projectId: pid, price: 1200, marketing: 1, color: 'red', wheels: 0 }));
      return allGens(g.state)[0].reviews;
    };
    const base = launch(), on = launch({}), old = launch({ criticUntil: 0 }), other = launch({ body: 'suvL' });
    on.forEach((r, i) => expect(r).toBeCloseTo(Math.min(config.critics.max, base[i] + 0.7), 6));
    expect(old).toEqual(base); expect(other).toEqual(base);
    const s = load().state; expect(conceptCritic(s, 'sedanS', 0).add).toBe(0);
  });
});

describe('5.9.0 한정판 초고급차', () => {
  it('완성되면 평론·대수·대당 값으로 판다(대부분 팔림), 평판·본사 수요, 판매액이 특별한 차 수입', () => {
    const g = load(), s = g.state, rep0 = s.reputation;
    ok(g.command({ type: 'startHalo', body: 'sedanL', step: 1 }));
    const c = s.special!.cars[0];
    expect(until(g, () => c.status === 'onSale')).toBe(true);
    const P = haloPlan(s, 'sedanL', 1, false);
    expect(c.review).toBe(P.review); expect(c.units).toBe(SP.halo.units[1]); expect(c.left! / c.units!).toBeGreaterThanOrEqual(0.8);
    expect(s.reputation).toBeGreaterThan(rep0 + SP.halo.rep[1] * 0.9);
    expect(specialDemandMult(s, monthOf(s.week))).toBeCloseTo(1 + SP.halo.demand[1], 6);
    expect(until(g, () => c.status === 'sold', 20)).toBe(true);
    expect(c.sold).toBe(Math.round(c.units! * P.sell)); expect(c.rev).toBeCloseTo(c.sold! * c.price!, 0);
    expect(s.special!.earned.halo).toBeGreaterThan(0); expect(s.special!.earned.halo).toBeLessThan(c.cost); // 이익보다 평판이 주된 보상
    expect(s.ledger.some((e) => (e.specialRev ?? 0) > 0)).toBe(true);
  });
  it('고급 브랜드 이름: 유산·격 목표 점수(목표 줄)·브랜드 모델 수요, 본사 평판은 일부', () => {
    const g = load(), s = g.state, sub = s.subs!.find((x) => x.id === BRAND)!, her0 = sub.lux!.her, rep0 = s.reputation;
    ok(g.command({ type: 'startHalo', body: 'sedanL', step: 2, brand: BRAND }));
    const c = s.special!.cars[0];
    expect(until(g, () => c.status === 'onSale')).toBe(true);
    expect(sub.lux!.her).toBeGreaterThanOrEqual(her0 + SP.halo.brand.her[2]); expect(sub.lux!.hist.find((h) => h.kind === 'halo')?.pts).toBe(SP.halo.brand.her[2]);
    const m = monthOf(s.week), row = luxParts(s, sub, m).find((p) => p.key === 'halo');
    expect(row?.value).toBe(SP.halo.brand.pts[2]);
    expect(specialBrandVol(s, BRAND, m)).toBeCloseTo(1 + SP.halo.brand.vol[2], 6);
    expect(s.reputation - rep0).toBeLessThan(SP.halo.rep[2]);
    expect(luxParts(load().state, load().state.subs!.find((x) => x.id === BRAND)!, m).some((p) => p.key === 'halo')).toBe(false); // 쓰지 않은 판에는 줄이 없다
  });
  it('직속 전담팀: 평론·평판 가산, 개발 중에는 전담팀이 다른 차를 개발하지 못하고 완성되면 풀린다', () => {
    const g = load(), s = g.state; s.cash += 5e8;
    for (const c of eliteCands(s)) g.command({ type: 'hireElite', key: c.key });
    expect(s.staff.filter((x) => x.elite).length).toBeGreaterThan(0);
    expect(haloPlan(s, 'sedanL', 0, true).review).toBeGreaterThan(haloPlan(s, 'sedanL', 0, false).review);
    ok(g.command({ type: 'startHalo', body: 'sedanL', step: 0, elite: true }));
    const team = s.staff.filter((x) => x.elite).map((x) => x.id);
    const r = g.command({ type: 'startProject', name: '전담 차', body: 'sedanM', segment: 'family', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1], team });
    expect(r.ok).toBe(false); expect(!r.ok && r.reason).toContain('초고급차');
    expect(g.command({ type: 'setFutureElite', project: 'h2' }).ok).toBe(false);
    const c = s.special!.cars[0];
    expect(until(g, () => c.status === 'onSale')).toBe(true);
    expect(c.review).toBeGreaterThan(SP.halo.critic[0]);
    expect(specialInfo(s).eliteBusy).toBe(false);
  });
});

describe('5.9.0 맞춤 제작 부서와 특별 주문', () => {
  it('맞춤 비율·웃돈은 부서 등급·브랜드 격이 높을수록 크다', () => {
    expect(bespokeRate(2, 0).rate).toBeGreaterThan(bespokeRate(1, 0).rate); expect(bespokeRate(3, 0).prem).toBeGreaterThan(bespokeRate(2, 0).prem);
    expect(bespokeRate(1, 3).rate).toBeGreaterThan(bespokeRate(1, 0).rate); expect(bespokeRate(1, 3).prem).toBeGreaterThan(bespokeRate(1, 0).prem);
  });
  it('부서를 세우면 공사 뒤 고급 브랜드 매출에 웃돈이 붙어 본사 수입이 생기고 유지비가 나간다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'buildSpecialShop' })); expect(s.special!.shop.build).not.toBeNull();
    expect(until(g, () => s.special!.shop.lv === 1, 20)).toBe(true);
    months(g, 3);
    const sub = s.subs!.find((x) => x.id === BRAND)!, r = bespokeRate(1, sub.lux!.tier), mo = sub.months.at(-1)!;
    expect(s.special!.lastBespoke).toBeCloseTo(mo.revenue * r.rate * r.prem * SP.shop.margin, 0);
    expect(s.special!.earned.bespoke).toBeGreaterThan(0); expect(s.ledger.at(-1)!.special).toBeGreaterThanOrEqual(SP.shop.levels[0].upkeep);
  });
  it('특별 주문: 받으면 대금이 그달 결산에 들어오고 유산이 오른다, 거절하면 아무것도 바뀌지 않는다', () => {
    const run = (choice: number) => {
      const g = load(), s = g.state; specialState(s).shop.lv = 3;
      expect(until(g, () => s.events.pending.some((p) => p.so), 120)).toBe(true);
      const pc = s.events.pending.find((p) => p.so)!, sub = s.subs!.find((x) => x.id === pc.so!.brand)!, her0 = sub.lux!.her, cash0 = s.cash;
      ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice }));
      const o0 = s.special!.earned.order; toMonthEnd(g);
      return { gain: pc.so!.gain, her: sub.lux!.her - her0, order: s.special!.earned.order - o0, orders: s.special!.orders, cash0, s };
    };
    const yes = run(0), no = run(1);
    expect(yes.order).toBeCloseTo(yes.gain, 0); expect(yes.her).toBeGreaterThan(0); expect(yes.orders).toBe(1);
    expect(no.order).toBe(0); expect(no.her).toBe(0); expect(no.orders).toBe(0);
  });
});

describe('5.9.0 위임(기획 임원)', () => {
  const delegate = (g: Game) => {
    const s = g.state, d = s.staff.filter((x) => x.role === 'designer' && x.projectId === null).sort((a, b) => b.ability - a.ability)[0];
    ok(g.command({ type: 'appointExec', role: 'product', staffId: d.id })); ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoSpecial', on: true }));
  };
  it('60개월: 콘셉트카를 주기적으로 내고 특별 주문은 바로 받는다(0·멈춤 없음, 보고), 초고급차는 시작하지 않는다', () => {
    const g = load(), s = g.state; delegate(g); ok(g.command({ type: 'buildSpecialShop' }));
    months(g, 60);
    const cs = s.special!.cars.filter((c) => c.kind === 'concept');
    expect(cs.length).toBeGreaterThanOrEqual(2); expect(s.special!.cars.some((c) => c.kind === 'halo')).toBe(false);
    for (let i = 1; i < cs.length; i++) expect(cs[i].start - cs[i - 1].start).toBe(SP.concept.auto.gap);
    expect(s.execs!.reports.some((r) => r.kind === 'autoSpecial' && r.text.includes('콘셉트카'))).toBe(true);
    expect(s.events.pending.some((p) => p.so)).toBe(false); // 위임이면 결정 창 없이 받는다
    expect(s.status).toBe('playing'); expect(s.negMonths).toBe(0);
  });
  it('돈이 모자라 미루면 조용히 넘기지 않고 보고한다', () => {
    const g = load(), s = g.state; delegate(g);
    s.cash = monthlyFixed(s) * 7; toMonthEnd(g);
    expect(s.special?.cars.length ?? 0).toBe(0);
    expect(s.execs!.reports.some((r) => r.kind === 'autoSpecial' && r.text.includes('미뤘습니다'))).toBe(true);
  });
  it('위임만 켜고 아직 만들 수 없는 판(본사 2등급)은 상태를 만들지 않는다', () => {
    const g = load(), s = g.state; delegate(g); s.hqLevel = 2; toMonthEnd(g); expect(s.special).toBeUndefined();
  });
});
