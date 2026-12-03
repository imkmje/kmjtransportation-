// 5.7.5 고급 브랜드 운영 2부: 디자인 언어·라인업 사다리와 이름 규칙·브랜드 마케팅·전용 조직과 수석 디자이너·특별판과 연식 변경·위임·저장 형식 16
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { famShare, effLook, flagModel, ladderFull, luxLeave, luxVol, mktRate, rungOf, specialUnits } from '../src/sim/lux';
import { brandMonth, newModelName, planCost, subModelView, subPlanPreview, autoSpec } from '../src/sim/subs';
import { faceOf } from '../src/render/variant';
import { lookOf } from '../src/ui/art';
import { monthOf } from '../src/sim/time';
import type { CarState, Subsidiary } from '../src/sim/types';
import { ok } from './util';

vi.setConfig({ testTimeout: 180_000 });
const L = config.lux;
const raw = (f: string) => JSON.parse(readFileSync(`car/tests/fixtures/${f}`, 'utf8')) as CarState;
const load = (f = 'save-v15.json') => Game.fromJSON(raw(f));
const month = (g: Game, n = 1) => { for (let i = 0; i < n * 4; i++) g.tick(); };
const prem = (g: Game): Subsidiary => g.state.subs!.find((x) => x.kind === 'premium')!;
const said = (g: Game, t: string) => g.state.events.news.some((n) => n.text.includes(t));
const profit12 = (p: Subsidiary) => p.months.slice(-12).reduce((a, y) => a + y.profit, 0);

describe('5.7.5 저장 형식 16', () => {
  it('형식 15 픽스처(5.7.0으로 만든 2005년 판): 16으로 올라오고 새 칸은 모두 위임·조직 없음, 이미 나온 모델은 디자인 언어가 없다', () => {
    expect(raw('save-v15.json').saveVersion).toBe(15); expect(SAVE_VERSION).toBe(24);
    const g = load(), p = prem(g);
    expect(g.state.saveVersion).toBe(24);
    expect(p.lux).toMatchObject({ look: null, rung: {}, naming: null, mkt: [null, null, null, null], org: { studio: 0, center: 0 }, chief: null, prod: null, sp: null, spent: { mkt: 0, org: 0, my: 0 } });
    expect(p.models.every((md) => md.dl === undefined)).toBe(true);
    const back = Game.fromJSON(g.toJSON()); month(g, 3); month(back, 3);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON())); // 저장 왕복 뒤 같은 결과(결정론)
  });
  it('형식 8~14 픽스처도 모두 16으로 열리고 이어서 돌아간다', () => {
    for (const v of [8, 9, 10, 11, 12, 13, 14]) {
      const g = load(`save-v${v}.json`); expect(g.state.saveVersion).toBe(24);
      const p = g.state.subs?.find((x) => x.kind === 'premium');
      if (p) expect(p.lux?.mkt).toEqual([null, null, null, null]);
      month(g, 2); expect(g.state.status).toBe('playing');
    }
  });
  it('변환 뒤 수익: 아무것도 안 건드린 판(모두 위임)의 12개월 이익이 5.7.0 계산(2부 효과·지출을 뺀 것)보다 작지 않다(허용 0.5%), +15%를 넘지 않는다', () => {
    const a = load(), b = load(), pb = prem(b), keep = { look: { ...L.look }, ladder: { ...L.ladder } };
    pb.lux!.mkt = [0, 0, 0, 0]; pb.lux!.prod = 'manual';
    month(a, 12);
    Object.assign(L.look, { pts: 0, vol: 0 }); Object.assign(L.ladder, { entry: 0, core: 0, pts: 0 });
    try { month(b, 12); } finally { Object.assign(L.look, keep.look); Object.assign(L.ladder, keep.ladder); }
    const x = profit12(prem(a)), y = profit12(pb);
    expect(y).toBeGreaterThan(0);
    expect(x).toBeGreaterThanOrEqual(y * 0.995);
    expect(x).toBeLessThanOrEqual(y * 1.15);
  });
});

describe('5.7.5 디자인 언어', () => {
  it('정하면 다음 세대가 그 얼굴·색으로 나오고, 자회사 모델 보기·3D 모양 입력(CarLook)·얼굴 계산(faceOf)에 그대로 들어간다', () => {
    const g = load(), s = g.state, p = prem(g), md = p.models.find((x) => x.body === 'sedanL')!;
    const look = { lamp: 'round', grille: 'kidney', color: '#5b1e2d' };
    ok(g.command({ type: 'setLux', subId: p.id, key: 'look', value: look }));
    expect(md.dl).toBeUndefined(); // 이미 나온 모델은 그대로
    md.cycle = 0; month(g); // 세대교체
    expect(md.dl).toEqual(look);
    const v = subModelView(s, p, md);
    expect(v.paint).toBe('#5b1e2d'); expect(v.face).toEqual({ lamp: 'round', grille: 'kidney' });
    const cl = lookOf({ body: v.body, powertrain: v.powertrain, tier: v.tier, color: v.paint, wheels: 1, year: v.year, chassisSeed: v.chassisSeed, faceSeed: v.faceSeed, face: v.face });
    expect(cl.lamp).toBe('round'); expect(cl.grille).toBe('kidney'); expect(cl.color).toBe('#5b1e2d');
    const f = faceOf(cl), f0 = faceOf({ ...cl, lamp: undefined, grille: undefined });
    expect(f.lamp).toBe('round'); expect(f.grille).toBe('kidney');
    expect({ ...f, lamp: 0, grille: 0, bar: 0 }).toEqual({ ...f0, lamp: 0, grille: 0, bar: 0 }); // 나머지 얼굴은 시드 그대로
  });
  it('같은 얼굴 비율이 오르면 격 목표·수요가 오르고, 바꾸면 비율이 내려갔다가 세대교체로 돌아온다. 위임은 사장 얼굴·효과 70%', () => {
    const g = load(), s = g.state, p = prem(g), m = monthOf(s.week);
    expect(famShare(s, p)).toBe(0);
    const v0 = luxVol(s, p, p.models[0], m);
    for (const md of p.models) md.dl = { ...effLook(s, p) };
    expect(famShare(s, p)).toBe(1);
    expect(luxVol(s, p, p.models[0], m) / v0).toBeCloseTo(1 + L.look.vol * L.look.auto, 5);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'look', value: { ...effLook(s, p), lamp: effLook(s, p).lamp === 'round' ? 'rect' : 'round' } }));
    expect(famShare(s, p)).toBeCloseTo(2 / 3, 5); // 전조등만 바뀌면 2/3
    month(g); expect(p.lux!.parts!.find((x) => x.key === 'look')!.value).toBeCloseTo(L.look.pts * 2 / 3, 0);
    for (const md of p.models) md.cycle = 0;
    month(g); expect(famShare(s, p)).toBe(1);
  });
  it('잘못된 부품·색은 거부, null은 위임', () => {
    const g = load(), p = prem(g);
    for (const value of [{ lamp: 'laser', grille: 'rect', color: '#000000' }, { lamp: 'round', grille: 'rect', color: 'red' }, 'x'])
      expect(g.command({ type: 'setLux', subId: p.id, key: 'look', value: value as never }).ok).toBe(false);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'look', value: null })); expect(p.lux!.look).toBeNull();
  });
});

describe('5.7.5 라인업 사다리와 이름 규칙', () => {
  it('기함급은 기함과 한 가지 조작이다. 입문·주력을 정하면 그 자리, 세 자리가 차면 입문·주력 수요와 격 목표가 오른다', () => {
    const g = load(), s = g.state, p = prem(g), m = monthOf(s.week), [a, b, c] = p.models;
    ok(g.command({ type: 'setLuxRung', subId: p.id, body: a.body, rung: 2 }));
    expect(p.lux!.flag).toBe(a.body); expect(flagModel(p)).toBe(a); expect(rungOf(p, a)).toBe(2);
    ok(g.command({ type: 'setLuxRung', subId: p.id, body: b.body, rung: 0 }));
    for (const md of p.models) if (md !== a && md !== b) ok(g.command({ type: 'setLuxRung', subId: p.id, body: md.body, rung: 1 }));
    expect(ladderFull(p)).toBe(true);
    const vb = luxVol(s, p, b, m), vc = luxVol(s, p, c, m);
    ok(g.command({ type: 'setLuxRung', subId: p.id, body: b.body, rung: 1 })); // 입문이 비면
    expect(ladderFull(p)).toBe(false);
    expect(vb / luxVol(s, p, b, m)).toBeCloseTo(1 + L.ladder.entry, 5); expect(vc / luxVol(s, p, c, m)).toBeCloseTo(1 + L.ladder.core, 5);
    ok(g.command({ type: 'setLuxRung', subId: p.id, body: c.body, rung: null })); // c는 자리 위임
    ok(g.command({ type: 'setLuxRung', subId: p.id, body: a.body, rung: 0 })); // 기함을 입문으로 내리면 기함은 위임(자리를 정하지 않은 모델 중 평론 최고)
    expect(p.lux!.flag).toBeNull(); expect(flagModel(p)).toBe(c);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'ladder', value: null })); expect(p.lux!.rung).toEqual({});
    expect(g.command({ type: 'setLuxRung', subId: p.id, body: 'pickup', rung: 1 }).ok).toBe(false);
  });
  it('위임 사다리: 기함 말고 값이 가장 싼 차급이 입문, 모델 6개 판이면 세 자리가 찬다', () => {
    const g = load(), p = prem(g);
    expect(ladderFull(p)).toBe(true);
    expect(p.models.filter((md) => rungOf(p, md) === 0).length).toBe(1);
  });
  it('이름 규칙 글자 + 숫자: 새 모델 이름 제안이 차급 글자 + 크기 숫자(겹치면 0을 붙인다), 고유 이름은 자료 목록', () => {
    const g = load(), s = g.state, p = prem(g);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'naming', value: 'alnum' }));
    expect(newModelName(s, p, 'suvL')).toBe('X7'); expect(newModelName(s, p, 'coupe')).toBe('C4');
    p.models[0].name = 'X7'; expect(newModelName(s, p, 'suvL')).toBe('X70');
    ok(g.command({ type: 'setLux', subId: p.id, key: 'naming', value: null })); const w = newModelName(s, p, 'suvL');
    ok(g.command({ type: 'setLux', subId: p.id, key: 'naming', value: 'word' })); expect(newModelName(s, p, 'suvL')).toBe(w); expect(w).not.toMatch(/^X/);
  });
});

describe('5.7.5 브랜드 마케팅', () => {
  it('비용 = 브랜드 매출 × 갈래별 비율, 단계를 올릴수록 늘어나는 효과는 준다', () => {
    const g = load(), s = g.state, p = prem(g), m = monthOf(s.week);
    p.lux!.mkt = [3, 3, 3, 3];
    const b = brandMonth(s, p, m); expect(b.mkt).toBeCloseTo(b.revenue * L.mkt.rate[3] * 4, 0);
    p.lux!.mkt = [0, 0, 0, 0]; expect(brandMonth(s, p, m).mkt).toBe(0); expect(mktRate(p)).toBe(0);
    const E = L.mkt.eff, R = L.mkt.rate;
    for (let k = 2; k < 4; k++) expect((E[k] - E[k - 1]) / (R[k] - R[k - 1])).toBeLessThan((E[k - 1] - E[k - 2]) / (R[k - 1] - R[k - 2]));
  });
  it('모터쇼: 출시 뒤 몇 달 수요, 오너 행사: 수요·대기 이탈, 홍보대사: 정체성 효과, 후원: 브랜드 평판', () => {
    const g = load(), s = g.state, p = prem(g), m = monthOf(s.week), md = p.models[0];
    p.lux!.mkt = [0, 0, 0, 0];
    const v0 = luxVol(s, p, md, m), leave0 = luxLeave(p);
    p.lux!.mkt = [0, 0, 0, 3]; expect(luxVol(s, p, md, m) / v0).toBeCloseTo(1 + L.mkt.owner.vol, 5); expect(luxLeave(p)).toBeCloseTo(leave0 * (1 - L.mkt.owner.leave), 5);
    p.lux!.mkt = [3, 0, 0, 0]; expect(luxVol(s, p, md, m)).toBeCloseTo(v0, 5); // 출시한 지 오래된 모델
    md.start = m; expect(luxVol(s, p, md, m) / v0).toBeCloseTo(1 + L.mkt.show.vol, 5);
    const g2 = load(), p2 = prem(g2); p2.lux!.mkt = [0, 3, 0, 0]; const g3 = load(), p3 = prem(g3); p3.lux!.mkt = [0, 0, 0, 0];
    month(g2, 6); month(g3, 6); expect(p2.rep - p3.rep).toBeCloseTo(L.mkt.spon.rep / 2, 1);
    month(g2); month(g3); expect(p2.lux!.spent.mkt).toBeGreaterThan(0); expect(p3.lux!.spent.mkt).toBe(0);
  });
  it('위임은 낮음, 잘못된 단계는 거부', () => {
    const g = load(), p = prem(g);
    expect(mktRate(p)).toBeCloseTo(L.mkt.rate[L.mkt.auto] * 4, 9);
    expect(g.command({ type: 'setLux', subId: p.id, key: 'mkt0', value: 4 }).ok).toBe(false);
    ok(g.command({ type: 'setLux', subId: p.id, key: 'mkt2', value: 3 })); expect(p.lux!.mkt[2]).toBe(3);
  });
});

describe('5.7.5 전용 조직과 수석 디자이너', () => {
  it('본사 현금으로 등급을 올리고, 새 차 평론·전용 플랫폼 개발비·개월이 바뀐다. 유지비는 자회사가 낸다', () => {
    const g = load(), s = g.state, p = prem(g), spec = autoSpec(s, p, 'coupe', 'luxury', 'high');
    const c0 = subPlanPreview(s, p, spec, 'own'), pc0 = planCost(s, p, spec, 'own'), cash = s.cash;
    ok(g.command({ type: 'luxOrg', subId: p.id, org: 'studio' })); ok(g.command({ type: 'luxOrg', subId: p.id, org: 'center' }));
    expect(s.cash).toBeCloseTo(cash - 2 * L.org.cost[0], 0); expect(p.lux!.org).toEqual({ studio: 1, center: 1 });
    const c1 = subPlanPreview(s, p, spec, 'own'), pc1 = planCost(s, p, spec, 'own');
    expect(c1.critic).toBeGreaterThan(c0.critic);
    expect(pc1.cost / pc0.cost).toBeCloseTo(1 - L.org.center.dev[0], 5); expect(pc0.months - pc1.months).toBe(L.org.center.months[0]);
    const md = p.models.find((x) => !x.car)!, h = load(), ph = prem(h), mh = ph.models.find((x) => x.body === md.body)!;
    for (const [q, y] of [[p, md], [ph, mh]] as const) { y.cycle = 0; y.platNext = 'own'; q.lux!.prod = 'manual'; }
    month(g); month(h); // 같은 달 같은 세대교체: 조직이 있는 쪽만 스튜디오 + 개발 센터 가산(추정 평론)
    expect(subModelView(s, p, md).critic - subModelView(h.state, ph, mh).critic).toBeGreaterThan(L.org.studio[0] + L.org.center.critic[0] - 0.11);
    expect(p.lux!.spent.org).toBeGreaterThan(2 * L.org.cost[0]); // 유지비가 쌓인다
    s.cash = 0; expect(g.command({ type: 'luxOrg', subId: p.id, org: 'studio' }).ok).toBe(false);
  });
  it('수석 디자이너: 스튜디오가 있어야 보내고, 본사 직원 목록에서 빠졌다가 되돌리면 돌아온다. 자회사를 팔아도 돌아온다', () => {
    const g = load(), s = g.state, p = prem(g), d = s.staff.find((x) => x.role === 'designer')!, e = s.staff.find((x) => x.role === 'engineer')!;
    expect(g.command({ type: 'luxChief', subId: p.id, staffId: d.id }).ok).toBe(false);
    ok(g.command({ type: 'luxOrg', subId: p.id, org: 'studio' }));
    expect(g.command({ type: 'luxChief', subId: p.id, staffId: e.id }).ok).toBe(false);
    const n = s.staff.length; ok(g.command({ type: 'luxChief', subId: p.id, staffId: d.id }));
    expect(s.staff.length).toBe(n - 1); expect(p.lux!.chief!.id).toBe(d.id);
    month(g); expect(p.lux!.chief!.hist).toBeDefined();
    ok(g.command({ type: 'luxChief', subId: p.id, staffId: null })); expect(s.staff.some((x) => x.id === d.id)).toBe(true);
    ok(g.command({ type: 'luxChief', subId: p.id, staffId: d.id }));
    ok(g.command({ type: 'sellSubsidiary', subId: p.id })); expect(s.staff.some((x) => x.id === d.id)).toBe(true);
  });
});

describe('5.7.5 특별판과 연식 변경', () => {
  it('특별판: 한정 대수를 높은 값에 몇 달에 나눠 팔고 유산이 쌓인다. 세대마다 한 번, 간격 제한', () => {
    const g = load(), s = g.state, p = prem(g), md = p.models.find((x) => x.sold > 0)!, u = specialUnits(md);
    p.lux!.prod = 'manual'; md.cycle = 999; void s; // 이 검사 동안 세대교체 없음
    const a = load(), pa = prem(a); pa.lux!.prod = 'manual'; pa.models.find((x) => x.body === md.body)!.cycle = 999;
    ok(g.command({ type: 'luxSpecial', subId: p.id, body: md.body }));
    expect(p.lux!.sp).toMatchObject({ units: u, left: u }); expect(p.lux!.hist.at(-1)!.kind).toBe('special');
    expect(said(g, '한정판')).toBe(true);
    expect(g.command({ type: 'luxSpecial', subId: p.id, body: p.models.find((x) => x !== md)!.body }).ok).toBe(false); // 파는 중
    month(g, L.special.months); month(a, L.special.months);
    expect(p.lux!.sp).toBeNull();
    const sold = p.months.slice(-3).reduce((x, y) => x + y.sold, 0) - pa.months.slice(-3).reduce((x, y) => x + y.sold, 0);
    expect(sold).toBe(u);
    expect(profit12(p)).toBeGreaterThan(profit12(pa)); // 남는 장사
    expect(g.command({ type: 'luxSpecial', subId: p.id, body: md.body }).ok).toBe(false); // 이 세대는 냈다·간격
    month(g, L.special.gap); expect(g.command({ type: 'luxSpecial', subId: p.id, body: md.body }).ok).toBe(false);
    expect(g.command({ type: 'luxSpecial', subId: p.id, body: p.models.find((x) => x !== md && x.sold > 0)!.body }).ok).toBe(true);
  });
  it('연식 변경: 노후를 되돌려 점유 점수가 오르고, 세대마다 두 번, 비용은 자회사 개발비', () => {
    const g = load(), s = g.state, p = prem(g), md = p.models[0];
    p.lux!.prod = 'manual';
    const a0 = md.a, dev = p.devDue ?? 0;
    ok(g.command({ type: 'luxYear', subId: p.id, body: md.body }));
    expect(md.a).toBeGreaterThan(a0); expect(p.devDue).toBeGreaterThan(dev); expect(md.myN).toBe(1);
    ok(g.command({ type: 'luxYear', subId: p.id, body: md.body }));
    expect(g.command({ type: 'luxYear', subId: p.id, body: md.body }).ok).toBe(false);
    md.cycle = 0; month(g); expect(md.myN).toBeUndefined(); // 새 세대는 다시
    void s;
  });
});

describe('5.7.5 위임', () => {
  it('모두 위임 36개월: 판매 0대인 달이 없고, 마케팅은 낮음으로 돈을 쓰며, 사장이 특별판·연식 변경을 내고, 숫자가 NaN이 아니다', () => {
    const g = load(), p = prem(g); p.lux!.tier = 2; p.lux!.her = 10; p.lux!.pts = 70;
    for (let i = 0; i < 36; i++) {
      month(g);
      const r = p.months.at(-1)!;
      if (r.demand > 0) expect(r.sold).toBeGreaterThan(0);
      expect(Number.isFinite(r.profit)).toBe(true); expect(Number.isFinite(p.lux!.target!)).toBe(true);
    }
    expect(p.lux!.spent.mkt).toBeGreaterThan(0);
    expect(p.lux!.hist.some((h) => h.kind === 'special')).toBe(true);
    expect(p.lux!.spent.my).toBeGreaterThan(0);
    expect(p.models.some((md) => md.dl)).toBe(true); // 새 세대는 사장이 고른 얼굴
  });
  it('명령은 고급 브랜드만, 되돌리기 대상이다', () => {
    const g = load(), p = prem(g), v = g.state.subs!.find((x) => x.kind === 'acquired')!;
    for (const cmd of [{ type: 'setLuxRung', subId: v.id, body: v.models[0].body, rung: 1 }, { type: 'luxOrg', subId: v.id, org: 'studio' }, { type: 'luxSpecial', subId: v.id, body: v.models[0].body }, { type: 'luxYear', subId: v.id, body: v.models[0].body }] as const)
      expect(g.command(cmd as never).ok).toBe(false);
    const cash = g.state.cash; ok(g.command({ type: 'luxOrg', subId: p.id, org: 'studio' })); ok(g.undoLast());
    expect(g.state.cash).toBe(cash); expect(prem(g).lux!.org.studio).toBe(0);
  });
});

describe('5.7.5 봇(측정용 전부 직접)', () => {
  it('전부 직접(귀하게) 40년: 파산 없음, 전용 조직·마케팅에 돈을 쓰고 디자인 언어 비율이 오르며 고급 브랜드가 흑자', async () => {
    const { steadyExec } = await import('../src/sim/bots');
    const g = Game.create({ seed: 1, difficulty: 'normal' }), bot = steadyExec({ best: true, world: true, world2: true, subs: true, lux: 'rare', lux575: true });
    for (let w = 0; w < 40 * 48 && g.state.status === 'playing'; w++) { bot.step(g); g.tick(); }
    const p = g.state.subs!.find((x) => x.kind === 'premium')!;
    expect(g.state.status).toBe('playing'); expect(p.total.profit).toBeGreaterThan(0);
    expect(p.lux!.org.studio + p.lux!.org.center).toBeGreaterThan(0); expect(p.lux!.spent.mkt).toBeGreaterThan(0); expect(p.lux!.spent.org).toBeGreaterThan(0);
    expect(famShare(g.state, p)).toBeGreaterThan(0.5); expect(p.lux!.naming).toBe('alnum');
  }, 300_000);
});
