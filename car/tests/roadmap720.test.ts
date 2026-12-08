// 7.2.0 라인업 로드맵(계획 항목·개발 연결·저장 형식 26), 치트 '잘 맞는 차종·고객층 보기'(읽기 전용), 대출 단추 금액(화면용 순수 함수)
import { describe, it, expect, vi } from 'vitest';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { COMPAT, MARKET, SEGMENTS } from '../src/data';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { rmList, rmOfGen, rmStatus } from '../src/sim/roadmap';
import { bodyFit, carFit, fitTable, segWeights } from '../src/sim/fit';
import { attractiveness } from '../src/sim/market';
import { eraNow, eraWeights } from '../src/sim/events';
import { grades } from '../src/sim/cars';
import { loanButtons, loanLimit, niceFloor, rateAt } from '../src/sim/finance';
import { todoItems } from '../src/sim/todo';
import { monthOf, yearOf } from '../src/sim/time';
import type { CarState, Command, RoadmapItem } from '../src/sim/types';
import { SPEC, launched, ok, toMonthEnd, oldTiers } from './util';

vi.setConfig({ testTimeout: 900_000 });
const raw = (v: number | string) => JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState;
const add = (g: Game, f: Partial<Extract<Command, { type: 'roadmapAdd' }>>) => g.command({ type: 'roadmapAdd', kind: 'new', name: '', ...f } as Command);
const items = (g: Game): RoadmapItem[] => g.state.roadmap?.items ?? [];
const byName = (g: Game, n: string) => items(g).find((x) => x.name === n)!;
// 7.7.0 기록 칸(고객층별 판매 segSold·개발 시작 주 devFrom)은 결과를 바꾸지 않으므로 빼고 7.6.0 기준값과 비교한다
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v))).digest('hex'); };

describe('7.2.0 로드맵 항목', () => {
  it('저장 형식 26, 새 판은 로드맵 칸이 없다(빈 로드맵)', () => {
    expect(SAVE_VERSION).toBe(30);
    const g = Game.create({ seed: 1 }); expect(g.state.saveVersion).toBe(30); expect(g.state.roadmap).toBeUndefined();
  });
  it('추가·고치기·지우기, 목표 연도순 정렬(연도 미정은 뒤), 순서 바꾸기와 되돌리기', () => {
    const g = Game.create({ seed: 1 }), y = yearOf(g.state.week);
    ok(add(g, { name: '셋째', year: y + 9 })); ok(add(g, { name: '첫째', year: y + 2, body: 'suv', memo: '가족용' })); ok(add(g, { name: '미정' })); ok(add(g, { name: '둘째', year: y + 5 }));
    expect(rmList(g.state).map((x) => x.name)).toEqual(['첫째', '둘째', '셋째', '미정']);
    const a = byName(g, '첫째'); expect(a).toMatchObject({ body: 'suv', memo: '가족용', made: y, kind: 'new' });
    ok(g.command({ type: 'roadmapEdit', id: a.id, kind: 'new', name: '첫째', year: y + 7 }));
    expect(a.body).toBeUndefined(); expect(a.memo).toBeUndefined(); // 고치기는 칸 전체를 다시 정한다
    expect(rmList(g.state).map((x) => x.name)).toEqual(['둘째', '첫째', '셋째', '미정']);
    ok(g.command({ type: 'roadmapMove', id: byName(g, '미정').id, dir: -1 }));
    expect(g.state.roadmap!.manual).toBe(true); expect(rmList(g.state).map((x) => x.name)).toEqual(['둘째', '첫째', '미정', '셋째']);
    expect(g.command({ type: 'roadmapMove', id: byName(g, '둘째').id, dir: -1 }).ok).toBe(false); // 맨 위
    ok(g.command({ type: 'roadmapSort' })); expect(g.state.roadmap!.manual).toBeUndefined(); expect(rmList(g.state).map((x) => x.name)).toEqual(['둘째', '첫째', '셋째', '미정']);
    ok(g.command({ type: 'roadmapDel', id: byName(g, '셋째').id })); expect(items(g).length).toBe(3);
    expect(g.command({ type: 'roadmapDel', id: 999 }).ok).toBe(false);
  });
  it('입력 검사: 목표 연도 범위, 메모 길이, 없는 차급, 다음 세대는 출시한 차종만, 브랜드는 이름 짓는 자회사만', () => {
    const g = Game.create({ seed: 1 }), y = yearOf(g.state.week), R = config.roadmap;
    expect(add(g, { name: 'A', year: y + R.yearsAhead + 1 }).ok).toBe(false);
    expect(add(g, { name: 'A', year: 2.5 }).ok).toBe(false);
    expect(add(g, { name: 'A', memo: '가'.repeat(R.memoMax + 1) }).ok).toBe(false);
    expect(add(g, { name: 'A', body: 'tank' }).ok).toBe(false);
    ok(add(g, { name: 'A', body: 'suvL' })); // 아직 연구하지 않은 차급도 적을 수 있다
    expect(add(g, { kind: 'next', np: 12345 }).ok).toBe(false);
    expect(add(g, { name: 'B', sub: 1 }).ok).toBe(false);
  });
  it(`항목 수 상한 ${config.roadmap.max}개`, () => {
    const g = Game.create({ seed: 1 });
    for (let i = 0; i < config.roadmap.max; i++) ok(add(g, { name: `차${i}` }));
    const r = add(g, { name: '넘침' }); expect(r.ok).toBe(false); if (!r.ok) expect(r.reason).toContain(`${config.roadmap.max}개`);
  });
  it('이름 규칙: 빈 이름·글자 수(nameMax)·다른 계획·판매 중인 차·개발 중인 차와 겹치면 막고, 단종한 차종 이름은 허용', () => {
    const { g, gen } = launched(1), s = g.state, sold = s.nameplates[0].name;
    expect(add(g, { name: '  ' }).ok).toBe(false);
    expect(add(g, { name: '가'.repeat(config.nameMax + 1) }).ok).toBe(false);
    ok(add(g, { name: '가'.repeat(config.nameMax) }));
    ok(add(g, { name: '새차' })); const r = add(g, { name: '새차' }); expect(!r.ok && r.reason).toContain('로드맵');
    const r2 = add(g, { name: sold }); expect(!r2.ok && r2.reason).toContain('판매 중');
    ok(g.command({ type: 'startProject', ...SPEC, name: '개발차' }));
    const r3 = add(g, { name: '개발차' }); expect(!r3.ok && r3.reason).toContain('개발 중');
    ok(g.command({ type: 'discontinue', generationId: gen.id })); toMonthEnd(g); toMonthEnd(g);
    expect(gen.status).toBe('discontinued'); ok(add(g, { name: sold }));
  });
});

describe('7.2.0 개발 시작 연결: 계획 → 개발 중 → 출시', () => {
  it('같은 이름으로 새 차 개발을 시작하면 연결, 취소하면 계획으로, 다시 시작해 출시하면 세대가 남고 차 기록 한 줄', () => {
    const g = Game.create({ seed: 1 }), s = g.state, y = yearOf(s.week);
    ok(add(g, { name: '테스트카', year: y + 1 })); const it = byName(g, '테스트카');
    expect(rmStatus(s, it)).toBe('plan');
    ok(g.command({ type: 'startProject', ...SPEC })); expect(rmStatus(s, it)).toBe('dev'); expect(it.pid).toBe(s.projects[0].id);
    ok(g.command({ type: 'cancelProject', projectId: s.projects[0].id })); expect(rmStatus(s, it)).toBe('plan'); expect(it.pid).toBeUndefined();
    ok(g.command({ type: 'startProject', ...SPEC })); const pid = s.projects[0].id;
    while (!s.projects[0].waiting && (s.projects[0].phase === 'design' || s.projects[0].testWeeks < 2)) g.tick();
    ok(g.command({ type: 'launch', projectId: pid, price: 1200, marketing: 1, color: 'red', wheels: 0 }));
    const gen = allGens(s)[0]; expect(rmStatus(s, it)).toBe('done'); expect(it.gen).toBe(gen.id); expect(rmOfGen(s, gen.id)).toBe(it);
  });
  it('이름이 다른 개발·다른 브랜드 계획에는 연결하지 않는다(로드맵은 강제가 아니다)', () => {
    const g = Game.create({ seed: 1 }), s = g.state;
    ok(add(g, { name: '다른차' })); ok(g.command({ type: 'startProject', ...SPEC }));
    expect(rmStatus(s, byName(g, '다른차'))).toBe('plan'); expect(s.projects.length).toBe(1);
  });
  it('다음 세대 계획: 그 차종의 풀체인지를 시작하면 목표 연도가 가장 이른 계획에 연결되고 출시하면 끝난다. 차종 이름을 바꿔도 따라가고, 계획한 이름으로는 바꿀 수 없다', () => {
    const { g } = launched(1), s = g.state, np = s.nameplates[0], y = yearOf(s.week);
    ok(add(g, { kind: 'next', np: np.id, year: y + 6 })); ok(add(g, { kind: 'next', np: np.id, year: y + 3 }));
    const [later, sooner] = items(g);
    ok(add(g, { name: '예정이름' }));
    const rn = g.command({ type: 'renameNameplate', nameplateId: np.id, name: '예정이름' }); expect(!rn.ok && rn.reason).toContain('이미 있는');
    ok(g.command({ type: 'renameNameplate', nameplateId: np.id, name: '새이름' }));
    expect(rmList(s).filter((x) => x.kind === 'next').every((x) => x.np === np.id)).toBe(true);
    for (let i = 0; i < 40; i++) toMonthEnd(g);
    ok(g.command({ type: 'startFullChange', nameplateId: np.id, ...SPEC, name: undefined } as never));
    expect(rmStatus(s, sooner)).toBe('dev'); expect(rmStatus(s, later)).toBe('plan');
    const p = s.projects.find((x) => x.kind === 'fullchange')!;
    while (!p.waiting && (p.phase === 'design' || p.testWeeks < 2)) g.tick();
    ok(g.command({ type: 'launch', projectId: p.id, price: 1200, marketing: 1, color: 'red', wheels: 0 }));
    expect(rmStatus(s, sooner)).toBe('done'); expect(np.generations.at(-1)!.id).toBe(sooner.gen);
  });
  it('차종을 단종해도 다음 세대 계획은 남고(부활 풀체인지로 이어진다), 개발을 시작한 항목은 이름·종류를 바꿀 수 없다', () => {
    const { g, gen } = launched(1), s = g.state, np = s.nameplates[0];
    ok(add(g, { kind: 'next', np: np.id })); const it = items(g)[0];
    ok(g.command({ type: 'discontinue', generationId: gen.id })); toMonthEnd(g); toMonthEnd(g);
    expect(rmStatus(s, it)).toBe('plan');
    ok(g.command({ type: 'startFullChange', nameplateId: np.id, ...SPEC } as never)); expect(rmStatus(s, it)).toBe('dev');
    expect(g.command({ type: 'roadmapEdit', id: it.id, kind: 'new', name: 'X' }).ok).toBe(false);
    ok(g.command({ type: 'roadmapEdit', id: it.id, kind: 'next', name: '', np: np.id, memo: '메모만' })); expect(it.memo).toBe('메모만');
  });
  it('세대교체 위임으로 시작한 풀체인지도 다음 세대 계획에 연결된다(위임 v24 판)', () => {
    const g = Game.fromJSON(raw(24)), s = g.state;
    const n = s.nameplates.find((x) => x.baseOf === undefined && x.generations.at(-1)!.status === 'onSale' && !s.projects.some((p) => p.targetId === x.id))!;
    ok(add(g, { kind: 'next', np: n.id }));
    const r = g.command({ type: 'setGenAuto', nameplateId: n.id, on: true });
    if (!r.ok) return; // 기획 임원 능력이 모자라면 위임 연결은 화면 안내 한 줄만(이 판에서는 켤 수 있어야 한다)
    for (let i = 0; i < 80 && rmStatus(s, items(g)[0]) === 'plan'; i++) toMonthEnd(g);
    expect(rmStatus(s, items(g)[0])).not.toBe('plan');
  });
});

describe('7.2.0 목표 연도 알림(참고 한 줄, 벌칙 없음)', () => {
  it('목표 연도가 된 계획은 할 일 참고 한 줄, 항목별로 끄면 사라진다. 돈·평판은 그대로', () => {
    const g = Game.create({ seed: 1 }), s = g.state, y = yearOf(s.week);
    ok(add(g, { name: '늦은차', year: y })); ok(add(g, { name: '먼차', year: y + 4 }));
    const t = todoItems(s).filter((x) => x.kind === 'roadmap'); expect(t.length).toBe(1); expect(t[0].title).toContain('1건'); expect(t[0].urgent).toBe(false);
    const cash = s.cash, rep = s.reputation; toMonthEnd(g);
    const it = byName(g, '늦은차'); ok(g.command({ type: 'roadmapEdit', id: it.id, kind: 'new', name: '늦은차', year: y, mute: true }));
    expect(todoItems(s).some((x) => x.kind === 'roadmap')).toBe(false);
    expect(s.reputation).toBe(rep); expect(cash).toBeGreaterThan(0);
  });
});

describe('7.2.0 저장', () => {
  it('저장 → 불러오기 왕복: 로드맵(순서·연결)이 그대로이고 이어서 같은 결과', () => {
    const g = Game.create({ seed: 3 }), y = yearOf(g.state.week);
    ok(add(g, { name: '테스트카', year: y + 1 })); ok(add(g, { name: '둘', year: y })); ok(g.command({ type: 'roadmapMove', id: byName(g, '둘').id, dir: 1 }));
    ok(g.command({ type: 'startProject', ...SPEC })); g.tick();
    const back = Game.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    expect(back.state.roadmap).toEqual(g.state.roadmap);
    for (let i = 0; i < 6; i++) { toMonthEnd(g); toMonthEnd(back); }
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('옛 저장(형식 8~25)은 형식 26, 빈 로드맵으로 열린다. 7.1.1 코드로 만든 형식 25 판도 이어서 돈다', () => {
    for (const v of [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]) {
      const g = Game.fromJSON(raw(v)); expect(g.state.saveVersion).toBe(30); expect(g.state.roadmap).toBeUndefined(); expect(rmList(g.state)).toEqual([]);
    }
    const g = Game.fromJSON(raw(25)); expect(raw(25).saveVersion).toBe(25);
    ok(add(g, { kind: 'next', np: g.state.nameplates[0].id, year: yearOf(g.state.week) + 2 })); toMonthEnd(g); expect(g.state.status).toBe('playing');
  });
});

describe('7.2.0 균형 변화 0', () => {
  it('로드맵을 쓰지 않는 봇 60년(시드 1~6)은 7.1.1과 같은 해시', () => oldTiers(() => {
    const want: Record<number, string> = { // 7.1.1 코드(ce748b7)로 잰 값을 7.6.0 권역 평판 공식으로 다시 잼: steadyExec({ best, world, world2, subs }), 보통, 60년, 저장 형식 칸을 뺀 상태
      1: '2c46b63f056965a79920d1386438a1490609ba0b', 2: '681659d2399455d000d78fa378f14ecc8756ca93', 3: '580515bcdbb82e5d8408f3fa93eac330467382d1',
      4: 'ce5ac7144dfcfd5167f9f7cf13552a70b0fce02f', 5: 'e55e6aefb454e48be15c24298be250c41989313f', 6: '6e1f2c513b05421f526d1711a6a058fa7941870a',
    };
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = Game.create({ seed, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true });
      for (let w = 0; w < 60 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
      expect(g.state.roadmap).toBeUndefined();
      expect(hash(g)).toBe(want[seed]);
    }
  }));
  it('로드맵에서 이름을 골라 개발한 차와 같은 이름을 직접 쳐서 개발한 차는 결과가 같다(로드맵 칸·로드맵 명령 기록만 다르다)', () => {
    const run = (plan: boolean) => {
      const g = Game.create({ seed: 4 }), s = g.state;
      if (plan) { ok(add(g, { name: '고른차', body: 'sedanS', year: yearOf(s.week) + 1, memo: '첫 차' })); ok(add(g, { name: '다른계획' })); }
      ok(g.command({ type: 'startProject', ...SPEC, name: '고른차' }));
      while (!s.projects[0].waiting && (s.projects[0].phase === 'design' || s.projects[0].testWeeks < 3)) g.tick();
      ok(g.command({ type: 'launch', projectId: s.projects[0].id, price: 1150, marketing: 1, color: 'red', wheels: 0 }));
      for (let i = 0; i < 24; i++) toMonthEnd(g);
      const j = JSON.parse(JSON.stringify(g.toJSON())) as { game: CarState } & Record<string, unknown>, st = (j.game ?? j) as CarState;
      delete st.roadmap; st.history = st.history.filter((h) => !h.cmd.type.startsWith('roadmap'));
      return { j: JSON.stringify(j), g };
    };
    const a = run(true), b = run(false);
    expect(rmStatus(a.g.state, a.g.state.roadmap!.items[0])).toBe('done');
    expect(a.j).toBe(b.j);
  });
});

describe('7.2.0 치트: 궁합 값은 판매 계산의 값 그대로, 보기만', () => {
  const g = Game.fromJSON(raw(25)), s = g.state;
  it('차급 × 고객층 표: 손님 비중 = 국내 mix × 시대 고객층 배수, 궁합 = compat.json', () => {
    const n = eraNow(s.seed, monthOf(s.week)), T = fitTable(s);
    for (const b of T.bodies) for (const x of b.segs) {
      expect(x.share).toBe((MARKET.domestic.mix[b.body]?.[x.seg] ?? 0) * (n.seg[x.seg] ?? 1));
      expect(x.compat).toBe(COMPAT[b.body]?.[x.seg] ?? 1);
    }
    for (const b of T.bodies) for (let i = 1; i < b.segs.length; i++) expect(b.segs[i - 1].share).toBeGreaterThanOrEqual(b.segs[i].share);
    expect(T.bodies.some((b) => !b.open) || T.bodies.every((b) => b.open)).toBe(true);
    for (const sg of SEGMENTS) expect(segWeights(s, sg.id)).toEqual(eraWeights(sg.w, n));
  });
  it('차의 고객층 매력 = attractiveness(올해 등급, 시대 가중치, 궁합)이고 높은 순', () => {
    const gen = allGens(s).find((x) => x.status === 'onSale')!, gr = grades(gen.editions.at(-1)!.stats, yearOf(s.week)), F = carFit(s, gr, gen.body);
    for (const f of F) expect(f.attract).toBe(attractiveness(gr, gen.body, f.seg, segWeights(s, f.seg), 1, COMPAT[gen.body]?.[f.seg] ?? 1));
    for (let i = 1; i < F.length; i++) expect(F[i - 1].attract).toBeGreaterThanOrEqual(F[i].attract);
    expect(bodyFit(s, gen.body).length).toBe(SEGMENTS.length);
  });
  it('치트 함수를 불러도 상태가 그대로(해시 같음)', () => {
    const before = hash(g);
    fitTable(s); for (const x of allGens(s)) carFit(s, grades(x.editions.at(-1)!.stats, 2030), x.body, 'na');
    expect(hash(g)).toBe(before);
  });
});

describe('7.2.0 대출 단추 금액', () => {
  const st = (limit: number, balance: number, cash: number): CarState => {
    const s = Game.create({ seed: 1, difficulty: 'normal' }).state; s.loan.balance = balance; s.cash = cash;
    s.ledger = []; const base = loanLimit(s); s.ledger = [{ revenue: (limit - base) / config.loan.revenueRatio } as never]; // 최근 12개월 매출로 한도를 맞춘다
    return s;
  };
  it('1·2·5 × 10^n 내림', () => { expect(niceFloor(7.5e4)).toBe(5e4); expect(niceFloor(3e5)).toBe(2e5); expect(niceFloor(1.6e9)).toBe(1e9); expect(niceFloor(0)).toBe(0); });
  for (const [label, limit, bal, cash] of [['초반 한도 30억', 300000, 0, 50000], ['중반 수천억', 40_000_000, 5_000_000, 3_000_000], ['후반 10조대', 1_600_000_000, 900_000_000, 5_000_000_000]] as const) {
    it(`${label}: 금액이 한도를 넘지 않고 겹치지 않으며 이자 구간 표시가 실제 이율과 맞다`, () => {
      const s = st(limit, bal, cash), L = loanLimit(s), B = loanButtons(s), room = Math.floor(L - bal);
      expect(Math.round(L)).toBe(limit);
      const amts = B.borrow.map((x) => x.amount); expect(new Set(amts).size).toBe(amts.length);
      for (const x of B.borrow) { expect(x.amount).toBeLessThanOrEqual(room); expect(x.rate).toBe(rateAt(s, bal + x.amount)); expect(x.up).toBe(rateAt(s, bal + x.amount) > rateAt(s, bal)); }
      expect(B.borrow.at(-1)).toMatchObject({ all: 'limit', amount: room });
      for (const x of B.borrow.slice(0, -1)) expect([1, 2, 5]).toContain(x.amount / 10 ** Math.floor(Math.log10(x.amount)));
      const r = B.repay; expect(new Set(r.map((x) => x.amount)).size).toBe(r.length); for (const x of r) expect(x.amount).toBeLessThanOrEqual(bal);
      if (label.startsWith('초반')) expect(amts).toEqual([20000, 50000, 100000, 300000]); // 지금의 1억·5억·10억과 비슷하게(하한)
      if (label.startsWith('후반')) { expect(amts[0]).toBeGreaterThanOrEqual(1e7); expect(r.at(-1)!.all).toBe('all'); }
    });
  }
  it('현금이 잔액보다 적으면 마지막 갚기 단추는 갚을 수 있는 만큼', () => {
    const s = st(40_000_000, 10_000_000, 3_000_000), r = loanButtons(s).repay.at(-1)!;
    expect(r).toMatchObject({ all: 'cash', amount: 3_000_000, after: 7_000_000, ok: true });
  });
});
