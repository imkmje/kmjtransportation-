// 5.9.0 특별한 차(설계서 9.12): 콘셉트카(팔지 않는 전시용 차), 한정판 초고급차(소량만 만드는 새 독립 차), 맞춤 제작 부서(고급 브랜드 구매자의 맞춤 주문과 특별 주문).
// 실패 없음: 예산이 적으면 효과가 작을 뿐이다. 착수비·공사비는 그달 결산에서 나가고, 착수 뒤에도 운영비 몇 달 치가 남아야 시작할 수 있다(파산으로 가지 않는다).
// 쓰지 않은 판(s.special 없음)은 아무것도 바뀌지 않는다. 게임 난수를 쓰지 않는다(특별 주문·모양 시드는 시드 해시). 수치는 config.special.
// 우승 기념 한정판(5.6.0)·고급 브랜드 특별판(5.7.5)은 판매 중인 모델의 변형이고, 초고급차는 따로 개발하는 독립 차다
import { config } from '../config';
import { bodyById } from '../data';
import { bodiesAt } from './cars';
import { eliteBusy, eliteMembers, specialEliteBusy } from './elite';
import { addNews } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { futureEliteBusy } from './future';
import { josa } from './josa';
import { addHeritage, tierName } from './lux';
import { basePriceOf } from './market';
import { motorEliteBusy } from './motor';
import { hash01, hash32 } from './rng';
import { monthOf, yearOfMonth } from './time';
import { won } from './won';
import type { CarState, CommandResult, GameEvent, PendingChoice, SpecialCar, SpecialState, SpecialTheme, Subsidiary } from './types';

const SP = config.special, C = SP.concept, H = SP.halo, SH = SP.shop, MPY = config.time.monthsPerYear;
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };
export const THEMES = C.themes;
export const themeOf = (id: SpecialTheme | undefined) => C.themes.find((t) => t.id === id) ?? C.themes[0];

export const specialState = (s: CarState): SpecialState =>
  (s.special ??= { cars: [], due: 0, orderDue: 0, shop: { lv: 0, build: null }, spent: { concept: 0, halo: 0, shop: 0 }, earned: { halo: 0, bespoke: 0, order: 0 }, orders: 0 });
/** 위임: 기획 임원 '콘셉트카·특별 주문 자동 처리' */
export const specialDelegated = (s: CarState): boolean => delegationOn(s, 'product', 'autoSpecial');
/** 이름을 빌릴 수 있는 고급 브랜드(격이 있는 자회사) */
export const luxBrands = (s: CarState): Subsidiary[] => (s.subs ?? []).filter((x) => x.lux);
const brandOf = (s: CarState, id: number | null | undefined): Subsidiary | undefined => (id == null ? undefined : luxBrands(s).find((x) => x.id === id));

// ---------- 비용 ----------
/** 회사 규모 배수(지난 12개월 본사 매출 ÷ 기준)^지수, 1~max */
export const specialScale = (s: CarState): number => {
  const rev = s.ledger.slice(-MPY).reduce((a, e) => a + e.revenue, 0);
  return Math.min(SP.scale.max, Math.max(1, (rev / SP.scale.ref) ** SP.scale.exp));
};
const round = (x: number) => Math.round(x / 10000) * 10000; // 억 단위
export const conceptCost = (s: CarState, step: number): number => round(C.cost[step] * specialScale(s));
export const haloCost = (s: CarState, step: number): number => round(H.cost[step] * specialScale(s));
/** 착수하고도 남아야 하는 현금(운영비 reserveMonths개월 치)과 이미 이번 달 결산에 잡힌 돈을 빼고 쓸 수 있는 현금 */
export const freeCash = (s: CarState): number => s.cash - (s.special?.due ?? 0) - monthlyFixed(s) * SP.reserveMonths;
const building = (s: CarState, kind: SpecialCar['kind']): SpecialCar | undefined => s.special?.cars.find((c) => c.kind === kind && c.status === 'build');
/** 미래 기술 과제 단계를 하나라도 끝냈는가(기술 시연 주제 가산) */
const futureDone = (s: CarState): boolean => Object.values(s.future?.p ?? {}).some((p) => p.stage > 0);

// ---------- 조건 ----------
const stepError = (step: unknown, n: number): string | null => (Number.isInteger(step) && (step as number) >= 0 && (step as number) < n ? null : `예산 단계는 0~${n - 1} 중에서 고르세요.`);
export function conceptOpenError(s: CarState): string | null {
  if (!SP.on) return '특별한 차가 꺼져 있습니다.';
  if (s.hqLevel < C.hq) return `본사 ${C.hq}등급(${config.hq.levels[C.hq - 1].name})부터 만들 수 있습니다.`;
  const b = building(s, 'concept'); if (b) return `「${b.name}」${josa(b.name, '을/를')} 만드는 중입니다(${Math.max(0, b.done - monthOf(s.week))}개월 남음).`;
  return null;
}
export function conceptError(s: CarState, o: { body: string; theme: string; step: number; brand?: number | null }): string | null {
  const e = conceptOpenError(s); if (e) return e;
  if (!bodiesAt(s).some((b) => b.id === o.body)) return '아직 쓸 수 없는 차급입니다.';
  if (!C.themes.some((t) => t.id === o.theme)) return '없는 주제입니다.';
  const se = stepError(o.step, C.cost.length); if (se) return se;
  if (o.brand != null && !brandOf(s, o.brand)) return '고급 브랜드를 찾을 수 없습니다.';
  if (freeCash(s) < conceptCost(s, o.step)) return `현금이 모자랍니다. 착수비 ${won(conceptCost(s, o.step))}${josa(won(conceptCost(s, o.step)), '을/를')} 내고도 운영비 ${SP.reserveMonths}개월 치가 남아야 합니다.`;
  return null;
}
export function haloOpenError(s: CarState): string | null {
  if (!SP.on) return '특별한 차가 꺼져 있습니다.';
  if (s.hqLevel < H.hq) return `본사 ${H.hq}등급(${config.hq.levels[H.hq - 1].name})부터 만들 수 있습니다.`;
  if (s.reputation < H.minRep) return `평판 ${H.minRep} 이상부터 만들 수 있습니다(지금 ${Math.round(s.reputation)}).`;
  if (!bodiesAt(s).some((b) => H.bodies.includes(b.id))) return '초고급차로 낼 차급(쿠페·대형 세단·대형 SUV·스포츠카)이 아직 없습니다.';
  const b = building(s, 'halo'); if (b) return `「${b.name}」${josa(b.name, '을/를')} 개발 중입니다(${Math.max(0, b.done - monthOf(s.week))}개월 남음).`;
  return null;
}
export const eliteHaloError = (s: CarState): string | null => !eliteMembers(s).length ? '직속 전담팀원이 없습니다.' : eliteBusy(s) ? '직속 전담팀이 차를 개발 중입니다.'
  : motorEliteBusy(s) ? '직속 전담팀이 올해 모터스포츠에 배치되어 있습니다.' : futureEliteBusy(s) ? '직속 전담팀이 미래 기술 과제에 배치되어 있습니다.' : null;
export function haloError(s: CarState, o: { body: string; step: number; brand?: number | null; elite?: boolean }): string | null {
  const e = haloOpenError(s); if (e) return e;
  if (!H.bodies.includes(o.body) || !bodiesAt(s).some((b) => b.id === o.body)) return '초고급차는 쿠페·대형 세단·대형 SUV·스포츠카 중에서 고르세요.';
  const se = stepError(o.step, H.cost.length); if (se) return se;
  if (o.brand != null && !brandOf(s, o.brand)) return '고급 브랜드를 찾을 수 없습니다.';
  if (o.elite) { const ee = eliteHaloError(s); if (ee) return ee; }
  if (freeCash(s) < haloCost(s, o.step)) return `현금이 모자랍니다. 개발비 ${won(haloCost(s, o.step))}${josa(won(haloCost(s, o.step)), '을/를')} 내고도 운영비 ${SP.reserveMonths}개월 치가 남아야 합니다.`;
  return null;
}
export function shopError(s: CarState): string | null {
  if (!SP.on) return '특별한 차가 꺼져 있습니다.';
  const sh = s.special?.shop, lv = (sh?.lv ?? 0) + 1;
  if (sh?.build) return '맞춤 제작 부서 공사 중입니다.';
  if (lv > SH.levels.length) return '맞춤 제작 부서가 최고 등급입니다.';
  if (s.hqLevel < SH.hq) return `본사 ${SH.hq}등급(${config.hq.levels[SH.hq - 1].name})부터 세울 수 있습니다.`;
  if (freeCash(s) < SH.levels[lv - 1].cost) return `현금이 모자랍니다. 공사비 ${won(SH.levels[lv - 1].cost)}${josa(won(SH.levels[lv - 1].cost), '을/를')} 내고도 운영비 ${SP.reserveMonths}개월 치가 남아야 합니다.`;
  return null;
}

// ---------- 예상 효과(화면·명령 공용) ----------
/** 콘셉트카 공개 효과(주제·예산 단계, 기술 시연 + 미래 기술 가산) */
export function conceptFx(s: CarState, theme: SpecialTheme, step: number) {
  const t = themeOf(theme), k = theme === 'tech' && futureDone(s) ? 1 + C.futureBoost : 1;
  return { rep: C.rep[step] * t.rep * k, demand: C.demand[step] * t.demand * k, demandMonths: C.demandMonths[step], critic: Math.round(C.critic[step] * t.critic * k * 100) / 100, window: C.window[step] + t.window, exp: C.exp[step], her: C.her[step], boosted: k > 1 };
}
/** 초고급차: 평론·팔리는 몫·대수·대당 값(직속 전담팀 가산 포함) */
export function haloPlan(s: CarState, body: string, step: number, elite: boolean) {
  const ef = elite ? Math.min(1, eliteMembers(s).length / H.eliteFull) : 0;
  const review = Math.min(config.critics.max, Math.round((H.critic[step] + H.eliteCritic * ef) * 10) / 10);
  const sell = Math.min(1, H.sell.base + (review - 8) * H.sell.per), units = H.units[step], price = round(basePriceOf(s, body) * H.price);
  return { review, sell, units, sold: Math.round(units * sell), price, uc: price * H.unitCost, rep: H.rep[step] * (1 + (elite ? H.eliteRep : 0)), demand: H.demand[step], cost: haloCost(s, step), months: H.months[step] };
}

// ---------- 다른 계산이 부르는 이득 ----------
/** 본사 차 수요 배수: 공개한 콘셉트카(본사 이름)·완성한 초고급차(본사 이름)의 가산 합, demandCap까지 */
export function specialDemandMult(s: CarState, m: number): number {
  const sp = s.special; if (!sp) return 1;
  const k = sp.cars.reduce((a, c) => a + (c.brand === null && (c.demandUntil ?? -1) > m ? c.demand ?? 0 : 0), 0);
  return 1 + Math.min(SP.demandCap, k);
}
/** 고급 브랜드 모델 수요 배수(그 브랜드 이름으로 낸 콘셉트카·초고급차) */
export function specialBrandVol(s: CarState, subId: number, m: number): number {
  const sp = s.special; if (!sp) return 1;
  const k = sp.cars.reduce((a, c) => a + (c.brand === subId && (c.demandUntil ?? -1) > m ? c.demand ?? 0 : 0), 0);
  return 1 + Math.min(SP.demandCap, k);
}
/** 양산 반영: 그 차급으로 지금 출시하는 본사 신차의 평론 가산(공개한 콘셉트카 중 기간 안에서 가장 큰 것)과 그 콘셉트카 */
export function conceptCritic(s: CarState, body: string, m: number): { add: number; car: SpecialCar | null } {
  let best: SpecialCar | null = null;
  for (const c of s.special?.cars ?? []) if (c.kind === 'concept' && c.body === body && (c.criticUntil ?? -1) > m && (!best || (c.critic ?? 0) > (best.critic ?? 0))) best = c;
  return { add: best?.critic ?? 0, car: best };
}

// ---------- 명령 ----------
const nextName = (s: CarState, kind: SpecialCar['kind'], brand?: Subsidiary): string => {
  const sp = s.special, y = yearOfMonth(monthOf(s.week));
  if (kind === 'concept') { const n = (sp?.cars ?? []).filter((c) => c.kind === 'concept' && yearOfMonth(c.start) === y).length; return `비전 ${y}${n ? ` ${n + 1}` : ''}`; }
  const own = brand ? brand.name : s.companyName, n = (sp?.cars ?? []).filter((c) => c.kind === 'halo' && c.brandName === own).length;
  return `${own} ${['원', '투', '스리', '포', '파이브', '식스'][n] ?? n + 1}`;
};
const nameError = (x: unknown): string | null => (x === undefined || (typeof x === 'string' && x.trim().length >= 1 && x.trim().length <= 20) ? null : '이름은 1~20자로 정하세요.');
const COLORS: Record<string, string> = { future: '#e9edf2', tech: '#9fb8cc', brand: '#c9a24a', halo: '#20304f' };
function newCar(s: CarState, kind: SpecialCar['kind'], o: { body: string; step: number; theme?: SpecialTheme; brand?: number | null; name?: string }, cost: number, months: number): SpecialCar {
  const st = specialState(s), m = monthOf(s.week), b = brandOf(s, o.brand), id = s.nextId++;
  const c: SpecialCar = {
    id, kind, name: o.name?.trim() || nextName(s, kind, b), body: o.body, step: o.step, ...(o.theme ? { theme: o.theme } : {}), brand: b?.id ?? null, brandName: b?.name ?? s.companyName,
    start: m, done: m + months, cost, status: 'build', chassisSeed: hash32(s.seed, 5902, id), faceSeed: hash32(s.seed, 5903, id),
    color: kind === 'halo' ? (b ? b.color : COLORS.halo) : o.theme === 'brand' && b ? b.color : COLORS[o.theme ?? 'future'],
  };
  st.cars.push(c); st.due += cost;
  return c;
}
export function specialCommand(s: CarState, cmd: { type: string; body?: string; theme?: string; step?: number; brand?: number | null; elite?: boolean; name?: string; id?: number }, ev: GameEvent[]): CommandResult | null {
  switch (cmd.type) {
    case 'startConcept': {
      const o = { body: cmd.body ?? '', theme: (cmd.theme ?? '') as SpecialTheme, step: cmd.step ?? -1, brand: cmd.brand ?? null };
      const err = conceptError(s, o) ?? nameError(cmd.name); if (err) return fail(err);
      const cost = conceptCost(s, o.step), c = newCar(s, 'concept', { ...o, name: cmd.name }, cost, C.months[o.step]);
      specialState(s).spent.concept += cost;
      news(s, ev, `[특별한 차] 콘셉트카 「${c.name}」(${bodyById(c.body).name}, ${themeOf(c.theme).name}) 제작을 시작했습니다. 착수비 ${won(cost)}, ${C.months[o.step]}개월 뒤 모터쇼에서 공개합니다.`);
      return OK;
    }
    case 'startHalo': {
      const o = { body: cmd.body ?? '', step: cmd.step ?? -1, brand: cmd.brand ?? null, elite: !!cmd.elite };
      const err = haloError(s, o) ?? nameError(cmd.name); if (err) return fail(err);
      const cost = haloCost(s, o.step), c = newCar(s, 'halo', { ...o, name: cmd.name }, cost, H.months[o.step]);
      if (o.elite) c.elite = true;
      const st = specialState(s); st.spent.halo += cost; st.haloSeen = true;
      news(s, ev, `[특별한 차] 한정판 초고급차 「${c.name}」(${bodyById(c.body).name}, ${H.units[o.step]}대) 개발을 시작했습니다. 개발비 ${won(cost)}, ${H.months[o.step]}개월 걸립니다${o.elite ? '. 직속 전담팀이 맡아 그동안 다른 차를 개발하지 않습니다' : ''}.`);
      return OK;
    }
    case 'buildSpecialShop': {
      const err = shopError(s); if (err) return fail(err);
      const st = specialState(s), lv = st.shop.lv + 1, L = SH.levels[lv - 1];
      st.due += L.cost; st.spent.shop += L.cost; st.shop.build = { level: lv, doneMonth: monthOf(s.week) + L.months };
      news(s, ev, `[특별한 차] 맞춤 제작 부서 ${lv}등급 공사를 시작했습니다. 공사비 ${won(L.cost)}, ${L.months}개월 걸립니다.`);
      return OK;
    }
    case 'ackSpecial': {
      const st = specialState(s);
      if (cmd.id === 0) { st.haloSeen = true; return OK; }
      const c = st.cars.find((x) => x.id === cmd.id); if (!c) return fail('없는 차입니다.');
      c.ack = true; return OK;
    }
    default: return null;
  }
}

// ---------- 매달(월 결산) ----------
export interface SpecialMonth { spend: number; rev: number; rep: { value: number; reason: string }[] }
/** 월 결산(장부 직전): 착수비·공사비·유지비, 공개·완성, 초고급차 판매, 맞춤 제작 웃돈, 특별 주문, 위임. hqTopRev: 이번 달 본사 hqBodies 차 국내 매출 */
export function specialMonth(s: CarState, ev: GameEvent[], m: number, hqTopRev: number): SpecialMonth {
  const out: SpecialMonth = { spend: 0, rev: 0, rep: [] };
  if (!s.special && specialDelegated(s) && conceptOpenError(s)) return out; // 위임만 켜 두고 아직 만들 수 없으면 상태를 만들지 않는다
  if (specialDelegated(s)) autoConcept(s, ev, m);
  const st = s.special; if (!st) return out;
  out.spend += st.due; st.due = 0;
  // 맞춤 제작 부서 공사
  const b = st.shop.build;
  if (b && m + 1 >= b.doneMonth) { st.shop.lv = b.level; st.shop.build = null; news(s, ev, `[특별한 차] 맞춤 제작 부서 ${st.shop.lv}등급 공사를 마쳤습니다. ${shopTarget(s)} 구매자 일부가 맞춤 주문을 합니다.`); }
  // 공개·완성
  for (const c of st.cars) if (c.status === 'build' && m + 1 >= c.done) (c.kind === 'concept' ? reveal : complete)(s, ev, c, m, out);
  // 초고급차 판매
  for (const c of st.cars) if (c.status === 'onSale') {
    const n = Math.min(c.left!, c.per!); c.left! -= n; c.sold = (c.sold ?? 0) + n;
    const r = n * c.price!, k = n * c.uc!; c.rev = (c.rev ?? 0) + r; out.rev += r; out.spend += k; st.earned.halo += r - k;
    if (c.left! <= 0) { c.status = 'sold'; news(s, ev, `[특별한 차] 초고급차 「${c.name}」 ${c.sold}대를 모두 인도했습니다(판매액 ${won(c.rev)}).`); }
  }
  // 맞춤 제작 부서
  if (st.shop.lv) {
    const L = SH.levels[st.shop.lv - 1], up = L.upkeep; out.spend += up; st.spent.shop += up;
    const extra = bespokeMonth(s, m, hqTopRev); out.rev += extra; st.earned.bespoke += extra; st.lastBespoke = extra;
    offerOrder(s, ev, m, out);
  }
  if (st.orderDue) { out.rev += st.orderDue; st.earned.order += st.orderDue; st.orderDue = 0; }
  if (out.spend || out.rev) { const yl = (s.years ??= {})[yearOfMonth(m)]; if (yl) { const x = (yl.special ??= { spent: 0, rev: 0 }); x.spent += out.spend; x.rev += out.rev; } }
  return out;
}
const news = (s: CarState, ev: GameEvent[], text: string) => addNews(s, ev, text, 'other', 'news', undefined, 'market');

/** 콘셉트카 공개(모터쇼): 평판, 수요 가산, 양산 반영, 디자이너 경험, 브랜드 유산 */
function reveal(s: CarState, ev: GameEvent[], c: SpecialCar, m: number, out: SpecialMonth): void {
  const f = conceptFx(s, c.theme ?? 'future', c.step), b = brandOf(s, c.brand);
  c.status = 'shown'; c.done = m; c.rep = f.rep * (b ? H.brand.hqRep * 2 : 1); c.demand = f.demand; c.demandUntil = m + 1 + f.demandMonths; c.critic = f.critic; c.criticUntil = m + 1 + f.window;
  out.rep.push({ value: c.rep, reason: `콘셉트카 「${c.name}」 공개` });
  if (b) { c.her = f.her; addHeritage(s, b, 'concept', `콘셉트카 「${c.name}」 공개`, f.her); }
  const ds = s.staff.filter((x) => x.role === 'designer' && x.ability < x.potential).sort((a, z) => z.ability - a.ability || a.id - z.id).slice(0, C.expN);
  for (const x of ds) x.ability = Math.min(x.potential, x.ability + f.exp);
  c.designers = ds.map((x) => x.name);
  news(s, ev, `[모터쇼] 콘셉트카 「${c.name}」${josa(c.name, '을/를')} 공개했습니다. 평판 +${Math.round(c.rep)}, ${b ? `「${b.name}」` : '본사'} 차 수요 +${pct(f.demand)}(${f.demandMonths}개월), ${f.window}개월 안에 내는 ${bodyById(c.body).name} 신차 평론 +${f.critic}${ds.length ? `, 디자이너 ${c.designers.join('·')} 능력 +${f.exp}` : ''}${b ? `, 유산 +${f.her}` : ''}.${f.boosted ? ' 끝낸 미래 기술 과제를 보여 주어 효과가 커졌습니다.' : ''}`);
}
/** 초고급차 완성: 평론, 판매 시작, 평판·후광 수요, 브랜드 유산·격 목표 가산 */
function complete(s: CarState, ev: GameEvent[], c: SpecialCar, m: number, out: SpecialMonth): void {
  const P = haloPlan(s, c.body, c.step, !!c.elite && eliteMembers(s).length > 0), b = brandOf(s, c.brand);
  Object.assign(c, { status: 'onSale', done: m, review: P.review, units: P.units, left: P.sold, price: P.price, uc: P.uc, per: Math.ceil(P.sold / H.sellMonths), sold: 0, rev: 0, demand: b ? H.brand.vol[c.step] : P.demand, demandUntil: m + 1 + H.demandMonths });
  c.rep = P.rep * (b ? H.brand.hqRep : 1);
  out.rep.push({ value: c.rep, reason: `초고급차 「${c.name}」` });
  if (b) { c.her = H.brand.her[c.step]; c.pts = H.brand.pts[c.step]; c.ptsUntil = m + 1 + H.brand.ptsMonths; addHeritage(s, b, 'halo', `초고급차 「${c.name}」 ${P.units}대, 평론 ${P.review.toFixed(1)}`, c.her); }
  news(s, ev, `[특별한 차] 초고급차 「${c.name}」${josa(c.name, '이/가')} 완성되었습니다. 평론 ${P.review.toFixed(1)}, ${P.units}대 중 ${P.sold}대를 대당 ${won(P.price)}에 ${H.sellMonths}개월 동안 인도합니다. 평판 +${Math.round(c.rep)}, ${b ? `「${b.name}」 유산 +${c.her}·격 목표 +${c.pts}, 모델` : '본사 차'} 수요 +${pct(c.demand!)}(${H.demandMonths}개월).`);
}
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

/** 맞춤 제작 대상 이름 */
export const shopTarget = (s: CarState): string => { const L = luxBrands(s); return L.length ? L.map((x) => `「${x.name}」`).join('·') : '본사 대형 세단·대형 SUV·쿠페·스포츠카'; };
/** 맞춤 비율·웃돈(격 반영) */
export const bespokeRate = (lv: number, tier: number) => { const L = SH.levels[lv - 1]; return { rate: L.rate + tier * SH.tier.rate, prem: L.prem + tier * SH.tier.prem }; };
/** 이번 달 맞춤 제작 웃돈(재료·공임 뺀 몫): 고급 브랜드 지난 결산 매출, 없으면 본사 큰 차 매출 */
function bespokeMonth(s: CarState, m: number, hqTopRev: number): number {
  const lv = s.special!.shop.lv, L = luxBrands(s);
  if (!L.length) { const r = bespokeRate(lv, 0); return hqTopRev * r.rate * r.prem * SH.margin; }
  return L.reduce((a, x) => { const mo = x.months.at(-1), r = bespokeRate(lv, x.lux!.tier); return a + (mo && mo.month === m ? mo.revenue * r.rate * r.prem * SH.margin : 0); }, 0);
}
/** 특별 주문: 부서 등급의 확률(시드 해시)로 한 건. 위임이면 바로 받는다 */
function offerOrder(s: CarState, ev: GameEvent[], m: number, out: SpecialMonth): void {
  const st = s.special!, lv = st.shop.lv, O = SH.order;
  if (hash01(s.seed, 5904, m) >= O.chance[lv - 1] || s.events.pending.some((p) => p.so)) return;
  const L = luxBrands(s), b = L.length ? L[Math.floor(hash01(s.seed, 5905, m) * L.length)] : undefined, tier = b?.lux?.tier ?? 0;
  const bodies = bodiesAt(s).filter((x) => SH.hqBodies.includes(x.id)), body = bodies.length ? bodies[Math.floor(hash01(s.seed, 5906, m) * bodies.length)].id : 'sedanL';
  const gain = round(basePriceOf(s, body) * O.gain[lv - 1] * (1 + tier * 0.25)), who = ['해외 왕실', '수집가', '영화 제작사', '스포츠 스타', '기업 회장'][Math.floor(hash01(s.seed, 5907, m) * 5)];
  const name = `${who}의 ${bodyById(body).name} 한 대`, her = b ? O.her[lv - 1] : 0, rep = b ? 0 : O.rep[lv - 1];
  const gainTxt = `${won(gain)}${josa(won(gain), '이/가')} 이번 달 결산에 들어오고 ${b ? `「${b.name}」 유산이 +${her}` : `본사 평판이 +${rep}`} 오릅니다.`;
  const so = { name, gain, her, rep, brand: b?.id ?? null, results: [`맞춤 제작 부서가 단 한 대를 만듭니다. ${gainTxt}`, '주문을 정중히 거절합니다. 돈도 벌칙도 없습니다.'] };
  if (specialDelegated(s)) { const r = acceptOrder(s, so); if (r) out.rep.push(r); addReport(s, 'product', 'autoSpecial', `특별 주문 「${name}」${josa(name, '을/를')} 받았습니다. ${gainTxt}`, [`현금 ${won(s.cash)}`], { tab: 'special' }, true); news(s, ev, `[맞춤 제작] 특별 주문 「${name}」${josa(name, '을/를')} 받았습니다(위임). ${gainTxt}`); return; }
  const id = s.nextId++;
  s.events.pending.push({ id, eventId: 'specialOrder', text: `${who}${josa(who, '이/가')} ${bodyById(body).name} 단 한 대를 맞춤 제작해 달라고 의뢰했습니다. 받으면 ${gainTxt}`, week: s.week + 1, deadline: s.week + 1 + config.events.choiceWeeks, genId: null, fx: null, so });
  addNews(s, ev, `[결정] 특별 주문: ${name}`, 'choice', 'choice', id, 'market');
}
/** 특별 주문을 받는다: 대금은 이번 달 결산에, 유산(브랜드)·평판(본사, 돌려준다) */
export function acceptOrder(s: CarState, so: NonNullable<PendingChoice['so']>): { value: number; reason: string } | null {
  const st = specialState(s), b = brandOf(s, so.brand);
  st.orderDue += so.gain; st.orders++;
  if (b) { addHeritage(s, b, 'order', `특별 주문 「${so.name}」`, so.her); return null; }
  return so.rep ? { value: so.rep, reason: `특별 주문 「${so.name}」` } : null;
}

/** 위임(기획 임원): 지난 착수(또는 보류 보고)에서 gap개월이 지나면 비용이 현금의 share 안인 가장 큰 단계로 콘셉트카를 낸다. 가장 작은 단계도 안 되면 보고한다(조용히 멈추지 않게) */
function autoConcept(s: CarState, ev: GameEvent[], m: number): void {
  if (conceptOpenError(s)) return;
  const st = specialState(s), last = Math.max(st.autoAt ?? -Infinity, ...st.cars.filter((c) => c.kind === 'concept').map((c) => c.start));
  if (m - last < C.auto.gap) return;
  st.autoAt = m;
  const body = autoBody(s), theme: SpecialTheme = futureDone(s) ? 'tech' : (['future', 'brand', 'tech'] as const)[st.cars.filter((c) => c.kind === 'concept').length % 3];
  const cap = Math.max(0, s.cash) * C.auto.share;
  let step = -1; for (let i = C.cost.length - 1; i >= 0; i--) if (conceptCost(s, i) <= cap && !conceptError(s, { body, theme, step: i })) { step = i; break; }
  if (step < 0) { addReport(s, 'product', 'autoSpecial', `콘셉트카를 미뤘습니다. 가장 작은 단계의 착수비 ${won(conceptCost(s, 0))}가 현금의 ${Math.round(C.auto.share * 100)}%(${won(cap)})를 넘거나 운영비 ${SP.reserveMonths}개월 치를 남길 수 없습니다. ${C.auto.gap}개월 뒤 다시 봅니다.`, [`현금 ${won(s.cash)}`], { tab: 'special' }, true); return; }
  specialCommand(s, { type: 'startConcept', body, theme, step }, ev);
  const c = st.cars.at(-1)!;
  addReport(s, 'product', 'autoSpecial', `콘셉트카 「${c.name}」(${bodyById(body).name}, ${themeOf(theme).name}, ${C.steps[step]})를 시작했습니다. 착수비 ${won(c.cost)}(현금의 ${Math.round(C.auto.share * 100)}% 안), ${C.months[step]}개월 뒤 공개합니다. 다음 세대를 낼 차의 차급을 골라 양산 반영을 받게 했습니다.`, [`현금 ${won(s.cash)}`], { tab: 'special' }, true);
}
/** 위임이 고르는 차급: 판매 중인 본사 차 중 가장 오래된 세대의 차급(곧 다음 세대를 낼 차), 없으면 첫 차급 */
function autoBody(s: CarState): string {
  const gens = s.nameplates.map((n) => n.generations.at(-1)!).filter((g) => g && g.status === 'onSale').sort((a, b) => a.launchMonth - b.launchMonth || a.id - b.id);
  return gens[0]?.body ?? bodiesAt(s)[0].id;
}

// ---------- 화면용 ----------
export function specialInfo(s: CarState) {
  const st = s.special, m = monthOf(s.week), I = (x: SpecialCar) => ({ ...x, year: yearOfMonth(x.start), doneYear: yearOfMonth(x.done), monthsLeft: x.status === 'build' ? Math.max(0, x.done - m) : 0,
    prog: x.status === 'build' ? Math.min(1, (m - x.start) / Math.max(1, x.done - x.start)) : 1, bodyName: bodyById(x.body).name, themeName: x.theme ? themeOf(x.theme).name : '', stepName: (x.kind === 'concept' ? C.steps : H.steps)[x.step],
    demandLeft: Math.max(0, (x.demandUntil ?? 0) - m), criticLeft: Math.max(0, (x.criticUntil ?? 0) - m), ptsLeft: Math.max(0, (x.ptsUntil ?? 0) - m) });
  const shop = st?.shop ?? { lv: 0, build: null }, L = luxBrands(s);
  return {
    on: SP.on, delegated: specialDelegated(s), cars: [...(st?.cars ?? [])].reverse().map(I),
    concept: { why: conceptOpenError(s), steps: C.steps.map((name, i) => ({ i, name, cost: conceptCost(s, i), months: C.months[i] })), themes: C.themes, bodies: bodiesAt(s).map((b) => ({ id: b.id, name: b.name })), auto: C.auto },
    halo: { why: haloOpenError(s), steps: H.steps.map((name, i) => ({ i, name, cost: haloCost(s, i), months: H.months[i], units: H.units[i] })), bodies: bodiesAt(s).filter((b) => H.bodies.includes(b.id)).map((b) => ({ id: b.id, name: b.name })), eliteWhy: eliteHaloError(s), eliteN: eliteMembers(s).length, seen: !!st?.haloSeen },
    brands: L.map((x) => ({ id: x.id, name: x.name, tier: x.lux!.tier, tierName: tierName(x.lux!.tier) })),
    shop: { lv: shop.lv, build: shop.build ? { level: shop.build.level, left: Math.max(0, shop.build.doneMonth - m) } : null, why: shopError(s), levels: SH.levels, target: shopTarget(s), rates: shop.lv ? (L.length ? L.map((x) => ({ name: x.name, ...bespokeRate(shop.lv, x.lux!.tier) })) : [{ name: '본사', ...bespokeRate(shop.lv, 0) }]) : [], orders: st?.orders ?? 0, hq: SH.hq },
    spent: st ? st.spent.concept + st.spent.halo + st.spent.shop : 0, earned: st ? st.earned.halo + st.earned.bespoke + st.earned.order : 0, parts: st ? { spent: { ...st.spent }, earned: { ...st.earned } } : null,
    scale: specialScale(s), demand: specialDemandMult(s, m) - 1, reserveMonths: SP.reserveMonths, eliteBusy: specialEliteBusy(s),
  };
}
