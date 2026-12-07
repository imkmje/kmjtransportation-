// 7.8.0 동력별 점유(시장 탭, 설계서 7.3): 시장 전체(경쟁사 + 자회사 + 나)의 동력별 판매 어림.
// 경쟁사 차의 동력은 판매 계산에 없어 시대 곡선(config.ptShare)으로 어림하고, 내 판매는 기록(국내: 세대 월별 판매, 해외: 연 기록 ptw)을 쓴다.
// 조회 전용: 상태와 판매 계산 캐시를 바꾸지 않는다(시드·달에서 다시 셈한다)
import { config } from '../config';
import { MARKET, POWERTRAINS, RIVALS, regionById } from '../data';
import { REGION, eraNow, marketMult, ptInfraMult, regionInfra, trendOf } from './events';
import { cellMonthly, interp } from './market';
import { monthTime, yearOf } from './time';
import type { CarState } from './types';

const P = config.ptShare, MPY = config.time.monthsPerYear, Y0 = config.time.startYear, EV = config.events.charging.powertrain;
/** 동력 종류(자료 순서). 첫 동력(가솔린)이 나머지 몫을 갖는다 */
export const ptIds = (): string[] => POWERTRAINS.map((p) => p.id);

/** 경쟁 시장(또는 경쟁사 한 곳)의 동력 몫, 합 1. region: 'domestic' 또는 권역 id */
export function rivalPtMix(seed: number, region: string, m: number, company?: string): Record<string, number> {
  const ids = ptIds(), out: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  if (company && RIVALS.find((r) => r.id === company)?.ev) { out[EV] = 1; return out; }
  const t = monthTime(m), n = eraNow(seed, m), R = region === REGION ? null : regionById(region), k = (company && P.rival[company]) || {};
  let sum = 0;
  for (const p of POWERTRAINS.slice(1)) {
    const c = P.curve[p.id];
    let v = c && t >= p.year ? interp(P.years, c, t) : 0;
    if (v > 0) v *= (R?.pt[p.id] ? interp(R.years, R.pt[p.id], t) : 1) * trendOf(p.id, t, n) * (n.pt[p.id] ?? 1) * (k[p.id] ?? 1) * ptInfraMult(seed, m, p.id, region);
    out[p.id] = v; sum += v;
  }
  if (sum > 1 - P.gasMin) { const f = (1 - P.gasMin) / sum; for (const id of ids.slice(1)) out[id] *= f; sum = 1 - P.gasMin; }
  out[ids[0]] = 1 - sum;
  return out;
}
/** 권역(국내 포함) 한 달의 시장 규모(대): 칸 규모 합 × 시대 사건 배수 */
export function marketMonthly(seed: number, region: string, m: number): number {
  const t = monthTime(m), n = eraNow(seed, m), mm = marketMult(n, region), share = region === REGION ? MARKET[REGION].bodyShare : regionById(region).bodyShare;
  return Object.keys(share).reduce((a, b) => a + cellMonthly(b, t, region) * (n.body[b] ?? 1) * mm, 0);
}

/** 한 해 집계: total 시장 대수, by 동력별 대수, mine 내 판매(null = 기록 없음: 해외 권역의 7.8.0 전 해) */
export interface PtYear { year: number; months: number; total: number; by: Record<string, number>; mine: Record<string, number> | null }
const lastSettled = (s: CarState): number => s.ledger.at(-1)?.month ?? -1;
/** 내 판매(동력별). 국내는 세대의 월별 판매, 해외는 연 기록(7.8.0부터) */
function mineOf(s: CarState, region: string, y: number, m0: number, m1: number): Record<string, number> | null {
  if (region !== REGION) { const r = s.years?.[y]?.ptw?.[region]; return r ? { ...r } : s.years?.[y]?.world?.[region]?.sold ? null : {}; }
  const out: Record<string, number> = {};
  for (const np of s.nameplates) for (const g of np.generations) for (let mm = Math.max(m0, g.launchMonth); mm <= m1; mm++) { const v = g.sales[mm - g.launchMonth]; if (v) out[g.powertrain] = (out[g.powertrain] ?? 0) + v; }
  return out;
}
/** 1970년부터 지금(정산한 마지막 달)까지 해마다. 시장 몫 = (시장 − 내 판매) × 경쟁 시장 동력 몫 + 내 판매 */
export function ptYears(s: CarState, region: string): PtYear[] {
  const last = lastSettled(s), out: PtYear[] = [], ids = ptIds();
  for (let y = Y0; (y - Y0) * MPY <= last; y++) {
    const m0 = (y - Y0) * MPY, m1 = Math.min(m0 + MPY - 1, last), by: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    let total = 0;
    const rest: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    for (let m = m0; m <= m1; m++) { const size = marketMonthly(s.seed, region, m), mix = rivalPtMix(s.seed, region, m); total += size; for (const id of ids) rest[id] += size * mix[id]; }
    const mine = mineOf(s, region, y, m0, m1), mt = mine ? Object.values(mine).reduce((a, v) => a + v, 0) : 0, k = total > 0 ? Math.max(0, total - mt) / total : 0;
    for (const id of ids) by[id] = rest[id] * k + (mine?.[id] ?? 0);
    out.push({ year: y, months: m1 - m0 + 1, total: Math.max(total, mt), by, mine });
  }
  return out;
}

export interface PtShareView {
  region: string; year: number; months: number; ids: string[];
  share: Record<string, number>; total: number; // 올해 시장 동력별 비중(합 1)·시장 대수
  mine: { total: number; share: Record<string, number>; evOfMarket: number } | null; // 내 판매 비중, 전기차 시장에서의 내 몫(null = 기록 없음)
  history: { year: number; share: Record<string, number> }[]; // 끝난 해 + 올해
  infra: number; // 충전 인프라 보급률(0~1)
  rivals: { id: string; name: string; share: Record<string, number> }[]; // 경쟁사별 동력 비중(어림)
}
/** 시장 탭 '동력별 점유' 화면 값 */
export function ptShareView(s: CarState, region = REGION): PtShareView {
  const ys = ptYears(s, region), ids = ptIds(), cur = ys.at(-1), m = Math.max(0, lastSettled(s));
  const norm = (o: Record<string, number>): Record<string, number> => { const t = ids.reduce((a, id) => a + (o[id] ?? 0), 0); return Object.fromEntries(ids.map((id) => [id, t > 0 ? (o[id] ?? 0) / t : 0])); };
  const mine = cur?.mine ?? null, mt = mine ? ids.reduce((a, id) => a + (mine[id] ?? 0), 0) : 0;
  return {
    region, year: cur?.year ?? yearOf(s.week), months: cur?.months ?? 0, ids,
    share: cur ? norm(cur.by) : norm(rivalPtMix(s.seed, region, m)), total: cur?.total ?? 0,
    mine: mine ? { total: mt, share: norm(mine), evOfMarket: cur && cur.by[EV] > 0 ? (mine[EV] ?? 0) / cur.by[EV] : 0 } : null,
    history: ys.map((y) => ({ year: y.year, share: norm(y.by) })),
    infra: regionInfra(s.seed, m, region), // 7.10.0 권역 인프라
    rivals: s.rivals.filter((r) => !s.rivalry?.out.includes(r.id)).map((r) => ({ id: r.id, name: r.name, share: rivalPtMix(s.seed, region, m, r.id) })),
  };
}
