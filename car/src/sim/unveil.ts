// 7.0.0 신차 공개 행사(설계서 9.18): 새 차종·풀체인지·파생 모델을 출시할 때 행사 규모와 장소를 고른다.
// 행사비는 출시 때 한 번(일회성 지출). 효과는 사전 계약(출시 첫 달들의 수요 가산, 생산에 막히면 다음 달로 넘김)·그 차 인지도·평판, 그리고 다음 달 첫 시승 기사(별점이 높으면 작은 가산, 낮아도 벌칙 없음).
// 조용히 출시(규모 0)는 아무것도 바꾸지 않는다(6.4.0과 같은 결과). 실패·무작위 없음(기사 매체·문장 고르기는 시드 해시). 수치는 config.unveil
import { config } from '../config';
import { bodyById } from '../data';
import { grades } from './cars';
import { addNews } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { josa } from './josa';
import { hash32 } from './rng';
import { conceptCritic } from './special';
import { scenRules } from './start';
import { yearOf } from './time';
import { openRegions, regionName } from './world';
import { won } from './won';
import type { CarState, GameEvent, Generation, Project, UnveilPick, UnveilState } from './types';

const U = config.unveil;
export const UNVEIL_SIZES = U.sizes;
export const UNVEIL_VENUES = U.venues;
export type VenueDef = typeof U.venues[number];
const venueById = (id: string | undefined): VenueDef | undefined => U.venues.find((v) => v.id === id);
/** 위임: 기획 임원 '신차 공개 행사 자동 결정' */
export const unveilDelegated = (s: CarState): boolean => delegationOn(s, 'product', 'autoUnveil');
/** 행사를 열 수 있는 출시(새 차종·풀체인지·파생 모델). 페이스리프트·긴급 개선은 행사 없이 기존대로 */
export const unveilFor = (p: Pick<Project, 'kind'>): boolean => U.on && (p.kind === 'new' || p.kind === 'fullchange' || p.kind === 'derivative');
/** 현금 여유: 현금 − 쌓인 개발비 − 운영비 6개월 치(6.3.1 기준) */
export const unveilRoom = (s: CarState): number => s.cash - s.pendingDev - monthlyFixed(s) * U.reserveMonths;
/** 판매 법인이 있는 해외 권역(세계 동시 공개) */
const officeRegions = (s: CarState): string[] => (scenRules(s).includes('noExport') ? [] : openRegions(s).filter((r) => r.office >= 1).map((r) => r.id));

/** 행사비: 가격 × units × 본사 등급 배수, 단 현금 × cap 상한 */
export function unveilCost(s: CarState, price: number, lv: number): number {
  const d = U.sizes[lv]; if (!d || !lv) return 0;
  const raw = price * d.units * U.hqMult[Math.min(U.hqMult.length, Math.max(1, s.hqLevel)) - 1];
  return Math.round(Math.min(raw, Math.max(0, s.cash) * d.cap));
}
/** 이 규모를 고를 수 없는 이유(고를 수 있으면 null) */
export function sizeError(s: CarState, lv: number, price: number): string | null {
  const d = U.sizes[lv]; if (!d) return '없는 행사 규모입니다.';
  if (!lv) return null;
  if (s.hqLevel < d.hq) return `본사 ${d.hq}등급(${config.hq.levels[d.hq - 1].name})부터 열 수 있습니다.`;
  if (d.office && !officeRegions(s).length) return scenRules(s).includes('noExport') ? `${config.scenario.ruleText.noExport}. 세계 동시 공개도 열 수 없습니다.` : '판매 법인이 있는 해외 권역이 있어야 합니다(세계 화면에서 투자).';
  const c = unveilCost(s, price, lv);
  if (unveilRoom(s) < c) return `행사비 ${won(c)}${josa(won(c), '을/를')} 내면 운영비 ${U.reserveMonths}개월 치가 남지 않습니다.`;
  return null;
}
/** 장소를 고를 수 없는 이유(고를 수 있으면 null) */
export function venueError(s: CarState, id: string): string | null {
  const v = venueById(id); if (!v) return '없는 장소입니다.';
  if (v.land && s.land?.b[v.land]?.left !== 0) return `랜드마크 「${v.name}」${josa(v.name, '을/를')} 완공해야 고를 수 있습니다.`;
  if (v.show && yearOf(s.week) < v.show.year) return `${v.show.year}년부터 고를 수 있습니다.`;
  if (v.show && s.reputation < v.show.rep) return `평판 ${v.show.rep} 이상이어야 합니다(지금 ${Math.floor(s.reputation)}).`;
  return null;
}
/** 예고된 차: 같은 차급 콘셉트카의 양산 반영 기간 안 */
export const teasedBy = (s: CarState, body: string, m: number): string | null => (s.special ? conceptCritic(s, body, m).car?.name ?? null : null);

/** 사전 계약 대수 = 한 달 수요 어림 × (규모 + 장소 + 예고된 차) */
export const preorders = (monthDemand: number, lv: number, venue: string | undefined, teased: boolean): number =>
  lv ? Math.round(Math.max(0, monthDemand) * (U.sizes[lv].pre + (venueById(venue)?.pre ?? 0) + (teased ? U.teased : 0))) : 0;

/** 고를 수 있는 가장 큰 규모와 사전 계약 가산이 가장 큰 장소(동률이면 목록 앞). maxCost: 이 비용 안(위임) */
export function bestPick(s: CarState, price: number, maxCost = Infinity): UnveilPick {
  let lv = 0;
  for (let i = U.sizes.length - 1; i > 0; i--) if (!sizeError(s, i, price) && unveilCost(s, price, i) <= maxCost) { lv = i; break; }
  if (!lv) return { lv: 0 };
  const v = U.venues.filter((x) => !venueError(s, x.id)).sort((a, b) => b.pre + b.aw + b.rep / 10 - (a.pre + a.aw + a.rep / 10))[0];
  return { lv, venue: v.id };
}
/** 지난번과 같게: 지난번 규모(지금 열 수 없으면 한 단계씩 낮춤)와 장소(지금 고를 수 없으면 본사). 지난번이 없으면 조용히 출시 */
export function lastPick(s: CarState, price: number): UnveilPick {
  const l = s.unveil?.last; if (!l?.lv) return { lv: 0 };
  let lv = Math.min(l.lv, U.sizes.length - 1);
  while (lv > 0 && sizeError(s, lv, price)) lv--;
  return lv ? { lv, venue: l.venue && !venueError(s, l.venue) ? l.venue : 'hq' } : { lv: 0 };
}
/** 화면·명령용 검사: 고를 수 없으면 이유 */
export function pickError(s: CarState, p: Pick<Project, 'kind'>, pick: UnveilPick, price: number): string | null {
  if (!pick.lv) return null;
  if (!unveilFor(p)) return '페이스리프트는 공개 행사 없이 출시합니다.';
  return sizeError(s, pick.lv, price) ?? venueError(s, pick.venue ?? 'hq');
}

const ust = (s: CarState): UnveilState => (s.unveil ??= { n: 0, spent: 0 });
export interface UnveilOut { cost: number; rep: { value: number; reason: string }[] }
/** 출시 때(게임의 launch 안, 세대를 만든 뒤): 행사비·효과·기록. monthDemand: 출시 때 이 차의 한 달 수요 어림. pick이 없으면 위임이면 임원이 정하고 아니면 조용히 출시 */
export function applyUnveil(s: CarState, ev: GameEvent[], g: Generation, name: string, price: number, pick: UnveilPick | undefined, monthDemand: () => number, m: number): UnveilOut {
  const out: UnveilOut = { cost: 0, rep: [] };
  const auto = !pick && unveilDelegated(s), cap = Math.max(0, unveilRoom(s)) * U.auto.share;
  const P = pick ?? (auto ? bestPick(s, price, cap) : { lv: 0 });
  if (auto && !P.lv) { addReport(s, 'product', 'autoUnveil', `「${name}」 ${g.number}세대를 행사 없이 조용히 출시했습니다. 가장 작은 행사비가 현금 여유의 ${Math.round(U.auto.share * 100)}%(${won(cap)})를 넘거나 지금 열 수 있는 행사가 없습니다.`, [`현금 ${won(s.cash)}`], { tab: 'garage', id: g.id }, true); return out; }
  if (!P.lv) return out;
  const d = U.sizes[P.lv], v = venueById(P.venue) ?? U.venues[0], cost = unveilCost(s, price, P.lv), tz = teasedBy(s, g.body, m);
  const pre = preorders(monthDemand(), P.lv, v.id, !!tz);
  const region = v.regionAw ? officeRegionOf(s) : undefined;
  g.show = { lv: P.lv, venue: v.id, ...(region ? { region } : {}), cost, pre, left: pre, got: 0, ...(tz ? { tz: true as const } : {}), by: auto ? 'auto' : 'user' };
  g.awareness = Math.min(1, g.awareness + d.aw + v.aw);
  if (d.office) for (const r of openRegions(s)) if (r.office >= 1) r.aw = Math.min(1, r.aw + U.worldAw);
  if (region) { const r = s.world?.regions.find((x) => x.id === region); if (r) r.aw = Math.min(1, r.aw + v.regionAw!); }
  if (d.rep + v.rep) out.rep.push({ value: d.rep + v.rep, reason: `「${name}」 공개 행사` });
  const st = ust(s); st.last = { lv: P.lv, venue: v.id }; st.n++; st.spent += cost; st.inv = (st.inv ?? 0) + cost;
  out.cost = cost;
  const where = venueText(v.id, region), text = `[공개 행사] 「${name}」 ${g.number}세대를 ${where}에서 ${d.name}${josa(d.name, '으로/로')} 공개했습니다. 사전 계약 ${pre.toLocaleString('ko-KR')}대${tz ? `(콘셉트카 「${tz}」로 예고된 차)` : ''}. 행사비 ${won(cost)}.`;
  addNews(s, ev, text, 'other', 'news', g.id, 'launch');
  if (auto) addReport(s, 'product', 'autoUnveil', `${text} 행사비가 현금 여유의 ${Math.round(U.auto.share * 100)}% 안인 가장 큰 규모와 사전 계약이 가장 많이 붙는 장소를 골랐습니다.`, [`현금 ${won(s.cash)}`], { tab: 'garage', id: g.id }, true);
  return out;
}
/** 해외 플래그십 전시관의 권역(지은 곳) */
const officeRegionOf = (s: CarState): string | undefined => s.land?.b.flagship?.region;
export const venueText = (id: string, region?: string): string => { const v = venueById(id); return v ? (region ? `${regionName(region)} ${v.name}` : v.name) : id; };

/** 월 결산(수요 계산 전): 이번 달 사전 계약 인도 몫(남은 몫과 사전 계약 / spread 중 작은 쪽) */
export const preDue = (g: Generation): number => (g.show && g.show.left > 0 ? Math.min(g.show.left, g.show.pre / U.spread) : 0);
/** 월 결산(생산 뒤): 인도한 몫을 빼고, 기한이 지난 몫은 정리한다(벌칙 없음). 인도한 대수를 돌려준다 */
export function preDeliver(g: Generation, due: number, fill: number, m: number): number {
  const sh = g.show; if (!sh || due <= 0) return 0;
  const got = due * Math.min(1, Math.max(0, fill));
  sh.got += got; sh.left = Math.max(0, sh.left - got);
  if (sh.left < 1e-6 || m - g.launchMonth + 1 >= U.expire) sh.left = 0;
  return got;
}

// ---------- 첫 시승 기사 ----------
type Key = 'P' | 'E' | 'U' | 'D' | 'Q' | 'V';
const KEY_NAME: Record<Key, string> = { P: '성능', E: '연비', U: '실용성', D: '디자인', Q: '품질', V: '가격 대비 가치' };
const GOOD: Record<Key, string[]> = {
  P: ['가속이 힘차고 고속에서도 여유가 있다', '엔진 반응이 빨라 추월이 쉽다'],
  E: ['연료를 적게 쓴다', '시내와 고속도로 모두 연비가 좋다'],
  U: ['실내와 짐칸이 넓다', '뒷자리와 짐칸이 넉넉하다'],
  D: ['겉모습의 비례가 좋고 단정하다', '실내 디자인이 깔끔하다'],
  Q: ['조립이 단단하고 잡소리가 없다', '마감 품질이 고르다'],
  V: ['값에 비해 갖춘 것이 많다', '가격이 합리적이다'],
};
const BAD: Record<Key, string> = { P: '가속이 더디다', E: '연비가 같은 급 평균에 못 미친다', U: '뒷자리와 짐칸이 좁은 편이다', D: '겉모습이 평범하다', Q: '마감에 아쉬운 곳이 있다', V: '값이 다소 비싸다' };
/** 기사용 점수(0~10, 5가 그해 보통): 능력치 등급 + 가격 대비(기준가보다 싸면 높다) */
export function articleScores(g: Generation, base: number): Record<Key, number> {
  const ed = g.editions[0], gr = grades(ed.stats, yearOf(ed.launchWeek));
  const V = Math.min(10, Math.max(0, 5 + (base / Math.max(1, ed.price) - 1) * 20));
  return { P: gr.P, E: gr.E, U: gr.U, D: gr.D, Q: gr.Q, V };
}
/** 강점 2개·약점 1개(점수 순, 같으면 P·E·U·D·Q·V 순) */
export function strengths(sc: Record<Key, number>): { good: Key[]; bad: Key } {
  const order = (Object.keys(KEY_NAME) as Key[]).sort((a, b) => sc[b] - sc[a]);
  return { good: order.slice(0, 2), bad: order[order.length - 1] };
}
/** 별점: 평론 평균 / 2를 0.5 단위로(1~5) */
export const starOf = (avg: number): number => Math.min(5, Math.max(1, Math.round(avg) / 2));
export const starText = (n: number): string => `${'★'.repeat(Math.floor(n))}${n % 1 ? '½' : ''}${'☆'.repeat(5 - Math.ceil(n))}`;
/** 기사 글(매체·별점·강점 둘·약점 하나) */
export function writeArticle(s: CarState, g: Generation, name: string, base: number): { out: string; star: number; text: string } {
  const sc = articleScores(g, base), { good, bad } = strengths(sc), star = starOf(g.reviewAvg), h = (k: number) => hash32(s.seed, g.id, 77, k);
  const out = U.outlets[h(0) % U.outlets.length], g1 = GOOD[good[0]][h(1) % 2], g2 = GOOD[good[1]][h(2) % 2];
  const text = `「${name}」 ${g.number}세대 첫 시승. ${g1}. ${g2}. ${sc[bad] >= 6 ? '굳이 꼽자면 ' : '아쉬운 점은 '}${BAD[bad]}. 별점 ${star.toFixed(1)}/5.`;
  return { out, star, text };
}
/** 월 결산(판매 뒤): 출시 다음 달 결산에 행사를 연 차의 첫 시승 기사. 별점이 높으면 그 차 인지도·평판 가산, 낮으면 0 */
export function articleMonth(s: CarState, ev: GameEvent[], gens: Generation[], m: number, nameOf: (g: Generation) => string, baseOf: (g: Generation) => number): { value: number; reason: string }[] {
  const rep: { value: number; reason: string }[] = [];
  for (const g of gens) {
    const sh = g.show; if (!sh || sh.star !== undefined || m < g.launchMonth + 1) continue;
    const nm = nameOf(g), a = writeArticle(s, g, nm, baseOf(g));
    sh.star = a.star; sh.out = a.out; sh.art = a.text; sh.am = m;
    const k = a.star >= U.star.min ? a.star - 3 : 0;
    if (k > 0) { g.awareness = Math.min(1, g.awareness + k * U.star.aw); rep.push({ value: k * U.star.rep, reason: `「${nm}」 시승 기사` }); }
    addNews(s, ev, `[시승 기사] ${a.out}: ${a.text}`, 'other', 'news', g.id, 'launch');
  }
  return rep;
}

// ---------- 화면용 ----------
/** 표어 한 줄(고객층 + 뚜렷한 강점, 담백하게). 7.1.1: 강점은 시승 기사의 첫 강점이 slogan.min점 이상이고 평론 평균이 slogan.review 이상일 때만(결함이 남은 차는 품질을 강점으로 쓰지 않는다). 아니면 차급·용도만 */
const SEG_LINE: Record<string, string> = { youth: '처음 갖는 내 차', family: '가족이 함께 타는 차', worker: '매일 타는 차', rich: '여유 있는 손님을 위한 차', fleet: '법인과 택시를 위한 차', enthusiast: '달리는 즐거움을 위한 차' };
const KEY_LINE: Record<Key, string> = { P: '힘 있는 주행', E: '적게 드는 연료', U: '넉넉한 실내', D: '단정한 모습', Q: '단단한 만듦새', V: '합리적인 값' };
export function unveilSlogan(g: Generation, base: number): string {
  const sc = articleScores(g, base), k = strengths(sc).good[0], seg = SEG_LINE[g.segment] ?? '새 차';
  const strong = sc[k] >= U.slogan.min && g.reviewAvg >= U.slogan.review && !(k === 'Q' && g.editions[0].defects > config.critics.okDefects);
  return strong ? `${seg}. ${KEY_LINE[k]}.` : `${bodyById(g.body).name}. ${seg}.`;
}
export const keyName = (k: string): string => KEY_NAME[k as Key] ?? k;
/** 출시 화면: 규모·장소 목록(고를 수 있는지·이유·비용), 사전 계약 어림, 지난번, 위임 */
export function unveilInfo(s: CarState, p: Pick<Project, 'kind' | 'body'>, price: number, monthDemand: number, m: number) {
  const tz = teasedBy(s, p.body, m);
  return {
    on: unveilFor(p), delegated: unveilDelegated(s), teased: tz, last: s.unveil?.last ?? null, lastPick: lastPick(s, price), room: unveilRoom(s), autoShare: U.auto.share,
    sizes: U.sizes.map((d, lv) => ({ lv, name: d.name, desc: d.desc, cost: unveilCost(s, price, lv), why: sizeError(s, lv, price), pre: d.pre, aw: d.aw, rep: d.rep })),
    venues: U.venues.map((v) => ({ id: v.id, name: v.name, why: venueError(s, v.id), pre: v.pre, aw: v.aw, rep: v.rep, regionAw: v.regionAw ?? 0, region: v.regionAw ? officeRegionOf(s) ?? null : null })),
    preOf: (lv: number, venue?: string) => preorders(monthDemand, lv, venue, !!tz),
  };
}
/** 사전 계약 줄(차 화면·월 결산): 없으면 null */
export function preLine(g: Generation): { pre: number; got: number; left: number } | null {
  return g.show ? { pre: g.show.pre, got: Math.round(g.show.got), left: Math.round(g.show.left) } : null;
}
