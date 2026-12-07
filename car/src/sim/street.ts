// 7.4.0 거리 풍경(설계서 9.22): 한 권역의 거리에 다니는 차의 구성. 보기 전용 읽기 쿼리(순수 함수, 상태를 바꾸지 않는다).
// 같은 저장·같은 달이면 같은 구성(난수는 시드 해시만). 수치는 config.street
// 구성 = 권역에 '아직 다니는 차'(보급 대수 어림)의 비율: 판매 대수 × 연식별 잔존율.
//  - 내 차(국내): 세대의 월별 판매 기록(g.sales) 그대로
//  - 내 차(해외): 권역 누적 판매(w.total)를 판매 기간에 고르게 나눴다고 보고 잔존율 평균을 곱한다(달마다의 권역 판매 기록은 저장에 없다)
//  - 경쟁사·현지 업체·자회사: 지금 월 판매 어림 × 과거 그 차급 시장 규모 비율(시장 성장) × 잔존율. 그때 팔린 세대는 세대 시작 달로 고른다
import { config } from '../config';
import { REGIONS, RIVALS, bodyById, regionById } from '../data';
import { allGens } from './game';
import { REGION, bodyKey, cellMonthly, entryMonth, interp } from './market';
import { regionInfra } from './events';
import { hash01 } from './rng';
import { rivalHistory } from './rivals';
import { regionCellRows, regionOf } from './world';
import { monthOf, monthTime, yearOf, yearOfMonth } from './time';
import type { CarState } from './types';

const C = config.street, MPY = config.time.monthsPerYear, E = config.market.shareExp;
const AGE = C.life.zero * MPY; // 이보다 오래된 차는 남아 있지 않다

export type StreetKind = 'mine' | 'sub' | 'rival' | 'maker' | 'local';
/** 거리의 차 한 종류. n: 거리에 놓을 대수(상한 안), stock: 남아 있는 대수 어림, year: 외형 시대(세대 출시 연도) */
export interface StreetCar {
  key: string; kind: StreetKind; owner: string; name: string; company: string; body: string; year: number; stock: number; n: number; onSale: boolean;
  genId?: number; subId?: number; seed?: number; color?: string; ev?: boolean; taxi?: boolean; mob?: number; // mob: n 가운데 모빌리티 사업 차
}
export interface StreetOwner { id: string; kind: StreetKind; name: string; share: number; n: number; color: string; nem?: true }
export interface StreetView {
  region: string; regionName: string; year: number; month: number; stage: number; count: number; cap: number;
  cars: StreetCar[]; owners: StreetOwner[]; mine100: number; sub100: number; myTop: { name: string; n: number; stock: number }[]; charge: number; landmarks: string[]; total: number;
}

/** 연식별 잔존율(age: 산 지 몇 달) */
export const survival = (age: number): number => { const y = age / MPY; return y <= C.life.keep ? 1 : Math.max(0, 1 - (y - C.life.keep) / (C.life.zero - C.life.keep)); };
/** 시대 단계 0~3(1970년대 / 1980~90년대 / 2000~2010년대 / 2020년대 이후) */
export const streetStage = (year: number): number => C.stages.filter((y) => year >= y).length;
/** 거리를 고를 수 있는 권역: 국내 + 진출한 해외 권역(open) */
export const streetRegions = (s: CarState): { id: string; name: string; open: boolean }[] =>
  [{ id: REGION, name: '국내', open: true }, ...REGIONS.map((r) => ({ id: r.id, name: r.name, open: !!regionOf(s, r.id) }))];

type Acc = Map<string, Omit<StreetCar, 'n'>>;
const add = (acc: Acc, c: Omit<StreetCar, 'n' | 'stock'>, v: number) => { if (v <= 0) return; const o = acc.get(c.key); if (o) o.stock += v; else acc.set(c.key, { ...c, stock: v }); };
const seedOf = (...xs: number[]) => Math.floor(hash01(...xs) * 2 ** 31);
/** 지금 월 판매 v인 칸의 남은 대수(시장 성장 비율 × 잔존율), 달마다 genAt(mm)으로 나눠 담는다 */
function spread(v: number, body: string, rid: string, m: number, from: number, put: (mm: number, x: number) => void): void {
  const now = cellMonthly(body, monthTime(m), rid);
  if (v <= 0 || now <= 0) return;
  for (let a = 1; a <= AGE; a++) { const mm = m - a; if (mm < from) break; const x = v * survival(a) * cellMonthly(body, monthTime(mm), rid) / now; if (x > 0) put(mm, x); }
}
/** 경쟁사 칸에서 mm달에 팔린 세대(세대 목록은 칸마다 한 번만 셈한다) */
type Hist = (ri: number, body: string) => ReturnType<typeof rivalHistory>;
function rivalCar(s: CarState, hist: Hist, ri: number, body: string, mm: number): Omit<StreetCar, 'n' | 'stock'> {
  const r = s.rivals[ri], def = RIVALS.find((d) => d.id === r.id)!, H = hist(ri, body), g = H.filter((h) => h.start <= mm).at(-1) ?? H[0];
  return { key: `r:${r.id}:${body}:${g.n}`, kind: 'rival', owner: r.id, name: `${def.models[body] ?? bodyById(body).name} ${g.number}세대`, company: r.name, body, year: g.year, onSale: g === H.at(-1), seed: seedOf(s.seed, 10, ri, bodyKey(body), g.n), ...(def.ev ? { ev: true } : {}) };
}

/** 권역의 거리 구성. cap: 화질 단계의 차 수 상한. 진출하지 않은 해외 권역이면 null */
export function streetView(s: CarState, region: string, cap: number = C.cap.mid): StreetView | null {
  const dom = region === REGION, wr = dom ? null : regionOf(s, region);
  if (!dom && !wr) return null;
  const m = monthOf(s.week), year = yearOf(s.week), acc: Acc = new Map(), gens = allGens(s), memo = new Map<string, ReturnType<typeof rivalHistory>>();
  const hist: Hist = (ri, body) => { const k = `${ri}:${body}`; let h = memo.get(k); if (!h) memo.set(k, (h = rivalHistory(s, ri, body))); return h; };
  const nameOf = (id: number) => s.nameplates.find((n) => n.generations.some((g) => g.id === id));
  const myCar = (g: (typeof gens)[number]) => ({ key: `g:${g.id}`, kind: 'mine' as const, owner: 'mine', name: `${nameOf(g.id)?.name ?? ''} ${g.number}세대`, company: s.companyName, body: g.body, year: yearOfMonth(g.launchMonth), onSale: g.status !== 'discontinued', genId: g.id, ...(g.powertrain === 'ev' ? { ev: true } : {}), ...(g.segment === 'fleet' && C.taxiBodies.includes(g.body) ? { taxi: true } : {}) });
  if (dom) {
    const mine = new Map<string, Map<number, number>>(); // 차급 → 달 → 내 판매(경쟁사 몫을 셀 때 뺀다)
    for (const g of gens) g.sales.forEach((n, k) => {
      const mm = g.launchMonth + k, a = m - mm; if (a < 1 || a > AGE || n <= 0) return;
      add(acc, myCar(g), n * survival(a));
      const b = mine.get(g.body) ?? new Map<number, number>(); b.set(mm, (b.get(mm) ?? 0) + n); mine.set(g.body, b);
    });
    for (const x of [...(s.subs ?? [])].sort((a, b) => a.id - b.id)) for (const md of x.models) if (md.sold > 0) {
      spread(md.sold, md.body, REGION, m, x.founded, (_mm, v) => add(acc, { key: `s:${x.id}:${md.body}`, kind: 'sub', owner: `sub:${x.id}`, name: `${md.name} ${md.n + 1}세대`, company: x.name, body: md.body, year: yearOfMonth(md.start), onSale: true, subId: x.id, color: x.color, ...(md.ev ? { ev: true } : {}) }, v));
    }
    // 경쟁사: 그 칸 시장에서 내 판매·자회사 판매를 뺀 나머지를 지금 세기(A^지수)로 나눈다
    const bodies = [...new Set(s.rivals.flatMap((r) => Object.keys(r.models)))].sort();
    for (const body of bodies) {
      const now = cellMonthly(body, monthTime(m)); if (now <= 0) continue;
      const subNow = (s.subs ?? []).reduce((a, x) => a + x.models.reduce((b, md) => b + (md.body === body ? md.sold : 0), 0), 0);
      const R = s.rivals.map((r, ri) => ({ r, ri, w: r.models[body] && !s.rivalry?.out.includes(r.id) ? (r.cells[body] ?? 0) ** E : 0, from: entryMonth(s.seed, r.id) })).filter((x) => x.w > 0);
      for (let a = 1; a <= AGE; a++) {
        const mm = m - a, cell = cellMonthly(body, monthTime(mm)), there = R.filter((x) => mm >= x.from), tot = there.reduce((q, x) => q + x.w, 0);
        const pool = Math.max(0, cell - (mine.get(body)?.get(mm) ?? 0) - subNow * cell / now) * survival(a);
        if (pool <= 0 || tot <= 0) continue;
        for (const x of there) add(acc, rivalCar(s, hist, x.ri, body, mm), pool * x.w / tot);
      }
    }
  } else {
    for (const g of gens) {
      const w = g.world?.[region]; if (!w?.total) continue;
      const from = Math.max(g.launchMonth, wr!.since), to = Math.min(m - 1, g.endMonth ?? m - 1);
      let sum = 0, k = 0; for (let mm = from; mm <= to; mm++, k++) sum += survival(m - mm);
      if (k) add(acc, myCar(g), w.total * sum / k);
    }
    const CR = regionCellRows(s, region, m), R = regionById(region);
    for (const x of CR.rows) {
      const v = x.v * CR.rest;
      if (x.id === 'local' || x.id.startsWith('mk:')) {
        const mk = x.id === 'local' ? null : R.makers.find((y) => `mk:${y.id}` === x.id) ?? null, salt = hash01(s.seed, 41, bodyKey(x.id)) * C.makerCycle;
        spread(v, x.body, region, m, -Infinity, (mm, q) => {
          const y = yearOfMonth(mm), gy = y - Math.floor((y + salt) % C.makerCycle);
          add(acc, { key: `${mk ? x.id : 'l'}:${x.body}:${gy}`, kind: mk ? 'maker' : 'local', owner: mk ? x.id : 'local', name: mk ? mk.models[x.body] ?? bodyById(x.body).name : bodyById(x.body).name, company: mk?.name ?? '기타 현지 업체', body: x.body, year: gy, onSale: gy + C.makerCycle > year, seed: seedOf(s.seed, 42, bodyKey(x.id), bodyKey(x.body), gy), ...(mk ? { color: mk.color } : {}) }, q);
        });
      } else { const ri = s.rivals.findIndex((r) => r.id === x.id); spread(v, x.body, region, m, entryMonth(s.seed, x.id), (mm, q) => add(acc, rivalCar(s, hist, ri, x.body, mm), q)); }
    }
  }
  // 모빌리티 사업 차: 그 권역 사업의 투입 차(지난달 산 세대). 해외 사업 차는 국내 판매로 세므로 해외 거리에는 더한다
  const mobN = new Map<number, number>();
  for (const biz of Object.keys(s.mob?.u ?? {}).sort()) { const u = s.mob!.u[biz][region]; if (u?.n && u.last?.gen != null) mobN.set(u.last.gen, (mobN.get(u.last.gen) ?? 0) + u.n); }
  if (!dom) for (const [id, n] of mobN) { const g = gens.find((x) => x.id === id); if (g) add(acc, myCar(g), n); }

  // 회사마다 모양 수를 줄이고(남은 대수가 큰 차), 회사 몫으로 먼저 나눈 뒤 회사 안에서 나눈다(큰 나머지 순, 같으면 키 순)
  const all = [...acc.values()].sort((a, b) => b.stock - a.stock || (a.key < b.key ? -1 : 1)), total = all.reduce((a, x) => a + x.stock, 0);
  const owners = new Map<string, { list: typeof all; stock: number }>();
  for (const x of all) { const o = owners.get(x.owner) ?? { list: [], stock: 0 }; o.list.push(x); o.stock += x.stock; owners.set(x.owner, o); }
  const count = total > 0 ? Math.round(cap * interp(C.density.years, C.density.values, monthTime(m))) : 0;
  const split = <T>(items: T[], w: (x: T) => number, key: (x: T) => string, N: number): number[] => {
    const W = items.reduce((a, x) => a + w(x), 0), raw = items.map((x) => (W > 0 ? w(x) / W * N : 0)), out = raw.map(Math.floor);
    let left = N - out.reduce((a, x) => a + x, 0);
    for (const i of items.map((_, i) => i).sort((a, b) => raw[b] - out[b] - (raw[a] - out[a]) || (key(items[a]) < key(items[b]) ? -1 : 1))) { if (left <= 0) break; out[i]++; left--; }
    return out;
  };
  const O = [...owners].sort((a, b) => b[1].stock - a[1].stock || (a[0] < b[0] ? -1 : 1)), on = split(O, (x) => x[1].stock, (x) => x[0], count);
  const cars: StreetCar[] = [];
  O.forEach(([id, o], i) => {
    const keep = o.list.slice(0, id === 'mine' ? C.ownerModels.mine : C.ownerModels.other), ns = split(keep, (x) => x.stock, (x) => x.key, on[i]);
    keep.forEach((x, j) => { if (ns[j] > 0) cars.push({ ...x, n: ns[j], ...(x.genId !== undefined && mobN.get(x.genId) ? { mob: Math.min(ns[j], Math.round(ns[j] * Math.min(1, mobN.get(x.genId)! / x.stock))) } : {}) }); });
  });
  const colorOf = (id: string, x: (typeof all)[number]) => (id === 'mine' ? '#FFC94A' : x.kind === 'rival' ? RIVALS.find((d) => d.id === id)!.color : x.color ?? '#9aa3ad');
  const share = (id: string) => (total > 0 ? (owners.get(id)?.stock ?? 0) / total : 0);
  const subStock = [...owners].filter(([id]) => id.startsWith('sub:')).reduce((a, [, o]) => a + o.stock, 0);
  const land = s.land?.b ?? {}, done = (id: string) => land[id] && land[id].left === 0;
  return {
    region, regionName: dom ? '국내' : regionById(region).name, year, month: m, stage: streetStage(year), count, cap,
    cars, total,
    owners: O.map(([id, o], i) => ({ id, kind: o.list[0].kind, name: o.list[0].company, share: share(id), n: on[i], color: colorOf(id, o.list[0]), ...(s.nemesis?.id === id ? { nem: true as const } : {}) })),
    mine100: Math.round(share('mine') * 100), sub100: total > 0 ? Math.round(subStock / total * 100) : 0,
    myTop: (owners.get('mine')?.list ?? []).slice(0, 3).map((x) => ({ name: x.name, n: Math.round(x.stock / Math.max(1e-9, total) * 100), stock: x.stock })),
    charge: regionInfra(s.seed, m, region), // 7.10.0 권역 인프라
    landmarks: dom ? ['tower', 'hall'].filter(done) : done('flagship') && land.flagship.region === region ? ['flagship'] : [],
  };
}
