// 판매 공식(설계서 7.3). 국내 시장만, 지역 취향은 1. 유행과 시대 사건(11장)의 배수가 들어간다
import { config } from '../config';
import { competeP } from './compete';
import { COMPAT, MARKET, RIVALS, SEGMENTS, VARIANTS, bodyById, optionById, powertrainById, regionById } from '../data';
import { grades, lifeFactor } from './cars';
import { eraCostAdd, repEffect, salesFleetMult } from './company';
import { equipOf, expectMult } from './equip';
import { REGION, chargingInfra, eraNow, type EraNow, eraWeights, marketMult, ptInfraMult, requiredOptions, rivalHitAdd, trendOf } from './events';
import { hash01, type Rng } from './rng';
import { EV, batteryValue, evDemandMult } from './ev';
import { diffOf } from './difficulty';
import { STATS, type Battery, type Equip, type CarState, type Generation, type RivalDef, type RivalModel, type RivalState, type Stats } from './types';

export { REGION };

/** 표 보간(범위 밖은 끝값). t는 소수 연도(달마다 매끄럽게). geometric이면 두 점 사이를 비율로(연 규모: 일정한 성장률) */
export function interp(years: number[], vals: number[], t: number, geometric = false): number {
  if (t <= years[0]) return vals[0];
  for (let i = 1; i < years.length; i++) if (t <= years[i]) {
    const f = (t - years[i - 1]) / (years[i] - years[i - 1]), a = vals[i - 1], b = vals[i];
    return geometric && a > 0 && b > 0 ? a * (b / a) ** f : a + (b - a) * f;
  }
  return vals[vals.length - 1];
}

/** 칸(지역 × 차체)의 월 규모(대). t: 소수 연도(monthTime). region(4.0.0): 해외 권역(생략하면 국내) */
export function cellMonthly(body: string, t: number, region = REGION): number {
  const m = region === REGION ? MARKET[REGION] : regionById(region), share = m.bodyShare[body];
  if (!share) return 0;
  return (interp(m.years, m.annual, t, true) * interp(m.years, share, t) * config.market.scale) / config.time.monthsPerYear;
}

/** 매력(차, 고객층) = Σ 가중치 × 표시 등급/5 × 궁합 × 유행. w: 사건이 바꾼 가중치(생략하면 자료값), trend: 유행 계수(차체 × 동력, 생략하면 1) */
export function attractiveness(g: Stats, body: string, segment: string, w?: Stats, trend = 1, compat = COMPAT[body]?.[segment] ?? 1): number {
  const seg = SEGMENTS.find((s) => s.id === segment)!, ww = w ?? seg.w;
  return STATS.reduce((a, k) => a + ww[k] * (g[k] / config.grade.mid), 0) * compat * trend;
}

/** 가격 매력 = (기준가 × 매력 / 판매가)^ε, 0.2~2.5. 기준가보다 비싸면 (기준가/판매가)^6, 기준가의 108%(overpriceHardAt)를 넘으면 그 넘는 부분에 ^20을 더 곱한다(자르기 뒤, 0.5.0) */
export const priceAppeal = (basePrice: number, attract: number, price: number, eps: number): number =>
  Math.min(config.market.priceAppealMax, Math.max(config.market.priceAppealMin, ((basePrice * attract) / price) ** eps))
  * Math.min(1, basePrice / price) ** config.market.overpriceExp * Math.min(1, (basePrice * config.market.overpriceHardAt) / price) ** config.market.overpriceHardExp;

/** 시장 기준가(0.4.2) = 차체 기준가 + 지금 규제 의무 장비의 원가. 모든 회사가 의무 장비를 넣으므로 시장 가격이 그만큼 오른다(가격 매력·가성비 평론·봇 가격에 쓴다) */
/** 1.0.0: powertrain을 주면 그 동력의 시장 가산(powertrains.json premium, 연도 표 보간)을 곱한다. 하이브리드·전기차는 원가가 비싼 만큼 시장 가격도 높다(없으면 기준가에 팔 때 적자) */
export const basePriceOf = (s: CarState, body: string, powertrain?: string): number => bodyById(body).basePrice * priceErosion(Math.floor(s.week / config.time.weeksPerMonth)) * (1 + ptPremium(powertrain, s.week / config.time.weeksPerMonth / config.time.monthsPerYear + config.time.startYear)) + requiredOptions(s).reduce((a, o) => a + optionById(o).cost, 0);
/** 1.0.0 옵션 하나를 손님이 쳐 주는 값 = 옵션 원가 × (1 + 시대 원가 상승) × (그 옵션이 올리는 능력치(실용·디자인·품질)에 대한 이 고객층의 가중치 평균이 fitMin 이상이면 good, 아니면 bad).
 *  맞는 장비를 맞는 손님에게 넣으면 원가보다 조금 더 받고, 아무 장비나 넣으면 손해(전에는 옵션 값이 기준가에 없어 넣을수록 대당 이익이 줄었다) */
export function optionValue(id: string, segment: string, year = config.time.startYear): number {
  const o = optionById(id), w = SEGMENTS.find((x) => x.id === segment)?.w, tot = o.U + o.D + o.Q, V = config.optionValue;
  const fit = w && tot > 0 ? (o.U * w.U + o.D * w.D + o.Q * w.Q) / tot : 0;
  return o.cost * (1 + eraCostAdd(year)) * (fit >= V.fitMin ? V.good : V.bad); // 시대 원가 상승(eraCostAdd)만큼 값도 오른다(공장 원가 배수 ≤ 1이므로 맞는 옵션은 대당 이익을 줄이지 않는다)
}
/** 1.0.0 차별 기준가 = 차급 기준가(basePriceOf: 동력 가산·의무 장비 포함) + 단 옵션(의무 장비 제외)의 값. 가격 매력·가성비 평론·최고 이익 가격·자동 가격 % 기준·화면 '기준가'가 같이 쓴다 */
export function carBasePrice(s: CarState, car: { body: string; segment: string; powertrain?: string; options?: string[]; battery?: Battery; variant?: string }): number {
  const req = requiredOptions(s);
  return basePriceOf(s, car.body, car.powertrain) * variantPrice(car.variant) + (car.powertrain === EV ? batteryValue(s, car.body, car.battery) : 0) + (car.options ?? []).reduce((a, o) => a + (req.includes(o) ? 0 : optionValue(o, car.segment, s.week / config.time.weeksPerMonth / config.time.monthsPerYear + config.time.startYear)), 0);
}
/** 7.7.0 파생 종류의 고객층 궁합 배수(variants.json segs, 없으면 1) */
/** 7.9.0 동력 종류의 고객층 궁합 배수(LPG는 법인·택시에 강함, 없으면 1) */
export const ptSeg = (powertrain: string | undefined, segment: string): number => (powertrain ? powertrainById(powertrain).segs?.[segment] ?? 1 : 1);
export const variantSeg = (variant: string | undefined, segment: string): number => (variant ? VARIANTS.find((v) => v.id === variant)?.segs?.[segment] ?? 1 : 1);
/** 1.3.0 파생 모델의 시장 기준가 배수(차급 기준가 몫에만, 없으면 1) */
export const variantPrice = (variant?: string): number => (variant ? VARIANTS.find((v) => v.id === variant)?.price ?? 1 : 1);
/** 판매 중인 세대의 차별 기준가(지금 판의 옵션) */
export const genBasePrice = (s: CarState, g: Generation): number => carBasePrice(s, { body: g.body, segment: g.segment, powertrain: g.powertrain, options: currentEdition(g).options, battery: currentEdition(g).battery, variant: g.variant });
/** 동력의 시장 가격 가산(1.0.0). t: 소수 연도 */
export const ptPremium = (powertrain: string | undefined, t: number): number => { const p = powertrain ? powertrainById(powertrain).premium : undefined; return p ? interp(p.years, p.values, t) : 0; };
/** 0.5.1 시장 포화(가격 경쟁): fromYear부터 시장 기준가가 해마다 perYear씩 낮아진다(최대 max). month: 월 번호 */
export const priceErosion = (month: number): number => { const e = config.market.erosion, y = config.time.startYear + month / config.time.monthsPerYear; return 1 - Math.min(e.max, Math.max(0, (y - e.fromYear) * e.perYear)); };

/** 판매 계산에 필요한 차 한 대의 요약(출시 전 미리보기에도 쓴다). powertrain: 동력 종류(유행·사건 수요 배수, 없으면 배수 1) */
export interface SaleCar { body: string; segment: string; segment2?: string; stats: Stats; price: number; awareness: number; life: number; powertrain?: string; options?: string[]; equip?: Equip; legacy?: boolean; level?: number; battery?: Battery; evPlatform?: boolean; variant?: string } // variant(1.3.0): 파생 모델(차별 기준가 배수) // level·battery·evPlatform(1.2.0): 전기차 주행 거리(없으면 주행 거리 배수 1) // legacy(1.1.0): 옛 구성(기대 효과 없음) // options(1.0.0): 단 옵션(차별 기준가에 쓴다)

/** 점유 점수 A(차, 고객층) = 매력 × 가격 매력 × 인지도 × 수명. 등급은 그해 기준(소수 연도는 내림). fleetMult: 영업 직원의 법인·택시 매력 배수(9.1).
 *  w·trend: 사건이 바꾼 고객층 가중치와 유행 계수(생략하면 자료값·1) */
export function scoreA(c: SaleCar, segment: string, year: number, fleetMult = 1, w?: Stats, trend = 1, base = bodyById(c.body).basePrice, compat?: number, epsMult = 1): number {
  const vk = variantSeg(c.variant, segment) * ptSeg(c.powertrain, segment), k = vk === 1 ? compat : (compat ?? COMPAT[c.body]?.[segment] ?? 1) * vk; // 7.7.0 파생 종류의 고객층 궁합 배수
  const attract = attractiveness(grades(c.stats, Math.floor(year)), c.body, segment, w, trend, k) * (segment === config.staff.sales.fleetSegment ? fleetMult : 1);
  const eps = SEGMENTS.find((s) => s.id === segment)!.eps * epsMult; // epsMult(4.0.0): 권역 가격 민감도
  const aw = Math.min(1, c.awareness * (segment === c.segment ? config.market.primaryBoost : segment === c.segment2 ? config.market.secondaryBoost : 1)); // 7.7.0 보조 겨냥
  return attract * priceAppeal(base, attract, c.price, eps) * aw * c.life;
}

/** 월 수요(생산 상한 적용 전) = Σ 고객층 칸 월 규모 × 비중 × 점유율. others: 같은 칸의 내 다른 차. year: 소수 연도(monthTime, 시장 규모가 달마다 변한다).
 *  시대 사건(11장): 칸 규모 × 차체 수요 × 시장 규모, 고객층 비중 × 고객층 배수, 가중치 배수, 유행(차체 × 동력), 동력 수요 배수, 전기는 × 충전 인프라, 경쟁 차 히트작 */
/** 0.10.0 판매 요인 분해용 바꿔 넣기(생략하면 실제 계산): noEra 시대 사건 효과(충전 인프라 포함) 없음, rivalA 경쟁 차마다 이 A(난이도 배수 전, 히트작 없음),
 *  noOthers 같은 차급의 우리 다른 차 없음, compatSeg 이 고객층의 궁합을 1로 */
export interface DemandAlt { bySeg?: Record<string, number>; hideCompat?: string[]; noEra?: boolean; rivalA?: number; noOthers?: boolean; compatSeg?: string; noExpect?: boolean; noEv?: boolean; noSubs?: boolean; region?: string } // bySeg(7.7.0): 고객층별 몫(배수 전 칸 몫)을 여기에 더해 준다(읽기 전용 출력), hideCompat(7.7.0): 이 고객층들의 차체 궁합을 1로(기획 화면 어림: 아직 모르는 궁합을 드러내지 않게) // region(4.0.0): 해외 권역의 수요(같은 공식에 권역 매개변수: 규모·차체 비중·가중치·가격 민감도·시장 가격·동력 배수·그 권역의 경쟁사 세기와 현지 업체 몫. 경쟁 2부·자회사·영업 직원 효과는 국내만) // noExpect(1.1.0): 장비 기대 효과 없음, noEv(1.2.0): 주행 거리·충전 속도 효과 없음, noSubs(3.0.0): 자회사 효과(제 살 깎기·할부) 없음
const NO_ERA: EraNow = { statW: {}, body: {}, pt: {}, seg: {}, market: {}, trendAdd: {}, loan: 1, production: 1 };
export function monthlyDemand(state: CarState, car: SaleCar, others: SaleCar[], year: number, alt: DemandAlt = {}): number {
  const m = Math.floor((year - config.time.startYear) * config.time.monthsPerYear + 1e-6), n = alt.noEra ? NO_ERA : eraNow(state.seed, m);
  if (alt.region) return regionDemand(state, car, others, year, m, n, alt.region);
  const size = cellMonthly(car.body, year) * (n.body[car.body] ?? 1) * marketMult(n), mix = MARKET[REGION].mix[car.body] ?? {};
  const e = config.market.shareExp, fm = salesFleetMult(state), rm = diffOf(state).rivalMult; // rm: 난이도의 경쟁 차 A 배수
  const em = new Map<SaleCar, number>(), exp = (c: SaleCar) => { let v = em.get(c); if (v === undefined) em.set(c, (v = alt.noExpect || c.legacy ? 1 : expectMult(c.equip ?? equipOf({ options: c.options ?? [] }), c.body, Math.floor(year)))); return v; }; // 1.1.0 시대의 기대(장비)
  const tr = (c: SaleCar) => trendOf(c.body, year, n) * (c.powertrain ? trendOf(c.powertrain, year, n) : 1);
  const withExp = (c: SaleCar): SaleCar => { const v = exp(c); return v === 1 ? c : { ...c, life: c.life * v }; }; // 점유 점수 A에 곱한다(매력에 곱하면 가격 매력에도 들어가 효과가 세 번 겹친다)
  const trMine = tr(car), bp = new Map<SaleCar, number>(), baseOf = (c: SaleCar) => { let v = bp.get(c); if (v === undefined) bp.set(c, (v = carBasePrice(state, c))); return v; }; // 1.0.0 차별 기준가(성능: 고객층마다 다시 구하지 않는다)
  let total = 0, rivals = 0;
  const resp = alt.rivalA === undefined ? rivalResponse(state, car.body, year) : 1;
  for (const r of state.rivals) rivals += ((alt.rivalA ?? (r.cells[car.body] ?? 0) * resp + rivalHitAdd(state, r.id, car.body, m)) * rm) ** e; // 경쟁 차는 고객층과 무관(1.0.0 성능: 한 번만)
  const subs = state.subs?.length && !alt.noSubs;
  if (subs) rivals += config.subs.cannibal * subPull(state, car.body, false) + config.subs.badge.cannibal * subPull(state, car.body, true); // 3.0.0 제 살 깎기: 같은 차급 자회사 모델을 약하게 센다. 3.1.0 본사 차 배지 모델은 크게
  const carE = withExp(car), othersE = others.map(withExp);
  for (const seg of SEGMENTS) {
    const w = (mix[seg.id] ?? 0) * (n.seg[seg.id] ?? 1);
    if (w <= 0) continue;
    const ww = eraWeights(seg.w, n);
    const mine = scoreA(carE, seg.id, year, fm, ww, trMine, baseOf(car), alt.compatSeg === seg.id || alt.hideCompat?.includes(seg.id) ? 1 : undefined) ** e;
    let rest = rivals;
    if (!alt.noOthers) for (const o of othersE) if (o.body === car.body) rest += scoreA(o, seg.id, year, fm, ww, tr(o), baseOf(o)) ** e;
    if (mine > 0) { const v = size * w * (mine / (mine + rest)); total += v; if (alt.bySeg) alt.bySeg[seg.id] = (alt.bySeg[seg.id] ?? 0) + v; }
  }
  if (car.powertrain) total *= (n.pt[car.powertrain] ?? 1) * (alt.noEra ? 1 : ptInfraMult(state.seed, m, car.powertrain));
  if (car.powertrain === EV && !alt.noEv) total *= evDemandMult(state, car, year); // 1.2.0 주행 거리(같은 단계 표준 배터리 대비)·충전 속도
  if (subs) total *= subSalesMult(state); // 3.0.0 할부 금융
  return total;
}
/** 4.0.0 해외 권역 수요: 국내 공식(monthlyDemand)과 같은 계산에 권역 매개변수를 넣는다. 경쟁 차 = 각 경쟁사 판매 계산용 세기(정규화) × 권역 배수(인수한 회사 제외) + 현지 업체 몫 */
function regionDemand(state: CarState, car: SaleCar, others: SaleCar[], year: number, m: number, n: EraNow, rid: string): number {
  const R = regionById(rid), size = cellMonthly(car.body, year, rid) * (n.body[car.body] ?? 1) * marketMult(n, rid);
  if (size <= 0) return 0;
  const mix = MARKET[REGION].mix[car.body] ?? {}, e = config.market.shareExp, pm = R.priceMult;
  const rivals = regionRivalPull(state, rid, car.body, m);
  const exp = (c: SaleCar): SaleCar => { const v = c.legacy ? 1 : expectMult(c.equip ?? equipOf({ options: c.options ?? [] }), c.body, Math.floor(year)); return v === 1 ? c : { ...c, life: c.life * v }; };
  const tr = (c: SaleCar) => trendOf(c.body, year, n) * (c.powertrain ? trendOf(c.powertrain, year, n) : 1);
  const carE = exp(car), othersE = others.filter((o) => o.body === car.body).map((o) => ({ c: exp(o), tr: tr(o), base: carBasePrice(state, o) * pm }));
  const trMine = tr(car), baseMine = carBasePrice(state, car) * pm;
  let total = 0;
  for (const seg of SEGMENTS) {
    const w = (mix[seg.id] ?? 0) * (n.seg[seg.id] ?? 1);
    if (w <= 0) continue;
    const ww = regionWeights(eraWeights(seg.w, n), R.w);
    const mine = scoreA(carE, seg.id, year, 1, ww, trMine, baseMine, undefined, R.eps) ** e;
    let rest = rivals;
    for (const o of othersE) rest += scoreA(o.c, seg.id, year, 1, ww, o.tr, o.base, undefined, R.eps) ** e;
    if (mine > 0) total += size * w * (mine / (mine + rest));
  }
  if (car.powertrain) total *= (n.pt[car.powertrain] ?? 1) * (R.pt[car.powertrain] ? interp(R.years, R.pt[car.powertrain], year) : 1) * ptInfraMult(state.seed, m, car.powertrain, rid);
  if (car.powertrain === EV) total *= evDemandMult(state, car, year);
  return total;
}
/** 고객층 가중치 × 권역 배수, 합 1로 다시 맞춘다 */
export const regionWeights = (w: Stats, k: Stats): Stats => { const x = { ...w }; let t = 0; for (const s of STATS) t += (x[s] *= k[s] ?? 1); for (const s of STATS) x[s] /= t; return x; };
const pullCaches = new WeakMap<RivalState[], Map<string, number>>(); // 성능: 같은 달·같은 경쟁사 상태면 같은 값(권역 수요·가격 어림이 차마다 부른다). 7.1.0: 판(경쟁사 배열)마다 따로 둔다. 전에는 같은 시드의 다른 판이 경쟁 모델이 달라도 값을 나눠 써 불러온 순서에 따라 결과가 달라질 수 있었다
/** 4.0.0 권역 한 차급의 경쟁 몫 Σ(경쟁 차 A × 난이도 배수)^지수 + 현지 업체 몫.
 *  7.4.0 fresh: 캐시를 읽지도 채우지도 않는다(화면 전용 호출). 캐시 키에 경쟁사 세기가 없어, 화면이 달 중간에 채운 값을 월말 정산이 그대로 써 진행이 달라졌다.
 *  7.5.0 근본 원인을 고침: 키에 경쟁 모델(세대·출시 달)이 들어가 fresh 없이 불러도 진행이 바뀌지 않는다(자회사 인수 창 어림 brandMonth 등) */
export function regionRivalPull(s: CarState, rid: string, body: string, m: number, fresh = false): number {
  let pullCache = pullCaches.get(s.rivals); if (!pullCache) pullCaches.set(s.rivals, (pullCache = new Map()));
  const key = `${rid}:${body}:${m}:${s.rivals.map((r) => r.models[body] ? `${r.models[body].n}@${r.models[body].start}@${r.f ?? 1}` : '-').join(',')}:${s.rivalry?.out.join(',') ?? ''}:${s.difficulty ?? ''}`, c = pullCache.get(key); // 7.5.0 경쟁 모델(세대·출시 달)을 키에 넣는다: 월말이 새 모델로 바꾸기 전에 화면·어림이 채운 값을 정산이 쓰지 않게. 7.13.0 판매 배수 f도(달 중간에 바뀜)
  if (c !== undefined && !fresh) return c;
  const e = config.market.shareExp, rm = diffOf(s).rivalMult, norm = cellNorm(s.rivals, s.seed, body, m);
  const k = regionNorm(s, rid, body, m, norm); // 7.12.0 권역 정규화: 새 경쟁사는 그 권역의 경쟁 몫을 나눠 가질 뿐(새 회사가 없으면 1)
  let v = regionById(rid).local * (rivalBase(m) * rm) ** e;
  for (const r of s.rivals) if (r.models[body] && !s.rivalry?.out.includes(r.id)) v += (rivalCellA(s.rivals, s.seed, r, body, m, norm) * rivalReach(r.id, rid, m) * rm) ** e * k;
  if (fresh) return v;
  if (pullCache.size > 4000) pullCache.clear();
  pullCache.set(key, v);
  return v;
}
/** 7.12.0 경쟁사의 권역 세기 배수: rivals.json regions × 진출 전이면 0(reach 연도, 없으면 처음부터) */
export function rivalReach(id: string, rid: string, m: number): number {
  const d = defR(id), y = d.reach?.[rid];
  return y !== undefined && config.time.startYear + m / config.time.monthsPerYear < y ? 0 : d.regions[rid] ?? 1;
}
/** 7.12.0 권역 정규화 배수: 7.12.0에 더한 회사(config.rivals.base6 밖)가 있으면, 그 권역의 경쟁 합(기대 세기)이 원래 6곳만 있을 때와 같게 맞춘다.
 *  새 회사가 없으면 1(7.11.0과 같은 값). 기대 세기 = 세기 몫 × max(0, 기본 A + 강약)^지수 × 권역 배수^지수(정규화 배수 포함) */
export function regionNorm(s: CarState, rid: string, body: string, m: number, norm: number): number {
  const B = config.rivals.base6 as readonly string[];
  if (s.rivals.every((r) => B.includes(r.id) || !r.models[body])) return 1;
  const b = rivalBase(m), e = config.market.shareExp, old = s.rivals.filter((r) => B.includes(r.id)), nb = cellNorm(old, s.seed, body, m);
  let num = 0, den = 0;
  for (const r of s.rivals) {
    const d = defR(r.id), c = d.cells[body];
    if (c === undefined || !r.models[body] || s.rivalry?.out.includes(r.id)) continue;
    const w = presence(d, s.seed, m) * Math.max(0, b + c) ** e * rivalReach(r.id, rid, m) ** e;
    den += w * norm ** e; if (B.includes(r.id)) num += w * nb ** e;
  }
  return den > 0 && num > 0 ? num / den : 1;
}
/** 3.0.0 한 차급의 자회사 모델 점유 점수 합(A^지수, 이번 달 값). 경쟁 몫 계산(본사 제 살 깎기·경쟁 모델 점유·자회사 판매)이 함께 쓴다 */
export const subPull = (s: CarState, body: string, badge?: boolean): number => (s.subs ?? []).reduce((a, x) => a + x.models.reduce((b, md) => b + (md.body === body && (badge === undefined || (md.car?.how === 'badge') === badge) ? md.a ** config.market.shareExp : 0), 0), 0); // badge(3.1.0): true면 배지 모델만, false면 배지가 아닌 모델만
/** 3.0.0 할부 금융 자회사의 본사 판매 배수 */
export const subSalesMult = (s: CarState): number => 1 + (s.subs ?? []).reduce((a, x) => a + (x.kind === 'finance' ? x.effect : 0), 0);

/** 1.0.0 경쟁사의 대응(설계서 7.4 '쉬운 독점 방지'): 지난달 이 차급에서 우리 판매가 칸 월 규모의 share0를 넘으면 그 넘는 몫 × k만큼 경쟁 차 A가 세진다.
 *  시장이 성숙하는 from~to년에 0에서 1로 켜진다(창업 초기 작은 시장에서는 없음). 한 차급을 장악한 회사일수록 그 차급의 웃돈·판매가 줄어든다 */
export function rivalResponse(state: CarState, body: string, t: number): number {
  const R = config.rivals.response, on = Math.min(1, Math.max(0, (t - R.from) / (R.to - R.from)));
  if (on <= 0) return 1;
  let sold = 0;
  for (const n of state.nameplates) for (const g of n.generations) if (g.body === body && g.status !== 'discontinued') sold += g.sales.at(-1) ?? 0;
  const size = cellMonthly(body, t);
  return size > 0 ? 1 + on * R.k * (competeP(state)?.respK ?? 1) * Math.max(0, sold / size - R.share0) : 1; // 7.13.0 경쟁 세기 배수
}
export const currentEdition = (g: Generation) => g.editions[g.editions.length - 1];
export const ageMonths = (g: Generation, month: number): number => month - g.launchMonth;
/** 수명 나이(페이스리프트로 되돌아간 나이) */
export const lifeAge = (g: Generation, month: number): number => month - g.lifeMonth;
export const toSaleCar = (g: Generation, month: number): SaleCar => {
  const ed = currentEdition(g);
  return { body: g.body, segment: g.segment, ...(g.segment2 ? { segment2: g.segment2 } : {}), stats: ed.stats, price: ed.price, awareness: g.awareness, life: lifeFactor(lifeAge(g, month)), powertrain: g.powertrain, options: ed.options, equip: ed.equip ?? equipOf(ed), ...(ed.equipLegacy ? { legacy: true } : {}), level: ed.level, battery: ed.battery, evPlatform: g.evPlatform, ...(g.variant ? { variant: g.variant } : {}) };
};

/** 목표 인지도 = 0.15 + 평판/250 + 마케팅 가산 + 입소문(품질 등급) */
export function awarenessTarget(reputation: number, marketing: number, qGrade: number): number {
  const a = config.awareness;
  return Math.min(1, Math.max(0, a.base + repEffect(reputation) / a.repDiv + a.marketingTarget[marketing] + a.wordOfMouth * qGrade));
}
/** 출시 시 인지도 = 0.15 + 평판/250 + 평론 보너스 */
export function awarenessStart(reputation: number, reviewAvg: number): number {
  const a = config.awareness;
  return Math.min(1, Math.max(0, a.base + repEffect(reputation) / a.repDiv + (reviewAvg - config.grade.mid) * a.reviewPer));
}

/** 경쟁사: 칸마다 첫 모델의 기본 A = 기본값 + 강약 ± 난수. 처음 3곳은 게임 난수(1단계와 같은 순서), 4.0.0에 더한 회사·늦게 더한 칸은 해시. 첫 모델의 나이는 해시로 흩는다.
 *  4.0.0: 처음부터 있는 회사만(등장 연도가 있는 회사는 updateRivals가 그때 더한다). 자료 순서 = 처음 3곳(ID 순) 뒤에 새 회사 */
export function initRivals(rng: Rng, seed: number): RivalState[] {
  const out = RIVALS.filter((r) => !r.from).map((r, ri) => {
    const cells: Record<string, number> = {}, models: Record<string, RivalModel> = {};
    for (const body of Object.keys(r.cells).sort()) {
      const n = rivalNoise(r.id);
      const base = rivalBase(0) + r.cells[body] + (hashFirst(r.id, body) ? (hash01(seed, 4, ri, bodyKey(body)) * 2 - 1) * n : rng.range(-n, n));
      models[body] = firstRivalModel(seed, ri, body, base);
    }
    return { id: r.id, name: r.name, cells, models };
  });
  updateRivals(out, seed, 0);
  return out;
}
const defR = (id: string): RivalDef => RIVALS.find((x) => x.id === id)!;
/** 강약 난수 폭(회사마다, 없으면 config) */
export const rivalNoise = (id: string): number => defR(id).noise ?? config.rivals.noise;
/** 첫 모델의 강약 난수를 해시로 뽑는 칸(4.0.0에 더한 회사 전부와 0.6.0에 더한 칸) */
export const hashFirst = (id: string, body: string): boolean => !defR(id).legacy || (config.rivals.lateCells as readonly string[]).includes(body);
/** 4.0.0 등장 연도가 있는 회사가 나타나는 달(연도 ± entryJitter개월, 시드 해시) */
export const entryMonth = (seed: number, id: string): number => { const d = defR(id), j = config.rivals.entryJitter; return d.from === undefined ? -Infinity : (d.from - config.time.startYear) * config.time.monthsPerYear + Math.floor(hash01(seed, 91, bodyKey(id)) * (2 * j + 1)) - j; };
/** 4.0.0 전기차 전문 회사의 세기 몫(0~1) */
export const evPresence = (seed: number, m: number): number => Math.min(1, config.rivals.evFloor + chargingInfra(seed, m) * config.rivals.evPer);
/** 7.12.0 연대별 세력 곡선(rivals.json power, 없으면 1) */
export const rivalPower = (d: RivalDef, m: number): number => (d.power ? interp(d.power.years, d.power.vals, config.time.startYear + m / config.time.monthsPerYear) : 1);
/** 판매 계산에 드는 세기 몫: 전기차 전문 회사는 충전 인프라만큼(4.0.0) × 세력 곡선(7.12.0) */
export const presence = (d: RivalDef, seed: number, m: number): number => (d.ev ? evPresence(seed, m) : 1) * rivalPower(d, m);
/** 4.0.0 경쟁 세기 정규화 배수(차급마다): 지금 있는 회사들의 Σ 몫 × (기본 A + 강약)^지수가 처음 3곳의 합과 같아지게 */
export function cellNorm(rivals: RivalState[], seed: number, body: string, m: number): number {
  const b = rivalBase(m), e = config.market.shareExp;
  let ref = 0, tot = 0;
  for (const id of config.rivals.refIds) { const c = defR(id).cells[body]; if (c !== undefined) ref += Math.max(0, b + c) ** e; }
  for (const r of rivals) { const d = defR(r.id), c = d.cells[body]; if (c !== undefined && r.models[body]) tot += presence(d, seed, m) * Math.max(0, b + c) ** e; }
  return tot > 0 && ref > 0 ? (ref / tot) ** (1 / e) : 1;
}
/** 4.0.0 경쟁 차 한 칸의 판매 계산용 세기(정규화·전기차 몫 포함, 경쟁 2부 가감 전) */
export function rivalCellA(rivals: RivalState[], seed: number, r: RivalState, body: string, m: number, norm = cellNorm(rivals, seed, body, m)): number {
  const d = defR(r.id);
  const p = presence(d, seed, m);
  return rivalA(r.models[body], m) * norm * (r.f ?? 1) * (p === 1 ? 1 : p ** (1 / config.market.shareExp)) * (r.sis?.[body] !== undefined && m < r.sis[body] ? 1 + config.coop.dev.boost : 1); // 7.12.0 공동 개발 자매 모델
}
/** 경쟁사의 성장(3단계 설계 결정 b): 경쟁 차 기본 A = 1970년 base에서 해마다 growth씩 올라 max에서 멈춘다. 새 모델을 낼 때의 달로 정한다 */
export const rivalBase = (month: number): number => {
  const r = config.rivals;
  return Math.min(r.baseMax, r.base + (r.baseGrowth * month) / config.time.monthsPerYear);
};
export const bodyKey = (body: string): number => [...body].reduce((h, ch) => Math.imul(h, 31) + ch.charCodeAt(0), 7) >>> 0;
export const rivalCycle = (seed: number, ri: number, body: string, n: number, id?: string): number => { // id(7.12.0): 회사별 주기 범위(rivals.json cycle)
  const [lo, hi] = (id && RIVALS.find((x) => x.id === id)?.cycle) || [config.rivals.cycleMin, config.rivals.cycleMax];
  return lo + Math.floor(hash01(seed, 1, ri, bodyKey(body), n) * (hi - lo + 1));
};
/** 이미 있던 칸 값(base)으로 첫 모델을 만든다. 출시 달은 0 이전으로 흩어 둔다(모든 경쟁 차가 한꺼번에 낡지 않게) */
export function firstRivalModel(seed: number, ri: number, body: string, base: number, id?: string): RivalModel {
  const cycle = rivalCycle(seed, ri, body, 0, id);
  return { n: 0, start: 0 - Math.floor(hash01(seed, 2, ri, bodyKey(body)) * cycle), cycle, base }; // 0 -: -0이 저장 왕복에서 0이 되어 상태 비교가 어긋나지 않게
}
/** 4.0.0 새로 나타나는 회사(또는 저장 변환으로 더하는 회사)의 첫 라인업: 첫 모델 출시를 m 이전 반 주기 안으로 흩는다. 강약 난수는 해시 */
export function enterRival(seed: number, ri: number, id: string, m: number): RivalState {
  const d = defR(id), models: Record<string, RivalModel> = {};
  for (const body of Object.keys(d.cells).sort()) {
    const md = firstRivalModel(seed, ri, body, 0, id), start = m + Math.floor(md.start / 2);
    models[body] = { ...md, start, base: rivalBase(Math.max(0, start)) + d.cells[body] + (hash01(seed, 4, ri, bodyKey(body)) * 2 - 1) * rivalNoise(id) };
  }
  return { id, name: d.name, cells: {}, models };
}
/** 경쟁 차의 지금 A: 새 모델 × (1 + fresh) × (1 − decay)^수명 나이. 주기 절반에 페이스리프트(수명 나이 40%로) */
export function rivalA(md: RivalModel, month: number): number {
  const r = config.rivals, age = month - md.start, half = md.cycle * r.faceliftAt;
  const life = age < half ? age : half * r.faceliftKeep + (age - half);
  return md.base * (1 + r.fresh) * (1 - r.decay) ** life;
}
/** 매달: 등장할 때가 된 회사를 더하고(4.0.0), 주기가 끝난 칸은 새 모델(기본 A를 해시 난수로 다시 뽑음, 게임 난수 소비 없음), 그리고 칸 값 갱신(정규화 포함). ID·차체 순 */
export function updateRivals(rivals: RivalState[], seed: number, month: number): void {
  for (const d of RIVALS) if (d.from !== undefined && !rivals.some((r) => r.id === d.id) && month >= entryMonth(seed, d.id)) { rivals.push(enterRival(seed, rivals.length, d.id, month)); break; } // 7.12.0 한 달에 한 곳(옛 저장은 지난 회사가 차례로 들어온다)
  rivals.forEach((st, ri) => {
    const def = RIVALS.find((x) => x.id === st.id);
    for (const body of Object.keys(st.models).sort()) {
      const md = st.models[body];
      if (month - md.start >= md.cycle) {
        const n = md.n + 1;
        st.models[body] = { n, start: month, cycle: rivalCycle(seed, ri, body, n, st.id), base: rivalBase(month) + (def?.cells[body] ?? 0) + (hash01(seed, 3, ri, bodyKey(body), n) * 2 - 1) * rivalNoise(st.id) };
      }
    }
  });
  const norms = new Map<string, number>();
  for (const st of rivals) for (const body of Object.keys(st.models).sort()) {
    let k = norms.get(body);
    if (k === undefined) norms.set(body, (k = cellNorm(rivals, seed, body, month)));
    st.cells[body] = rivalCellA(rivals, seed, st, body, month, k);
  }
}
