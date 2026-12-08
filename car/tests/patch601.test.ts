// 6.0.1 기록 보강: 자회사 모델의 지난 세대·누적 판매, 한정판·특별판, 격 변화·매각을 지워지지 않는 짧은 기록(s.archive)으로. 저장 형식 19
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { genSold } from '../src/sim/archive';
import { archiveFrom, chronicle, chronicleYears, museumItems, museumRecords } from '../src/sim/museum';
import { monthOf } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { cut780, ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 300_000 });
const raw = (v: number | string) => JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState;
const load = (v: number | string = 18) => Game.fromJSON(raw(v));
const months = (g: Game, n: number) => { for (let i = 0; i < n; i++) toMonthEnd(g); };
const texts = (s: CarState) => chronicle(s).map((x) => x.text);

describe('6.0.1 저장 형식 19', () => {
  it('형식 18 픽스처(6.0.0 코드, 콘셉트카·초고급차·맞춤 제작 부서): 19로 올라오고 기록은 빈 채로 그달부터, 박물관에 특별한 차', () => {
    const r = raw(18); expect(r.saveVersion).toBe(18); expect(r.archive).toBeUndefined(); expect(SAVE_VERSION).toBe(31);
    const g = load(), s = g.state;
    expect(s.saveVersion).toBe(31); expect(s.archive).toEqual({ since: monthOf(s.week), gens: [], ltd: [], log: [], run: {} }); expect(archiveFrom(s)).toBe(monthOf(s.week));
    expect(s.special!.cars.map((c) => c.status)).toEqual(['shown', 'onSale']); expect(s.special!.shop.lv).toBe(1);
    const items = museumItems(s);
    expect(items.filter((x) => x.group === 'special').map((x) => x.kind).sort()).toEqual(['concept', 'halo']);
    expect(items.filter((x) => x.kind === 'sub').every((x) => x.sold === null)).toBe(true); // 6.0.1 전부터 팔던 세대는 누적 판매를 모른다
    const back = Game.fromJSON(g.toJSON()); months(g, 6); months(back, 6);
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(g.toJSON()));
  });
  it('형식 8~18 픽스처가 모두 19로 열리고 이어서 돌아간다', () => {
    for (const v of [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]) {
      const g = load(v); expect(g.state.saveVersion).toBe(31); expect(g.state.archive!.since).toBe(monthOf(g.state.week));
      months(g, 2); expect(g.state.status).toBe('playing'); museumItems(g.state); chronicleYears(g.state);
    }
  });
});

describe('6.0.1 기록이 쌓이고 박물관·연대기에 나온다', () => {
  it('자회사 모델: 세대가 바뀌면 지난 세대 기록(이름·기간·누적 판매·모습), 누적 판매는 달마다 판 대수의 합', () => {
    const g = load(), s = g.state, since = s.archive!.since!, mine = new Map<string, number>();
    for (let i = 0; i < 48; i++) {
      toMonthEnd(g);
      for (const sub of s.subs ?? []) for (const md of sub.models) { const k = `${sub.id}:${md.body}:${md.start}`; mine.set(k, (mine.get(k) ?? 0) + md.sold); }
    }
    const A = s.archive!; expect(A.gens.length).toBeGreaterThan(3);
    const items = museumItems(s), keys = new Set(items.map((x) => x.key));
    for (const a of A.gens) {
      expect(keys.has(`a${a.sid}:${a.bd}:${a.f}`)).toBe(true); expect(a.t).toBeGreaterThan(a.f); expect(a.lk.cs).toBeGreaterThanOrEqual(0);
      if (a.f < since) expect(a.sold).toBeNull(); else expect(a.sold).toBe(mine.get(`${a.sid}:${a.bd}:${a.f}`) ?? 0);
    }
    for (const sub of s.subs!) for (const md of sub.models) expect(genSold(s, sub, md)).toBe(md.start < since ? null : mine.get(`${sub.id}:${md.body}:${md.start}`) ?? 0);
    expect(s.subs!.some((sub) => sub.models.some((md) => (genSold(s, sub, md) ?? 0) > 0))).toBe(true); // 6.0.1 뒤에 나온 세대
    const q = s.subs!.find((x) => !x.lux)!; ok(g.command({ type: 'sellSubsidiary', subId: q.id })); // 판 자회사의 지금 세대도 누적 판매와 함께 남는다
    const sold = A.gens.filter((a) => a.sid === q.id && a.t === monthOf(s.week));
    expect(sold.length).toBe(q.models.length); expect(sold.some((a) => (a.sold ?? 0) > 0)).toBe(true);
    for (const a of sold) expect(a.sold).toBe(a.f < since ? null : mine.get(`${a.sid}:${a.bd}:${a.f}`) ?? 0);
    const x = museumItems(s).find((y) => y.key.startsWith('a') && y.sold)!; expect(x).toMatchObject({ group: 'brand', kind: 'sub', status: '단종' }); expect(x.look).toBeDefined();
    expect(museumRecords(s, items).length).toBeGreaterThan(0);
    expect(JSON.stringify(A).length).toBeLessThan(JSON.stringify(g.toJSON()).length * 0.03); // 기록은 짧게
  });
  it('고급 브랜드 특별판: 판매가 끝나도 박물관 "특별한 차"와 연대기에 남는다', () => {
    const g = load(), s = g.state, p = s.subs!.find((x) => x.lux)!, md = p.models.find((x) => x.sold > 0)!;
    p.lux!.prod = 'manual'; p.lux!.sp = null; p.lux!.spAt = -999; ok(g.command({ type: 'luxSpecial', subId: p.id, body: md.body }));
    const name = p.lux!.sp!.name, units = p.lux!.sp!.units;
    months(g, config.lux.special.months + 1); expect(p.lux!.sp).toBeNull();
    const x = museumItems(s).find((y) => y.kind === 'limited')!;
    expect(x).toMatchObject({ group: 'special', name, sold: units, label: '고급 브랜드 특별판', maker: p.name, tags: [`「${md.name}」 바탕`] }); expect(x.look).toBeDefined();
    expect(texts(s).some((t) => t.includes(`특별판 「${name}」`))).toBe(true);
  });
  it('우승 기념 한정판: 바탕 세대와 함께 남는다', () => {
    const g = load(13), s = g.state; toMonthEnd(g);
    ok(g.command({ type: 'setMotor', series: 'touring', step: 3 })); months(g, 2);
    for (const t of s.motor!.season!.entries.find((e) => e.series === 'touring')!.field) if (t.id !== 'me') t.power = -999;
    months(g, 10);
    const pc = s.events.pending.find((p) => p.eventId === 'motorLimited')!; ok(g.command({ type: 'resolveEvent', eventId: pc.id, choice: 0 }));
    months(g, config.motorsport.limited.months + 24); // 판매가 끝나고 motor.limited에서 지워진 뒤
    expect(s.motor!.limited.some((L) => L.name === pc.ms!.name)).toBe(false);
    const x = museumItems(s).find((y) => y.label === '우승 기념 한정판')!;
    expect(x).toMatchObject({ group: 'special', name: pc.ms!.name, sold: pc.ms!.units, label: '우승 기념 한정판', baseGenId: pc.ms!.gen });
    expect(texts(s)).toContain(`우승 기념 한정판 「${pc.ms!.name}」 ${pc.ms!.units.toLocaleString('ko-KR')}대`);
  });
  it('격 변화·자회사 매각: 뉴스가 지워져도 연대기에 남고, 판 자회사 모델은 지난 세대로 박물관에 남는다', () => {
    const g = load(), s = g.state, p = s.subs!.find((x) => x.lux)!, t0 = p.lux!.tier, n = p.models.length;
    p.lux!.pts = 0; toMonthEnd(g); expect(p.lux!.tier).toBe(t0 - 1);
    ok(g.command({ type: 'sellSubsidiary', subId: p.id }));
    s.events.news = []; // 최근 120건에서 밀려난 것과 같다
    const tx = texts(s);
    expect(tx.some((t) => t.startsWith(`「${p.name}」 브랜드 격이`) && t.endsWith('내려감'))).toBe(true);
    expect(tx).toContain(`자회사 「${p.name}」 매각`);
    expect(s.archive!.gens.filter((a) => a.sid === p.id).length).toBe(n);
    expect(museumItems(s).filter((x) => x.maker === p.name && x.kind === 'sub').length).toBe(n);
  });
});

describe('6.0.1 균형 변화 0·결정론', () => {
  it('같은 시드의 봇 25년이 6.0.0(= 5.9.0)과 현금·평판·판매가 같고, 그동안 기록이 쌓인다(새 판: since 없음)(7.8.0 새 차체는 자른다)', () => cut780(() => {
    const g = Game.create({ seed: 1, difficulty: 'normal' }), bot = steadyExec({ best: true, world: true, world2: true, subs: true });
    for (let w = 0; w < 25 * 48 && g.state.status === 'playing'; w++) { bot.step(g); g.tick(); }
    const s = g.state;
    expect({ cash: Math.round(s.cash), rep: Math.round(s.reputation * 10) / 10, sold12: s.ledger.slice(-12).reduce((a, e) => a + e.sold, 0) }).toEqual({ cash: 254171878, rep: 245.3, sold12: 160774 }); // museum600 테스트와 같은 값 // 7.6.0 권역 평판 공식으로 다시 잼
    expect(s.archive!.since).toBeUndefined(); expect(archiveFrom(s)).toBeNull();
    expect(s.archive!.gens.length).toBeGreaterThan(0); expect(s.archive!.gens.every((a) => a.sold !== null)).toBe(true);
    expect(museumItems(s).filter((x) => x.kind === 'sub').every((x) => x.sold !== null)).toBe(true); // '모델별 기록 없음'이 없다
  }));
  it('결정론: 같은 저장을 두 번 열어 2년 돌리면 기록까지 같고, 중간 저장 왕복도 같다', () => {
    const a = load(), b = load(); months(a, 12); const c = Game.fromJSON(a.toJSON()); months(a, 12); months(b, 24); months(c, 12);
    expect(JSON.stringify(a.toJSON())).toBe(JSON.stringify(b.toJSON())); expect(JSON.stringify(c.toJSON())).toBe(JSON.stringify(a.toJSON()));
    expect(museumItems(a.state)).toEqual(museumItems(b.state)); expect(chronicleYears(a.state)).toEqual(chronicleYears(b.state));
  });
});
