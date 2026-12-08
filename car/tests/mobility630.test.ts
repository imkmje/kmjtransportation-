// 6.3.0 모빌리티 신사업: 사업별 열림 조건, 진출·규모·투입 차 효과, 사업부 차는 생산 한도(+특근) 안, 연구 가산, 현금 보호와 회복, 위임(직접 정한 사업은 그대로),
// 판 조건, 쓰지 않으면 변화 0, 저장 형식 22(옛 판 변환), 결정론, 파산 0
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { capacityOf } from '../src/sim/company';
import { monthlyFixed } from '../src/sim/execs';
import { futureById, futureState, speedOf } from '../src/sim/future';
import { openRegions } from '../src/sim/world';
import { todoItems } from '../src/sim/todo';
import { carsFor, mobById, mobDemandMult, mobFutureAdd, mobInfo, mobOpenError, mobResearchMult, regionError, targetOf } from '../src/sim/mobility';
import type { CarState } from '../src/sim/types';
import { ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 600_000 });
const M = config.mobility;
const FIX = 'car/tests/fixtures/save-v21.json'; // 6.2.0 코드로 형식 20 픽스처를 24개월 이어 돌린 2014년 판: 본사 6등급, 해외 3권역 판매 법인, 리스에 맞는 차 여럿, 차량 공유에 맞는 차 없음
const raw = (f = FIX) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw());
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
const unit = (g: Game, biz: string, r = 'domestic') => g.state.mob!.u[biz][r];
const delegate = (g: Game) => {
  const s = g.state;
  if (!s.execs?.seats.product) { const d = s.staff.filter((x) => x.role === 'designer' && x.projectId === null).sort((a, b) => b.ability - a.ability)[0]; ok(g.command({ type: 'appointExec', role: 'product', staffId: d.id })); }
  ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoMobility', on: true }));
};

describe('6.3.0 열림 조건', () => {
  it('새 판(1970)은 모두 잠김, 연도·본사·연구·자율 주행 조건이 이유로 나온다', () => {
    const s = Game.create({ seed: 1 }).state;
    expect(mobOpenError(s, 'lease')).toContain('1992년');
    expect(mobOpenError(s, 'share')).toContain('2010년');
    expect(mobOpenError(s, 'robo')).toContain('자율 주행');
    const f = load().state; // 2014년
    expect(mobOpenError(f, 'lease')).toBeNull(); expect(mobOpenError(f, 'share')).toBeNull();
    expect(mobOpenError(f, 'hail')).toContain('2015년');
    f.hqLevel = 2; expect(mobOpenError(f, 'lease')).toContain('본사 3등급');
    f.hqLevel = 6; f.week += 48; f.research.done = f.research.done.filter((t) => t !== 'el_nav');
    expect(mobOpenError(f, 'hail')).toContain('연구');
    f.research.done.push('el_nav'); expect(mobOpenError(f, 'hail')).toBeNull();
    expect(mobOpenError(f, 'robo')).toContain('완전 자율 주행');
    futureState(f).p.auto = { lv: null, stage: futureById('auto')!.stages.length, prog: 0, spent: 0, doneAt: [], first: [] };
    expect(mobOpenError(f, 'robo')).toBeNull();
  });
  it('해외는 판매 법인이 있는 권역만', () => {
    const s = load().state;
    expect(regionError(s, 'lease', 'na')).toBeNull();
    openRegions(s).find((r) => r.id === 'ea')!.office = 0;
    expect(regionError(s, 'lease', 'ea')).toContain('판매 법인');
    expect(mobInfo(s).regions).not.toContain('ea');
  });
});

describe('6.3.0 진출·규모·투입 차', () => {
  it('진출비를 내고 장부·연대기에 남는다, 규모만큼 차를 사서 본업 판매에 더한다', () => {
    const g = load(), s = g.state, c0 = s.cash, d = mobById('lease')!;
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 }));
    expect(c0 - s.cash).toBe(d.entry);
    expect(s.archive!.log.some((l) => l.k === 'mob' && l.nm.includes('진출'))).toBe(true);
    expect(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 0 }).ok).toBe(true); // 진출한 뒤 규모 바꾸기(진출비 없음)
    expect(s.cash).toBe(c0 - d.entry);
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 }));
    months(g, 1);
    const L = s.ledger.at(-1)!;
    expect(L.mobInv).toBe(d.entry); expect(L.mobUnits).toBeGreaterThan(0); expect(L.mob).toBeGreaterThan(0); expect(L.mobRev).toBeGreaterThan(0);
    expect(L.mobUnits).toBeCloseTo(unit(g, 'lease').n, 0);
    expect(L.mobUnits!).toBeLessThanOrEqual(targetOf(d, 'domestic', 2) / M.rampMonths + 1);
    months(g, 30);
    expect(unit(g, 'lease').n).toBeGreaterThan(targetOf(d, 'domestic', 2) * 0.8); // 목표 가까이
  });
  it('규모가 크면 차대수 목표·유지비가 크다, 해외 권역은 배수만큼 작다', () => {
    const d = mobById('lease')!;
    expect(targetOf(d, 'domestic', 2)).toBeGreaterThan(targetOf(d, 'domestic', 0));
    expect(targetOf(d, 'ea', 2)).toBe(Math.round(d.fleet[2] * M.regionMult.ea));
  });
  it('맞는 차를 넣으면 이용률이 높고 운영비가 낮다', () => {
    const run = (pick: 'best' | 'worst') => {
      const g = load(), list = carsFor(g.state, mobById('lease')!), npIds = [...new Set(list.map((c) => c.np))];
      const np = pick === 'best' ? list[0].np : npIds.at(-1)!;
      ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 1, car: np })); months(g, 6);
      const x = unit(g, 'lease'); return { util: x.last!.util, fit: mobInfo(g.state).biz[0].rows[0].car!.fit };
    };
    const b = run('best'), w = run('worst');
    expect(b.fit).toBeGreaterThan(w.fit); expect(b.util).toBeGreaterThan(w.util);
  });
  it('맞는 차가 없으면 차를 사지 않고 할 일로 알린다, 맞지 않는 차는 고를 수 없다', () => {
    const g = load(), s = g.state, info = mobInfo(s).biz.find((b) => b.id === 'share')!;
    expect(info.cars).toEqual([]); expect(info.fitText.length).toBeGreaterThan(0);
    const wrong = carsFor(s, mobById('lease')!)[0].np;
    expect(g.command({ type: 'mobSet', biz: 'share', region: 'domestic', size: 0, car: wrong }).ok).toBe(false);
    ok(g.command({ type: 'mobSet', biz: 'share', region: 'domestic', size: 0 })); months(g, 1);
    expect(unit(g, 'share').n).toBe(0); expect(unit(g, 'share').last!.buy).toBe(0);
    expect(todoItems(s).some((t) => t.kind === 'mobCar')).toBe(true);
  });
  it('철수하면 남은 차를 중고로 팔고 사업이 없어진다', () => {
    const g = load(); ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 1 })); months(g, 6);
    const n = unit(g, 'lease').n; expect(n).toBeGreaterThan(0);
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: null })); months(g, 1);
    expect(g.state.mob!.u.lease).toBeUndefined();
    expect(g.state.archive!.log.some((l) => l.k === 'mob' && l.nm.includes('철수'))).toBe(true);
  });
});

describe('6.3.0 본업 이득', () => {
  it('사업부 차는 일반 주문을 밀어내지 않고, 생산 한도 + 특근 몫을 넘지 않는다', () => {
    const a = load(), b = load();
    ok(b.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 }));
    ok(b.command({ type: 'mobSet', biz: 'lease', region: 'na', size: 2 }));
    months(a, 1); months(b, 1);
    const La = a.state.ledger.at(-1)!, Lb = b.state.ledger.at(-1)!;
    expect(Lb.mobUnits).toBeGreaterThan(0);
    expect(Lb.sold - Lb.mobUnits!).toBe(La.sold); // 첫 달: 일반 국내 판매는 그대로
    for (let i = 0; i < 24; i++) {
      months(b, 1); const L = b.state.ledger.at(-1)!, cap = capacityOf(b.state);
      const full = b.state.nameplates.some((n) => n.generations.some((g) => g.status === 'onSale' && (g.lostSales ?? 0) > 0));
      expect(L.mobUnits ?? 0).toBeLessThanOrEqual(cap * (1 + M.overtime.share));
      if (full) expect(L.mobUnits ?? 0).toBeLessThanOrEqual(cap * M.overtime.share + 1); // 한도가 찬 달은 특근 몫까지만
    }
  });
  it('호출 서비스: 전자·친환경 연구와 자율 주행 과제 속도, 차량 공유: 소형 수요, 숫자로 보인다', () => {
    const s = load().state, h = mobById('hail')!, sh = mobById('share')!;
    expect(mobResearchMult(s, 'electronics')).toBe(1);
    const base = speedOf(s, 'auto');
    s.mob = { u: { hail: { domestic: { lv: 2, want: 2, np: null, n: h.fleet[2], val: 1, since: 0, by: 'user', rev: 0, cost: 0, units: 0 } }, share: { domestic: { lv: 2, want: 2, np: null, n: sh.fleet[2], val: 1, since: 0, by: 'user', rev: 0, cost: 0, units: 0 } } }, seen: [], spent: 0, earned: 0, units: 0 };
    expect(mobResearchMult(s, 'electronics')).toBeCloseTo(1 + h.gain.research!);
    expect(mobResearchMult(s, 'body')).toBe(1);
    expect(mobFutureAdd(s, 'auto')).toBeCloseTo(h.gain.future!); expect(speedOf(s, 'auto')).toBeGreaterThan(base);
    expect(mobDemandMult(s, { body: 'kei', powertrain: 'gasoline', segment: 'worker' })).toBeCloseTo(1 + sh.gain.demand!);
    expect(mobDemandMult(s, { body: 'sedanL', powertrain: 'gasoline', segment: 'rich' })).toBe(1);
    const gains = mobInfo(s).biz.find((b) => b.id === 'hail')!.gains;
    expect(gains[0]).toEqual({ label: '전자·친환경 연구 속도', now: '+15%', max: '+15%' });
  });
});

describe('6.3.0 현금 보호', () => {
  it('현금이 모자라면 규모를 낮추고(운영비 몇 달 치는 남김), 회복되면 고른 규모로 돌아간다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 })); months(g, 3);
    s.cash = monthlyFixed(s) * M.reserveMonths + 1000; months(g, 1);
    const x = unit(g, 'lease'); expect(x.lv).toBeLessThan(2); expect(x.want).toBe(2); expect(x.cut).toBeDefined();
    expect(s.events.news.some((n) => n.text.includes('현금을 지키려고'))).toBe(true);
    expect(s.cash).toBeGreaterThan(0);
    s.cash = 5e9; months(g, 1);
    expect(unit(g, 'lease').lv).toBe(2); expect(unit(g, 'lease').cut).toBeUndefined();
    expect(s.events.news.some((n) => n.text.includes('되돌렸습니다'))).toBe(true);
  });
});

describe('6.3.0 위임', () => {
  it('기획 임원 위임: 열린 사업에 진출하고 보고한다, 직접 정한 사업은 건드리지 않는다', () => {
    const g = load(), s = g.state;
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 0 }));
    delegate(g); months(g, 14);
    expect(unit(g, 'lease').want).toBe(0); expect(unit(g, 'lease').by).toBe('user');
    const autos = Object.values(s.mob!.u).flatMap((r) => Object.values(r)).filter((x) => x.by === 'auto');
    expect(autos.length).toBeGreaterThan(0);
    expect(s.execs!.reports.some((r) => r.kind === 'autoMobility')).toBe(true);
    expect(s.mob!.u.share).toBeUndefined(); // 맞는 차가 없는 사업은 들어가지 않는다
  });
});

describe('6.3.0 판 조건', () => {
  it('수출 없이 판은 해외 사업을 막고, 작은 회사 판은 본사 조건 때문에 열리지 않는다', () => {
    const s = load().state; s.start = { ...(s.start ?? { year: 1970, condition: 'normal', challenges: [] }), scen: { id: 'domestic' } } as CarState['start'];
    expect(regionError(s, 'lease', 'na')).toContain('해외');
    expect(regionError(s, 'lease', 'domestic')).toBeNull();
    expect(config.scenario.list.small.hqMax).toBeLessThan(mobById('lease')!.open.hq);
  });
});

describe('6.3.0 쓰지 않은 판', () => {
  it('모빌리티를 끈 것과 같은 판(25년, 리스가 열린 뒤까지)', () => {
    const run = () => { const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true }); for (let w = 0; w < 25 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); } return JSON.stringify(g.toJSON()); };
    const on = run(); (M as { on: boolean }).on = false; const off = run(); (M as { on: boolean }).on = true;
    expect(on).toBe(off); expect(JSON.parse(on).mob).toBeUndefined();
  });
});

describe('6.3.0 저장 형식 22', () => {
  it('형식 21 픽스처(6.2.0 코드): 모빌리티 없음으로 열리고 진출·저장 왕복 뒤 같은 결과', () => {
    const r = raw(); expect(r.saveVersion).toBe(21); expect(SAVE_VERSION).toBe(30);
    const g = Game.fromJSON(r); expect(g.state.saveVersion).toBe(30); expect(g.state.mob).toBeUndefined();
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 1 })); months(g, 2);
    const back = Game.fromJSON(g.toJSON()); months(g, 6); months(back, 6);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 8~21이 모두 열리고 1년 이어진다', () => {
    for (let v = 8; v <= 21; v++) {
      const g = Game.fromJSON(raw(`car/tests/fixtures/save-v${v}.json`)); expect(g.state.saveVersion).toBe(30);
      months(g, 12); expect(g.state.status).toBe('playing');
    }
  });
});

describe('6.3.0 결정론·파산', () => {
  it('같은 판·같은 위임이면 같은 결과', () => {
    const run = () => { const g = load(); delegate(g); months(g, 24); return JSON.stringify(g.toJSON()); };
    expect(run()).toBe(run());
  });
  it('위임 봇 60년(시드 1, 보통): 파산·마이너스 현금 0, 모빌리티를 실제로 쓴다', () => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true, mobility: 'delegate' });
    let neg = 0;
    for (let w = 0; w < 60 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); if (g.state.cash < 0) neg++; }
    expect(g.state.status).toBe('playing'); expect(neg).toBe(0);
    expect(g.state.mob!.units).toBeGreaterThan(0);
  });
});
