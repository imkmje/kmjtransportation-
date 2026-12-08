// 5.7.0 고급 브랜드 운영: 격·희소성(생산 상한과 주문 대기)·기함·유산·플랫폼·정체성·가격과 할인·위임·저장 형식 15
import { describe, it, expect, vi, onTestFinished } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { autoIdent, capYear, flagHalo, identMult, luxCritic, luxParts, luxVol, newLux, platCap, pricePct } from '../src/sim/lux';
import { brandMonth, subPrice, subUnitCost, subPlanPreview, autoSpec } from '../src/sim/subs';
import { monthOf } from '../src/sim/time';
import type { CarState, Subsidiary } from '../src/sim/types';
import { ok, oldWorld2 } from './util';

vi.setConfig({ testTimeout: 180_000 });
const L = config.lux;
const raw = (f: string) => JSON.parse(readFileSync(`car/tests/fixtures/${f}`, 'utf8')) as CarState;
const load = (f = 'save-v14.json') => Game.fromJSON(raw(f));
const month = (g: Game, n = 1) => { for (let i = 0; i < n * 4; i++) g.tick(); };
const prem = (g: Game): Subsidiary => g.state.subs!.find((x) => x.kind === 'premium')!;
const said = (g: Game, t: string) => g.state.events.news.some((n) => n.text.includes(t));
/** 5.7.5 가산(라인업 사다리·마케팅)을 빼고 5.7.0 규칙만 비교할 때 */
const ladder0 = { ...L.ladder };
const flat575 = (p: Subsidiary) => { p.lux!.mkt = [0, 0, 0, 0]; Object.assign(L.ladder, { entry: 0, core: 0 }); };
const unflat575 = () => Object.assign(L.ladder, ladder0);

describe('5.7.0 저장 형식 15', () => {
  it('형식 14 픽스처(5.6.1로 만든 2005년 판): 15로 올라오고 고급 브랜드는 고급 격·모두 위임, 인수 브랜드(포티, 고급 성격 아님)는 운영 상태가 없다', () => {
    expect(raw('save-v14.json').saveVersion).toBe(14); expect(SAVE_VERSION).toBe(30);
    const g = load(), s = g.state, p = prem(g);
    expect(s.saveVersion).toBe(30);
    expect(p.lux).toMatchObject({ tier: L.start.tier, pts: L.start.pts, cap: null, flag: null, ident: null, price: null, disc: null, backlog: 0, her: 0 });
    expect(s.subs!.find((x) => x.kind === 'acquired')!.lux).toBeUndefined();
    expect(p.models.every((md) => md.plat === undefined)).toBe(true);
    const back = Game.fromJSON(g.toJSON()); month(g, 3); month(back, 3);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON())); // 저장 왕복 뒤 같은 결과
  });
  it('형식 8~13 픽스처도 모두 열리고 이어서 돌아간다(고급 브랜드가 있으면 운영 상태가 생긴다)', () => {
    for (const v of [8, 9, 10, 11, 12, 13]) {
      const g = load(`save-v${v}.json`); expect(g.state.saveVersion).toBe(30);
      const p = g.state.subs?.find((x) => x.kind === 'premium');
      if (p) expect(p.lux?.tier).toBe(1);
      month(g, 2); expect(g.state.status).toBe('playing');
    }
  });
  it('변환 뒤 수익: 아무것도 안 건드린 고급 브랜드의 12개월 이익이 운영 상태가 없을 때보다 작지 않다(허용 오차 0.5%), 크게 늘지도 않는다(+15% 이내)', () => {
    const a = load(), b = load();
    delete prem(b).lux; // 5.7.0 효과가 없는 비교판(5.6.1과 같은 계산)
    month(a, 12); month(b, 12);
    const pa = prem(a).months.slice(-12).reduce((x, y) => x + y.profit, 0), pb = prem(b).months.slice(-12).reduce((x, y) => x + y.profit, 0);
    expect(pb).toBeGreaterThan(0);
    expect(pa).toBeGreaterThanOrEqual(pb * 0.995);
    expect(pa).toBeLessThanOrEqual(pb * 1.15);
  });
});

describe('5.7.0 격', () => {
  it('점수·유산·격 상한을 모두 채우면 한 단계 오르고 뉴스가 난다. 격 상한(플랫폼)이 막으면 오르지 않는다', () => {
    const g = load(), p = prem(g);
    p.lux!.pts = 70; p.lux!.her = 10;
    month(g); expect(p.lux!.tier).toBe(2);
    expect(said(g, '브랜드 격이 최고급으로 올랐습니다')).toBe(true);
    p.lux!.pts = 90; p.lux!.her = 30; month(g);
    expect(platCap(p)).toBe(2); expect(p.lux!.tier).toBe(2); // 전용 플랫폼 모델이 절반이 안 된다
    for (const md of p.models) md.plat = 'own';
    expect(platCap(p)).toBe(3); month(g); expect(p.lux!.tier).toBe(3);
  });
  it('공유 범위 넓게는 격 상한을 고급으로 낮춘다(한 달에 한 단계씩 내려가고 이유가 뉴스에 나온다)', () => {
    const g = load(), p = prem(g);
    Object.assign(p.lux!, { pts: 80, her: 30, tier: 3 }); for (const md of p.models) md.plat = 'own';
    ok(g.command({ type: 'setSubShare', subId: p.id, share: 2 }));
    expect(platCap(p)).toBe(2);
    month(g); expect(p.lux!.tier).toBe(2);
    expect(said(g, '격 상한이 낮아졌습니다')).toBe(true);
  });
  it('상시 할인을 고르면 목표 점수가 깎여 격 점수가 천천히 내려가고, 문턱 − hold 아래에서 한 단계 내려간다(평판이 낮은 브랜드)', () => {
    const g = load(), p = prem(g); p.rep = 0;
    ok(g.command({ type: 'setLux', subId: p.id, key: 'disc', value: 2 }));
    p.lux!.pts = 27; // 고급 문턱 25 바로 위
    const pts0 = p.lux!.pts; month(g);
    const part = p.lux!.parts!.find((x) => x.key === 'disc')!;
    expect(part.value).toBe(L.disc.pts[2]);
    expect(p.lux!.target!).toBeLessThan(pts0); // 할인 없이 비교하면 목표가 더 높다
    let dropped = false;
    for (let i = 0; i < 60 && !dropped; i++) { month(g); dropped = p.lux!.tier === 0; }
    expect(dropped).toBe(true);
    expect(p.lux!.pts).toBeLessThan(L.pts[1] - L.hold);
    expect(said(g, '대중 고급으로 내려갔습니다')).toBe(true);
  });
  it('대중 고급으로 내려가도 이익 계산의 배수는 고급보다 나쁘지 않다(값 ×1, 수요 ×1.04)', () => {
    expect(L.price[0]).toBe(L.price[1]); expect(L.vol[0]).toBeGreaterThanOrEqual(L.vol[1]);
    for (let t = 1; t < 4; t++) { expect(L.price[t]).toBeGreaterThanOrEqual(L.price[t - 1]); expect(L.priceMax[t]).toBeGreaterThan(L.priceMax[t - 1]); }
  });
});

describe('5.7.0 희소성', () => {
  it('상한이 수요보다 낮으면 판매가 상한에서 멈추고 주문 대기가 쌓인다(대기 개월·웃돈), 대기는 달마다 leave만큼 떠난다', () => {
    const g = load(), p = prem(g), d = p.months.at(-1)!.demand;
    p.lux!.prod = 'manual'; // 5.7.5 위임 특별판은 상한 밖의 한정 판매라 이 검사에서는 끈다
    const cap = Math.round(d * 12 * 0.6 / 100) * 100;
    ok(g.command({ type: 'setLux', subId: p.id, key: 'cap', value: cap }));
    month(g);
    expect(p.months.at(-1)!.sold).toBeLessThanOrEqual(cap / 12 + 1);
    expect(p.lux!.backlog).toBeGreaterThan(0); expect(p.lux!.wait).toBeGreaterThan(0);
    const price0 = subPrice(g.state, p, p.models[0]); p.lux!.wait = 0; const price1 = subPrice(g.state, p, p.models[0]);
    expect(price0).toBeGreaterThan(price1); // 대기 웃돈
    for (let i = 0; i < 12; i++) month(g);
    const w = p.lux!.wait; expect(w).toBeGreaterThan(1); expect(w).toBeLessThan(20); // 떠나는 몫이 있어 끝없이 쌓이지 않는다
    expect(p.lux!.parts!.find((x) => x.key === 'wait')!.value).toBeGreaterThan(0);
  });
  it('상한을 풀면 대기 주문이 다음 달 판매에 더해진다', () => {
    const g = load(), p = prem(g);
    p.lux!.backlog = 5000;
    const b = brandMonth(g.state, p, monthOf(g.state.week)), q = { ...p, lux: undefined } as Subsidiary, b0 = brandMonth(g.state, q, monthOf(g.state.week));
    expect(b.sold).toBeGreaterThan(b0.sold); expect(b.backlog).toBe(0);
  });
  it('많이 풀면(차급 점유가 높으면) 목표 점수에 많이 풀기 감점이 붙는다', () => {
    const g = load(), p = prem(g), m = monthOf(g.state.week);
    for (const md of p.models) md.sold = 1e7;
    expect(luxParts(g.state, p, m).find((x) => x.key === 'mass')!.value).toBe(-L.mass.max);
    for (const md of p.models) md.sold = 0;
    expect(luxParts(g.state, p, m).find((x) => x.key === 'mass')!.value).toBe(0);
  });
});

describe('5.7.0 기함·유산·정체성·플랫폼·할인', () => {
  it('기함: 평론이 높을수록 후광이 크고 다른 모델 수요가 늘며, 본사 수작 배지면 ×1.5', () => {
    const g = load(), s = g.state, p = prem(g), m = monthOf(s.week), [a, b] = p.models;
    flat575(p); // 5.7.5 라인업 사다리 가산(기함을 바꾸면 자리가 바뀐다)을 빼고 비교
    a.base += 1; // 평론 크게 올리기
    ok(g.command({ type: 'setLux', subId: p.id, key: 'flag', value: b.body })); const vb0 = luxVol(s, p, b, m); // b가 기함이면 b는 후광을 받지 않는다
    ok(g.command({ type: 'setLux', subId: p.id, key: 'flag', value: a.body }));
    const h = flagHalo(s, p); expect(h.md).toBe(a); expect(h.h).toBeGreaterThan(0.5);
    expect(luxVol(s, p, b, m) / vb0).toBeCloseTo(1 + L.flag.vol * h.h, 5);
    const gen = s.nameplates.flatMap((n) => n.generations)[0]; gen.opus = true;
    a.car = { how: 'badge', spec: { ...autoSpec(s, p, a.body, 'luxury', 'high') }, level: 1, stats: { P: 0, E: 0, U: 0, D: 0, Q: 0 }, reviews: [8, 8, 8, 8], critic: 8, chassisSeed: 1, faceSeed: 1, fromGen: gen.id };
    const h2 = flagHalo(s, p); expect(h2.bonus).toBe('opus'); expect(h2.h).toBeCloseTo((8 - L.flag.from) / L.flag.span * L.flag.opus, 5);
    unflat575();
  });
  it('유산: 3세대째 모델 출시·수상·본사 모터스포츠 우승이 쌓이고 연표에 남는다', async () => {
    const g = load(), s = g.state, p = prem(g), { luxLaunch, luxMotorWin, addHeritage } = await import('../src/sim/lux');
    const md = p.models[0]; md.n = 2; luxLaunch(s, p, md);
    luxMotorWin(s, '국내 투어링', 2005); addHeritage(s, p, 'award', '「x」 2005년 올해의 차', L.heritage.award);
    expect(p.lux!.her).toBeGreaterThanOrEqual(L.heritage.long + L.heritage.motor + L.heritage.award);
    expect(p.lux!.hist.map((h) => h.kind)).toEqual(expect.arrayContaining(['long', 'motor', 'award']));
  });
  it('정체성: 바꾸면 효과가 0에서 ramp개월에 걸쳐 돌아오고, 맞는 모델만 수요가 는다(안 맞으면 1)', () => {
    const g = load(), s = g.state, p = prem(g);
    expect(identMult(p, monthOf(s.week))).toBe(L.ident.auto);
    const id = autoIdent(p) === 'sport' ? 'comfort' : 'sport', fitB = id === 'sport' ? 'sports' : 'sedanL';
    ok(g.command({ type: 'setLux', subId: p.id, key: 'ident', value: id }));
    expect(identMult(p, monthOf(s.week))).toBe(0);
    month(g, 6); expect(identMult(p, monthOf(s.week))).toBeCloseTo(0.5, 5);
    month(g, 6); expect(identMult(p, monthOf(s.week))).toBe(1);
    const sp = p.models.find((x) => x.body === fitB)!, sd = p.models.find((x) => x.body === 'sedanM')!;
    flat575(p); // 5.7.5 홍보대사·라인업 사다리 가산을 빼고 비교
    ok(g.command({ type: 'setLux', subId: p.id, key: 'flag', value: sp.body })); // 기함 후광을 빼고 비교
    const m = monthOf(s.week);
    expect(luxVol(s, p, sp, m) / luxVol(s, p, sd, m) * (1 + L.flag.vol * flagHalo(s, p).h)).toBeCloseTo(L.ident.vol, 5);
    unflat575();
  });
  it('플랫폼: 다음 세대부터 바뀌고, 브랜드 전용은 원가 ×1.05·기획 개발비 ×1.5. 배지 모델은 전용을 고를 수 없다', () => {
    const g = load(), s = g.state, p = prem(g), md = p.models[0];
    const c0 = subUnitCost(s, p, md);
    ok(g.command({ type: 'setLuxPlatform', subId: p.id, body: md.body, platform: 'own' }));
    expect(md.platNext).toBe('own'); expect(md.plat).toBeUndefined();
    md.cycle = 0; month(g); // 세대교체
    expect(md.plat).toBe('own'); expect(md.platNext).toBeUndefined();
    expect(subUnitCost(s, p, md) / c0).toBeCloseTo(L.plat.cost, 2);
    const spec = autoSpec(s, p, 'coupe', 'luxury', 'high');
    expect(subPlanPreview(s, p, spec, 'own').cost / subPlanPreview(s, p, spec, 'hq').cost).toBeCloseTo(L.plat.dev, 5);
    const v = g.state.subs!.find((x) => x.kind === 'acquired')!;
    expect(g.command({ type: 'setLuxPlatform', subId: v.id, body: v.models[0].body, platform: 'own' }).ok).toBe(false); // 고급이 아닌 인수 브랜드
    ok(g.command({ type: 'setSubMode', subId: p.id, mode: 'direct' }));
    const r = g.command({ type: 'subOrderModel', subId: p.id, body: md.body, character: 'luxury', priceBand: 'high', platform: 'own' });
    if (r.ok) expect(p.orders!.at(-1)!.plat).toBe('own');
  });
  it('할인: 판매가는 내리고 수요는 늘린다. 가격 수준은 격이 허용하는 범위 안에서만', () => { const undo = oldWorld2(); onTestFinished(undo); // 7.11.0 환율 흐름이 있으면 할인한 값이 어느 권역에서 남지 않아 그 권역 자동 수출을 멈출 수 있다
    const g = load(), s = g.state, p = prem(g), m = monthOf(s.week), md = p.models[0];
    const pr0 = subPrice(s, p, md), c = load(); void m;
    ok(g.command({ type: 'setLux', subId: p.id, key: 'disc', value: 2 }));
    expect(subPrice(s, p, md) / pr0).toBeCloseTo(L.disc.price[2], 5);
    month(g); month(c); expect(p.months.at(-1)!.demand).toBeGreaterThan(prem(c).months.at(-1)!.demand * 1.05); // 같은 달 비교: 값이 내려가 점유 점수가 오른다
    expect(g.command({ type: 'setLux', subId: p.id, key: 'price', value: L.priceMax[p.lux!.tier] + 5 }).ok).toBe(false);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'price', value: L.priceMax[p.lux!.tier] }));
    p.lux!.tier = 0; expect(pricePct(p)).toBe(L.priceMax[0]); // 격이 내려가면 그 격의 상한으로 자른다
  });
});

describe('5.7.0 위임과 명령', () => {
  it('위임: 격이 최고급 이상이면 사장이 수요의 92%로 상한을 두고, 수요 기록이 없으면 상한을 두지 않는다(0대가 되지 않는다)', () => {
    const g = load(), p = prem(g);
    expect(capYear(p)).toBeNull();
    p.lux!.tier = 2;
    const c = capYear(p)!; expect(c).toBeGreaterThanOrEqual(L.auto.capMin);
    expect(c).toBeCloseTo(p.months.at(-1)!.demand * 12 * L.auto.capShare, -3);
    const q = { ...p, months: [] } as Subsidiary; expect(capYear(q)).toBeNull();
    const z = { ...p, months: [{ ...p.months.at(-1)!, demand: 1 }] } as Subsidiary; expect(capYear(z)).toBe(L.auto.capMin);
  });
  it('위임 판 24개월: 수요가 있는 달에 판매가 0대인 달이 없고, 정체성·기함·상한이 비지 않는다', () => {
    const g = load(), p = prem(g); p.lux!.tier = 2; p.lux!.her = 10; p.lux!.pts = 70;
    for (let i = 0; i < 24; i++) {
      month(g);
      const r = p.months.at(-1)!;
      if (r.demand > 0) expect(r.sold).toBeGreaterThan(0);
      expect(flagHalo(g.state, p).md).not.toBeNull();
      expect(p.lux!.target).toBeGreaterThan(0);
    }
  });
  it('명령 검증: 잘못된 값은 이유와 함께 거부, null은 위임으로 돌린다. 되돌리기 대상이다', () => {
    const g = load(), p = prem(g);
    for (const [key, value] of [['cap', 5], ['cap', 1.5], ['flag', 'pickup'], ['ident', 'speed'], ['disc', 3], ['price', 80], ['slogan', 'x'.repeat(31)]] as const)
      expect(g.command({ type: 'setLux', subId: p.id, key, value }).ok).toBe(false);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'slogan', value: '  길 위의 응접실 ' })); expect(p.lux!.slogan).toBe('길 위의 응접실');
    ok(g.command({ type: 'setLux', subId: p.id, key: 'cap', value: 3000 })); expect(p.lux!.cap).toBe(3000);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'cap', value: null })); expect(p.lux!.cap).toBeNull();
    ok(g.command({ type: 'setLux', subId: p.id, key: 'disc', value: 1 }));
    ok(g.undoLast()); expect(prem(g).lux!.disc).toBeNull();
    const v = g.state.subs!.find((x) => x.kind === 'acquired')!;
    expect(g.command({ type: 'setLux', subId: v.id, key: 'disc', value: 1 }).ok).toBe(false);
  });
  it('새로 세운 고급 브랜드는 고급 격·위임으로 시작하고, 고급 성격 경쟁사(비엠브이)를 인수하면 최고급·물려받은 유산으로 시작한다', async () => {
    const g = load(), s = g.state, old = prem(g);
    s.subs = s.subs!.filter((x) => x !== old); s.cash = 1e10;
    ok(g.command({ type: 'foundSubsidiary', kind: 'premium', name: '새 브랜드' })); expect(prem(g).lux).toEqual(newLux(monthOf(s.week)));
    const { initAcquiredLux } = await import('../src/sim/lux');
    const fake = { ...old, kind: 'acquired', from: 'bmv', name: '비엠브이', lux: undefined } as Subsidiary;
    initAcquiredLux(s, fake);
    expect(fake.lux).toMatchObject({ tier: L.acquired.tier, her: L.acquired.her }); expect(fake.lux!.hist[0].kind).toBe('origin');
    const fake2 = { ...fake, from: 'porty', lux: undefined } as Subsidiary; initAcquiredLux(s, fake2); expect(fake2.lux).toBeUndefined();
  });
  it('평론 셈(luxCritic)은 자회사 화면의 평론과 같다', async () => {
    const g = load(), s = g.state, p = prem(g), { subModelView } = await import('../src/sim/subs');
    for (const md of p.models) expect(luxCritic(md)).toBe(subModelView(s, p, md).critic);
  });
});

describe('5.7.0 봇(측정용 두 길)', () => {
  it('귀하게 팔기(rare)·많이 팔기(mass) 봇 40년: 파산 없음, 고급 브랜드 흑자, 귀하게 팔기는 최고급 이상·적게 팔고 많이 팔기는 더 많이 판다', async () => {
    const { steadyExec } = await import('../src/sim/bots');
    const run = (lux: 'rare' | 'mass') => { const g = Game.create({ seed: 1, difficulty: 'normal' }), bot = steadyExec({ best: true, world: true, world2: true, subs: true, lux }); for (let w = 0; w < 40 * 48 && g.state.status === 'playing'; w++) { bot.step(g); g.tick(); } return g.state; };
    const r = run('rare'), m = run('mass'), pr = r.subs!.find((x) => x.kind === 'premium')!, pm = m.subs!.find((x) => x.kind === 'premium')!;
    expect(r.status).toBe('playing'); expect(m.status).toBe('playing');
    expect(pr.total.profit).toBeGreaterThan(0); expect(pm.total.profit).toBeGreaterThan(0);
    expect(pr.lux!.tier).toBeGreaterThanOrEqual(2); expect(pm.lux!.tier).toBeLessThanOrEqual(1);
    expect(pm.total.sold).toBeGreaterThan(pr.total.sold);
  }, 300_000);
});
