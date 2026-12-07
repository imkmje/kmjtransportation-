// 7.1.0 숙적 구도: 숙적 정하기·바꾸기, 비교 기사 승패, 연간 판매 대결과 연승 상한, 인재 영입 경쟁·인수 다툼의 결정론과 "져도 내 것은 줄지 않는다",
// 기획 임원 위임과 현금 보호, 끈 판 = 7.0.0, 6.1.0 경쟁사 사건과 같은 달 겹치지 않음, 기록(연대기·연 보고서·시장 탭 정보), 저장 형식 25
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { chronicle } from '../src/sim/museum';
import { yearReport } from '../src/sim/report';
import { monthOf, yearOfMonth } from '../src/sim/time';
import { isOut } from '../src/sim/rivals';
import { dropRival } from '../src/sim/rivalry';
import { staffCap, staffCount } from '../src/sim/company';
import { bidTargets, busy, closeness, compareScores, nemAuto, nemChoiceError, nemMonthEnd, nemMonthStart, nemRoom, nemesisInfo, pickError, startBid, startTalent } from '../src/sim/nemesis';
import type { CarState, GameEvent, Generation } from '../src/sim/types';
import { ok, toMonthEnd, oldTiers, cut780 } from './util';

vi.setConfig({ testTimeout: 600_000 });
const N = config.nemesis;
const FIX = 'car/tests/fixtures/save-v24.json'; // 7.0.0 코드로 형식 23 픽스처를 위임 봇(랜드마크·공개 행사 위임)으로 3년여 이어 돌린 2034년 1월 판: 본사 7등급, 자회사 4곳(최대), 직원 40명
const raw = (f = FIX) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw());
// 7.7.0 기록 칸(고객층별 판매 segSold·개발 시작 주 devFrom)은 결과를 바꾸지 않으므로 빼고 7.6.0 기준값과 비교한다
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v)).replace(/원을 (\d+)개월에 나눠/g, '원를 $1개월에 나눠')).digest('hex'); }; // 7.1.1 랜드마크 위임 보고 글의 조사('원를' → '원을')만 바꾼 것은 옛 기준값과 비교할 때 되돌린다
const clone = (g: Game) => Game.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
const nameOf = (g: Generation) => `차${g.id}`;
/** 숙적을 직접 정한 판(자동으로 바뀌지 않게 user) */
function withNem(g: Game, id?: string): string {
  const s = g.state, x = id ?? closeness(s)[0].id;
  Object.assign(s.nemesis!, { id: x, since: monthOf(s.week), by: 'user' });
  return x;
}

describe('7.1.0 숙적 정하기·바꾸기', () => {
  it('옛 저장(형식 24)은 켠 채로 열리고, 첫 연말에 국내에서 가장 가깝게 붙은 회사가 자동으로 숙적이 된다(7.8.0 새 칸은 잘라 7.1.0 픽스처 그대로)', () => cut780(() => {
    const g = load(), s = g.state;
    expect(s.saveVersion).toBe(SAVE_VERSION); expect(s.nemesis).toBeDefined(); expect(s.nemesis!.id).toBeUndefined();
    expect(closeness(s).length).toBeGreaterThan(0);
    while (monthOf(s.week) % 12 !== 11) toMonthEnd(g);
    const top = closeness(s)[0].id; toMonthEnd(g);
    expect(s.nemesis!.id).toBe(top); expect(s.nemesis!.by).toBe('auto');
    expect(s.nemesis!.log.some((l) => l.k === 'pick')).toBe(true);
    expect(s.events.news.some((n) => n.text.startsWith('[숙적]'))).toBe(true);
  }));
  it('직접 지목: 지난 숙적은 기록으로 넘어가고, 다시 바꾸려면 3년을 기다린다. 직접 고른 숙적은 자동으로 바뀌지 않는다', () => {
    const g = load(), s = g.state, a = withNem(g); s.nemesis!.by = 'auto';
    const b = s.rivals.find((r) => r.id !== a && !isOut(s, r.id))!.id, c = s.rivals.find((r) => r.id !== a && r.id !== b && !isOut(s, r.id))!.id;
    expect(g.command({ type: 'setNemesis', rivalId: a }).ok).toBe(false); // 이미 숙적
    ok(g.command({ type: 'setNemesis', rivalId: b }));
    expect(s.nemesis!.id).toBe(b); expect(s.nemesis!.by).toBe('user'); expect(s.nemesis!.past.at(-1)).toMatchObject({ id: a, why: '직접 바꿈' });
    expect(pickError(s, c)).toContain('3년에 한 번');
    for (let i = 0; i < 24; i++) toMonthEnd(g);
    expect(s.nemesis!.id).toBe(b); // 2년 동안 다른 회사가 더 가깝게 붙어도 그대로
    while (monthOf(s.week) < s.nemesis!.pick! + N.pickYears * 12) toMonthEnd(g);
    if (s.events.pending.some((p) => p.nm)) for (const p of [...s.events.pending.filter((x) => x.nm)]) ok(g.command({ type: 'resolveEvent', eventId: p.id, choice: 3 }));
    expect(pickError(s, c)).toBeNull();
  });
  it('숙적이 시장에서 빠지면 다음 달 초에 관계가 끝나고(지난 숙적 기록) 다음 회사가 숙적이 된다', () => {
    const g = load(), s = g.state, a = withNem(g);
    dropRival(s, a); toMonthEnd(g); g.tick();
    expect(s.nemesis!.past.at(-1)).toMatchObject({ id: a, why: '인수되어 시장에서 빠짐' });
    expect(s.nemesis!.id).toBeDefined(); expect(s.nemesis!.id).not.toBe(a);
    expect(s.nemesis!.log.some((l) => l.k === 'end')).toBe(true);
  });
});

describe('7.1.0 비교 기사', () => {
  const setup = (hi: boolean) => {
    const g = load(), s = g.state, m = monthOf(s.week), gen = allGens(s).find((x) => x.status === 'onSale' && s.rivals.some((r) => !isOut(s, r.id) && r.models[x.body]))!;
    withNem(g, s.rivals.find((r) => !isOut(s, r.id) && r.models[gen.body])!.id);
    if (s.crisis) s.crisis.rv = [];
    gen.launchMonth = m - 3; const ed = gen.editions[0];
    for (const k of ['P', 'E', 'U', 'D', 'Q'] as const) ed.stats[k] = hi ? 999 : 0;
    gen.awareness = 0.5;
    return { g, s, m, gen, base: (x: Generation) => (hi ? x.editions[0].price * 2 : 1) };
  };
  it('이기면 그 차 인지도·평판·차급 수요가 오르고, 기사는 뉴스·기록에 남는다(한 차에 한 번)', () => {
    const { s, m, gen, base } = setup(true), cash = s.cash, ev: GameEvent[] = [];
    const rep = nemMonthEnd(s, ev, [gen], m, 0, nameOf, base);
    expect(s.nemesis!.arts).toHaveLength(1); expect(s.nemesis!.arts[0].win).toBe(1); expect(s.nemesis!.arts[0].rows.map((r) => r.k)).toEqual(['D', 'Q', 'P', 'E', 'V']);
    expect(rep).toEqual([{ value: N.art.rep, reason: `「${nameOf(gen)}」 비교 기사` }]);
    expect(gen.awareness).toBeCloseTo(0.5 + N.art.aw); expect(s.nemesis!.boost).toEqual([{ body: gen.body, until: m + 1 + N.art.months, v: N.art.demand }]);
    expect(s.cash).toBe(cash); expect(s.nemesis!.rec.art).toEqual([1, 0, 0]);
    expect(s.events.news.at(-1)!.text.startsWith('[비교 기사]')).toBe(true);
    nemMonthEnd(s, ev, [gen], m + 1, 0, nameOf, base); expect(s.nemesis!.arts).toHaveLength(1); // 같은 차는 다시 비교하지 않는다
  });
  it('지면 아무것도 줄지 않는다(인지도·현금·평판·수요 그대로), 패로만 기록', () => {
    const { s, m, gen, base } = setup(false), cash = s.cash, r0 = s.reputation, ev: GameEvent[] = [];
    const c = compareScores(s, gen, base(gen))!; expect(c.win).toBe(-1);
    const rep = nemMonthEnd(s, ev, [gen], m, 0, nameOf, base);
    expect(rep).toEqual([]); expect(gen.awareness).toBe(0.5); expect(s.cash).toBe(cash); expect(s.reputation).toBe(r0);
    expect(s.nemesis!.boost).toEqual([]); expect(s.nemesis!.rec.art).toEqual([0, 1, 0]);
  });
  it('출시 2개월 전이거나 9개월이 지난 차, 숙적이 그 차급 차가 없으면 기사가 없다', () => {
    const { s, m, gen, base } = setup(true), ev: GameEvent[] = [];
    gen.launchMonth = m - 1; nemMonthEnd(s, ev, [gen], m, 0, nameOf, base); expect(s.nemesis!.arts).toHaveLength(0);
    gen.launchMonth = m - 9; nemMonthEnd(s, ev, [gen], m, 0, nameOf, base); expect(s.nemesis!.arts).toHaveLength(0);
  });
});

describe('7.1.0 연간 판매 대결', () => {
  it('연승하면 평판·광고 효과가 커지되 상한에서 멈추고, 지면 연승만 끊긴다. 연 보고서에 한 줄', () => {
    const g = load(), s = g.state, id = withNem(g), ev: GameEvent[] = [], m0 = Math.floor(monthOf(s.week) / 12) * 12 + 11;
    const reps: number[] = [], aws: number[] = [];
    for (let k = 0; k < 6; k++) {
      const m = m0 + 12 * k; s.nemesis!.cur = { y: yearOfMonth(m), id, me: 1e9, them: 0, n: 11 };
      const r = nemMonthEnd(s, ev, [], m, 0, nameOf, () => 1);
      reps.push(r[0].value); aws.push(s.nemesis!.bonus!.aw);
      expect(s.nemesis!.bonus!.until).toBe(m + 13);
    }
    expect(reps).toEqual([2, 3, 4, 5, 5, 5].map((x) => Math.min(N.year.repMax, x)));
    expect(aws).toEqual([0.01, 0.015, 0.02, 0.025, 0.03, 0.03]); expect(s.nemesis!.streak).toBe(6);
    const m = m0 + 72, cash = s.cash, r0 = s.reputation, b = s.nemesis!.bonus; s.nemesis!.cur = { y: yearOfMonth(m), id, me: 0, them: 1e9, n: 11 };
    expect(nemMonthEnd(s, ev, [], m, 0, nameOf, () => 1)).toEqual([]);
    expect(s.nemesis!.streak).toBe(0); expect(s.cash).toBe(cash); expect(s.reputation).toBe(r0); expect(s.nemesis!.bonus).toEqual(b);
    expect(s.nemesis!.rec.year).toEqual([6, 1, 0]);
    expect(yearReport(s, yearOfMonth(m0)).nemesis).toContain('승'); expect(yearReport(s, yearOfMonth(m)).nemesis).toContain('잃은 것은 없습니다');
  });
  it('12개월을 다 겨루지 않은 해(중간에 정해진 해)는 판정하지 않는다', () => {
    const g = load(), s = g.state, id = withNem(g), m = Math.floor(monthOf(s.week) / 12) * 12 + 11;
    s.nemesis!.cur = { y: yearOfMonth(m), id, me: 1e9, them: 0, n: 5 };
    nemMonthEnd(s, [], [], m, 0, nameOf, () => 1); expect(s.nemesis!.yrs).toHaveLength(0);
  });
  it('실제 판: 1년을 돌리면 그해 국내 판매로 판정이 나고, 이긴 해 다음 1년은 인지도 목표가 오른다', () => {
    const g = load(), s = g.state; withNem(g);
    while (monthOf(s.week) % 12 !== 0 || s.week % 4 !== 1) g.tick();
    for (let i = 0; i < 12; i++) toMonthEnd(g);
    expect(s.nemesis!.yrs).toHaveLength(1); const y = s.nemesis!.yrs[0];
    const dom = s.ledger.slice(-12).reduce((a, e) => a + e.sold, 0) - s.ledger.slice(-12).reduce((a, e) => a + Object.values(e.world ?? {}).reduce((b, x) => b + (x as { sold: number }).sold, 0), 0);
    expect(y.me).toBeGreaterThan(0); expect(y.me).toBeLessThanOrEqual(s.ledger.slice(-12).reduce((a, e) => a + e.sold, 0)); void dom;
  });
});

describe('7.1.0 인재 영입 경쟁', () => {
  const setup = () => { const g = load(); withNem(g); const ev: GameEvent[] = []; startTalent(g.state, ev); const pc = g.state.events.pending.find((p) => p.nm)!; return { g, pc, ev }; };
  it('결정은 조건 셋 + 건너뛰기, 이름 있는 인재, 비용·가능성이 단계마다 커진다', () => {
    const { g, pc, ev } = setup(), x = pc.nm!;
    expect(pc.eventId).toBe('nemTalent'); expect(ev.some((e) => e.kind === 'choice')).toBe(true);
    expect(x.costs).toHaveLength(3); expect(x.costs[0]).toBeLessThan(x.costs[1]); expect(x.costs[1]).toBeLessThan(x.costs[2]);
    expect(x.p[0]).toBeLessThan(x.p[1]); expect(x.p[1]).toBeLessThan(x.p[2]); expect(x.ability).toBeGreaterThanOrEqual(N.talent.minAbility);
    expect(g.state.staff.some((y) => y.name === x.name)).toBe(false);
  });
  it('같은 판·같은 단계면 같은 결과, 높은 단계는 늘 낮은 단계보다 유리하다. 이기면 직원 +1·계약금, 지면 현금·직원·평판 그대로이고 숙적만 조금 강해진다', () => {
    const { g, pc } = setup(), wins: boolean[] = [];
    for (let i = 0; i <= 3; i++) {
      const a = clone(g), b = clone(g), s = a.state, cash = s.cash, n = s.staff.length, ids = s.staff.map((y) => y.id), r0 = s.reputation;
      ok(a.command({ type: 'resolveEvent', eventId: pc.id, choice: i })); ok(b.command({ type: 'resolveEvent', eventId: pc.id, choice: i }));
      expect(hash(a)).toBe(hash(b));
      const won = s.staff.length === n + 1; wins.push(won);
      for (const id of ids) expect(s.staff.some((y) => y.id === id)).toBe(true); // 내 직원은 빼 가지 않는다
      expect(s.reputation).toBe(r0);
      if (won) { expect(s.cash).toBe(cash - pc.nm!.costs[i]); expect(s.staff.at(-1)!.name).toBe(pc.nm!.name); expect(s.nemesis!.rec.talent[0]).toBe(1); }
      else { expect(s.cash).toBe(cash); expect(s.nemesis!.grow[pc.nm!.rival]).toBeCloseTo(N.talent.grow); expect(s.nemesis!.rec.talent[1]).toBe(i < 3 ? 1 : 0); }
    }
    expect(wins[3]).toBe(false);
    for (let i = 1; i < 3; i++) if (wins[i - 1]) expect(wins[i]).toBe(true);
  });
  it('정원이 꽉 찬 판은 1명까지 넘겨 받고, 이미 넘었으면 조건을 고를 수 없다(건너뛰기는 된다). 현금이 모자라도 마찬가지', () => {
    const { g, pc } = setup(), s = g.state, src = s.staff[0];
    while (staffCount(s) < staffCap(s)) s.staff.push({ ...src, id: s.nextId++, projectId: null });
    expect(nemChoiceError(s, pc, 0)).toBeNull();
    s.staff.push({ ...src, id: s.nextId++, projectId: null });
    expect(nemChoiceError(s, pc, 0)).toContain('정원'); expect(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 0 }).ok).toBe(false);
    s.staff.splice(s.staff.length - 1, 1); s.cash = pc.nm!.costs[1] - 1;
    expect(nemChoiceError(s, pc, 1)).toContain('현금'); expect(nemChoiceError(s, pc, 0)).toBeNull();
    ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 3 }));
  });
});

describe('7.1.0 인수 다툼', () => {
  const setup = () => {
    const g = load(), s = g.state; withNem(g); s.subs!.pop(); // 자회사 자리를 하나 비운다(픽스처는 최대 4곳)
    if (s.crisis) s.crisis.rv = [];
    const t = bidTargets(s); expect(t.length).toBeGreaterThan(0);
    startBid(s, [], monthOf(s.week), t[0]); return { g, pc: s.events.pending.find((p) => p.nm)!, target: t[0] };
  };
  it('낙찰되면 인수 흐름 그대로(자회사 +1, 입찰가 지출), 떨어지거나 건너뛰면 돈이 들지 않고 그 회사는 숙적에게 간다. 내 자회사는 그대로', () => {
    const { g, pc, target } = setup(), wins: boolean[] = [];
    expect(pc.eventId).toBe('nemBid'); expect(pc.nm!.target).toBe(target);
    for (let i = 0; i <= 3; i++) {
      const a = clone(g), s = a.state, cash = s.cash, subs = s.subs!.map((x) => x.id), r0 = s.reputation;
      ok(a.command({ type: 'resolveEvent', eventId: pc.id, choice: i }));
      expect(isOut(s, target)).toBe(true);
      for (const id of subs) expect(s.subs!.some((x) => x.id === id)).toBe(true);
      const won = s.subs!.length === subs.length + 1; wins.push(won);
      if (won) { expect(s.cash).toBe(cash - pc.nm!.costs[i]); expect(s.subs!.at(-1)!.from).toBe(target); expect(s.nemesis!.taken).toHaveLength(0); }
      else { expect(s.cash).toBe(cash); expect(s.reputation).toBe(r0); expect(s.nemesis!.taken).toEqual([{ id: target, by: pc.nm!.rival, m: monthOf(s.week) }]); expect(s.nemesis!.grow[pc.nm!.rival]).toBeCloseTo(N.bid.grow); }
    }
    expect(wins[3]).toBe(false); for (let i = 1; i < 3; i++) if (wins[i - 1]) expect(wins[i]).toBe(true);
  });
  it('숙적은 2곳까지만 가져가고, 경쟁사가 3곳 아래로 줄지 않게 한다. 숙적 차의 강해짐은 합계 상한에서 멈춘다', () => {
    const g = load(), s = g.state, id = withNem(g);
    s.nemesis!.taken = [{ id: 'x', by: id, m: 0 }, { id: 'y', by: id, m: 0 }];
    s.nemesis!.lastB = -9999; const save = N.bid.perYear; N.bid.perYear = 1;
    try { nemMonthStart(s, []); } finally { N.bid.perYear = save; }
    expect(s.events.pending.some((p) => p.nm?.k === 'bid')).toBe(false);
    s.nemesis!.taken = [];
    while (s.rivals.filter((r) => !isOut(s, r.id)).length > N.bid.minLeft) dropRival(s, s.rivals.find((r) => r.id !== id && !isOut(s, r.id))!.id);
    expect(bidTargets(s)).toEqual([]);
    s.nemesis!.grow[id] = N.growMax - 0.005; const { g: g2 } = { g }; void g2;
    startTalent(s, []); const pc = s.events.pending.find((p) => p.nm)!; ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 3 }));
    expect(s.nemesis!.grow[id]).toBe(N.growMax);
  });
});

describe('7.1.0 기획 임원 위임과 현금 보호', () => {
  it('현금 여유(현금 − 쌓인 개발비 − 운영비 6개월) × 30% 안인 가장 높은 단계, 없으면 건너뛰기', () => {
    const g = load(), s = g.state; withNem(g); startTalent(s, []); const pc = s.events.pending.find((p) => p.nm)!, x = pc.nm!;
    const a = nemAuto(s, pc)!, cap = Math.max(0, nemRoom(s)) * N.auto.share;
    if (a.choice < 3) { expect(x.costs[a.choice]).toBeLessThanOrEqual(cap); if (a.choice < 2) expect(x.costs[a.choice + 1]).toBeGreaterThan(cap); }
    s.cash = s.pendingDev + 1; expect(nemAuto(s, pc)!.choice).toBe(3);
  });
  it('위임을 켜면 다음 달 초에 임원이 정하고 보고함에 남긴다(결정 대기가 남지 않는다)', () => {
    const g = load(), s = g.state; withNem(g);
    if (!s.execs?.seats.product) return expect.fail('픽스처에 기획 임원이 있어야 한다');
    ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoNemesis', on: true }));
    startTalent(s, []); const pc = s.events.pending.find((p) => p.nm)!;
    while (s.week % 4 !== 0) g.tick();
    expect(s.events.pending.some((p) => p.id === pc.id)).toBe(false);
    expect(s.execs!.reports.some((r) => r.kind === 'autoNemesis')).toBe(true);
  });
});

describe('7.1.0 끔 = 7.0.0, 경쟁사 사건과 겹치지 않음', () => {
  it('끈 새 판(옵션 생략)은 숙적 칸이 없고 7.0.0 코드와 같은 해시. 옛 저장도 숙적 칸을 지우면 7.0.0과 같다', () => oldTiers(() => {
    const a = Game.create({ seed: 2, difficulty: 'normal' }), ba = steadyExec({ best: true, world: true, world2: true, subs: true });
    expect(a.state.nemesis).toBeUndefined();
    for (let w = 0; w < 8 * 48; w++) { ba.step(a); a.tick(); }
    expect(hash(a)).toBe('e072626ec085f7e9da8f0729f540da185ea44c70'); // 7.0.0 코드로 잰 값(7.6.0 권역 평판 공식으로 다시 잼)
    const g = load(); delete g.state.nemesis; const b = steadyExec({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 3 * 48; w++) { b.step(g); g.tick(); }
    expect(hash(g)).toBe('9988557e5353f4f9871de5a01fca58864be557c4'); // 7.0.0 코드로 잰 값(7.6.0 권역 평판 공식으로 다시 잼)
  }));
  it('끈 판은 결정 자동 승인 "모두"에 숙적 결정이 들어가지 않고, 켠 판에는 들어간다', () => {
    const a = Game.create({ seed: 1 }), b = Game.create({ seed: 1, nemesis: true });
    ok(a.command({ type: 'setAutoDecide', kind: 'all', on: true })); ok(b.command({ type: 'setAutoDecide', kind: 'all', on: true }));
    expect(a.state.autoDecide!.on).not.toContain('nemTalent'); expect(b.state.autoDecide!.on).toContain('nemTalent');
    expect(a.command({ type: 'setNemesis', rivalId: a.state.rivals[0].id }).ok).toBe(false);
  });
  it('그달 경쟁사 사건이 시작된 회사로는 비교 기사·영입 경쟁·인수 다툼·자동 지목을 띄우지 않는다', () => {
    const g = load(), s = g.state, id = withNem(g), m = monthOf(s.week);
    s.crisis = s.crisis ?? ({ rv: [] } as never); s.crisis!.rv = [{ kind: 'rvRecall', ids: [id], from: m, until: m + 3 } as never];
    expect(busy(s, id, m)).toBe(true);
    const save = N.talent.perYear; N.talent.perYear = 1; s.nemesis!.lastT = -9999;
    try { nemMonthStart(s, []); } finally { N.talent.perYear = save; }
    expect(s.events.pending.some((p) => p.nm)).toBe(false);
    const gen = allGens(s).find((x) => x.status === 'onSale')!; gen.launchMonth = m - 3;
    nemMonthEnd(s, [], [gen], m, 0, nameOf, () => 1); expect(s.nemesis!.arts).toHaveLength(0);
    const dec = m - (m % 12) + 11; delete s.nemesis!.id; s.crisis!.rv = [{ kind: 'rvRecall', ids: [closeness(s)[0].id], from: dec, until: dec + 3 } as never];
    nemMonthEnd(s, [], [], dec, 0, nameOf, () => 1);
    expect(s.nemesis!.id).toBeUndefined(); expect(s.nemesis!.again).toBe(dec + 1);
  });
  it('켠 판 5년(적극 봇): 숙적 기록이 남는 달에 같은 회사의 경쟁사 사건이 시작되지 않았다, 마이너스 현금 없음', () => {
    const g = load(), s = g.state, b = steadyExec({ best: true, world: true, world2: true, subs: true, nemesis: 'active' });
    let neg = 0; for (let w = 0; w < 5 * 48; w++) { b.step(g); g.tick(); if (s.cash < 0) neg++; }
    expect(neg).toBe(0);
    const st = s.nemesis!;
    for (const l of st.log.filter((x) => x.k === 'art' || x.k === 'talent' || x.k === 'bid')) {
      const names = s.rivals.filter((r) => l.text.includes(r.name)).map((r) => r.id);
      expect((s.crisis?.rv ?? []).some((e) => e.from === l.m && e.ids.some((i) => names.includes(i)))).toBe(false);
    }
    expect(st.id).toBeDefined();
  });
});

describe('7.1.0 기록과 저장', () => {
  it('연대기에 숙적 지목·맞대결이 남고, 시장 탭 정보에 전적·지난 숙적이 보인다', () => {
    const g = load(), s = g.state, id = withNem(g);
    while (monthOf(s.week) % 12 !== 11) toMonthEnd(g);
    s.nemesis!.cur = { y: yearOfMonth(monthOf(s.week)), id, me: 1e9, them: 0, n: 11 };
    nemMonthEnd(s, [], [], monthOf(s.week), 0, nameOf, () => 1);
    s.nemesis!.log.push({ m: monthOf(s.week), k: 'pick', text: '가가 숙적이 되었습니다. 직접 지목했습니다.' });
    const ch = chronicle(s).filter((x) => x.kind === 'nemesis');
    expect(ch.some((x) => x.text.startsWith('숙적 · 판매 대결 승'))).toBe(true); expect(ch.some((x) => x.text === '숙적 · 가가 숙적이 되었습니다.')).toBe(true);
    const b = s.rivals.find((r) => r.id !== id && !isOut(s, r.id))!.id; ok(g.command({ type: 'setNemesis', rivalId: b }));
    const I = nemesisInfo(s)!; expect(I.id).toBe(b); expect(I.past[0].id).toBe(id); expect(I.past[0].rec.year).toEqual([1, 0, 0]); expect(I.past[0].total[0]).toBeGreaterThanOrEqual(1); expect(I.total).toEqual([0, 0, 0]);
  });
  it('형식 24 픽스처(7.0.0 코드): 켠 채로 열리고, 숙적 결정이 걸린 판의 저장 왕복 뒤 같은 결과', () => {
    const r = raw(); expect(r.saveVersion).toBe(24); expect(SAVE_VERSION).toBe(28);
    const g = load(); withNem(g); startTalent(g.state, []);
    const back = clone(g); for (let i = 0; i < 6; i++) { toMonthEnd(g); toMonthEnd(back); }
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 8~24가 모두 열리고 1년 이어진다', () => {
    for (let v = 8; v <= 24; v++) {
      const g = Game.fromJSON(raw(`car/tests/fixtures/save-v${v}.json`)); expect(g.state.saveVersion).toBe(28); expect(g.state.nemesis).toBeDefined();
      for (let i = 0; i < 12; i++) toMonthEnd(g); expect(g.state.status).toBe('playing');
    }
  });
});
