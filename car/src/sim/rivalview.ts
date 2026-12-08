// 7.12.0 경쟁사 화면(시장 › 경쟁사)용 조회: 회사 카드(본거지·강점·등장 연도·주기·대표 모델·세력 추이), 권역별·차급별 강자 표. 상태를 바꾸지 않는다
import { config } from '../config';
import { MARKET, POWERTRAINS, REGIONS, RIVALS, bodyById, regionById } from '../data';
import { REGION } from './events';
import { cellMonthly, entryMonth, presence, rivalBase } from './market';
import { isOut, myCellShare } from './rivals';
import { rivalShares, rivalValue } from './rivalry';
import { makersOf, regionRanking } from './world';
import { monthOf, monthTime, yearOf, yearOfMonth } from './time';
import type { CarState, RivalDef } from './types';

const MPY = config.time.monthsPerYear, Y0 = config.time.startYear;
const homeName = (id: string): string => (id === REGION ? '국내' : regionById(id).name);
const top = (o: Record<string, number>, n: number, min: number): string[] => Object.entries(o).filter(([, v]) => v >= min).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([k]) => k);

/** 회사 카드 하나. kind: major 지금 경쟁사, soon 본거지에서만 활동(진출 예정), later 아직 없음(등장 예정), local 권역 현지 경쟁사, out 인수돼 빠짐 */
export interface CompanyCard {
  id: string; name: string; kind: 'major' | 'soon' | 'later' | 'local' | 'out'; color: string; trait: string; desc: string;
  home: string; homeName: string; since: number; entry: number | null; strong: string[]; weak: string[]; pts: string[]; regions: string[];
  cycle: [number, number] | null; models: { body: string; name: string }[]; trend: { year: number; share: number }[]; monthly: number; premium: boolean;
}
/** 세력 추이 어림(5년마다, 1970년부터 올해까지): 국내 시장에서 경쟁사들끼리 나눈 몫. 차급마다 Σ(칸 규모 × 세기 몫 × (기본 A + 강약)^지수 비율), 내 회사는 뺀다 */
export function powerTrend(s: CarState): Map<string, { year: number; share: number }[]> {
  const y1 = yearOf(s.week), out = new Map<string, { year: number; share: number }[]>(), e = config.market.shareExp, bodies = Object.keys(MARKET[REGION].bodyShare);
  for (let y = Y0; y <= y1; y += 5) {
    const m = Math.min(monthOf(s.week), (y - Y0) * MPY), t = monthTime(m), b = rivalBase(m), here = RIVALS.filter((d) => entryMonth(s.seed, d.id) <= m && !(isOut(s, d.id) && s.rivals.some((r) => r.id === d.id)));
    const acc = new Map<string, number>(); let tot = 0;
    for (const body of bodies) {
      const size = cellMonthly(body, t); if (size <= 0) continue;
      const w = here.map((d) => [d.id, d.cells[body] === undefined ? 0 : presence(d, s.seed, m) * Math.max(0, b + d.cells[body]) ** e] as const), sum = w.reduce((a, x) => a + x[1], 0);
      if (sum <= 0) continue;
      tot += size; for (const [id, v] of w) acc.set(id, (acc.get(id) ?? 0) + size * v / sum);
    }
    for (const d of RIVALS) { const v = tot > 0 ? (acc.get(d.id) ?? 0) / tot : 0; (out.get(d.id) ?? out.set(d.id, []).get(d.id)!).push({ year: y, share: v }); }
  }
  return out;
}
const PT_NAME = (id: string) => POWERTRAINS.find((p) => p.id === id)?.name ?? id;
function card(s: CarState, d: Pick<RivalDef, 'id' | 'name' | 'trait' | 'desc' | 'color' | 'cells' | 'models'> & Partial<RivalDef>, kind: CompanyCard['kind'], home: string, trend: { year: number; share: number }[]): CompanyCard {
  const bodies = top(d.cells, 3, 0.05), weak = Object.entries(d.cells).filter(([, v]) => v <= -0.15).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => k);
  const ptk = (config.ptShare.rival as Record<string, Record<string, number>>)[d.id] ?? {}, pts = d.ev ? [config.events.charging.powertrain] : top(ptk, 2, 1.2);
  const em = d.from === undefined ? null : yearOfMonth(entryMonth(s.seed, d.id));
  return {
    id: d.id, name: d.name, kind, color: d.color, trait: d.trait, desc: d.desc, home, homeName: homeName(home), since: d.since ?? (kind === 'local' ? Y0 : em ?? Y0), entry: kind === 'local' ? null : em ?? Y0,
    strong: bodies.map((b) => bodyById(b).name), weak: weak.map((b) => bodyById(b).name), pts: pts.map(PT_NAME), regions: d.regions ? top(d.regions, 2, 1.1).map(homeName) : [],
    cycle: kind === 'local' ? null : ((d.cycle ?? [config.rivals.cycleMin, config.rivals.cycleMax]) as [number, number]), models: bodies.map((b) => ({ body: b, name: d.models[b] })), trend,
    monthly: kind === 'major' ? rivalValue(s, d.id).monthly : 0, premium: !!d.premium,
  };
}
/** 시장 › 경쟁사의 회사 카드: 지금 경쟁사(자료 순), 인수로 빠진 회사, 본거지에서만 활동하는 회사, 아직 등장 전인 회사, 권역 현지 경쟁사(권역 순) */
export function companyCards(s: CarState): CompanyCard[] {
  const T = powerTrend(s), out: CompanyCard[] = [], m = monthOf(s.week), y = yearOf(s.week);
  for (const d of RIVALS) {
    const there = s.rivals.some((r) => r.id === d.id), kind = there ? (isOut(s, d.id) ? 'out' : 'major') : d.since !== undefined && d.since <= y ? 'soon' : 'later';
    if (!there && entryMonth(s.seed, d.id) <= m) continue; // 저장 사이 등장 전 한 달(다음 월말에 들어온다)
    out.push(card(s, d, kind, d.home ?? REGION, T.get(d.id) ?? []));
  }
  for (const R of REGIONS) for (const x of makersOf(R.id)) out.push(card(s, { ...x }, 'local', R.id, []));
  return out;
}
/** 권역별 강자: 국내(경쟁사 국내 월 판매 어림 + 내 지난달 국내 판매)와 진출 여부와 상관없이 해외 권역 8곳(권역 경쟁사 순위), 위에서 n곳 */
export interface StrongRow { id: string; name: string; rows: { id: string; name: string; share: number; mine?: true; maker?: true }[] }
export function strongByRegion(s: CarState, n = 3): StrongRow[] {
  const act = s.rivals.filter((r) => !isOut(s, r.id)), mon = act.map((r) => ({ id: r.id, name: r.name, v: rivalValue(s, r.id).monthly }));
  let mine = 0; for (const np of s.nameplates) for (const g of np.generations) if (g.status !== 'discontinued') mine += g.sales.at(-1) ?? 0;
  const tot = mon.reduce((a, x) => a + x.v, 0) + mine;
  const dom = [...mon.map((x) => ({ id: x.id, name: x.name, share: tot > 0 ? x.v / tot : 0 })), ...(mine > 0 ? [{ id: 'mine', name: s.companyName, share: mine / tot, mine: true as const }] : [])].sort((a, b) => b.share - a.share || (a.id < b.id ? -1 : 1)).slice(0, n);
  const out: StrongRow[] = [{ id: REGION, name: '국내', rows: dom }];
  for (const R of REGIONS) {
    if (R.from !== undefined && y0(s) < R.from) { out.push({ id: R.id, name: R.name, rows: [] }); continue; }
    out.push({ id: R.id, name: R.name, rows: regionRanking(s, R.id).filter((x) => !x.local && !x.sub).slice(0, n).map((x) => ({ id: x.id, name: x.name, share: x.share, ...(x.mine ? { mine: true as const } : {}), ...(x.maker ? { maker: true as const } : {}) })) });
  }
  return out;
}
const y0 = (s: CarState) => yearOf(s.week);
/** 차급별 강자(국내): 지금 시장에 있는 차급마다 경쟁사 점유 어림 위 n곳 + 내 몫 */
export function strongByBody(s: CarState, n = 3): StrongRow[] {
  const t = monthTime(monthOf(s.week)), out: StrongRow[] = [];
  for (const body of Object.keys(MARKET[REGION].bodyShare)) {
    if (cellMonthly(body, t) <= 0) continue;
    const mine = myCellShare(s, body), rs = rivalShares(s, body).map((x) => ({ id: x.id, name: s.rivals.find((r) => r.id === x.id)!.name, share: x.share }));
    const rows = [...rs, ...(mine > 0 ? [{ id: 'mine', name: s.companyName, share: mine, mine: true as const }] : [])].sort((a, b) => b.share - a.share || (a.id < b.id ? -1 : 1)).slice(0, n);
    if (rows.length) out.push({ id: body, name: bodyById(body).name, rows });
  }
  return out;
}
