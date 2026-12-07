// 7.0.0 신차 공개 행사: 규모·장소 조건과 비용 상한, 사전 계약 가산과 이월, 첫 시승 기사(강점·약점·별점, 낮아도 벌칙 없음),
// 지난번과 같게, 기획 임원 위임과 현금 보호, 조용히 출시 = 6.4.0과 같은 결과, 기록(뉴스·차 기록·연대기·박물관), 저장 형식 24
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { steady, steadyExec } from '../src/sim/bots';
import { monthlyFixed } from '../src/sim/execs';
import { chronicle, museumItems } from '../src/sim/museum';
import { monthOf } from '../src/sim/time';
import { applyUnveil, articleMonth, bestPick, lastPick, pickError, preDeliver, preDue, sizeError, starOf, strengths, unveilCost, unveilRoom, venueError, writeArticle } from '../src/sim/unveil';
import type { CarState, GameEvent, Generation, GenShow } from '../src/sim/types';
import { devReady, ok, toMonthEnd, oldTiers } from './util';

vi.setConfig({ testTimeout: 600_000 });
const U = config.unveil;
const FIX = 'car/tests/fixtures/save-v23.json'; // 6.4.0 코드로 형식 22 픽스처를 위임 봇(랜드마크·모빌리티 위임, 8등급 봇)으로 6년 이어 돌린 2030년 판: 본사 7등급, 해외 3권역 판매 법인, 기획 임원, 브랜드 체험관 완공
const raw = (f = FIX) => JSON.parse(readFileSync(f, 'utf8')) as CarState;
const load = () => Game.fromJSON(raw());
// 7.7.0 기록 칸(고객층별 판매 segSold·개발 시작 주 devFrom)은 결과를 바꾸지 않으므로 빼고 7.6.0 기준값과 비교한다
const hash = (g: Game) => { const j = g.toJSON() as unknown as Record<string, unknown>; delete j.saveVersion; return createHash('sha1').update(JSON.stringify(j, (k, v) => (k === 'segSold' || k === 'devFrom' || k === 'ptw' ? undefined : v)).replace(/원을 (\d+)개월에 나눠/g, '원를 $1개월에 나눠')).digest('hex'); }; // 7.1.1 랜드마크 위임 보고 글의 조사('원를' → '원을')만 바꾼 것은 옛 기준값과 비교할 때 되돌린다
const launchCmd = (pid: number, show?: { lv: number; venue?: string }) => ({ type: 'launch' as const, projectId: pid, price: 1200, marketing: 1, color: 'red', wheels: 0 as const, ...(show ? { show } : {}) });
/** 첫 차를 출시한 판(같은 시드면 개발까지 같다) */
const first = (show?: { lv: number; venue?: string }) => { const { g, pid } = devReady(1, 2); const c0 = g.state.cash, r0 = g.state.reputation; ok(g.command(launchCmd(pid, show))); return { g, gen: allGens(g.state)[0], c0, r0 }; };
const latest = (s: CarState): Generation => allGens(s).filter((x) => x.status === 'onSale').sort((a, b) => b.launchMonth - a.launchMonth || b.id - a.id)[0];

describe('7.0.0 행사 규모·장소 조건과 비용', () => {
  it('창업 판: 발표회만 열 수 있고(대형은 본사 3등급, 세계 동시 공개는 5등급·판매 법인), 모터쇼는 1975년부터', () => {
    const s = Game.create({ seed: 1, difficulty: 'normal' }).state;
    expect(sizeError(s, 0, 1200)).toBeNull(); expect(sizeError(s, 1, 1200)).toBeNull();
    expect(sizeError(s, 2, 1200)).toContain('본사 3등급'); expect(sizeError(s, 3, 1200)).toContain('본사 5등급');
    expect(venueError(s, 'hq')).toBeNull(); expect(venueError(s, 'motorshow')).toContain('1975년'); expect(venueError(s, 'hall')).toContain('완공');
    s.hqLevel = 5; expect(sizeError(s, 3, 1200)).toContain('판매 법인');
  });
  it('비용 = 가격 × 규모 × 본사 등급 배수, 현금 × 상한을 넘지 않고, 내고 나서 운영비 6개월 치가 남아야 고를 수 있다', () => {
    const s = Game.create({ seed: 1, difficulty: 'normal' }).state;
    expect(unveilCost(s, 1200, 0)).toBe(0);
    s.cash = 1e9; expect(unveilCost(s, 1200, 1)).toBe(1200 * U.sizes[1].units * U.hqMult[0]);
    s.hqLevel = 4; expect(unveilCost(s, 1200, 2)).toBe(1200 * U.sizes[2].units * U.hqMult[3]);
    s.cash = 100000; expect(unveilCost(s, 1200, 1)).toBe(Math.round(100000 * U.sizes[1].cap)); // 상한
    s.cash = monthlyFixed(s) * U.reserveMonths + 10; expect(sizeError(s, 1, 1200)).toContain('운영비');
  });
  it('픽스처(2030년·7등급·판매 법인·체험관 완공): 세계 동시 공개와 체험관을 고를 수 있고, 지은 적 없는 타워는 잠김', () => {
    const s = load().state;
    for (const lv of [1, 2, 3]) expect(sizeError(s, lv, 3000)).toBeNull();
    expect(venueError(s, 'hall')).toBeNull(); expect(venueError(s, 'motorshow')).toBeNull(); expect(venueError(s, 'tower')).toContain('완공');
    expect(bestPick(s, 3000)).toEqual({ lv: 3, venue: 'motorshow' }); // 모터쇼 계약 +10%가 체험관 +5%·인지도 +3%p보다 크다
  });
  it('페이스리프트는 행사를 열 수 없다', () => {
    const s = load().state;
    expect(pickError(s, { kind: 'facelift' }, { lv: 1 }, 3000)).toContain('페이스리프트');
    expect(pickError(s, { kind: 'facelift' }, { lv: 0 }, 3000)).toBeNull();
  });
});

describe('7.0.0 출시와 사전 계약', () => {
  it('발표회로 출시하면 행사비를 내고 사전 계약·인지도·평판이 붙고 뉴스에 남는다(조용히 출시와 비교)', () => {
    const q = first(), a = first({ lv: 1 });
    expect(q.gen.show).toBeUndefined(); expect(q.g.state.unveil).toBeUndefined();
    const sh = a.gen.show!; expect(sh.lv).toBe(1); expect(sh.venue).toBe('hq'); expect(sh.pre).toBeGreaterThan(0); expect(sh.left).toBe(sh.pre);
    expect(sh.cost).toBe(unveilCost({ ...a.g.state, cash: a.c0 } as CarState, 1200, 1));
    expect(q.c0 - q.g.state.cash).toBe(0); expect(a.c0 - a.g.state.cash).toBe(sh.cost);
    expect(a.gen.awareness - q.gen.awareness).toBeCloseTo(U.sizes[1].aw, 9);
    expect(a.g.state.reputation - q.g.state.reputation).toBeCloseTo(U.sizes[1].rep, 9);
    expect(a.g.state.events.news.some((n) => n.text.startsWith('[공개 행사]') && n.text.includes('발표회') && n.text.includes(`사전 계약 ${sh.pre.toLocaleString('ko-KR')}대`))).toBe(true);
    toMonthEnd(a.g); toMonthEnd(q.g);
    const L = a.g.state.ledger.at(-1)!; expect(L.unveil).toBe(sh.cost); expect(L.cars!.find((c) => c.id === a.gen.id)!.pre).toBeGreaterThan(0);
    expect(q.g.state.ledger.at(-1)!.unveil).toBeUndefined(); expect(q.g.state.ledger.at(-1)!.cars!.some((c) => 'pre' in c)).toBe(false);
    expect(a.gen.lastDemand).toBeGreaterThan(q.gen.lastDemand); expect(a.g.state.unveil!.inv).toBeUndefined();
  });
  it('사전 계약은 spread개월에 나눠 인도하고, 생산에 막힌 몫은 다음 달로 넘기며, 기한이 지나면 정리된다(벌칙 없음)', () => {
    const g = { launchMonth: 10, show: { lv: 1, venue: 'hq', cost: 0, pre: 300, left: 300, got: 0, by: 'user' } } as unknown as Generation;
    expect(preDue(g)).toBe(100);
    expect(preDeliver(g, 100, 0.5, 10)).toBe(50); expect(g.show!.left).toBe(250); expect(preDue(g)).toBe(100); // 반만 만들면 나머지는 남는다
    expect(preDeliver(g, 100, 1, 11)).toBe(100); expect(g.show!.left).toBe(150);
    expect(preDeliver(g, 100, 0, 12)).toBe(0); expect(g.show!.left).toBe(150); // 생산 0이면 그대로 넘어간다
    preDeliver(g, 100, 0.2, 10 + U.expire - 1); expect(g.show!.left).toBe(0); expect(preDue(g)).toBe(0); // 기한
    expect(g.show!.got).toBeCloseTo(170, 9);
  });
  it('출시 첫 달들에 인도한 사전 계약 합은 사전 계약 대수와 같다(생산 여유가 있는 첫 차)', () => {
    const a = first({ lv: 1 });
    for (let i = 0; i < U.spread + 1; i++) toMonthEnd(a.g);
    const got = a.g.state.ledger.reduce((x, e) => x + (e.cars?.find((c) => c.id === a.gen.id)?.pre ?? 0), 0);
    expect(got).toBeCloseTo(a.gen.show!.pre, 6); expect(a.gen.show!.left).toBe(0);
  });
});

describe('7.0.0 첫 시승 기사', () => {
  it('강점 2개·약점 1개는 점수 순, 별점은 평론 평균의 절반(0.5 단위, 1~5)', () => {
    expect(strengths({ P: 7, E: 3, U: 6, D: 9, Q: 5, V: 4 })).toEqual({ good: ['D', 'P'], bad: 'E' });
    expect(starOf(8.2)).toBe(4); expect(starOf(7.4)).toBe(3.5); expect(starOf(1)).toBe(1); expect(starOf(10)).toBe(5);
  });
  it('출시 다음 달 결산에 기사가 나고(가상의 매체), 별점이 높으면 그 차 인지도·평판 가산', () => {
    const a = first({ lv: 1 }); toMonthEnd(a.g);
    expect(a.gen.show!.star).toBeUndefined();
    toMonthEnd(a.g);
    const sh = a.gen.show!; expect(sh.star).toBe(starOf(a.gen.reviewAvg)); expect(U.outlets).toContain(sh.out); expect(sh.am).toBe(a.gen.launchMonth + 1);
    expect(sh.art).toContain('첫 시승'); expect(a.g.state.events.news.some((n) => n.text.startsWith(`[시승 기사] ${sh.out}`))).toBe(true);
    for (const real of ['모터트렌드', '오토카', '카앤드라이버', 'Top Gear', 'Motor Trend']) expect(sh.out).not.toContain(real);
  });
  it('별점이 낮아도 벌칙 없음(인지도·평판 그대로), 높으면 (별점 − 3) × 가산', () => {
    const s = load().state, gen = latest(s), ev: GameEvent[] = [];
    const run = (avg: number) => { const g = { ...gen, reviewAvg: avg, awareness: 0.5, show: { lv: 1, venue: 'hq', cost: 0, pre: 0, left: 0, got: 0, by: 'user' } as GenShow }; const rep = articleMonth(s, ev, [g], g.launchMonth + 1, () => '시험차', () => 3000); return { g, rep }; };
    const low = run(3); expect(low.g.show!.star).toBe(1.5); expect(low.rep).toEqual([]); expect(low.g.awareness).toBe(0.5);
    const mid = run(6.4); expect(mid.g.show!.star).toBe(3); expect(mid.rep).toEqual([]); expect(mid.g.awareness).toBe(0.5);
    const hi = run(9); expect(hi.g.show!.star).toBe(4.5); expect(hi.rep[0].value).toBeCloseTo(1.5 * U.star.rep, 9); expect(hi.g.awareness).toBeCloseTo(0.5 + 1.5 * U.star.aw, 9);
    const a = writeArticle(s, gen, '시험차', 3000); expect(a.text).toMatch(/아쉬운 점은|굳이 꼽자면/);
  });
});

describe('7.0.0 지난번과 같게·위임·현금 보호', () => {
  it('지난번과 같게: 지난번 규모·장소, 지금 열 수 없으면 한 단계씩 낮추고 장소는 본사', () => {
    const s = Game.create({ seed: 1, difficulty: 'normal' }).state;
    expect(lastPick(s, 1200)).toEqual({ lv: 0 });
    s.unveil = { last: { lv: 3, venue: 'hall' }, n: 1, spent: 0 };
    expect(lastPick(s, 1200)).toEqual({ lv: 1, venue: 'hq' });
    const f = load().state; f.unveil = { last: { lv: 2, venue: 'hall' }, n: 1, spent: 0 };
    expect(lastPick(f, 3000)).toEqual({ lv: 2, venue: 'hall' });
    const a = first({ lv: 1 }); expect(a.g.state.unveil!.last).toEqual({ lv: 1, venue: 'hq' });
  });
  it('위임: 출시 때 임원이 여유의 10% 안 가장 큰 규모를 고르고 보고, 여유가 없으면 조용히 출시하고 보고', () => {
    const g = load(), s = g.state, ev: GameEvent[] = [];
    ok(g.command({ type: 'setDelegation', role: 'product', key: 'autoUnveil', on: true }));
    const gen = { ...latest(s) }; delete gen.show;
    const cap = Math.max(0, unveilRoom(s)) * U.auto.share, pick = bestPick(s, 3000, cap);
    expect(pick.lv).toBeGreaterThan(0);
    const out = applyUnveil(s, ev, gen, '시험차', 3000, undefined, () => 1000, monthOf(s.week));
    expect(gen.show!.by).toBe('auto'); expect(gen.show!.lv).toBe(pick.lv); expect(out.cost).toBeLessThanOrEqual(cap);
    expect(s.execs!.reports.some((r) => r.kind === 'autoUnveil' && r.text.includes('[공개 행사]'))).toBe(true);
    s.cash = monthlyFixed(s) * U.reserveMonths + 1000; // 여유가 거의 없다
    const g2 = { ...latest(s) }; delete g2.show;
    const o2 = applyUnveil(s, ev, g2, '시험차2', 3000, undefined, () => 1000, monthOf(s.week));
    expect(o2.cost).toBe(0); expect(g2.show).toBeUndefined(); expect(s.execs!.reports.some((r) => r.kind === 'autoUnveil' && r.text.includes('조용히 출시'))).toBe(true);
  });
  it('위임이 꺼져 있고 고르지 않으면 조용히 출시(세대교체 위임으로 저절로 나는 차도 같다)', () => {
    const s = load().state, gen = { ...latest(s) }; delete gen.show;
    const out = applyUnveil(s, [], gen, '시험차', 3000, undefined, () => 1000, monthOf(s.week));
    expect(out).toEqual({ cost: 0, rep: [] }); expect(gen.show).toBeUndefined(); expect(s.unveil).toBeUndefined();
  });
  it('직접 고를 때도 행사비를 내면 운영비 6개월 치가 남아야 한다(출시 명령이 거절, 현금 그대로)', () => {
    const { g, pid } = devReady(1, 2), s = g.state, c0 = s.cash;
    s.cash = monthlyFixed(s) * U.reserveMonths + s.pendingDev + 100;
    const r = g.command(launchCmd(pid, { lv: 1 })); expect(r.ok).toBe(false); expect((r as { reason: string }).reason).toContain('운영비');
    expect(g.state.projects.some((p) => p.id === pid)).toBe(true); s.cash = c0;
  });
});

describe('7.0.0 조용히 출시 = 6.4.0', () => {
  it('새 판: 조용히 출시하는 위임 봇 40년(시드 2)이 6.4.0과 같은 상태 해시(landmark640과 같은 기준)', () => oldTiers(() => {
    const g = Game.create({ seed: 2, difficulty: 'normal' }), b = steadyExec({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 40 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); }
    expect(g.state.unveil).toBeUndefined(); expect(allGens(g.state).some((x) => x.show)).toBe(false);
    expect(hash(g)).toBe('918946158a2c3f218f6133f2979afc5f63fc164d'); // 7.6.0 권역 평판 공식으로 다시 잼
  }));
  it('옛 저장(형식 23 픽스처)을 조용히 출시로 5년 이어 가면 6.4.0 코드와 같은 해시', () => oldTiers(() => {
    const g = load(), b = steadyExec({ best: true, world: true, world2: true, subs: true }); delete g.state.nemesis; // 7.1.0 옛 저장은 숙적 구도를 켠 채로 연다(끄면 그대로)
    for (let w = 0; w < 5 * 48; w++) { b.step(g); g.tick(); }
    expect(hash(g)).toBe('eec5fe3c98ddbd7ba1d90b3861d02049fb66eff3'); // 6.4.0 코드로 잰 값(7.6.0 권역 평판 공식으로 다시 잼)
  }));
});

describe('7.0.0 기록', () => {
  it('차 기록(박물관)과 연대기에 행사·사전 계약·시승 별점이 남는다', () => {
    const a = first({ lv: 1 }); toMonthEnd(a.g); toMonthEnd(a.g);
    const s = a.g.state, ex = museumItems(s).find((x) => x.genId === a.gen.id)!;
    expect(ex.unveil).toMatchObject({ size: '발표회', where: '본사', pre: a.gen.show!.pre, star: a.gen.show!.star, out: a.gen.show!.out });
    expect(ex.tags.some((t) => t.includes('사전 계약'))).toBe(true); expect(ex.tags.some((t) => t.startsWith('시승 별점'))).toBe(true);
    const ch = chronicle(s).filter((x) => x.kind === 'unveil');
    expect(ch.map((x) => x.text)).toEqual([expect.stringContaining('발표회(본사), 사전 계약'), expect.stringContaining('첫 시승 기사 별점')]);
  });
});

describe('7.0.0 저장 형식 24', () => {
  it('형식 23 픽스처(6.4.0 코드): 행사 없음으로 열리고, 행사를 연 판의 저장 왕복 뒤 같은 결과', () => {
    const r = raw(); expect(r.saveVersion).toBe(23); expect(SAVE_VERSION).toBe(27);
    const g = Game.fromJSON(r); expect(g.state.saveVersion).toBe(27); expect(g.state.unveil).toBeUndefined(); expect(allGens(g.state).some((x) => x.show)).toBe(false);
    const a = first({ lv: 1 }); toMonthEnd(a.g);
    const back = Game.fromJSON(a.g.toJSON()); for (let i = 0; i < 6; i++) { toMonthEnd(a.g); toMonthEnd(back); }
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(a.g.toJSON())); expect(back.state.unveil!.n).toBe(1);
  });
  it('형식 8~23이 모두 열리고 1년 이어진다', () => {
    for (let v = 8; v <= 23; v++) {
      const g = Game.fromJSON(raw(`car/tests/fixtures/save-v${v}.json`)); expect(g.state.saveVersion).toBe(27);
      for (let i = 0; i < 12; i++) toMonthEnd(g); expect(g.state.status).toBe('playing');
    }
  });
});

describe('7.0.0 결정론·마이너스 현금', () => {
  it('같은 판·같은 행사면 같은 결과', () => {
    const run = () => { const a = first({ lv: 1 }); for (let i = 0; i < 4; i++) toMonthEnd(a.g); return JSON.stringify(a.g.toJSON()); };
    expect(run()).toBe(run());
  });
  it('매번 가장 큰 행사를 여는 봇 25년(시드 1, 어려움): 파산·월말 마이너스 현금 0, 행사를 실제로 연다', () => {
    const g = Game.create({ seed: 1, difficulty: 'hard' }), b = steady({ unveil: 'max' });
    let neg = 0;
    for (let w = 0; w < 25 * 48 && g.state.status === 'playing'; w++) { b.step(g); g.tick(); if (w % 4 === 3 && g.state.cash < 0) neg++; }
    expect(g.state.status).toBe('playing'); expect(neg).toBe(0);
    const shows = allGens(g.state).filter((x) => x.show); expect(shows.length).toBeGreaterThanOrEqual(3); expect(shows.every((x) => x.show!.star !== undefined || x.launchMonth >= monthOf(g.state.week) - 1)).toBe(true);
  });
});
