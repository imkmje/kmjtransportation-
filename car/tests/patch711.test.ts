// 7.1.1 버그 수정: 모빌리티 현금 보호(마이너스 현금 달에는 새 차를 사지 않음), 신차 공개 표어가 점수와 어긋남,
// 사전 계약 어림이 출시 때 실제 계산과 다른 입력을 씀. 저장 형식 25 그대로
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import * as Q from '../src/sim/queries';
import { mobPlan } from '../src/sim/mobility';
import { sizeError, unveilSlogan, venueError } from '../src/sim/unveil';
import { landBuilding, landOpenError } from '../src/sim/landmark';
import { bidTargets, closeness, nemAuto, nemChoiceError, startBid, startTalent } from '../src/sim/nemesis';
import { dropRival } from '../src/sim/rivalry';
import { hqUpgradeError, staffCap, staffCount } from '../src/sim/company';
import { monthlyFixed } from '../src/sim/execs';
import { steadyExec } from '../src/sim/bots';
import { hash01 } from '../src/sim/rng';
import { monthOf } from '../src/sim/time';
import type { CarState, Generation } from '../src/sim/types';
import { ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 600_000 });
const raw = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
const newest = (s: CarState): Generation => allGens(s).sort((a, b) => b.id - a.id)[0];

describe('7.1.1 모빌리티 현금 보호', () => {
  it('저장 형식은 7.1.1에서 25 그대로(7.2.0에서 26)', () => expect(SAVE_VERSION).toBe(26));
  /** 리스 사업을 반쯤 채우고, 이용료가 아주 큰 상태(이용료로 차 값을 메워 현금 보호 계산을 통과하던 경우) */
  const rich = () => {
    const g = Game.fromJSON(raw('car/tests/fixtures/save-v21.json')), s = g.state;
    ok(g.command({ type: 'mobSet', biz: 'lease', region: 'domestic', size: 2 })); months(g, 2);
    const x = s.mob!.u.lease.domestic; x.n = 8000; x.val = 1e9; s.pendingDev = 0;
    return { g, s };
  };
  it('결산 뒤 현금이 마이너스인 달에는 이용료가 커도 새 차를 사지 않는다(운영은 그대로)', () => {
    const a = rich(); a.s.cash = 1e8;
    expect(mobPlan(JSON.parse(JSON.stringify(a.s)), [], monthOf(a.s.week), () => {}).length).toBe(1); // 현금이 있으면 산다
    a.s.cash = -1;
    const ev: { text: string }[] = [];
    expect(mobPlan(a.s, ev as never, monthOf(a.s.week), () => {})).toEqual([]);
    expect(ev.some((e) => e.text.includes('사업부가 차를 사지 않습니다'))).toBe(true);
    toMonthEnd(a.g); const L = a.s.ledger.at(-1)!;
    expect(L.mobUnits ?? 0).toBe(0); expect(L.mobRev ?? 0).toBeGreaterThan(0); // 이용료는 그대로 받는다
  });
  it('사면 현금이 마이너스가 되는 달에도 사지 않는다', () => {
    const a = rich(); a.s.cash = 10;
    expect(mobPlan(a.s, [], monthOf(a.s.week), () => {})).toEqual([]);
  });
});

describe('7.1.1 신차 공개 행사', () => {
  /** 6.4.0 판(2030년)에서 개발 중인 노바 11세대(풀체인지, 결함 많음)를 시험 2주 뒤 기준가로 출시 */
  const nova = (show?: { lv: number; venue?: string }) => {
    const g = Game.fromJSON(raw('car/tests/fixtures/save-v23.json'));
    for (let i = 0; i < 60; i++) { const p = g.state.projects[0]; if (p.phase === 'test' && p.testWeeks >= 2) break; g.tick(); }
    const s = g.state, p = s.projects[0], price = Math.round(Q.carBasePrice(s, p) / 10) * 10, base = Q.carBasePrice(s, p);
    const est = Q.unveilInfo(s, p, price, Q.preorderBase(s, p.id, price, 1), monthOf(s.week)).preOf(2, 'hall');
    ok(g.command({ type: 'launch', projectId: p.id, price, marketing: 1, color: 'red', wheels: 1, ...(show ? { show } : {}) }));
    return { g, s, gen: newest(s), est, base };
  };
  it('평론 1점대 차의 표어는 품질을 칭찬하지 않는 중립 문장(차급·용도)', () => {
    const { gen, base } = nova();
    expect(gen.reviewAvg).toBeLessThan(2);
    const t = unveilSlogan(gen, base);
    expect(t).not.toContain('단단한'); expect(t).not.toContain('오래 달리는');
    expect(t).toBe('중형 세단. 법인과 택시를 위한 차.');
  });
  it('평론이 좋은 차는 시승 기사의 첫 강점으로 표어를 쓴다', () => {
    const s = Game.fromJSON(raw('car/tests/fixtures/save-v23.json')).state;
    const good = allGens(s).filter((x) => x.reviewAvg >= 8 && x.segment === 'family');
    expect(good.length).toBeGreaterThan(0);
    for (const x of good) expect(unveilSlogan(x, Q.genBasePrice(s, x))).toMatch(/^가족이 함께 타는 차\. (힘 있는 주행|적게 드는 연료|넉넉한 실내|단정한 모습|단단한 만듦새|합리적인 값)\.$/);
  });
  it('사전 계약 어림은 출시 때 실제로 쓰는 값(출시 달 수명·전작의 이름값)과 같은 입력을 쓴다(6.4.0 판: 어림 623 → 실제 296이던 것)', () => {
    const { gen, est } = nova({ lv: 2, venue: 'hall' });
    expect(Math.abs(est - gen.show!.pre)).toBeLessThanOrEqual(Math.max(2, gen.show!.pre * 0.05));
  });
});

// ---------- 6. 논리 점검(6.4.0~7.1.0이 겹치는 곳) ----------
const V24 = 'car/tests/fixtures/save-v24.json'; // 7.0.0 코드로 만든 2034년 판: 본사 7등급, 본사 사옥 타워 공사 중(24개월 남음), 모빌리티·랜드마크·공개 행사 위임
const clone = (g: Game) => Game.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
const withNem = (g: Game, by: 'user' | 'auto' = 'user'): string => { const s = g.state, x = closeness(s)[0].id; Object.assign(s.nemesis!, { id: x, since: monthOf(s.week), by }); return x; };

describe('7.1.1 저장 → 불러오기 왕복', () => {
  it('랜드마크 공사 중·사전 계약 남은 몫·시승 기사 대기·숙적 영입 경쟁 결정 대기·판매 대결 진행 중인 달 중간에 저장해도 같은 결과', () => {
    const g = Game.fromJSON(raw(V24)), s = g.state; withNem(g); toMonthEnd(g);
    const gen = allGens(s).filter((x) => x.status === 'onSale').sort((a, b) => b.id - a.id)[0];
    gen.show = { lv: 1, venue: 'hq', cost: 0, pre: 900, left: 900, got: 0, by: 'user' }; gen.launchMonth = monthOf(s.week) - 1;
    startTalent(s, []); g.tick(); g.tick();
    expect(landBuilding(s)).toBe('tower'); expect(s.events.pending.some((p) => p.nm)).toBe(true);
    expect(gen.show.left).toBe(900); expect(gen.show.star).toBeUndefined(); expect(s.nemesis!.cur?.n).toBe(1);
    const back = clone(g);
    for (let i = 0; i < 14; i++) { toMonthEnd(g); toMonthEnd(back); }
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
    expect(gen.show.star).toBeDefined(); expect(s.ledger.some((e) => (e.land ?? 0) > 0)).toBe(true);
  });
});

describe('7.1.1 숙적이 빠지거나 바뀔 때 걸려 있던 결정', () => {
  it('숙적이 인수되어 빠지면 걸려 있던 영입 경쟁은 사라지고(돈·직원·숙적 성장 그대로) 다음 달 새 숙적', () => {
    const g = Game.fromJSON(raw(V24)), s = g.state, a = withNem(g); startTalent(s, []);
    const cash = s.cash, n = s.staff.length; dropRival(s, a);
    expect(s.events.pending.some((p) => p.nm)).toBe(false); expect(s.cash).toBe(cash); expect(s.staff.length).toBe(n); expect(s.nemesis!.grow).toEqual({});
    toMonthEnd(g); g.tick(); expect(s.nemesis!.id).not.toBe(a);
  });
  it('입찰 대상이 먼저 다른 길로 빠지면 걸려 있던 인수 다툼도 사라진다', () => {
    const g = Game.fromJSON(raw(V24)), s = g.state; withNem(g); s.subs!.pop(); if (s.crisis) s.crisis.rv = [];
    const t = bidTargets(s)[0]; startBid(s, [], monthOf(s.week), t); dropRival(s, t);
    expect(s.events.pending.some((p) => p.nm)).toBe(false); expect(s.nemesis!.taken).toEqual([]);
  });
  it('영입 경쟁 결정이 걸린 12월에는 연말 자동 교체를 다음 달로 미룬다(지난 숙적에게 인재가 가서 숙적이 아닌 회사가 커지던 것)', () => {
    const g = Game.fromJSON(raw(V24)), s = g.state;
    while (monthOf(s.week) % 12 !== 11) toMonthEnd(g);
    const close = closeness(s), other = close[1].id;
    Object.assign(s.nemesis!, { id: other, since: monthOf(s.week) - 60, by: 'auto', lead: { id: close[0].id, n: 5 } });
    startTalent(s, []);
    while (s.week % 4 !== 3) g.tick();
    expect(s.events.pending.some((p) => p.nm)).toBe(true);
    g.tick(); // 12월 결산 → 다음 주 결정 기한(기본: 건너뛰기)
    expect(s.nemesis!.id).toBe(other); expect(s.nemesis!.grow).toEqual({ [other]: config.nemesis.talent.grow }); // 놓친 인재는 그때의 숙적에게
    toMonthEnd(g); expect(s.nemesis!.id).toBe(close[0].id); // 결정이 끝난 다음 달 결산에 바뀐다
  });
});

describe('7.1.1 인재 영입으로 정원을 1명 넘긴 뒤', () => {
  it('넘는 동안 채용·다음 영입은 막히고, 본사 승급·해고로 자리가 나면 다시 된다', () => {
    const g = Game.fromJSON(raw(V24)), s = g.state, src = s.staff.find((x) => !x.elite)!; withNem(g);
    while (staffCount(s) < staffCap(s)) s.staff.push({ ...src, id: s.nextId++, projectId: null, name: `보충${s.nextId}` });
    startTalent(s, []); let pc = s.events.pending.find((p) => p.nm)!; s.cash = 1e10;
    const win = pc.nm!.p.findIndex((p) => hash01(s.seed, 969, pc.id) < p); expect(win).toBeGreaterThanOrEqual(0);
    ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: win }));
    expect(staffCount(s)).toBe(staffCap(s) + 1);
    expect(g.command({ type: 'postJob', role: 'engineer', tier: 1 }).ok).toBe(false);
    s.nemesis!.lastT = -9999; startTalent(s, []); pc = s.events.pending.find((p) => p.nm)!;
    expect(nemChoiceError(s, pc, 0)).toContain('정원'); expect(nemAuto(s, pc)!.choice).toBe(3);
    ok(g.command({ type: 'fire', staffId: s.staff.find((x) => !x.elite)!.id }));
    expect(staffCount(s)).toBe(staffCap(s)); expect(nemChoiceError(s, pc, 0)).toBeNull(); expect(g.command({ type: 'postJob', role: 'engineer', tier: 1 }).ok).toBe(false);
    s.reputation = 999; ok(g.command({ type: 'upgradeHQ' })); expect(s.hqLevel).toBe(8);
    expect(staffCount(s)).toBeLessThan(staffCap(s)); ok(g.command({ type: 'postJob', role: 'engineer', tier: 1 }));
  });
});

describe('7.1.1 위임 셋이 같은 달에 겹칠 때 현금 보호', () => {
  it('랜드마크·모빌리티·공개 행사·숙적 위임을 모두 켠 판을 현금이 빠듯한 상태에서 3년: 월말 마이너스 현금 0', () => {
    for (const k of [7, 9, 12]) {
      const g = Game.fromJSON(raw(V24)), s = g.state; withNem(g);
      ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoNemesis', on: true }));
      s.cash = monthlyFixed(s) * k + s.pendingDev;
      const b = steadyExec({ best: true, world: true, world2: true, subs: true, mobility: 'delegate', land: 'delegate', unveil: 'delegate', nemesis: 'delegate' });
      for (let w = 0; w < 36 * 4; w++) { b.step(g); g.tick(); }
      expect(s.ledger.filter((e) => e.cash < 0).map((e) => `${e.year}-${e.monthOfYear}`)).toEqual([]);
    }
  });
});

describe('7.1.1 시나리오와 행사·랜드마크 조건', () => {
  it("'수출 없이': 본사 5등급이어도 세계 동시 공개·해외 플래그십 전시관은 이유와 함께 막힌다", () => {
    const s = Game.create({ seed: 1, difficulty: 'normal', scenario: 'domestic' }).state;
    s.hqLevel = 8; s.reputation = 999; s.week = (2030 - 1970) * 48; s.cash = 1e9;
    expect(sizeError(s, 3, 3000)).toContain('해외에 진출할 수 없습니다'); expect(sizeError(s, 2, 3000)).toBeNull();
    expect(landOpenError(s, 'flagship')).toContain('해외에 진출할 수 없습니다'); expect(venueError(s, 'flagship')).toContain('완공');
  });
  it("'작은 회사': 본사 2등급 상한이라 대형 공개 행사·세계 동시 공개는 본사 등급 이유로 막히고, 발표회는 열 수 있다", () => {
    const s = Game.create({ seed: 1, difficulty: 'normal', scenario: 'small' }).state; s.cash = 1e8; s.hqLevel = 2;
    expect(sizeError(s, 1, 1200)).toBeNull(); expect(sizeError(s, 2, 1200)).toContain('본사 3등급'); expect(sizeError(s, 3, 1200)).toContain('본사 5등급');
    expect(hqUpgradeError(s)).toContain('2등급까지');
  });
});
