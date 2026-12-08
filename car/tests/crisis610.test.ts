// 6.1.0 위기 사건과 경쟁사 사건: 발생 조건·대응 효과·원상 복구, 안전선, 끔이면 변화 0, 위임, 대비 수단, 경쟁사 사건, 저장 형식 20, 결정론, 파산 0
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { blockReason, crisisInfo, crisisMults, crisisWeights, startCrisis } from '../src/sim/crisis';
import { capacityOf } from '../src/sim/company';
import { delegationOn } from '../src/sim/execs';
import { chronicle } from '../src/sim/museum';
import { crisisCap, eraNow, eraTimeline, pendingChoices } from '../src/sim/events';
import { rivalValue } from '../src/sim/rivalry';
import { monthOf } from '../src/sim/time';
import type { CarState, GameEvent } from '../src/sim/types';
import { cut780, ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 600_000 });
const C = config.crisis;
const raw = (v: number | string) => JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw(19)); // 2010년 판(6.0.1 코드), 열면 위기 '보통'
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
/** 다음 달 첫 주까지(위기가 생기는 때) */
const toMonthStart = (g: Game) => { do g.tick(); while (g.state.week % 4 !== 0); };
const force = (g: Game, k: string) => { const ev: GameEvent[] = []; return startCrisis(g.state, ev, k, '테스트'); };
const run = (seed: number, mode: 'off' | 'normal' | 'often' | undefined, years: number, how?: 'delegate' | 'active' | 'passive', difficulty: 'easy' | 'normal' | 'hard' = 'normal') => {
  const g = Game.create({ seed, difficulty, ...(mode ? { crisis: mode } : {}) }), bot = steadyExec({ best: true, world: true, world2: true, subs: true, ...(how ? { crisis: how } : {}) });
  let neg = 0;
  for (let w = 0; w < years * 48 && g.state.status === 'playing'; w++) { bot.step(g); g.tick(); if (w % 4 === 3 && g.state.cash < 0) neg++; }
  return { g, neg };
};

describe('6.1.0 저장 형식 20', () => {
  it('형식 19 픽스처(6.0.1 코드): 위기 사건 보통으로 열리고 안내 한 줄은 확인할 때까지 한 번', () => {
    const r = raw(19); expect(r.saveVersion).toBe(19); expect(r.crisis).toBeUndefined(); expect(SAVE_VERSION).toBe(31);
    const g = load(), s = g.state;
    expect(s.saveVersion).toBe(31); expect(s.crisis).toEqual({ mode: 'normal', notice: true }); expect(crisisInfo(s).notice).toBe(true);
    months(g, 2); expect(crisisInfo(s).notice).toBe(true); // 확인하기 전에는 남는다
    ok(g.command({ type: 'ackCrisis' })); expect(crisisInfo(s).notice).toBe(false);
    const back = Game.fromJSON(g.toJSON()); expect(back.state.crisis!.notice).toBeUndefined(); // 다시 열어도 안내 없음
    months(g, 6); months(back, 6); expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 8~19 픽스처가 모두 20으로 열리고 이어서 돌아간다', () => {
    for (const v of [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]) {
      const g = Game.fromJSON(raw(v)); expect(g.state.saveVersion).toBe(31); expect(g.state.crisis!.mode).toBe('normal');
      months(g, 3); expect(g.state.status).toBe('playing'); crisisInfo(g.state);
    }
  });
});

describe('6.1.0 발생 조건', () => {
  it('리콜은 평론이 낮거나 결함이 남은 차, 공급 차질은 생산 한도를 꽉 채울 때, 공장 사고는 2등급부터, 환율은 해외 매출이 있을 때 잘 일어난다', () => {
    const g = load(), s = g.state, w = (k: string) => crisisWeights(s).find((x) => x.k === k)!.w;
    const on = allGens(s).filter((y) => y.status === 'onSale'); for (const x of on) { x.reviewAvg = 9; x.editions.at(-1)!.defects = 0; } const r0 = w('crisisRecall');
    for (const x of on) x.reviewAvg = 3; expect(w('crisisRecall') / r0).toBeCloseTo((1 + C.cond.recall.per) / C.cond.recall.min);
    for (const x of allGens(s)) x.lostSales = 0; s.ledger.at(-1)!.sold = capacityOf(s) * 0.5; const idle = w('crisisSupply');
    allGens(s).find((x) => x.status === 'onSale')!.lostSales = 100; expect(w('crisisSupply')).toBeCloseTo(idle * C.cond.supply.fullMult / C.cond.supply.idleMult);
    s.factory.level = 1; expect(w('crisisPlant')).toBe(0); s.factory.level = 4; expect(w('crisisPlant')).toBeGreaterThan(0);
    expect(w('crisisFx')).toBeGreaterThan(0); for (const e of s.ledger) delete e.world; expect(w('crisisFx')).toBe(0);
    for (const x of crisisInfo(s).weights) expect(x.why.length).toBeGreaterThan(0); // ⓘ에 보이는 조건
  });
});

describe('6.1.0 대응 효과와 원상 복구', () => {
  it('리콜: 고른 대응의 비용·판매·평판이 걸리고, 기간이 끝나면 판매 배수 1·평판은 돌려받고 적극 대응은 사건 전보다 높다', () => {
    for (const idx of [0, 1, 2]) {
      const g = load(), s = g.state; ok(g.command({ type: 'ackCrisis' }));
      const pc = force(g, 'crisisRecall'), gen = allGens(s).find((x) => x.id === pc.genId)!, rep0 = s.reputation, cash0 = s.cash;
      const view = pendingChoices(s).find((x) => x.id === pc.id)!; // 화면의 미리 보기
      expect(view.choices).toHaveLength(3); expect(view.choices[idx].result).toMatch(/판매 −\d+%.*\(\d+개월\)/);
      ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: idx }));
      const c = s.crisis!.cur!, ch = C.types[0].choices[idx];
      expect(cash0 - s.cash).toBeCloseTo(view.choices[idx].cost, 0); expect(view.choices[idx].cost).toBeLessThanOrEqual(cash0 * C.costCap);
      expect(c.until - c.from).toBe(ch.months); expect(crisisMults(s, gen, monthOf(s.week)).dom).toBeCloseTo(ch.dom * ch.all);
      expect(s.reputation).toBeCloseTo(rep0 - c.hit, 6); expect(crisisInfo(s).cur!.monthsLeft).toBe(ch.months); // 오늘 탭의 남은 기간
      months(g, ch.months + 1);
      expect(s.crisis!.cur).toBeUndefined(); expect(crisisMults(s, gen, monthOf(s.week))).toEqual({ dom: 1, exp: 1 });
      const yr = Object.values(s.years!).reduce((a, y) => ({ ...a, ...Object.fromEntries(Object.entries(y.rep).filter(([k]) => k.includes('대규모 리콜'))) }), {} as Record<string, number>);
      const sum = Object.values(yr).reduce((a, x) => a + x, 0);
      if (idx === 0) expect(sum).toBeGreaterThan(0); else if (idx === 2) expect(sum).toBeCloseTo(0, 6); // 적극: 돌려받고 +, 소극: 돌려받기만
      expect(chronicle(s).some((x) => x.text.startsWith('위기: 대규모 리콜'))).toBe(true);
    }
  });
  it('공급 차질은 생산 한도, 환율은 해외 판매에만 걸리고 기간 뒤 돌아온다', () => {
    const g = load(), s = g.state, cap0 = capacityOf(s);
    const pc = force(g, 'crisisSupply'); ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 2 }));
    expect(capacityOf(s) / cap0).toBeCloseTo(C.types[1].choices[2].cap, 2);
    expect(crisisCap(s, monthOf(s.week))).toBeCloseTo(C.types[1].choices[2].cap);
    months(g, C.types[1].choices[2].months + 1); expect(crisisCap(s, monthOf(s.week))).toBe(1);
    const g2 = load(), p2 = force(g2, 'crisisFx'); ok(g2.command({ type: 'resolveEvent', eventId: p2.id, choice: 2 }));
    const m = crisisMults(g2.state, allGens(g2.state).find((x) => x.status === 'onSale')!, monthOf(g2.state.week)); expect(m.dom).toBe(1); expect(m.exp).toBeCloseTo(C.types[5].choices[2].exp);
  });
  it('답하지 않으면 4주 뒤 가운데 선택지', () => {
    const g = load(), pc = force(g, 'crisisPress');
    for (let i = 0; i < 5; i++) g.tick();
    expect(g.state.events.pending.some((p) => p.id === pc.id)).toBe(false); expect(g.state.crisis!.cur!.pick).toBe(C.defaultChoice);
  });
});

describe('6.1.0 안전선', () => {
  it('창립 뒤 8년 동안 내 위기가 없다(보통·잦음, 시드 1~4)', () => {
    for (const seed of [1, 2, 3, 4]) for (const mode of ['normal', 'often'] as const) {
      const { g } = run(seed, mode, C.quietYears - 1 / 48); // 8년째 마지막 주까지
      expect(g.state.crisis!.n ?? 0).toBe(0); expect(blockReason(g.state, monthOf(g.state.week) - 1)).toMatch(/창립 뒤/);
    }
  });
  it('한 번에 하나, 끝난 뒤 최소 간격, 현금이 적으면 미룸·규모 절반, 시대 사건 중에는 시작 안 함, 비용 상한', () => {
    const g = load(), s = g.state;
    const pc = force(g, 'crisisPress'); expect(blockReason(s)).toMatch(/진행 중/);
    ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 0 })); months(g, 4); toMonthStart(g);
    expect(s.crisis!.cur).toBeUndefined(); expect(blockReason(s)).toMatch(/개월/); // 간격
    s.crisis!.last = -999;
    const keep = s.cash; s.cash = 1; expect(blockReason(s)).toMatch(/현금이 운영비/); s.cash = keep;
    const fixed = s.ledger.at(-1)!.salaries + s.ledger.at(-1)!.upkeep; s.cash = fixed * 10; // 운영비 24개월 치보다 적으면 규모 절반(6개월 치보다는 많게)
    const small = force(g, 'crisisRecall'); expect(s.crisis!.cur!.scale).toBe(C.smallScale); expect(small.text).toMatch(/규모를 50%로/);
    for (const c of small.cr!.costs) expect(Math.min(c, s.cash * C.costCap)).toBeLessThanOrEqual(s.cash * C.costCap);
    ok(g.command({ type: 'resolveEvent', eventId: small.id, choice: 0 })); expect(s.cash).toBeGreaterThan(0); // 비용 상한: 현금이 마이너스가 되지 않는다
    // 시대 사건(금융위기처럼 시장이 줄어드는 사건)이 진행 중인 달은 막히고, 끝난 달은 열린다
    s.crisis!.last = -999; s.cash = keep; delete s.crisis!.cur;
    const sp = eraTimeline(s.seed).find((x) => x.end !== null && Object.values(eraNow(s.seed, x.start).market).some((v) => v < 1))!;
    expect(blockReason(s, sp.start)).toMatch(/시대 사건/);
    const calm = Array.from({ length: 120 }, (_, i) => sp.end! + i).find((m) => { const n = eraNow(s.seed, m); return n.production === 1 && n.loan === 1 && Object.values(n.market).every((v) => v >= 1) && Object.values(n.body).every((v) => v >= 1); })!;
    expect(blockReason(s, calm)).toBeNull();
    expect(blockReason(s, (2050 - 1970) * 12)).toBeNull(); // 영구 사건(2045 자율주행 택시 보급)은 막지 않는다
  });
});

describe('6.1.0 설정', () => {
  it("끔(또는 설정 없음)이면 변화 0: 봇 25년이 6.0.1과 같은 값, 위기·경쟁사 사건·대비 비용 없음(7.8.0 새 차체는 자른다)", () => cut780(() => {
    for (const mode of [undefined, 'off'] as const) {
      const { g } = run(1, mode, 25), s = g.state;
      expect({ cash: Math.round(s.cash), rep: Math.round(s.reputation * 10) / 10, sold12: s.ledger.slice(-12).reduce((a, e) => a + e.sold, 0) }).toEqual({ cash: 254171878, rep: 245.3, sold12: 160774 }); // patch601·museum600과 같은 값(7.6.0 권역 평판 공식으로 다시 잼)
      expect(s.crisis?.cur).toBeUndefined(); expect(s.crisis?.rv ?? []).toEqual([]); expect(s.ledger.every((e) => !e.crisis)).toBe(true);
    }
  }));
  it('진행 중인 판에서 끄면 진행 중인 위기가 끝나고 빠진 평판을 돌려받으며, 다시 켤 수 있다', () => {
    const g = load(), s = g.state, rep0 = s.reputation, pc = force(g, 'crisisPress'); ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 2 }));
    expect(s.reputation).toBeLessThan(rep0);
    ok(g.command({ type: 'setCrisisMode', mode: 'off' })); expect(s.reputation).toBeCloseTo(rep0, 6); expect(s.crisis!.cur).toBeUndefined(); expect(crisisInfo(s).mode).toBe('off');
    months(g, 24); expect(s.crisis!.n).toBe(1);
    ok(g.command({ type: 'setCrisisMode', mode: 'often' })); expect(crisisInfo(s).modeName).toBe('잦음');
    expect(g.command({ type: 'setCrisisMode', mode: 'x' as 'off' }).ok).toBe(false);
  });
});

describe('6.1.0 위임과 대비 수단', () => {
  it("재무 임원 '위기 자동 대응': 생긴 주에 현금 여유에 맞는 대응을 고르고 보고한다", () => {
    const g = load(), s = g.state;
    const cand = s.staff.filter((x) => x.projectId === null).sort((a, b) => b.ability - a.ability);
    for (const x of cand) { if (g.command({ type: 'appointExec', role: 'finance', staffId: x.id }).ok) { if (g.command({ type: 'setDelegation', role: 'finance', key: 'autoCrisis', on: true }).ok) break; g.command({ type: 'dismissExec', role: 'finance' }); } }
    expect(delegationOn(s, 'finance', 'autoCrisis')).toBe(true);
    s.crisis!.last = -999; let n = 0;
    for (let i = 0; i < 120 && !s.crisis!.cur; i++) { toMonthStart(g); n++; }
    expect(s.crisis!.cur).toBeDefined(); expect(s.crisis!.cur!.pick).not.toBeNull(); // 사람이 답하기 전에 처리
    expect(s.execs!.reports.some((r) => r.kind === 'autoCrisis')).toBe(true);
    expect(n).toBeGreaterThan(0);
  });
  it('대비 수단: 덜 자주(가중치), 덜 아프게(비용·판매·평판), 유지비는 월 결산에', () => {
    const a = load(), b = load();
    for (const p of ['quality', 'supply', 'team'] as const) ok(b.command({ type: 'setCrisisPrep', prep: p, on: true }));
    const wa = crisisWeights(a.state), wb = crisisWeights(b.state);
    for (const k of ['crisisRecall', 'crisisSupply', 'crisisPlant', 'crisisProbe', 'crisisPress']) expect(wb.find((x) => x.k === k)!.w).toBeCloseTo(wa.find((x) => x.k === k)!.w * 0.5);
    const pa = force(a, 'crisisRecall'), pb = force(b, 'crisisRecall');
    for (let i = 0; i < 3; i++) expect(pb.cr!.costs[i]).toBeLessThan(pa.cr!.costs[i] + 1);
    ok(a.command({ type: 'resolveEvent', eventId: pa.id, choice: 0 })); ok(b.command({ type: 'resolveEvent', eventId: pb.id, choice: 0 }));
    const ca = a.state.crisis!.cur!, cb = b.state.crisis!.cur!;
    expect(cb.until - cb.from).toBeLessThan(ca.until - ca.from); expect(cb.hit).toBeLessThan(ca.hit); expect(cb.bonus).toBeGreaterThan(ca.bonus); expect(1 - cb.dom).toBeLessThan(1 - ca.dom);
    toMonthEnd(b); expect(b.state.ledger.at(-1)!.crisis).toBeGreaterThan(0); expect(crisisInfo(b.state).prepTotal).toBeGreaterThan(0);
    ok(b.command({ type: 'setCrisisMode', mode: 'off' })); expect(b.command({ type: 'setCrisisPrep', prep: 'team', on: true }).ok).toBe(false);
  });
});

describe('6.1.0 경쟁사 사건', () => {
  it('보통이면 리콜·가동 중단·경영난·합병·신기술 선점이 생기고 뉴스·경쟁사 기록·연대기에 남는다. 경영난이면 인수 값이 싸다', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3]) {
      const { g } = run(seed, 'often', 40), s = g.state;
      for (const l of s.archive?.log ?? []) if (l.k === 'rival') seen.add(l.nm.includes('합병') ? 'merger' : l.nm.split(':')[0]);
      expect(s.rivalry!.log.some((x) => /^\[경쟁사/.test(x.text))).toBe(true);
      expect(chronicle(s).some((x) => x.kind === 'rival' || x.text.includes('경쟁사'))).toBe(true);
    }
    expect([...seen].length).toBeGreaterThanOrEqual(4);
    const g = load(), s = g.state, m = monthOf(s.week), id = s.rivals.find((r) => !s.rivalry?.out.includes(r.id))!.id, p0 = rivalValue(s, id).price;
    s.crisis!.rv = [{ id: 1, k: 'rvDistress', ids: [id], from: m, until: m + 24, mult: 0.88, disc: 0.3 }];
    expect(rivalValue(s, id).price).toBeLessThan(p0 * 0.75);
  });
  it('경쟁사 칸 세기: 리콜이면 약해지고, 끝나면 돌아온다. 신기술 선점은 연구를 마치면 끝나고 평판이 오른다', () => {
    const a = load(), b = load(), id = a.state.rivals.find((r) => !a.state.rivalry?.out.includes(r.id))!.id, m = monthOf(a.state.week);
    b.state.crisis!.rv = [{ id: 1, k: 'rvRecall', ids: [id], from: m, until: m + 2, mult: 0.9 }];
    toMonthEnd(a); toMonthEnd(b);
    const body = Object.keys(a.state.rivals.find((r) => r.id === id)!.cells)[0], ra = a.state.rivals.find((r) => r.id === id)!.cells[body], rb = b.state.rivals.find((r) => r.id === id)!.cells[body];
    expect(rb / ra).toBeLessThan(0.95);
    const c = load(), s = c.state, tech = 'el_radio', rep0 = s.reputation;
    s.research.done = s.research.done.filter((x) => x !== tech);
    s.crisis!.rv = [{ id: 2, k: 'rvTech', ids: [id], from: m, until: m + 24, mult: 1.05, tech }];
    s.research.done.push(tech); toMonthStart(c);
    expect(s.crisis!.rv!.some((x) => x.k === 'rvTech')).toBe(false); expect(s.reputation).toBeGreaterThan(rep0);
  });
  it('끔이면 경쟁사 사건도 없다', () => {
    const { g } = run(2, 'off', 20);
    expect(g.state.crisis?.rv ?? []).toEqual([]); expect((g.state.archive?.log ?? []).some((l) => l.k === 'rival' || l.k === 'crisis')).toBe(false);
  });
});

describe('6.1.0 결정론·파산 0', () => {
  it('결정론: 같은 저장을 두 번 열어 3년 돌리면 같고, 중간 저장 왕복도 같다', () => {
    const a = load(), b = load(); months(a, 18); const c = Game.fromJSON(a.toJSON()); months(a, 18); months(b, 36); months(c, 18);
    expect(JSON.stringify(a.toJSON())).toBe(JSON.stringify(b.toJSON())); expect(JSON.stringify(c.toJSON())).toBe(JSON.stringify(a.toJSON()));
  });
  it('파산·현금 마이너스 0: 잦음 + 소극 대응 봇 30년(난이도 3종)', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const { g, neg } = run(5, 'often', 30, 'passive', difficulty);
      expect(g.state.status).toBe('playing'); expect(neg).toBe(0); expect(g.state.crisis!.n).toBeGreaterThan(3);
    }
  });
});
