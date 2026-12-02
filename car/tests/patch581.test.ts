// 5.8.1 버그 수정과 다듬기: 미래 기술 현금 보호 뒤 고른 단계로 돌아가기, 끝낸 단계의 생산 한도 가산
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game } from '../src/sim/game';
import { futureInfo, futureState } from '../src/sim/future';
import { capacityOf, futureCapAdd } from '../src/sim/company';
import { monthlyFixed } from '../src/sim/execs';
import type { CarState } from '../src/sim/types';
import { ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 180_000 });
const F = config.future;
const load = () => Game.fromJSON(JSON.parse(readFileSync('car/tests/fixtures/save-v16.json', 'utf8')) as CarState); // 2006년 판, 수소 연료 전지 열림
const H2 = F.projects.find((d) => d.id === 'h2')!;

describe('5.8.1 미래 기술: 현금 보호로 낮춘 단계가 돌아온다', () => {
  it('직접 고른 전력이 현금 보호로 낮아지면 화면에 고른 단계가 보이고, 현금이 회복되면 전력으로 돌아간다(뉴스)', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 3 }));
    s.cash = monthlyFixed(s) * F.reserveMonths - s.ledger.at(-1)!.profit + H2.full / 12 * 0.3; // 전력 한 달 치를 못 낸다
    toMonthEnd(g);
    const p = s.future!.p.h2;
    expect(p.lv).toBeLessThan(3); expect(p.want).toBe(3);
    const I = futureInfo(s).projects.find((x) => x.id === 'h2')!;
    expect(I.lowered).toBe(true); expect(I.want).toBe(3);
    const news0 = s.events.news.filter((n) => n.text.includes('현금을 지키려고')).length;
    toMonthEnd(g); // 현금이 그대로 모자라면 같은 낮춤을 다시 알리지 않는다
    expect(s.events.news.filter((n) => n.text.includes('현금을 지키려고')).length).toBeLessThanOrEqual(news0 + 1);
    s.cash = 5e9; toMonthEnd(g);
    expect(p.lv).toBe(3); expect(futureInfo(s).projects.find((x) => x.id === 'h2')!.lowered).toBe(false);
    expect(s.events.news.some((n) => n.text.includes('현금이 회복되어') && n.text.includes('전력'))).toBe(true);
  });
  it('직접 낮음을 고르면 현금이 넉넉해도 낮음 그대로, 멈춤은 고른 단계를 지운다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 0 })); s.cash = 5e9; toMonthEnd(g);
    expect(s.future!.p.h2.lv).toBe(0);
    ok(g.command({ type: 'setFuture', project: 'h2', level: null })); expect(s.future!.p.h2.want).toBeUndefined();
    toMonthEnd(g); expect(s.future!.p.h2.lv).toBeNull();
  });
  it('5.8.0 저장(고른 단계 기록 없음)은 지금 단계를 그대로 둔다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setFuture', project: 'h2', level: 1 })); delete s.future!.p.h2.want; s.cash = 5e9;
    toMonthEnd(g); expect(s.future!.p.h2.lv).toBe(1);
  });
});

describe('5.8.1 미래 기술: 끝낸 단계의 생산 한도 가산', () => {
  it('자율 주행 3·4단계와 전고체 3단계를 끝내면 본사 공장 생산 한도가 오른다. 과제를 안 쓴 판은 그대로', () => {
    const g = load(), s = g.state, c0 = capacityOf(s);
    expect(futureCapAdd(s)).toBe(0);
    futureState(s).p.auto = { lv: null, stage: 2, prog: 0, spent: 0, doneAt: [0, 0], first: [false, false] };
    expect(capacityOf(s)).toBe(c0);
    s.future!.p.auto.stage = 4; s.future!.p.solid = { lv: null, stage: 3, prog: 0, spent: 0, doneAt: [0, 0, 0], first: [false, false, false] };
    const add = [...F.projects[0].stages, ...F.projects[1].stages].reduce((a, x) => a + x.cap, 0);
    expect(add).toBeGreaterThan(0.2);
    expect(futureCapAdd(s)).toBeCloseTo(add, 9);
    expect(capacityOf(s)).toBeCloseTo(c0 * (1 + add), 6);
  });
});

describe('5.8.1 고급 브랜드: 많이 파는 길의 규모 원가', () => {
  it('공유 범위 넓게·격 고급 이하에서 차급 점유가 기준을 넘으면 대당 원가가 줄고(상한), 위임(공유 보통)·높은 격은 그대로', async () => {
    const { luxScaleCut, massShare } = await import('../src/sim/lux');
    const { subUnitCost } = await import('../src/sim/subs');
    const { monthOf } = await import('../src/sim/time');
    const g = load(), s = g.state, sub = s.subs!.find((x) => x.lux)!, m = monthOf(s.week), md = sub.models[0], C = config.lux.scale;
    sub.lux!.tier = 1;
    const sold0 = sub.models.map((x) => x.sold);
    for (const x of sub.models) x.sold = 1e7; // 점유가 기준을 크게 넘게
    expect(massShare(sub, m)).toBeGreaterThan(C.from + C.span);
    expect(sub.share).toBe(1); expect(luxScaleCut(sub, m)).toBe(0); // 위임 기본(공유 보통)은 받지 않는다
    const c1 = subUnitCost(s, sub, md);
    sub.share = 2; const c2 = subUnitCost(s, sub, md), cut = luxScaleCut(sub, m);
    expect(cut).toBeCloseTo(C.cut, 9);
    const { config: cfg } = await import('../src/config'); const fx = cfg.subs.shareFx;
    expect(c2).toBeCloseTo(c1 * fx[2].cost / fx[1].cost * (1 - C.cut), 3);
    sub.lux!.tier = 2; expect(luxScaleCut(sub, m)).toBe(0);
    sub.lux!.tier = 1; sub.models.forEach((x, i) => { x.sold = sold0[i]; }); for (const x of sub.models) x.sold = 0;
    expect(luxScaleCut(sub, m)).toBe(0);
  });
});

describe('5.8.1 미래 기술 위임 중 멈춤', () => {
  it('위임 중에 직접 멈춘 과제는 화면 안내대로 다음 1월까지 멈춰 있다(그전에는 다음 달에 바로 다시 시작됐다)', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'setDelegation', role: 'research', key: 'autoFuture', on: true }));
    toMonthEnd(g); expect(s.future!.p.h2.lv).not.toBeNull();
    while (s.week / 4 % 12 === 11 || s.week / 4 % 12 === 0) toMonthEnd(g); // 1월 결산 직전이 아니게
    ok(g.command({ type: 'setFuture', project: 'h2', level: null }));
    const prog = s.future!.p.h2.prog; toMonthEnd(g);
    expect(s.future!.p.h2.lv).toBeNull(); expect(s.future!.p.h2.prog).toBe(prog);
    for (let i = 0; i < 13; i++) toMonthEnd(g); // 1월에 다시 정한다
    expect(s.future!.p.h2.lv).not.toBeNull();
  });
});
