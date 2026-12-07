// 7.4.0 거리 풍경: 구성 쿼리(읽기 전용 순수 함수)·옛 차 잔존·차 수 상한·결정론·진출하지 않은 권역·초반·시대 단계·sim 불변
import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { streetRegions, streetStage, streetView, survival } from '../src/sim/street';
import { regionRanking } from '../src/sim/world';
import type { CarState } from '../src/sim/types';

const load = (v: number) => Game.fromJSON(JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState);
const hash = (g: Game) => createHash('sha1').update(JSON.stringify(g.toJSON())).digest('hex');
const C = config.street, MPY = config.time.monthsPerYear;

describe('7.4.0 거리 구성', () => {
  it('회사별 대수는 남아 다니는 차 비율(점유) × 거리 차 수의 내림 또는 올림, 합은 차 수', () => {
    for (const v of [4, 19, 23]) for (const r of ['domestic', 'na', 'eu', 'em']) {
      const V = streetView(load(v).state, r, C.cap.high); if (!V) continue;
      expect(V.cars.reduce((a, c) => a + c.n, 0)).toBe(V.count);
      expect(V.owners.reduce((a, o) => a + o.share, 0)).toBeCloseTo(1, 6);
      for (const o of V.owners) { const x = o.share * V.count; expect(o.n, `${v} ${r} ${o.name}`).toBeGreaterThanOrEqual(Math.floor(x)); expect(o.n).toBeLessThanOrEqual(Math.ceil(x)); }
      expect(V.mine100).toBe(Math.round((V.owners.find((o) => o.id === 'mine')?.share ?? 0) * 100));
    }
  });
  it('내 판매가 늘면 내 차 몫이 커진다(국내: 세대의 월별 판매 기록)', () => {
    const g = load(19), a = streetView(g.state, 'domestic')!;
    for (const x of allGens(g.state)) x.sales = x.sales.map((n) => n * 3);
    const b = streetView(g.state, 'domestic')!;
    expect(a.mine100).toBeGreaterThan(5); expect(b.mine100).toBeGreaterThan(a.mine100);
  });
  it('연식별 잔존율: 5년까지 1, 그 뒤 곧게 줄어 20년에 0', () => {
    expect(survival(1)).toBe(1); expect(survival(C.life.keep * MPY)).toBe(1);
    expect(survival(12.5 * MPY)).toBeCloseTo(.5, 9); expect(survival(C.life.zero * MPY)).toBe(0); expect(survival(30 * MPY)).toBe(0);
  });
  it('단종한 내 옛 차도 남아 다닌다, 20년 넘은 차는 없다', () => {
    const g = load(19), V = streetView(g.state, 'domestic', C.cap.high)!, gens = allGens(g.state), m = V.month;
    const old = V.cars.filter((c) => c.kind === 'mine' && !c.onSale);
    expect(old.length).toBeGreaterThan(0);
    for (const c of V.cars.filter((x) => x.genId !== undefined)) { const x = gens.find((q) => q.id === c.genId)!; expect(m - x.launchMonth).toBeLessThanOrEqual(C.life.zero * MPY + x.sales.length); }
    // 판매를 모두 20년 전으로 밀면 내 차는 사라진다
    for (const x of gens) x.launchMonth -= C.life.zero * MPY + x.sales.length;
    expect(streetView(g.state, 'domestic')!.cars.some((c) => c.kind === 'mine')).toBe(false);
  });
  it('차 수 상한: 화질 단계 상한 × 시대 보급 비율을 넘지 않는다, 1970년대는 한산하다', () => {
    for (const cap of [C.cap.low, C.cap.mid, C.cap.high]) for (const v of [1, 4, 23]) {
      const V = streetView(load(v).state, 'domestic', cap)!; expect(V.count).toBeLessThanOrEqual(cap); expect(V.cars.reduce((a, c) => a + c.n, 0)).toBeLessThanOrEqual(cap);
    }
    expect(streetView(load(1).state, 'domestic', 60)!.count).toBeLessThan(streetView(load(23).state, 'domestic', 60)!.count);
    expect(C.cap.high).toBeLessThanOrEqual(60); expect(C.cap.low).toBeGreaterThanOrEqual(30);
  });
  it('회사 하나가 내놓는 모양 수 상한(내 회사 6·다른 회사 3)', () => {
    const V = streetView(load(23).state, 'domestic', C.cap.high)!, per = new Map<string, number>();
    for (const c of V.cars) per.set(c.owner, (per.get(c.owner) ?? 0) + 1);
    for (const [o, n] of per) expect(n).toBeLessThanOrEqual(o === 'mine' ? C.ownerModels.mine : C.ownerModels.other);
  });
  it('결정론: 같은 저장·같은 달이면 같은 구성(다시 불러와도)', () => {
    for (const r of ['domestic', 'eu']) expect(JSON.stringify(streetView(load(23).state, r))).toBe(JSON.stringify(streetView(load(23).state, r)));
    const g = load(19); expect(JSON.stringify(streetView(g.state, 'domestic'))).toBe(JSON.stringify(streetView(g.state, 'domestic')));
  });
  it('진출하지 않은 해외 권역은 고를 수 없다(null), 국내는 늘 열림', () => {
    const g = Game.create({ seed: 3 }), R = streetRegions(g.state);
    expect(R[0]).toMatchObject({ id: 'domestic', open: true }); expect(R.slice(1).every((r) => !r.open)).toBe(true);
    for (const r of R.slice(1)) expect(streetView(g.state, r.id)).toBeNull();
    const h = load(23), open = streetRegions(h.state).filter((r) => r.open).map((r) => r.id);
    expect(open.length).toBeGreaterThan(1); for (const r of open) expect(streetView(h.state, r)).not.toBeNull();
  });
  it('차가 없는 초반: 내 차 0대, 가장 많이 보이는 내 차 없음, 경쟁사 차만 다닌다', () => {
    const g = Game.create({ seed: 5 }), V = streetView(g.state, 'domestic')!;
    expect(V.mine100).toBe(0); expect(V.myTop).toEqual([]); expect(V.cars.every((c) => c.kind !== 'mine')).toBe(true);
    expect(V.count).toBeLessThanOrEqual(C.cap.mid);
  });
  it('택시 표시: 법인·택시 고객층의 세단·해치백·미니밴만', () => {
    const g = load(23), gens = allGens(g.state);
    for (const c of streetView(g.state, 'domestic', 60)!.cars.filter((x) => x.taxi)) { const x = gens.find((q) => q.id === c.genId)!; expect(x.segment).toBe('fleet'); expect(C.taxiBodies).toContain(x.body); }
  });
});

describe('7.4.0 시대 단계', () => {
  it('1970년대 / 1980~90년대 / 2000~2010년대 / 2020년대 이후', () => {
    expect([1970, 1979, 1980, 1999, 2000, 2019, 2020, 2045].map(streetStage)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect([1, 4, 19, 23].map((v) => streetView(load(v).state, 'domestic')!.stage)).toEqual([0, 1, 2, 3]);
  });
});

describe('7.4.0 sim 불변', () => {
  it('거리 구성을 읽어도 상태·이후 진행이 같다, 저장 형식 26 그대로', () => {
    expect(SAVE_VERSION).toBe(27);
    const a = load(22), b = load(22), h0 = hash(a);
    for (const r of streetRegions(a.state).map((x) => x.id)) { streetView(a.state, r, 30); streetView(a.state, r, 60); if (r !== 'domestic' && streetRegions(a.state).find((x) => x.id === r)?.open) regionRanking(a.state, r); }
    expect(hash(a)).toBe(h0);
    for (let i = 0; i < 16; i++) { streetView(a.state, 'domestic'); a.tick(); b.tick(); }
    expect(hash(a)).toBe(hash(b));
  });
});
