// 5.6.1 버그 수정과 모터스포츠 다듬기: 생산 배분이 한도에 여유가 있는데 0대를 만들던 것, 경쟁사 점유가 0%로 보이던 것, 한정판 결정 제목, 경기 결과 뉴스, 예산 규모 배수, 상대 전력 성장
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, sellingGens } from '../src/sim/game';
import { allocate, capacityOf } from '../src/sim/company';
import { profitAlloc } from '../src/sim/execs';
import { steadyExec } from '../src/sim/bots';
import { budgetMult, budgetOf, limitedPlan, rivalField, seriesById } from '../src/sim/motor';
import { myCellShare, rivalModelsIn } from '../src/sim/rivals';
import { madeLast } from '../src/sim/world';
import { pendingChoices } from '../src/sim/events';
import { cellMonthly } from '../src/sim/market';
import { monthOf, monthTime } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 180_000 });
const load = (f: string) => Game.fromJSON(JSON.parse(readFileSync(`car/tests/fixtures/${f}`, 'utf8')) as CarState);

describe('5.6.1 생산 배분', () => {
  it('allocate: 수동 몫을 다 쓰지 않으면 남는 한도를 주문이 남은 차에 준다(몫 0인 차는 마지막)', () => {
    expect(allocate(1000, [100, 900], [0.5, 0.5])).toEqual([100, 900]); // 전에는 [100, 500]
    expect(allocate(1000, [100, 400, 900], [0.5, null, 0])).toEqual([100, 400, 500]);
    expect(allocate(1000, [800, 800], [0.6, 0.4])).toEqual([600, 400]); // 한도가 모자라면 몫대로
    expect(allocate(1000, [300, 300], [null, null])).toEqual([300, 300]);
    expect(allocate(1000, [900, 900], [null, null])).toEqual([500, 500]);
  });
  it('위임 배분: 한도가 모자라도 대당 이익이 남는 차는 0대가 되지 않는다(2003년 픽스처: 벨로 주문 3,814대 중 0대 → 재현)', () => {
    const g = load('save-v11.json'), s = g.state;
    expect(s.execs?.delegations.production).toContain('autoAlloc');
    const a = profitAlloc(s);
    a.gens.forEach((x, i) => { if (a.unit[i] > 0 && x.lastDemand > 0) expect(a.shares[i]).toBeGreaterThan(0); });
    toMonthEnd(g);
    const zero = sellingGens(s).filter((x) => x.status === 'onSale' && x.lastDemand >= 1 && x.lastDemand - x.lostSales < 1);
    expect(zero.map((x) => x.id)).toEqual([]);
  });
  it('불변식(봇 60년, 시드 6, 생산 배분 위임): 한도에 여유가 있는데 못 만든 주문이 있는 달 0, 주문이 있는데 0대인 달 0', () => {
    const g = Game.create({ seed: 6, difficulty: 'normal' }), bot = steadyExec({ best: true, world: true, world2: true });
    let free = 0, zero = 0, months = 0;
    for (let w = 0; w < 60 * 48 && g.state.status === 'playing'; w++) {
      bot.step(g);
      const m0 = monthOf(g.state.week), gens = sellingGens(g.state), cap = capacityOf(g.state);
      g.tick();
      if (monthOf(g.state.week) === m0) continue;
      months++;
      const made = gens.reduce((a, x) => a + (x.lastDemand - x.lostSales), 0);
      if (cap - made > gens.length && gens.some((x) => x.lostSales >= 1)) free++; // 반올림(차마다 0.5대) 여유는 뺀다
      if (gens.some((x) => x.lastDemand >= 1 && x.lastDemand - x.lostSales < 0.5 && madeLast(x) < 0.5)) zero++; // 7.5.0: 수출로 만든 몫도 공장 생산(대당 이익이 큰 수출이 국내 몫을 다 가져간 달은 0대가 아니다. 판매 법인 4등급 제안으로 ID가 밀린 판에서 2달 나왔다)
    }
    expect(months).toBeGreaterThan(700);
    expect({ free, zero }).toEqual({ free: 0, zero: 0 });
  });
  it('공장 화면·할 일의 생산 대수는 수출을 포함한 공장 생산(국내 판매만 세면 수출이 많은 차가 0대로 보였다)', async () => {
    const g = load('save-v13.json'), s = g.state, { factoryInfo } = await import('../src/sim/queries');
    for (const c of factoryInfo(s).cars) { const x = sellingGens(s).find((y) => y.id === c.generationId)!; expect(c.produced).toBe(Math.max(0, Math.round(x.lastDemand - x.lostSales))); }
  });
  it('직접 배분이 넘치면 이유에 숫자(다른 차 몫·이 차가 정할 수 있는 최대)', () => {
    const g = load('save-v13.json'), [a, b] = sellingGens(g.state);
    for (const x of sellingGens(g.state)) x.allocShare = null;
    ok(g.command({ type: 'setAllocation', generationId: a.id, share: 0.7 }));
    const r = g.command({ type: 'setAllocation', generationId: b.id, share: 0.4 });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.reason).toBe('차종별 배분의 합이 100%를 넘습니다(다른 차에 직접 정한 몫 70% + 이 차 40%). 이 차는 30%까지 정할 수 있습니다.');
  });
});

describe('5.6.1 경쟁사 점유 표시', () => {
  it('내 판매가 칸 기본 규모를 넘어도(시대 사건·보상) 경쟁사 점유가 0이 되지 않는다', () => {
    const g = load('save-v13.json'), s = g.state, x = sellingGens(s)[0];
    x.sales.push(Math.round(cellMonthly(x.body, monthTime(monthOf(s.week))) * 3));
    expect(myCellShare(s, x.body)).toBe(config.rivals.view.myShareMax);
    const sum = rivalModelsIn(s, x.body).reduce((a, r) => a + r.share, 0);
    expect(sum).toBeGreaterThan(0.01); // 상한 0.95의 나머지 5%를 경쟁사와 자회사가 나눈다
  });
});

describe('5.6.1 모터스포츠 다듬기', () => {
  it('예산 배수: 매출이 급별 기준 이하면 1(5.6.0 금액), 크면 (매출 ÷ 기준)^exp, 상한 max. 한정판 대수는 약하게', () => {
    const g = load('save-v13.json'), s = g.state, T = seriesById('touring')!, F = seriesById('formula')!;
    for (const e of s.ledger) e.revenue = 0;
    expect(budgetMult(s, T)).toBe(1); expect(budgetOf(s, T, 3)).toBe(T.budget[3]);
    const ref = config.motorsport.scale.ref.touring;
    for (const e of s.ledger.slice(-12)) e.revenue = ref * 4 / 12;
    expect(budgetMult(s, T)).toBeCloseTo(4 ** config.motorsport.scale.exp, 6);
    expect(budgetMult(s, F)).toBe(1);
    for (const e of s.ledger.slice(-12)) e.revenue = ref * 1e4;
    expect(budgetMult(s, T)).toBe(config.motorsport.scale.max);
    const gen = sellingGens(s).find((x) => T.bodies.includes(x.body))!;
    expect(limitedPlan(s, T, gen).units).toBe(Math.round(T.units * config.motorsport.scale.max ** config.motorsport.scale.limitedExp / 10) * 10);
  });
  it('상대 전력은 급마다 정한 해부터 오르고 상한에서 멈춘다', () => {
    const s = load('save-v13.json').state, G = config.motorsport.rivalGrowth.touring;
    const avg = (y: number) => { const f = rivalField(s, 'touring', y); return f.reduce((a, t) => a + t.power, 0) / f.length; };
    let early = 0, late = 0; for (let y = 1975; y < 1985; y++) early += avg(y); for (let y = 2040; y < 2050; y++) late += avg(y);
    expect(late / 10 - early / 10).toBeGreaterThan(G.max - 1.5); expect(late / 10 - early / 10).toBeLessThan(G.max + 1.5);
  });
  it('경기 결과 뉴스는 시즌당 한 건을 고쳐 쓰고, 한정판 결정 제목에 급 이름', () => {
    const g = load('save-v13.json'), s = g.state;
    toMonthEnd(g); ok(g.command({ type: 'setMotor', series: 'touring', step: 3 }));
    for (let i = 0; i < 12; i++) toMonthEnd(g);
    const race = s.events.news.filter((x) => x.text.startsWith('[모터스포츠] 2005 시즌 경기 결과'));
    expect(race).toHaveLength(1); expect(race[0].text).toContain('(10/10전)');
    const e = s.motor!.season!.entries[0]; for (const t of e.field) if (t.id !== 'me') t.power = 0;
    // 한정판 제목: 결정이 생기면 급 이름이 붙는다
    s.events.pending.push({ id: 9999, eventId: 'motorLimited', text: '', week: s.week, deadline: s.week + 4, genId: null, fx: null, ms: { series: 'rally', gen: 0, name: 'x', units: 1, price: 1, unit: 1, cost: 1, rep: 1, results: ['', ''] } });
    expect(pendingChoices(s).find((c) => c.id === 9999)!.name).toBe('우승 기념 한정판 · 세계 랠리·내구');
  });
});
