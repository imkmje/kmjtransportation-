// 5.7.0 고급 브랜드 운영(설계서 9.9 '고급 브랜드 운영'). 대상: 고급 브랜드와 고급 성격 경쟁사를 인수한 브랜드(sub.lux가 있는 자회사).
// 격(4단계)·희소성(연 생산 상한과 주문 대기)·기함·유산·플랫폼(본사와의 거리)·정체성·가격과 할인을 다룬다. 칸이 null이면 사장에게 위임(사장이 정한 값).
// 게임 난수를 쓰지 않는다. 수치는 config.lux. subs.ts가 가격·수요·원가·월 결산에서 이 파일을 부른다(이 파일은 subs.ts를 부르지 않는다)
import { config } from '../config';
import { RIVALS, bodyById } from '../data';
import { josa } from './josa';
import { cellMonthly, rivalBase } from './market';
import { monthOf, monthTime, yearOfMonth } from './time';
import type { CarState, CommandResult, GameEvent, LuxBrand, LuxHeritage, LuxIdent, SubModel, Subsidiary } from './types';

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
  return { pts: st.pts, tier: st.tier, cap: null, backlog: 0, wait: 0, flag: null, ident: null, identAt: m - L.ident.ramp, slogan: '', price: null, disc: null, her: acquired ? A.her : 0, hist: [] };
}
export function addHeritage(s: CarState, sub: Subsidiary, kind: LuxHeritage['kind'], text: string, pts: number): void {
  const x = sub.lux; if (!x) return;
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
    case 'sport': return md.body === 'sports' || md.body === 'coupe' || ch === 'sport';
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
  return [...sub.models].sort((a, b) => luxCritic(b) - luxCritic(a) || (a.body < b.body ? -1 : 1))[0] ?? null;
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
  const id = effIdent(sub), fit = id && fitsIdent(md, id) ? 1 + (L.ident.vol - 1) * identMult(sub, m) : 1, f = flagHalo(s, sub);
  return L.vol[x.tier] * L.disc.vol[discOf(sub)] * fit * (f.md && f.md !== md ? 1 + L.flag.vol * f.h : 1);
}
export const platCost = (md: Pick<SubModel, 'plat'>): number => (md.plat === 'own' ? L.plat.cost : 1);
export const platDev = (plat: 'own' | 'hq' | undefined): number => (plat === 'own' ? L.plat.dev : 1);

// ---------- 월 결산 ----------
/** 목표 점수 구성(화면에 이유로 보인다) */
export function luxParts(s: CarState, sub: Subsidiary, m: number): { key: string; label: string; value: number }[] {
  const x = sub.lux!, W = L.wait, w = x.wait, t = monthTime(m);
  const scar = w < W.low ? 0 : w <= W.peak ? W.top * (w - W.low) / (W.peak - W.low) : w <= W.long ? W.top : w <= W.max ? W.top - (W.top - W.tail) * (w - W.long) / (W.max - W.long) : W.tail;
  const size = sub.models.reduce((a, md) => a + cellMonthly(md.body, t), 0), sold = sub.models.reduce((a, md) => a + md.sold, 0), sh = size > 0 ? sold / size : 0;
  const mass = -L.mass.max * clamp((sh - L.mass.from) / L.mass.span, 0, 1), id = effIdent(sub);
  const fit = id && sub.models.length ? sub.models.filter((md) => fitsIdent(md, id)).length / sub.models.length : 0;
  const rows = [
    { key: 'base', label: '기본', value: L.base },
    { key: 'rep', label: '브랜드 평판', value: clamp((Math.min(sub.rep, 300) - L.rep.from) / L.rep.per, L.rep.min, L.rep.max) },
    { key: 'wait', label: `주문 대기 ${r1(w)}개월`, value: scar },
    { key: 'mass', label: `많이 풀기(차급 점유 ${Math.round(sh * 100)}%)`, value: mass },
    { key: 'flag', label: '기함', value: L.flag.max * flagHalo(s, sub).h },
    { key: 'her', label: '유산', value: Math.min(L.herMax, x.her * L.herPer) },
    { key: 'ident', label: '정체성', value: L.ident.pts * fit * identMult(sub, m) },
    { key: 'disc', label: L.disc.names[discOf(sub)], value: L.disc.pts[discOf(sub)] },
  ];
  return rows.map((r) => ({ ...r, value: r1(r.value) + 0 })); // + 0: −0을 0으로
}
const conds = (sub: Subsidiary, k: number) => ({ pts: sub.lux!.pts >= L.pts[k], her: sub.lux!.her >= L.her[k], cap: k <= platCap(sub) });
/** 월말(판매 뒤): 주문 대기, 목표 점수, 격 점수, 격 오르내림(뉴스) */
export function luxSettle(s: CarState, ev: GameEvent[], sub: Subsidiary, backlog: number, m: number, news: (t: string) => void): void {
  const x = sub.lux; if (!x) return;
  const cy = capYear(sub);
  x.backlog = backlog; x.wait = cy && cy > 0 ? backlog / (cy / 12) : 0;
  const parts = luxParts(s, sub, m), target = clamp(parts.reduce((a, p) => a + p.value, 0), 0, 100);
  x.parts = parts; x.target = r1(target);
  x.pts = clamp(x.pts + (target - x.pts) * L.drift, 0, 100);
  const t0 = x.tier, c1 = t0 < 3 ? conds(sub, t0 + 1) : null;
  if (c1 && c1.pts && c1.her && c1.cap) x.tier = t0 + 1;
  else if (t0 > 0 && (x.pts < L.pts[t0] - L.hold || x.her < L.her[t0] || t0 > platCap(sub))) x.tier = t0 - 1;
  if (x.tier === t0) return;
  const why = x.tier > t0 ? '' : t0 > platCap(sub) ? ' 본사와 공유하는 몫이 커 격 상한이 낮아졌습니다.'
    : ` 목표 점수 ${Math.round(target)}, 가장 크게 깎은 것: ${[...parts].sort((a, b) => a.value - b.value)[0].label}.`;
  news(`「${sub.name}」의 브랜드 격이 ${tierName(x.tier)}${josa(tierName(x.tier), '으로/로')} ${x.tier > t0 ? '올랐습니다' : '내려갔습니다'}.${why}`);
  void ev;
}
/** 출시 때 유산: 수작(평론 opusCritic 이상, 수작 배지), 장수 모델(longGen세대부터) */
export function luxLaunch(s: CarState, sub: Subsidiary, md: SubModel): void {
  if (!sub.lux) return;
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
      x.flag = value; return OK;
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
    default: return fail('없는 설정입니다.');
  }
}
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
  const m = monthOf(s.week), cap = platCap(sub), next = x.tier < 3 ? x.tier + 1 : null, f = flagHalo(s, sub), id = effIdent(sub), cy = capYear(sub);
  const need = next === null ? null : {
    tier: next, name: tierName(next),
    pts: { have: r1(x.pts), need: L.pts[next], ok: x.pts >= L.pts[next] },
    her: { have: r1(x.her), need: L.her[next], ok: x.her >= L.her[next] },
    cap: { have: cap, ok: next <= cap, own: sub.models.filter((md) => md.plat === 'own').length, models: sub.models.length, wide: sub.share === 2 },
  };
  const last = sub.months.at(-1);
  return {
    tier: x.tier, tierName: tierName(x.tier), pts: r1(x.pts), target: x.target ?? null, parts: x.parts ?? luxParts(s, sub, m), platCap: cap, platCapName: tierName(cap), need,
    effects: { price: L.price[x.tier], vol: L.vol[x.tier], hqRep: L.hqRep[x.tier], priceMax: L.priceMax[x.tier] },
    cap: x.cap, capAuto: x.cap === null, capEff: cy, backlog: Math.round(x.backlog), wait: r1(x.wait), demandYear: Math.round((last?.demand ?? 0) * 12), soldYear: sub.months.slice(-12).reduce((a, y) => a + y.sold, 0),
    flag: f.md ? { body: f.md.body, name: f.md.name, critic: luxCritic(f.md), halo: r1(f.h), bonus: f.bonus, auto: !x.flag || !sub.models.some((md) => md.body === x.flag) } : null,
    ident: id, identName: id ? IDENT_NAMES[id] : null, identAuto: !x.ident, identMult: identMult(sub, m), slogan: x.slogan,
    fit: id ? sub.models.filter((md) => fitsIdent(md, id)).map((md) => md.body) : [],
    price: pricePct(sub), priceAuto: x.price === null, priceSet: x.price, disc: discOf(sub), discAuto: x.disc === null, waitPrice: r1(L.waitPrice.per * Math.min(L.waitPrice.max, x.wait) * 100),
    her: r1(x.her), hist: [...x.hist].reverse().map((h) => ({ ...h, year: yearOfMonth(h.m) })),
    models: sub.models.map((md) => ({ body: md.body, bodyName: bodyById(md.body).name, name: md.name, critic: luxCritic(md), plat: md.plat ?? 'hq' as const, platNext: md.platNext ?? null, badge: md.car?.how === 'badge', fit: !!id && fitsIdent(md, id), flag: f.md === md })),
  };
}
export type LuxView = NonNullable<ReturnType<typeof luxView>>;
