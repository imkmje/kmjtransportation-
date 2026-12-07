// 5.7.0 고급 브랜드 운영(설계서 9.9 '고급 브랜드 운영'). 대상: 고급 브랜드와 고급 성격 경쟁사를 인수한 브랜드(sub.lux가 있는 자회사).
// 격(4단계)·희소성(연 생산 상한과 주문 대기)·기함·유산·플랫폼(본사와의 거리)·정체성·가격과 할인을 다룬다. 칸이 null이면 사장에게 위임(사장이 정한 값).
// 게임 난수를 쓰지 않는다. 수치는 config.lux. subs.ts가 가격·수요·원가·월 결산에서 이 파일을 부른다(이 파일은 subs.ts를 부르지 않는다)
import { config } from '../config';
import { RIVALS, bodyById } from '../data';
import { archLog } from './archive';
import { josa } from './josa';
import { basePriceOf, cellMonthly, rivalBase } from './market';
import { payOf } from './cars';
import { hash01 } from './rng';
import { monthOf, monthTime, yearOfMonth } from './time';
import type { CarState, CommandResult, GameEvent, LuxBrand, LuxHeritage, LuxIdent, LuxLook, SubModel, Subsidiary } from './types';
import { traitAdd } from './trait';

const L = config.lux;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
export const LUX_IDENTS: LuxIdent[] = ['sport', 'comfort', 'tech', 'craft'];
export const IDENT_NAMES: Record<LuxIdent, string> = { sport: '스포츠', comfort: '안락', tech: '기술', craft: '장인' };
export const IDENT_DESC: Record<LuxIdent, string> = {
  sport: '스포츠카·쿠페, 스포츠 성격으로 지시한 차', comfort: '대형 세단·대형 SUV, 고급 성격으로 지시한 차',
  tech: '전기차, 동력 등급 3인 차', craft: '평론 8 이상인 차',
};
export const tierName = (t: number): string => L.tiers[clamp(t, 0, 3)];

/** 고급 브랜드 운영 대상: 고급 브랜드, 고급 성격(rivals.json premium) 경쟁사를 인수한 브랜드 */
export const luxEligible = (sub: Pick<Subsidiary, 'kind' | 'from'>): boolean => sub.kind === 'premium' || (sub.kind === 'acquired' && !!RIVALS.find((r) => r.id === sub.from)?.premium);
/** 새 상태(5.7.0 전 저장 판·새 고급 브랜드: 고급, 위임) */
export function newLux(m: number, acquired = false): LuxBrand {
  const A = L.acquired, st = acquired ? A : L.start;
  return { pts: st.pts, tier: st.tier, cap: null, backlog: 0, wait: 0, flag: null, ident: null, identAt: m - L.ident.ramp, slogan: '', price: null, disc: null, her: acquired ? A.her : 0, hist: [], ...lux575() };
}
/** 5.7.5 칸의 처음 값(새 브랜드·형식 15 변환): 모두 위임, 조직 없음 */
export const lux575 = (): Pick<LuxBrand, 'look' | 'rung' | 'naming' | 'mkt' | 'org' | 'chief' | 'prod' | 'sp' | 'spAt' | 'spent'> =>
  ({ look: null, rung: {}, naming: null, mkt: [null, null, null, null], org: { studio: 0, center: 0 }, chief: null, prod: null, sp: null, spAt: -9999, spent: { mkt: 0, org: 0, my: 0 } });
export function addHeritage(s: CarState, sub: Subsidiary, kind: LuxHeritage['kind'], text: string, pts: number): void {
  const x = sub.lux; if (!x) return;
  pts *= 1 + traitAdd(s, 'heritage'); // 6.2.0 고급 지향
  x.her += pts; x.hist.push({ m: monthOf(s.week), kind, text, pts });
  if (x.hist.length > L.histMax) x.hist.splice(0, x.hist.length - L.histMax);
}
/** 고급 성격 경쟁사 인수: 최고급에서 시작, 물려받은 유산 한 줄 */
export function initAcquiredLux(s: CarState, sub: Subsidiary): void {
  if (!luxEligible(sub)) return;
  sub.lux = newLux(monthOf(s.week), true);
  sub.lux.hist.push({ m: monthOf(s.week), kind: 'origin', text: `${sub.name}${josa(sub.name, '이/가')} 인수 전까지 쌓은 이름값`, pts: L.acquired.her });
}

// ---------- 모델 ----------
/** 평론(실제 사양이 있으면 그 평론, 없으면 추정 평론. subs.ts criticOf와 같은 셈) */
export const luxCritic = (md: SubModel): number => (md.car ? md.car.critic : r1(clamp(config.rivals.view.criticMid + (md.base - rivalBase(Math.max(0, md.start))) * config.rivals.view.criticPer, 1, 10)));
/** 그 모델이 정체성에 맞는가 */
export function fitsIdent(md: SubModel, id: LuxIdent): boolean {
  const ch = md.car?.character;
  switch (id) {
    case 'sport': return md.body === 'sports' || md.body === 'coupe' || md.body === 'super' || md.body === 'roadster' || ch === 'sport';
    case 'comfort': return md.body === 'sedanL' || md.body === 'suvL' || ch === 'luxury';
    case 'tech': return !!md.ev || (md.car?.spec.tier ?? 0) >= 3;
    case 'craft': return luxCritic(md) >= 8;
  }
}
/** 사장이 고르는 정체성: 맞는 모델이 가장 많은 것(같으면 목록 순) */
export function autoIdent(sub: Subsidiary): LuxIdent | null {
  if (!sub.models.length) return null;
  return [...LUX_IDENTS].sort((a, b) => sub.models.filter((md) => fitsIdent(md, b)).length - sub.models.filter((md) => fitsIdent(md, a)).length || LUX_IDENTS.indexOf(a) - LUX_IDENTS.indexOf(b))[0];
}
export const effIdent = (sub: Subsidiary): LuxIdent | null => sub.lux?.ident ?? autoIdent(sub);
/** 정체성 효과 비율: 직접 정한 것은 정한 뒤 ramp개월에 걸쳐 1, 위임은 auto */
export const identMult = (sub: Subsidiary, m: number): number => (!sub.lux ? 0 : sub.lux.ident ? clamp((m - sub.lux.identAt) / L.ident.ramp, 0, 1) : L.ident.auto);
/** 기함: 정한 차급의 모델(없어졌으면 위임처럼), 위임이면 평론이 가장 높은 모델 */
export function flagModel(sub: Subsidiary): SubModel | null {
  const f = sub.lux?.flag, own = f ? sub.models.find((md) => md.body === f) : undefined;
  if (own) return own;
  const free = sub.models.filter((md) => sub.lux?.rung?.[md.body] === undefined); // 5.7.5 입문·주력으로 정한 모델은 기함 후보에서 뺀다
  return [...(free.length ? free : sub.models)].sort((a, b) => luxCritic(b) - luxCritic(a) || (a.body < b.body ? -1 : 1))[0] ?? null;
}
/** 기함 후광(0~1.5): 평론 + 본사 직속 전담팀 차·수작 배지 가산 */
export function flagHalo(s: CarState, sub: Subsidiary): { h: number; bonus: 'opus' | 'elite' | null; md: SubModel | null } {
  const md = flagModel(sub); if (!md) return { h: 0, bonus: null, md: null };
  const g = md.car?.fromGen === undefined ? undefined : s.nameplates.flatMap((n) => n.generations).find((x) => x.id === md.car!.fromGen);
  const bonus = g?.opus ? 'opus' as const : g?.elite ? 'elite' as const : null, F = L.flag;
  return { h: clamp((luxCritic(md) - F.from) / F.span, 0, 1) * (bonus === 'opus' ? F.opus : bonus === 'elite' ? F.elite : 1), bonus, md };
}
/** 브랜드 전용 플랫폼 모델 비중 */
export const ownShare = (sub: Subsidiary): number => (sub.models.length ? sub.models.filter((md) => md.plat === 'own').length / sub.models.length : 0);
/** 격 상한(본사와의 거리): 공유 범위 넓게 1 / 그 밖 2, 전용 플랫폼 모델이 절반 이상이면 +1 */
export const platCap = (sub: Subsidiary): number => Math.min(3, (sub.share === 2 ? 1 : 2) + (ownShare(sub) >= 0.5 ? 1 : 0));

// ---------- 가격·수요·원가 ----------
/** 연 생산 상한(대, null = 제한 없음): 정한 값, 위임이면 격이 capTier 이상일 때 지난달 수요 × 12 × capShare */
export function capYear(sub: Subsidiary): number | null {
  const x = sub.lux; if (!x) return null;
  if (x.cap !== null) return x.cap;
  const A = L.auto, d = sub.months.at(-1)?.demand ?? 0;
  if (x.tier < A.capTier || d <= 0) return null; // 수요 기록이 없으면 막지 않는다(위임에서 0대가 되지 않게)
  return Math.max(A.capMin, Math.round(d * 12 * A.capShare / A.capStep) * A.capStep);
}
/** 가격 수준(%): 정한 값(격이 허용하는 범위로 자른다), 위임이면 100 */
export const pricePct = (sub: Subsidiary): number => (!sub.lux ? 100 : clamp(sub.lux.price ?? 100, L.priceMin, L.priceMax[sub.lux.tier]));
export const discOf = (sub: Subsidiary): 0 | 1 | 2 => sub.lux?.disc ?? 0;
/** 수요에 영향을 주는 가격 배수(가격 수준 × 할인): subs.ts priceFx에 곱한다 */
export const luxPriceFx = (sub: Subsidiary): number => (sub.lux ? pricePct(sub) / 100 * L.disc.price[discOf(sub)] : 1);
/** 수요는 그대로인 판매가 배수(격 + 대기 웃돈): subs.ts subPrice에 곱한다 */
export const luxSellMult = (sub: Subsidiary): number => (sub.lux ? L.price[sub.lux.tier] * (1 + L.waitPrice.per * Math.min(L.waitPrice.max, sub.lux.wait)) : 1);
/** 수요 배수: 격 × 할인 × 정체성(맞는 모델) × 기함 후광(기함이 아닌 모델) */
export function luxVol(s: CarState, sub: Subsidiary, md: SubModel, m: number): number {
  const x = sub.lux; if (!x) return 1;
  const id = effIdent(sub), fit = id && fitsIdent(md, id) ? 1 + (L.ident.vol - 1) * identMult(sub, m) * ambMult(sub) : 1, f = flagHalo(s, sub);
  const M = L.mkt, lad = ladderFull(sub) ? [1 + L.ladder.entry, 1 + L.ladder.core, 1][rungOf(sub, md)] : 1; // 5.7.5 라인업 사다리
  const show = m - md.start < M.show.months ? 1 + M.show.vol * mktEff(sub, 0) : 1; // 5.7.5 모터쇼(출시 뒤)
  return L.vol[x.tier] * L.disc.vol[discOf(sub)] * fit * (f.md && f.md !== md ? 1 + L.flag.vol * f.h : 1)
    * (1 + L.look.vol * lookFx(s, sub)) * lad * show * (1 + M.owner.vol * mktEff(sub, 3)); // 5.7.5 디자인 언어·오너 행사
}
export const platCost = (md: Pick<SubModel, 'plat'>): number => (md.plat === 'own' ? L.plat.cost : 1);
export const platDev = (plat: 'own' | 'hq' | undefined, sub?: Subsidiary): number => (plat === 'own' ? L.plat.dev * (1 - (sub?.lux?.org.center ? L.org.center.dev[sub.lux.org.center - 1] : 0)) : 1); // 5.7.5 개발 센터

// ---------- 월 결산 ----------
/** 목표 점수 구성(화면에 이유로 보인다) */
/** 국내 판매 ÷ 모델 차급 규모(많이 풀기·규모 원가가 같이 쓴다) */
export function massShare(sub: Subsidiary, m: number): number {
  const t = monthTime(m), size = sub.models.reduce((a, md) => a + cellMonthly(md.body, t), 0), sold = sub.models.reduce((a, md) => a + md.sold, 0);
  return size > 0 ? sold / size : 0;
}
/** 5.8.1 규모 원가: 본사와 넓게 공유하고 격이 고급 이하인 브랜드가 많이 팔수록 대당 원가 절감률(0~cut). 위임(공유 보통)은 받지 않는다 */
export function luxScaleCut(sub: Subsidiary, m: number): number {
  const x = sub.lux, C = L.scale; if (!x || sub.share !== 2 || x.tier > C.tierMax) return 0;
  return C.cut * clamp((massShare(sub, m) - C.from) / C.span, 0, 1);
}
export function luxParts(s: CarState, sub: Subsidiary, m: number): { key: string; label: string; value: number }[] {
  const x = sub.lux!, W = L.wait, w = x.wait;
  const scar = w < W.low ? 0 : w <= W.peak ? W.top * (w - W.low) / (W.peak - W.low) : w <= W.long ? W.top : w <= W.max ? W.top - (W.top - W.tail) * (w - W.long) / (W.max - W.long) : W.tail;
  const sh = massShare(sub, m);
  const mass = -L.mass.max * clamp((sh - L.mass.from) / L.mass.span, 0, 1), id = effIdent(sub);
  const fit = id && sub.models.length ? sub.models.filter((md) => fitsIdent(md, id)).length / sub.models.length : 0;
  const rows = [
    { key: 'base', label: '기본', value: L.base },
    { key: 'rep', label: '브랜드 평판', value: clamp((Math.min(sub.rep, 300) - L.rep.from) / L.rep.per, L.rep.min, L.rep.max) },
    { key: 'wait', label: `주문 대기 ${r1(w)}개월`, value: scar },
    { key: 'mass', label: `많이 풀기(차급 점유 ${Math.round(sh * 100)}%)`, value: mass },
    { key: 'flag', label: '기함', value: L.flag.max * flagHalo(s, sub).h },
    { key: 'her', label: '유산', value: Math.min(L.herMax, x.her * L.herPer) },
    { key: 'ident', label: '정체성', value: L.ident.pts * fit * identMult(sub, m) * ambMult(sub) },
    { key: 'look', label: `디자인 언어(같은 얼굴 ${Math.round(famShare(s, sub) * 100)}%)`, value: L.look.pts * lookFx(s, sub) }, // 5.7.5
    { key: 'ladder', label: '라인업 사다리', value: ladderFull(sub) ? L.ladder.pts : 0 }, // 5.7.5
    { key: 'disc', label: L.disc.names[discOf(sub)], value: L.disc.pts[discOf(sub)] },
  ];
  const halo = (s.special?.cars ?? []).reduce((a, c) => a + (c.brand === sub.id && (c.ptsUntil ?? -1) > m ? c.pts ?? 0 : 0), 0); // 5.9.0 이 브랜드 이름으로 낸 초고급차(있을 때만 줄)
  if (halo) rows.push({ key: 'halo', label: '초고급차', value: halo });
  if (traitAdd(s, 'luxPts')) rows.push({ key: 'trait', label: '회사 성향(고급 지향)', value: traitAdd(s, 'luxPts') }); // 6.2.0
  return rows.map((r) => ({ ...r, value: r1(r.value) + 0 })); // + 0: −0을 0으로
}
const conds = (sub: Subsidiary, k: number) => ({ pts: sub.lux!.pts >= L.pts[k], her: sub.lux!.her >= L.her[k], cap: k <= platCap(sub) });
/** 월말(판매 뒤): 주문 대기, 목표 점수, 격 점수, 격 오르내림(뉴스) */
export function luxSettle(s: CarState, ev: GameEvent[], sub: Subsidiary, backlog: number, m: number, news: (t: string) => void): void {
  const x = sub.lux; if (!x) return;
  sub.rep += L.mkt.spon.rep * mktEff(sub, 1) / config.time.monthsPerYear; // 5.7.5 후원: 브랜드 평판
  const cy = capYear(sub);
  x.backlog = backlog; x.wait = cy && cy > 0 ? backlog / (cy / 12) : 0;
  const parts = luxParts(s, sub, m), target = clamp(parts.reduce((a, p) => a + p.value, 0), 0, 100);
  x.parts = parts; x.target = r1(target);
  x.pts = clamp(x.pts + (target - x.pts) * L.drift, 0, 100);
  const t0 = x.tier, c1 = t0 < 3 ? conds(sub, t0 + 1) : null;
  if (c1 && c1.pts && c1.her && c1.cap) x.tier = t0 + 1;
  else if (t0 > 0 && (x.pts < L.pts[t0] - L.hold || x.her < L.her[t0] || t0 > platCap(sub))) x.tier = t0 - 1;
  if (x.tier === t0) return;
  archLog(s, { m, k: 'lux', nm: sub.name, t: x.tier, up: x.tier > t0 }); // 6.0.1 연대기
  const why = x.tier > t0 ? '' : t0 > platCap(sub) ? ' 본사와 공유하는 몫이 커 격 상한이 낮아졌습니다.'
    : ` 목표 점수 ${Math.round(target)}, 가장 크게 깎은 것: ${[...parts].sort((a, b) => a.value - b.value)[0].label}.`;
  news(`「${sub.name}」의 브랜드 격이 ${tierName(x.tier)}${josa(tierName(x.tier), '으로/로')} ${x.tier > t0 ? '올랐습니다' : '내려갔습니다'}.${why}`);
  void ev;
}
/** 출시 때 유산: 수작(평론 opusCritic 이상, 수작 배지), 장수 모델(longGen세대부터) */
export function luxLaunch(s: CarState, sub: Subsidiary, md: SubModel): void {
  delete md.my; delete md.myN; delete md.spN; // 5.7.5 연식 변경·특별판은 세대마다
  if (!sub.lux) return;
  md.dl = { ...effLook(s, sub) }; // 5.7.5 새 세대는 지금 디자인 언어의 얼굴로
  const H = L.heritage, c = luxCritic(md), g = md.car?.fromGen === undefined ? undefined : s.nameplates.flatMap((n) => n.generations).find((y) => y.id === md.car!.fromGen);
  if (c >= H.opusCritic || g?.opus) addHeritage(s, sub, 'opus', `「${md.name}」 ${md.n + 1}세대, 평론 ${c.toFixed(1)}${g?.opus ? '(본사 수작 배지)' : ''}`, H.opus);
  if (md.n + 1 >= H.longGen) addHeritage(s, sub, 'long', `「${md.name}」 ${md.n + 1}세대째 이어 감`, H.long);
}
/** 5.6.0 본사 모터스포츠 우승: 고급 브랜드 유산에 더한다 */
export function luxMotorWin(s: CarState, series: string, year: number): void {
  for (const sub of s.subs ?? []) if (sub.lux) addHeritage(s, sub, 'motor', `${year} ${series} 우승(본사 팀)`, L.heritage.motor);
}
/** 연말 본사 평판 기여(격별) */
export const luxHqRep = (sub: Subsidiary): number => (sub.lux ? L.hqRep[sub.lux.tier] : 0);


// ---------- 5.7.5 디자인 언어·라인업 사다리·마케팅·전용 조직·특별판·연식 변경 ----------
/** 위임 디자인 언어: 사장이 고른 얼굴(시드 해시), 색은 로고 색 */
export function autoLook(s: CarState, sub: Subsidiary): LuxLook {
  const T = L.look, k = (i: number, n: number) => Math.floor(hash01(s.seed, 41, sub.id, i) * n);
  return { lamp: T.lamps[k(0, T.lamps.length)], grille: T.grilles[k(1, T.grilles.length)], color: sub.color };
}
export const effLook = (s: CarState, sub: Subsidiary): LuxLook => sub.lux?.look ?? autoLook(s, sub);
/** 모델 얼굴이 디자인 언어와 맞는 몫(전조등·그릴·색 각 1/3) */
export const lookMatch = (a: LuxLook | undefined, b: LuxLook): number => (a ? ((a.lamp === b.lamp ? 1 : 0) + (a.grille === b.grille ? 1 : 0) + (a.color === b.color ? 1 : 0)) / 3 : 0);
/** 같은 얼굴 비율(0~1) */
export const famShare = (s: CarState, sub: Subsidiary): number => { const l = effLook(s, sub); return sub.models.length ? sub.models.reduce((a, md) => a + lookMatch(md.dl, l), 0) / sub.models.length : 0; };
/** 디자인 언어 효과 비율: 같은 얼굴 비율 × (직접 1 / 위임 auto) */
const lookFx = (s: CarState, sub: Subsidiary): number => (sub.lux ? famShare(s, sub) * (sub.lux.look ? 1 : L.look.auto) : 0);
/** 라인업 자리(0 입문·1 주력·2 기함급): 기함이면 기함급, 직접 정한 자리, 위임이면 기함 말고 값이 가장 싼 차급이 입문(입문을 직접 정한 모델이 없고 기함 말고 2개 이상일 때), 나머지 주력 */
export function rungOf(sub: Subsidiary, md: SubModel): 0 | 1 | 2 {
  const f = flagModel(sub); if (f === md) return 2;
  const r = sub.lux?.rung?.[md.body]; if (r !== undefined) return r;
  if (Object.values(sub.lux?.rung ?? {}).includes(0)) return 1;
  const rest = sub.models.filter((x) => x !== f && sub.lux?.rung?.[x.body] === undefined).sort((a, b) => bodyById(a.body).basePrice - bodyById(b.body).basePrice || (a.body < b.body ? -1 : 1));
  return rest.length >= 2 && rest[0] === md ? 0 : 1;
}
/** 세 자리가 모두 찼는가 */
export const ladderFull = (sub: Subsidiary): boolean => { const r = new Set(sub.models.map((md) => rungOf(sub, md))); return r.has(0) && r.has(1) && r.has(2); };
/** 마케팅 갈래 i의 단계(위임 = auto)와 효과 비율 */
export const mktLevel = (sub: Subsidiary, i: number): number => sub.lux?.mkt?.[i] ?? L.mkt.auto;
export const mktEff = (sub: Subsidiary, i: number): number => (sub.lux ? L.mkt.eff[mktLevel(sub, i)] : 0);
/** 마케팅 비용 비율(브랜드 매출에 곱한다) */
export const mktRate = (sub: Subsidiary): number => (sub.lux ? [0, 1, 2, 3].reduce((a, i) => a + L.mkt.rate[mktLevel(sub, i)], 0) : 0);
/** 홍보대사: 정체성 효과 배수 */
const ambMult = (sub: Subsidiary): number => 1 + L.mkt.amb.mult * mktEff(sub, 2);
/** 주문 대기 중 달마다 떠나는 몫(오너 행사가 줄인다) */
export const luxLeave = (sub: Subsidiary): number => L.leave * (1 - L.mkt.owner.leave * mktEff(sub, 3));
const O = L.org;
/** 전용 조직의 평론 가산(배지 모델은 받지 않는다): 디자인 스튜디오 + 수석 디자이너 + 브랜드 전용 플랫폼이면 개발 센터 */
export function luxCriticAdd(sub: Subsidiary, plat?: 'own' | 'hq'): number {
  const x = sub.lux; if (!x) return 0;
  return (x.org.studio ? O.studio[x.org.studio - 1] : 0) + (x.chief ? O.chief * x.chief.ability / 100 : 0) + (plat === 'own' && x.org.center ? O.center.critic[x.org.center - 1] : 0);
}
/** 개발 센터가 줄이는 전용 플랫폼 개발 개월 */
export const platMonths = (sub: Subsidiary, plat?: 'own' | 'hq'): number => (plat === 'own' && sub.lux?.org.center ? O.center.months[sub.lux.org.center - 1] : 0);
/** 전용 조직 월 유지비 + 수석 디자이너 월급 */
export const orgUpkeep = (sub: Subsidiary): number => { const x = sub.lux; if (!x) return 0; return (x.org.studio ? O.upkeep[x.org.studio - 1] : 0) + (x.org.center ? O.upkeep[x.org.center - 1] : 0) + (x.chief ? payOf(x.chief) : 0); };
/** 연식 변경 비용 */
export const yearCost = (s: CarState, md: Pick<SubModel, 'body'>): number => basePriceOf(s, md.body) * L.year.cost;
/** 연식 변경을 못 하는 이유(없으면 null). funds: 쓸 수 있는 자회사 자본 */
export function yearError(s: CarState, sub: Subsidiary, md: SubModel, funds: number): string | null {
  if (!sub.lux) return '고급 브랜드에만 있는 지시입니다.';
  if ((md.myN ?? 0) >= L.year.max) return `연식 변경은 한 세대에 ${L.year.max}번까지입니다.`;
  const age = monthOf(s.week) - md.start - (md.my ?? 0) - L.year.months;
  if (age < L.year.minAge) return `되돌릴 노후가 아직 적습니다(${Math.max(1, L.year.minAge - age)}개월 뒤부터).`;
  if (funds < yearCost(s, md)) return `자회사 자본이 모자랍니다(연식 변경 ${Math.round(yearCost(s, md)).toLocaleString()}만원).`;
  return null;
}
/** 연식 변경: 노후 months개월을 되돌린다. 비용은 이달 개발비로 */
export function doYear(s: CarState, sub: Subsidiary, md: SubModel): number {
  const c = yearCost(s, md);
  md.my = (md.my ?? 0) + L.year.months; md.myN = (md.myN ?? 0) + 1;
  sub.devDue = (sub.devDue ?? 0) + c; sub.lux!.spent.my += c;
  return c;
}
/** 특별판을 못 내는 이유(없으면 null) */
export function specialError(sub: Subsidiary, md: SubModel, m: number): string | null {
  const x = sub.lux; if (!x) return '고급 브랜드에만 있는 지시입니다.';
  if (x.sp) return `「${x.sp.name}」${josa(x.sp.name, '을/를')} 파는 중입니다.`;
  if (m - x.spAt < L.special.gap) return `특별판은 ${L.special.gap}개월에 한 번 낼 수 있습니다(${x.spAt + L.special.gap - m}개월 뒤).`;
  if ((md.spN ?? 0) >= 1) return '이 세대는 이미 특별판을 냈습니다. 다음 세대부터 다시 낼 수 있습니다.';
  if (md.sold <= 0) return '지난달 판매가 없는 모델입니다.';
  return null;
}
/** 특별판 대수 */
export const specialUnits = (md: Pick<SubModel, 'sold'>): number => { const P = L.special; return Math.max(P.min, Math.round(md.sold * 12 * P.share / P.step) * P.step); };
/** 특별판을 낸다(값·원가는 부르는 쪽이 준다) */
export function startSpecial(s: CarState, sub: Subsidiary, md: SubModel, m: number, price: number, uc: number, news: (t: string) => void): void {
  const x = sub.lux!, P = L.special, units = specialUnits(md), name = `${md.name} ${yearOfMonth(m)} 한정판`;
  x.sp = { body: md.body, name, units, left: units, price: price * P.price, uc: uc * P.cost, until: m + P.months - 1 }; x.spAt = m; md.spN = (md.spN ?? 0) + 1;
  addHeritage(s, sub, 'special', `「${name}」 ${units.toLocaleString()}대`, P.her);
  news(`「${sub.name}」, 「${name}」 ${units.toLocaleString()}대를 ${P.months}개월 동안 팝니다. 값은 기본형의 ${Math.round(P.price * 100)}%입니다.`);
}
/** 이달 특별판 판매(끝나면 비운다) */
export function specialMonth(sub: Subsidiary, m: number): { n: number; revenue: number; cost: number } {
  const sp = sub.lux?.sp; if (!sp) return { n: 0, revenue: 0, cost: 0 };
  const n = Math.min(sp.left, Math.ceil(sp.left / Math.max(1, sp.until - m + 1)));
  sp.left -= n; if (sp.left <= 0 || m >= sp.until) sub.lux!.sp = null;
  return { n, revenue: n * sp.price, cost: n * sp.uc };
}

// ---------- 명령 ----------
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };
export function luxCommand(s: CarState, sub: Subsidiary, key: string, value: unknown): CommandResult {
  const x = sub.lux; if (!x) return fail('고급 브랜드에만 있는 설정입니다.');
  const m = monthOf(s.week);
  switch (key) {
    case 'cap':
      if (value === null) { x.cap = null; return OK; }
      if (!Number.isInteger(value) || (value as number) < L.auto.capStep || (value as number) > L.capMax) return fail(`연 생산 상한은 ${L.auto.capStep}~${L.capMax.toLocaleString()}대 사이 정수로 정하세요.`);
      x.cap = value as number; return OK;
    case 'flag':
      if (value === null) { x.flag = null; return OK; }
      if (typeof value !== 'string' || !sub.models.some((md) => md.body === value)) return fail('그 차급에 모델이 없습니다.');
      x.flag = value; delete x.rung?.[value]; return OK;
    case 'ident': {
      if (value === null) { x.ident = null; x.identAt = m - L.ident.ramp; return OK; }
      if (!LUX_IDENTS.includes(value as LuxIdent)) return fail('정체성은 스포츠·안락·기술·장인 중에서 고르세요.');
      if (value === x.ident) return fail('지금 정체성과 같습니다.');
      x.identAt = value === autoIdent(sub) && !x.ident ? m - L.ident.ramp : m; // 사장이 쓰던 정체성을 그대로 굳히면 효과가 줄지 않는다
      x.ident = value as LuxIdent; return OK;
    }
    case 'price':
      if (value === null) { x.price = null; return OK; }
      if (!Number.isInteger(value) || (value as number) < L.priceMin || (value as number) > L.priceMax[x.tier]) return fail(`지금 격(${tierName(x.tier)})에서 가격 수준은 ${L.priceMin}~${L.priceMax[x.tier]}%입니다.`);
      x.price = value as number; return OK;
    case 'disc':
      if (value === null) { x.disc = null; return OK; }
      if (value !== 0 && value !== 1 && value !== 2) return fail('할인 정책은 할인 없음·가끔 할인·상시 할인 중에서 고르세요.');
      x.disc = value; return OK;
    case 'slogan': {
      const t = typeof value === 'string' ? value.trim() : value === null ? '' : null;
      if (t === null) return fail('슬로건이 올바르지 않습니다.');
      if ([...t].length > L.sloganMax) return fail(`슬로건은 ${L.sloganMax}자까지 쓸 수 있습니다.`);
      x.slogan = t; return OK;
    }
    case 'look': { // 5.7.5 디자인 언어
      if (value === null) { x.look = null; return OK; }
      const v = value as LuxLook;
      if (!v || typeof v !== 'object' || !L.look.lamps.includes(v.lamp) || !L.look.grilles.includes(v.grille) || typeof v.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(v.color)) return fail('디자인 언어는 전조등·그릴·대표 색을 목록에서 고르세요.');
      x.look = { lamp: v.lamp, grille: v.grille, color: v.color.toLowerCase() }; return OK;
    }
    case 'naming':
      if (value !== null && value !== 'alnum' && value !== 'word') return fail('이름 규칙은 글자 + 숫자·고유 이름 중에서 고르세요.');
      x.naming = value; return OK;
    case 'ladder':
      if (value !== null) return fail('라인업 자리는 모델마다 정하세요.');
      x.rung = {}; x.flag = null; return OK;
    case 'prod':
      if (value !== null && value !== 'manual') return fail('특별판·연식 변경은 위임·직접 지시 중에서 고르세요.');
      x.prod = value; return OK;
    case 'mkt0': case 'mkt1': case 'mkt2': case 'mkt3': {
      if (value !== null && (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 3)) return fail('마케팅 예산은 없음·낮음·보통·높음 중에서 고르세요.');
      x.mkt[Number(key[3])] = value as number | null; return OK;
    }
    default: return fail('없는 설정입니다.');
  }
}
/** 5.7.5 라인업 자리: 2 = 기함급(기함), 0·1 = 입문·주력, null = 위임 */
export function luxRungCommand(sub: Subsidiary, body: string, rung: unknown): CommandResult {
  const x = sub.lux; if (!x) return fail('고급 브랜드에만 있는 설정입니다.');
  if (!sub.models.some((md) => md.body === body)) return fail('그 차급에 모델이 없습니다.');
  if (rung !== null && rung !== 0 && rung !== 1 && rung !== 2) return fail('자리는 입문·주력·기함급 중에서 고르세요.');
  if (rung === 2) { x.flag = body; delete x.rung[body]; return OK; }
  if (x.flag === body) x.flag = null;
  if (rung === null) delete x.rung[body]; else x.rung[body] = rung;
  return OK;
}
/** 5.7.5 전용 조직 다음 등급(본사 현금으로) */
export function luxOrgCommand(s: CarState, sub: Subsidiary, org: unknown, spend: (c: number) => void, news: (t: string) => void): CommandResult {
  const x = sub.lux; if (!x) return fail('전용 조직은 고급 브랜드에만 세울 수 있습니다.');
  if (org !== 'studio' && org !== 'center') return fail('디자인 스튜디오·개발 센터 중에서 고르세요.');
  const lv = x.org[org], name = O.names[org];
  if (lv >= O.cost.length) return fail(`${name}${josa(name, '은/는')} 가장 높은 등급입니다.`);
  const cost = O.cost[lv]; if (s.cash < cost) return fail(`본사 현금이 모자랍니다(건설비 ${Math.round(cost).toLocaleString()}만원).`);
  spend(cost); x.org[org] = lv + 1; x.spent.org += cost;
  news(`「${sub.name}」, ${name} ${lv + 1}등급을 세웠습니다.`);
  return OK;
}
/** 5.7.5 수석 디자이너: 본사 디자이너 한 명을 보낸다(본사 직원 목록에서 빠진다). null = 본사로 되돌린다 */
export function luxChiefCommand(s: CarState, sub: Subsidiary, staffId: unknown): CommandResult {
  const x = sub.lux; if (!x) return fail('고급 브랜드에만 있는 자리입니다.');
  if (staffId === null) { if (!x.chief) return fail('수석 디자이너가 없습니다.'); releaseChief(s, sub); return OK; }
  if (!x.org.studio) return fail('디자인 스튜디오를 먼저 세우세요.');
  const st = s.staff.find((y) => y.id === staffId); if (!st) return fail('없는 직원입니다.');
  if (st.role !== 'designer') return fail('수석 디자이너는 디자이너만 맡을 수 있습니다.');
  releaseChief(s, sub);
  st.projectId = null; st.lab = false; delete st.elite;
  s.staff = s.staff.filter((y) => y !== st); x.chief = st;
  for (const r of s.execs?.replacements ?? []) if (r.staffId === st.id && (r.status === 'proposed' || r.status === 'approved' || r.status === 'waiting')) { r.status = 'cancelled'; r.waitingFor = null; }
  return OK;
}
/** 수석 디자이너를 본사 직원 목록으로 돌려보낸다(자회사 매각 때도) */
export function releaseChief(s: CarState, sub: Subsidiary): void {
  const c = sub.lux?.chief; if (!c) return;
  s.staff.push(c); s.staff.sort((a, b) => a.id - b.id); sub.lux!.chief = null;
}
/** 자회사에 가 있는 수석 디자이너들 */
export const chiefs = (s: CarState) => (s.subs ?? []).flatMap((x) => (x.lux?.chief ? [x.lux.chief] : []));
export function luxPlatformCommand(sub: Subsidiary, body: string, platform: unknown): CommandResult {
  if (!sub.lux) return fail('브랜드 전용 플랫폼은 고급 브랜드에만 있습니다.');
  if (platform !== 'own' && platform !== 'hq') return fail('플랫폼은 본사 공유·브랜드 전용 중에서 고르세요.');
  const md = sub.models.find((y) => y.body === body); if (!md) return fail('그 차급에 모델이 없습니다.');
  if (md.car?.how === 'badge' && platform === 'own') return fail('본사 차 배지 모델은 본사 플랫폼을 씁니다. 직접 기획이나 제작 지시로 내면 전용 플랫폼을 고를 수 있습니다.');
  if ((md.platNext ?? (md.plat ?? 'hq')) === platform) return fail('이미 그 플랫폼으로 정했습니다.');
  if ((md.plat ?? 'hq') === platform) delete md.platNext; else md.platNext = platform;
  return OK;
}

// ---------- 조회(화면용) ----------
export function luxView(s: CarState, sub: Subsidiary) {
  const x = sub.lux; if (!x) return null;
  const m = monthOf(s.week), cap = platCap(sub), next = x.tier < 3 ? x.tier + 1 : null, f = flagHalo(s, sub), id = effIdent(sub), cy = capYear(sub), look = effLook(s, sub);
  const need = next === null ? null : {
    tier: next, name: tierName(next),
    pts: { have: r1(x.pts), need: L.pts[next], ok: x.pts >= L.pts[next] },
    her: { have: r1(x.her), need: L.her[next], ok: x.her >= L.her[next] },
    cap: { have: cap, ok: next <= cap, own: sub.models.filter((md) => md.plat === 'own').length, models: sub.models.length, wide: sub.share === 2 },
  };
  const last = sub.months.at(-1);
  return {
    tier: x.tier, tierName: tierName(x.tier), pts: r1(x.pts), target: x.target ?? null, parts: x.parts ?? luxParts(s, sub, m), platCap: cap, platCapName: tierName(cap), need,
    effects: { price: L.price[x.tier], vol: L.vol[x.tier], hqRep: L.hqRep[x.tier], priceMax: L.priceMax[x.tier], scaleCut: luxScaleCut(sub, m) }, // 5.8.1 규모 원가
    cap: x.cap, capAuto: x.cap === null, capEff: cy, backlog: Math.round(x.backlog), wait: r1(x.wait), demandYear: Math.round((last?.demand ?? 0) * 12), soldYear: sub.months.slice(-12).reduce((a, y) => a + y.sold, 0),
    flag: f.md ? { body: f.md.body, name: f.md.name, critic: luxCritic(f.md), halo: r1(f.h), bonus: f.bonus, auto: !x.flag || !sub.models.some((md) => md.body === x.flag) } : null,
    ident: id, identName: id ? IDENT_NAMES[id] : null, identAuto: !x.ident, identMult: identMult(sub, m), slogan: x.slogan,
    fit: id ? sub.models.filter((md) => fitsIdent(md, id)).map((md) => md.body) : [],
    price: pricePct(sub), priceAuto: x.price === null, priceSet: x.price, disc: discOf(sub), discAuto: x.disc === null, waitPrice: r1(L.waitPrice.per * Math.min(L.waitPrice.max, x.wait) * 100),
    her: r1(x.her), hist: [...x.hist].reverse().map((h) => ({ ...h, year: yearOfMonth(h.m) })),
    models: sub.models.map((md) => ({ body: md.body, bodyName: bodyById(md.body).name, name: md.name, critic: luxCritic(md), plat: md.plat ?? 'hq' as const, platNext: md.platNext ?? null, badge: md.car?.how === 'badge', fit: !!id && fitsIdent(md, id), flag: f.md === md,
      // 5.7.5 라인업 자리·얼굴·연식 변경·특별판
      rung: rungOf(sub, md), rungAuto: md === f.md ? !x.flag || !sub.models.some((y) => y.body === x.flag) : x.rung?.[md.body] === undefined, look: lookMatch(md.dl, look), sold: md.sold, age: m - md.start, cycle: md.cycle, myN: md.myN ?? 0, my: md.my ?? 0, spN: md.spN ?? 0,
      yearCost: Math.round(yearCost(s, md)), yearErr: yearError(s, sub, md, Math.max(0, sub.capital - (sub.devDue ?? 0))), spErr: specialError(sub, md, m), spUnits: specialUnits(md) })),
    // 5.7.5
    look, lookAuto: !x.look, famShare: r1(famShare(s, sub) * 100), lookPts: r1(L.look.pts * lookFx(s, sub)), ladderFull: ladderFull(sub), naming: x.naming,
    mkt: L.mkt.names.map((n, i) => ({ name: n, level: mktLevel(sub, i), auto: x.mkt?.[i] == null, eff: mktEff(sub, i) })), mktCost: Math.round((last?.revenue ?? 0) * mktRate(sub)), revenue: last?.revenue ?? 0,
    org: { studio: x.org.studio, center: x.org.center, upkeep: Math.round(orgUpkeep(sub)), critic: Math.round(luxCriticAdd(sub, 'hq') * 100) / 100, criticOwn: Math.round(luxCriticAdd(sub, 'own') * 100) / 100 },
    chief: x.chief ? { id: x.chief.id, name: x.chief.name, ability: x.chief.ability, add: Math.round(O.chief * x.chief.ability) / 100 } : null,
    prod: x.prod, sp: x.sp ? { ...x.sp } : null, spNext: Math.max(0, x.spAt + L.special.gap - m), spent: { ...x.spent },
  };
}
export type LuxView = NonNullable<ReturnType<typeof luxView>>;
