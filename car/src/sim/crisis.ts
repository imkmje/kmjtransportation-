// 6.1.0 위기 사건과 경쟁사 사건(설계서 9.14). '벌칙 없음' 원칙의 예외(사용자 승인): 잠깐 판매·현금이 줄 수 있지만 파산까지는 가지 않게.
// 내 위기는 정할 일(결정)로 올라와 대응 3가지 중 하나를 고르고, 효과는 기간이 끝나면 원래대로 돌아온다(빠진 평판도 돌려준다).
// 안전선: 창립 뒤 quietYears 동안 없음, 한 번에 하나, 끝난 뒤 최소 간격, 현금이 적으면 미루거나 규모를 줄임, 비용 상한(현금의 costCap), 불황 같은 시대 사건 중에는 새로 시작하지 않음.
// 모드 '끔'(또는 상태 없음)이면 아무것도 하지 않는다(결과가 6.0.1과 같다). 무작위는 모두 시드 해시(게임 난수를 쓰지 않는다)
import { won } from './won';
import { config } from '../config';
import { RANDOM_EVENTS, TECHS, bodyById, powertrainById } from '../data';
import { capacityOf } from './company';
import { addNews, crisisCost, eraTimeline } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { josa } from './josa';
import { hash01 } from './rng';
import { activeRivals } from './rivals';
import { rv } from './rivalry';
import { startOf } from './start';
import { monthLabel, monthOf } from './time';
import { archLog } from './archive';
import type { CarState, Command, CommandResult, CrisisChoice, CrisisMode, CrisisNow, CrisisPrep, CrisisState, GameEvent, Generation, PendingChoice, RivalEvt } from './types';
import { traitAdd } from './trait'; // 6.2.0 품질 제일: 모든 위기의 비용·판매 감소·평판 감점

const C = config.crisis, MPY = config.time.monthsPerYear;
type TypeDef = typeof C.types[number];
type Choice = TypeDef['choices'][number];
export const CRISIS_MODES: CrisisMode[] = ['off', 'normal', 'often'];
export const CRISIS_MODE_NAME: Record<CrisisMode, string> = { off: '끔', normal: '보통', often: '잦음' };
export const CRISIS_PREPS: CrisisPrep[] = ['quality', 'supply', 'team'];
export const PREP_NAME: Record<CrisisPrep, string> = { quality: '품질 관리 강화', supply: '부품 재고·복수 조달', team: '위기 대응 조직' };
const RIVAL_NAME: Record<string, string> = { rvRecall: '경쟁사 리콜', rvHalt: '경쟁사 공장 가동 중단', rvDistress: '경쟁사 경영난', rvMerger: '경쟁사 합병', rvTech: '경쟁사 신기술 선점' };
type Rep = { value: number; reason: string };

/** 지금 모드(상태가 없으면 끔: 6.0.1까지의 판과 sim 기본) */
export const crisisMode = (s: CarState): CrisisMode => (C.on ? s.crisis?.mode ?? 'off' : 'off');
const prepOn = (s: CarState, p: CrisisPrep): boolean => crisisMode(s) !== 'off' && !!s.crisis?.prep?.includes(p);
const defOf = (k: string): TypeDef => C.types.find((x) => x.id === k)!;
const nameOf = (k: string): string => RANDOM_EVENTS.find((d) => d.id === k)?.name ?? k;
const onSale = (s: CarState): Generation[] => s.nameplates.flatMap((n) => n.generations).filter((g) => g.status === 'onSale').sort((a, b) => a.id - b.id);
const carName = (s: CarState, g: Generation) => s.nameplates.find((n) => n.generations.includes(g))?.name ?? '';
const pct = (x: number) => Math.round(Math.abs(1 - x) * 100);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
/** 비용 기준: 최근 revMonths개월 월평균 매출 */
export const avgRevenue = (s: CarState): number => { const L = s.ledger.slice(-C.revMonths); return L.length ? L.reduce((a, e) => a + e.revenue, 0) / L.length : 0; };
const exportShare = (s: CarState): number => { const L = s.ledger.slice(-MPY), rev = L.reduce((a, e) => a + e.revenue, 0); return rev > 0 ? L.reduce((a, e) => a + Object.values(e.world ?? {}).reduce((b, x) => b + x.revenue, 0), 0) / rev : 0; };
const quietUntil = (s: CarState): number => (startOf(s).year - config.time.startYear + C.quietYears) * MPY;

// ---------- 효과(판매·생산 계산이 읽는다) ----------
const live = (s: CarState, m: number): CrisisNow | undefined => { const c = s.crisis?.cur; return c && c.pick !== null && m >= c.from && m < c.until && crisisMode(s) !== 'off' ? c : undefined; };
/** 차 한 대의 국내·해외 판매 배수(그 달) */
export function crisisMults(s: CarState, g: Generation, m: number): { dom: number; exp: number } {
  const c = live(s, m);
  if (!c) return { dom: 1, exp: 1 };
  const hit = (c.gen !== null && c.gen === g.id) || (c.pt !== null && c.pt === g.powertrain), k = (hit ? c.dom : 1) * c.all;
  return { dom: k, exp: k * c.exp };
}
/** 대비 수단 월 유지비 합(월 결산에서 낸다). p를 주면 그 수단의 값(화면 표시용) */
export const prepUpkeep = (s: CarState, p?: CrisisPrep): number => {
  if (crisisMode(s) === 'off' || (!p && monthOf(s.week) < quietUntil(s))) return 0; // 위기가 없는 창립 뒤 8년 동안은 켜 두어도 내지 않는다(초반 현금 보호)
  const R = avgRevenue(s);
  return (p ? [p] : s.crisis?.prep ?? []).filter((x) => p || prepOn(s, x)).reduce((a, x) => a + Math.max(C.prep[x].min, R * C.prep[x].upkeep), 0);
};

// ---------- 일어날 조건 ----------
/** 이번 달 새 위기가 일어날 수 없는 이유(없으면 null) */
export function blockReason(s: CarState, m = monthOf(s.week)): string | null {
  const st = s.crisis, mode = crisisMode(s);
  if (mode === 'off' || !st) return '위기 사건이 꺼져 있습니다.';
  if (m < quietUntil(s)) return `창립 뒤 ${C.quietYears}년(${monthLabel(quietUntil(s))}부터)까지는 위기가 일어나지 않습니다.`;
  if (st.cur) return '이미 진행 중인 위기가 있습니다.';
  if (st.last !== undefined && m < st.last + C.gap[mode]) return `지난 위기가 끝난 뒤 ${C.gap[mode]}개월(${monthLabel(st.last + C.gap[mode])}부터)은 새 위기가 없습니다.`;
  if (!onSale(s).length) return '판매 중인 차가 없습니다.';
  if (s.cash < monthlyFixed(s) * C.cashMonths) return `현금이 운영비 ${C.cashMonths}개월 치보다 적어 위기가 미뤄집니다.`;
  if (hardEra(s, m)) return '불황 같은 시대 사건이 진행 중이라 새 위기가 시작되지 않습니다.';
  return null;
}
/** 시장·생산이 줄거나 대출 이율이 오르거나 차급 수요가 줄어드는 시대 사건(기간이 있는 것: 오일쇼크·외환위기·금융위기·감염병·장기 불황)이 진행 중인가.
 *  영구 사건(자율주행 택시 보급 등)은 넣지 않는다(그 뒤로 위기가 영영 없어지므로) */
function hardEra(s: CarState, m: number): boolean {
  return eraTimeline(s.seed).some((sp) => sp.end !== null && m >= sp.start && m < sp.end && sp.def.effects.some((e) =>
    ((e.type === 'marketSize' || e.type === 'bodyDemand' || e.type === 'production') && e.mult < 1) || (e.type === 'loanRate' && e.mult > 1)));
}
/** 종류별 가중치와 이유(회사 상태 × 대비 수단). 조건이 안 되는 종류는 0 */
export function crisisWeights(s: CarState): { k: string; name: string; w: number; why: string }[] {
  const gens = onSale(s), n = Math.max(1, gens.length), K = C.cond;
  const bad = gens.filter((g) => g.reviewAvg < K.recall.badReview || g.editions[g.editions.length - 1].defects > K.recall.defects).length / n;
  const low = gens.filter((g) => g.reviewAvg < K.press.low).length / n, diesel = gens.filter((g) => g.powertrain === 'diesel').length / n;
  const last = s.ledger.at(-1), cap = capacityOf(s), util = gens.some((g) => g.lostSales > 0) ? 1 : last && cap > 0 ? last.sold / cap : 0, ex = exportShare(s);
  const out = C.types.map((t) => {
    let w = t.weight, why = '';
    switch (t.id) {
      case 'crisisRecall': w *= bad > 0 ? 1 + bad * K.recall.per : K.recall.min; why = `평론 ${K.recall.badReview} 미만이거나 결함이 ${K.recall.defects}개 넘게 남은 차가 판매 중인 차의 ${Math.round(bad * 100)}%`; break;
      case 'crisisSupply': w *= util >= K.supply.full ? K.supply.fullMult : util >= K.supply.busy ? K.supply.busyMult : K.supply.idleMult; why = `지난달 생산이 한도의 ${Math.round(Math.min(1, util) * 100)}%`; break;
      case 'crisisPlant': w *= s.factory.level >= K.plant.minLevel ? s.factory.level * K.plant.perLevel : 0; why = `공장 ${s.factory.level}등급(${K.plant.minLevel}등급부터, 클수록 잦음)`; break;
      case 'crisisProbe': w *= diesel * K.probe.diesel + K.probe.base; why = `판매 중인 디젤차 ${Math.round(diesel * 100)}%`; break;
      case 'crisisPress': w *= low * K.press.per + K.press.min; why = `평론 ${K.press.low} 미만 차 ${Math.round(low * 100)}%`; break;
      case 'crisisFx': w *= ex >= K.fx.minShare ? ex * K.fx.per : 0; why = `해외 매출 비중 ${Math.round(ex * 100)}%(${Math.round(K.fx.minShare * 100)}% 이상일 때)`; break;
    }
    if ((t.id === 'crisisRecall' && !bad) || (t.id === 'crisisProbe' && !diesel) || (t.id === 'crisisPress' && !low)) why += ' · 없어도 기본 확률로 일어남'; // 6.3.1 '이유: 디젤차 0%'처럼 읽히던 것
    const p = t.prep as CrisisPrep;
    if (prepOn(s, p) && C.prep[p].weight) { w *= C.prep[p].weight!; why += ` · ${PREP_NAME[p]}로 ×${C.prep[p].weight}`; }
    return { k: t.id, name: nameOf(t.id), w, why };
  });
  return out;
}
/** 이번 달 위기 확률(조건이 되면): 모드의 기본 확률 × 가중치 합 ÷ 기준 합 */
const W0 = 4.5;
export const monthChance = (s: CarState, ws = crisisWeights(s)): number => { const base = C.perMonth[crisisMode(s)] ?? 0; return Math.min(2 * base, base * ws.reduce((a, x) => a + x.w, 0) / W0); };

// ---------- 월초: 끝·새 위기·경쟁사 사건 ----------
export function crisisMonthStart(s: CarState, ev: GameEvent[]): Rep[] {
  const st = s.crisis, rep: Rep[] = [];
  if (!st || crisisMode(s) === 'off') return rep;
  const m = monthOf(s.week);
  const c = st.cur;
  if (c && c.pick !== null && m >= c.until) rep.push(...endCrisis(s, ev, m));
  if (!blockReason(s, m)) roll(s, ev, m);
  rep.push(...rivalMonth(s, ev, m));
  return rep;
}
function endCrisis(s: CarState, ev: GameEvent[], m: number): Rep[] {
  const st = s.crisis!, c = st.cur!, name = nameOf(c.k), out: Rep[] = [];
  delete st.cur; st.last = m;
  if (c.hit > 0) out.push({ value: c.hit, reason: `${name} 여파가 끝남` });
  if (c.bonus > 0) out.push({ value: c.bonus, reason: `${name} 수습` });
  addNews(s, ev, `[위기 수습] ${name}${c.what ? `(${c.what})` : ''}의 여파가 끝났습니다. 판매·생산이 원래대로 돌아옵니다.${c.hit > 0 ? ` 빠졌던 평판 ${r1(c.hit)}${josa(String(r1(c.hit)), '을/를')} 돌려받습니다.` : ''}${c.bonus > 0 ? ` 수습을 잘해 평판이 ${r1(c.bonus)} 더 오릅니다.` : ''}`, 'end', 'news', undefined, 'warning');
  return out;
}
function roll(s: CarState, ev: GameEvent[], m: number): void {
  const ws = crisisWeights(s), sum = ws.reduce((a, x) => a + x.w, 0);
  if (sum <= 0 || hash01(s.seed, 910, m) >= monthChance(s, ws)) return;
  let r = hash01(s.seed, 911, m) * sum, pick = ws[ws.length - 1];
  for (const x of ws) { if (x.w <= 0) continue; if (r < x.w) { pick = x; break; } r -= x.w; }
  startCrisis(s, ev, pick.k, pick.why);
}
/** 위기 하나를 시작해 정할 일로 올린다(roll이 종류를 고른 뒤. 테스트도 쓴다) */
export function startCrisis(s: CarState, ev: GameEvent[], k: string, why: string): PendingChoice {
  const st = s.crisis!, m = monthOf(s.week), gens = onSale(s);
  let gen: Generation | undefined, pt: string | null = null, what = '';
  if (k === 'crisisRecall') { // 평론이 낮고 결함이 남은 차일수록 잘 걸린다
    const w = gens.map((g) => 1 + Math.max(0, 6 - g.reviewAvg) + g.editions[g.editions.length - 1].defects / 5), tot = w.reduce((a, x) => a + x, 0);
    let q = hash01(s.seed, 912, m) * tot; gen = gens[gens.length - 1];
    for (let i = 0; i < gens.length; i++) { if (q < w[i]) { gen = gens[i]; break; } q -= w[i]; }
    what = `「${carName(s, gen)}」`;
  } else if (k === 'crisisProbe') { // 디젤차가 있으면 디젤, 없으면 가장 많이 팔리는 차의 동력
    pt = gens.some((g) => g.powertrain === 'diesel') ? 'diesel' : [...gens].sort((a, b) => (b.sales.at(-1) ?? 0) - (a.sales.at(-1) ?? 0) || a.id - b.id)[0].powertrain;
    what = `${powertrainById(pt).name}차`;
  }
  const scale = s.cash < monthlyFixed(s) * C.smallMonths ? C.smallScale : 1;
  const id = s.nextId++;
  st.cur = { id, k, gen: gen?.id ?? null, pt, what, at: m, pick: null, from: m, until: m, scale, dom: 1, all: 1, cap: 1, exp: 1, hit: 0, bonus: 0 };
  st.n = (st.n ?? 0) + 1;
  const plans = defOf(k).choices.map((ch) => plan(s, st.cur!, ch));
  const top = Math.max(...plans.map((p) => p.cost)), fit = top > 0 ? Math.min(1, (Math.max(0, s.cash) * C.costCap) / top) : 1; // 비용 상한에 걸리면 선택지 비용을 같은 비율로 줄인다(차이가 남게)
  const cr: CrisisChoice = { k, costs: plans.map((p) => Math.round(p.cost * fit)), results: plans.map((p) => p.text) };
  const text = `${startText(s, k, what, m)}${scale < 1 ? ` 지금 현금이 적어 규모를 ${Math.round(scale * 100)}%로 줄였습니다.` : ''} (일어난 이유: ${why})`;
  const pc: PendingChoice = { id, eventId: k, text, week: s.week, deadline: s.week + config.events.choiceWeeks, genId: gen?.id ?? null, fx: null, cr };
  s.events.pending.push(pc);
  addNews(s, ev, `[${nameOf(k)}] ${text}`, 'choice', 'choice', id, 'warning');
  return pc;
}
function startText(s: CarState, k: string, what: string, m: number): string {
  switch (k) {
    case 'crisisRecall': return `${what}에서 같은 부품의 결함 신고가 잇따라 대규모 리콜이 필요합니다. 대응 방식을 정하세요.`;
    case 'crisisSupply': return '주요 부품 협력사의 생산이 멈춰 부품 공급이 줄었습니다. 물량을 어떻게 확보할지 정하세요.';
    case 'crisisPlant': return hash01(s.seed, 913, m) < 0.5 ? '공장에서 설비 화재가 나 일부 생산 라인이 멈췄습니다. 다친 사람은 없습니다. 복구 방식을 정하세요.' : '공장 지역에 집중 호우가 내려 일부 생산 라인이 물에 잠겼습니다. 복구 방식을 정하세요.';
    case 'crisisProbe': return `규제 당국이 우리 ${what}의 배출가스·안전 기준 준수 여부를 조사하기로 했습니다. 대응 방식을 정하세요.`;
    case 'crisisPress': return '언론이 우리 차의 품질 문제를 잇달아 보도해 소비자 문의가 늘었습니다. 대응 방식을 정하세요.';
    case 'crisisFx': return `환율이 크게 움직여 해외에서 받는 값이 줄었습니다. 해외 매출 비중은 ${Math.round(exportShare(s) * 100)}%입니다. 대응 방식을 정하세요.`;
    default: return '';
  }
}
/** 선택지 하나의 실제 값(규모·대비 수단 반영)과 미리 보기 문장 */
function plan(s: CarState, c: CrisisNow, ch: Choice): { cost: number; months: number; dom: number; all: number; cap: number; exp: number; hit: number; bonus: number; text: string } {
  const t = defOf(c.k), p = t.prep as CrisisPrep, P = C.prep, R = C.rep;
  const imp = (p === 'quality' && prepOn(s, 'quality') ? P.quality.impact! : 1) * (1 - traitAdd(s, 'crisis')), capImp = p === 'supply' && prepOn(s, 'supply') ? P.supply.impact! : 1, team = prepOn(s, 'team');
  const dev = (x: number, k: number) => 1 - (1 - x) * k;
  const cost = Math.round(avgRevenue(s) * ch.cost * c.scale * imp * (team ? P.team.cost! : 1));
  const months = Math.max(1, Math.round(ch.months * (team ? P.team.months! : 1)));
  const hit = Math.min(Math.max(0, s.reputation - config.reputation.min), clamp(s.reputation * R.hit, R.hitMin, R.hitMax) * ch.hit * c.scale * imp);
  const bonus = clamp(s.reputation * R.bonus, R.bonusMin, R.bonusMax) * ch.bonus * (team ? P.team.bonus! : 1);
  const x = { cost, months, dom: dev(ch.dom, c.scale * imp), all: dev(ch.all, c.scale * imp), cap: dev(ch.cap, c.scale * capImp), exp: dev(ch.exp, c.scale), hit, bonus };
  const parts: string[] = [];
  if (x.dom < 1) parts.push(`${c.what} 판매 −${pct(x.dom)}%`);
  if (x.all < 1) parts.push(`${x.dom < 1 ? '다른 차' : '모든 차'} 판매 −${pct(x.all)}%`);
  if (x.cap < 1) parts.push(`생산 한도 −${pct(x.cap)}%`);
  if (x.exp < 1) parts.push(`해외 판매 −${pct(x.exp)}%`);
  const text = [`${parts.join(' · ')} (${months}개월)`, x.hit >= 0.05 ? `평판 −${r1(x.hit)}(끝나면 돌려받음)` : '', x.bonus >= 0.05 ? `끝나면 평판 +${r1(x.bonus)}` : ''].filter(Boolean).join('. ') + '.';
  return { ...x, text };
}
/** 결정 선택의 효과(game.ts applyChoice). 비용은 choiceMoney가 낸다. 돌려줄 평판 감점을 돌려준다 */
export function applyCrisisChoice(s: CarState, pc: PendingChoice, idx: number, ev: GameEvent[]): Rep[] {
  const c = s.crisis?.cur;
  if (!c || c.id !== pc.id || c.pick !== null) return [];
  const m = monthOf(s.week), x = plan(s, c, defOf(c.k).choices[idx]);
  Object.assign(c, { pick: idx, from: m, until: m + x.months, dom: x.dom, all: x.all, cap: x.cap, exp: x.exp, hit: x.hit, bonus: x.bonus });
  archLog(s, { m, k: 'crisis', nm: `위기: ${nameOf(c.k)}${c.what ? `(${c.what})` : ''} → ${RANDOM_EVENTS.find((d) => d.id === c.k)!.choices[idx].label}` });
  void ev;
  return x.hit > 0 ? [{ value: -x.hit, reason: `${nameOf(c.k)}(${x.months}개월 뒤 돌려받음)` }] : [];
}
/** 재무 임원 위임 '위기 자동 대응': 비용이 현금의 cashShare 이하이고 운영비 reserveMonths개월 치가 남는 가장 적극적인 선택(없으면 가장 싼 것) */
export function crisisAuto(s: CarState, pc: PendingChoice): { choice: number; why: string } | null {
  if (!pc.cr) return null;
  const D = C.delegate, reserve = monthlyFixed(s) * D.reserveMonths, n = pc.cr.costs.length;
  for (let i = 0; i < n; i++) {
    const cost = crisisCost(s, pc, i);
    if (cost <= s.cash * D.cashShare && s.cash - cost >= reserve) return { choice: i, why: i === 0 ? `비용(${won(cost)})이 현금의 ${Math.round(D.cashShare * 100)}% 안이고 운영비 ${D.reserveMonths}개월 치가 남아 가장 적극적인 대응을 골랐습니다.` : `더 적극적인 대응은 현금 여유(현금의 ${Math.round(D.cashShare * 100)}% 안, 운영비 ${D.reserveMonths}개월 치)를 넘어 이 대응을 골랐습니다(비용 ${won(cost)}).` };
  }
  return { choice: n - 1, why: '현금 여유가 적어 비용이 가장 적은 대응을 골랐습니다.' };
}
/** 위임 처리: 고른 뒤 보고 */
export function reportCrisisAuto(s: CarState, pc: PendingChoice, choice: number, why: string): void {
  addReport(s, 'finance', 'autoCrisis', `[${nameOf(pc.eventId)}] ${RANDOM_EVENTS.find((d) => d.id === pc.eventId)!.choices[choice].label}. ${why}`, [pc.text], { tab: 'today' }, true);
}
export const crisisDelegated = (s: CarState): boolean => delegationOn(s, 'finance', 'autoCrisis');

// ---------- 경쟁사 사건 ----------
function rivalMonth(s: CarState, ev: GameEvent[], m: number): Rep[] {
  const st = s.crisis!, R = C.rival, mode = crisisMode(s), out: Rep[] = [];
  st.rv = (st.rv ?? []).filter((x) => {
    if (x.k === 'rvTech' && x.tech && s.research.done.includes(x.tech) && m < x.until) { // 따라잡음: 효과를 끝내고 평판 가산
      const T = R.types.find((t) => t.id === 'rvTech')!.rep!, v = clamp(s.reputation * T.per, T.min, T.max), nm = TECHS.find((t) => t.id === x.tech)!.name, rn = rivalName(s, x.ids[0]);
      out.push({ value: v, reason: `신기술 「${nm}」 따라잡음` });
      rivalNews(s, ev, `[따라잡음] 「${nm}」 연구를 마쳐 ${rn}의 기술 우위가 사라졌습니다. 평판 +${r1(v)}.`);
      return false;
    }
    if (m >= x.until) { rivalNews(s, ev, `[${RIVAL_NAME[x.k]} 끝] ${x.ids.map((i) => rivalName(s, i)).join('·')}의 ${x.k === 'rvMerger' ? '합병 효과' : x.k === 'rvTech' ? '기술 우위' : '부진'}가 끝났습니다.`, false); return false; }
    return true;
  });
  if (m < (startOf(s).year - config.time.startYear + R.startYears) * MPY || (st.rvLast !== undefined && m < st.rvLast + R.gap[mode]) || hash01(s.seed, 920, m) >= R.perMonth[mode]) return out;
  const act = activeRivals(s).filter((r) => !st.rv!.some((x) => x.ids.includes(r.id)));
  if (!act.length) return out;
  const myBodies = new Set(onSale(s).map((g) => g.body));
  const tech = TECHS.filter((t) => !t.repeatable && !s.research.done.includes(t.id) && t.year <= config.time.startYear + Math.floor(m / MPY) && t.pre.every((p) => s.research.done.includes(p))).sort((a, b) => (a.id < b.id ? -1 : 1));
  const types = R.types.filter((t) => (t.id !== 'rvMerger' || act.length >= 3) && (t.id !== 'rvTech' || tech.length));
  const sum = types.reduce((a, t) => a + t.weight, 0);
  let q = hash01(s.seed, 921, m) * sum, t = types[types.length - 1];
  for (const x of types) { if (q < x.weight) { t = x; break; } q -= x.weight; }
  const w = act.map((r) => (Object.keys(r.models).some((b) => myBodies.has(b)) ? 2 : 1)), wt = w.reduce((a, x) => a + x, 0); // 내가 파는 차급에 차가 있는 회사가 더 잘 걸린다
  let qq = hash01(s.seed, 922, m) * wt, a = act[act.length - 1];
  for (let i = 0; i < act.length; i++) { if (qq < w[i]) { a = act[i]; break; } qq -= w[i]; }
  const ids = [a.id];
  if (t.id === 'rvMerger') { const rest = act.filter((r) => r.id !== a.id); ids.push(rest[Math.floor(hash01(s.seed, 923, m) * rest.length)].id); }
  const e: RivalEvt = { id: s.nextId++, k: t.id, ids, from: m, until: m + t.months, mult: t.mult, ...(t.id === 'rvTech' ? { tech: tech[Math.floor(hash01(s.seed, 924, m) * tech.length)].id } : {}), ...(t.disc ? { disc: t.disc } : {}) };
  st.rv!.push(e); st.rvLast = m;
  const shared = Object.keys(a.models).filter((b) => myBodies.has(b)).map((b) => bodyById(b).name), sh = shared.length ? ` 내가 파는 ${shared.join('·')} 차급에서 손님을 데려올 기회입니다.` : '';
  const an = a.name, until = monthLabel(e.until - 1), pc = (x: number) => `${pct(x)}%`;
  const text = t.id === 'rvRecall' ? `${an}${josa(an, '이/가')} 대규모 리콜을 발표했습니다. ${until}까지 이 회사 차의 경쟁력이 ${pc(t.mult)} 약해집니다.${sh}`
    : t.id === 'rvHalt' ? `${an} 공장의 가동이 멈췄습니다. ${until}까지 이 회사 차의 공급이 줄어 경쟁력이 ${pc(t.mult)} 약해집니다.${sh}`
    : t.id === 'rvDistress' ? `${an}${josa(an, '이/가')} 경영난에 빠졌습니다. ${until}까지 경쟁력이 ${pc(t.mult)} 약해지고, 인수하면 값이 ${Math.round((t.disc ?? 0) * 100)}% 쌉니다(경쟁사 화면의 인수 조건은 그대로).${sh}`
    : t.id === 'rvMerger' ? `${an}${josa(an, '과/와')} ${rivalName(s, ids[1])}${josa(rivalName(s, ids[1]), '이/가')} 합병했습니다. 두 회사는 이름을 그대로 쓰되 부품과 플랫폼을 함께 써 ${until}까지 차가 ${pc(t.mult)} 강해집니다.`
    : `${an}${josa(an, '이/가')} 「${TECHS.find((x) => x.id === e.tech)!.name}」 기술을 먼저 상용화했습니다. ${until}까지 이 회사 차가 ${pc(t.mult)} 강해집니다. 그 전에 같은 기술 연구를 마치면 우위가 사라지고 평판이 오릅니다.`;
  rivalNews(s, ev, `[${RIVAL_NAME[t.id]}] ${text}`);
  archLog(s, { m, k: 'rival', nm: RIVAL_NAME[t.id] === '경쟁사 합병' ? `${an}·${rivalName(s, ids[1])} 합병` : `${RIVAL_NAME[t.id]}: ${an}` });
  return out;
}
const rivalName = (s: CarState, id: string): string => s.rivals.find((r) => r.id === id)?.name ?? id;
function rivalNews(s: CarState, ev: GameEvent[], text: string, alert = true): void {
  addNews(s, alert ? ev : [], text, 'rival', 'news', undefined, 'rival');
  const st = rv(s); st.log.push({ week: s.week, text }); if (st.log.length > config.rivalry.logMax) st.log.splice(0, st.log.length - config.rivalry.logMax);
}

// ---------- 명령 ----------
/** 설정 바꾸기·대비 수단·안내 확인. 끄면 진행 중인 위기와 경쟁사 사건을 바로 끝내고 빠진 평판을 돌려준다(수습 가산은 없음) */
export function crisisCommand(s: CarState, cmd: Command): { r: CommandResult; rep: Rep[] } | null {
  const ok = (rep: Rep[] = []) => ({ r: { ok: true } as CommandResult, rep }), fail = (reason: string) => ({ r: { ok: false, reason } as CommandResult, rep: [] });
  switch (cmd.type) {
    case 'setCrisisMode': {
      if (!CRISIS_MODES.includes(cmd.mode)) return fail('없는 설정입니다.');
      const st = (s.crisis ??= { mode: 'off' }), rep: Rep[] = [];
      if (cmd.mode === 'off') {
        const c = st.cur;
        if (c) { if (c.pick !== null && c.hit > 0) rep.push({ value: c.hit, reason: `${nameOf(c.k)} 여파가 끝남(위기 사건 끔)` }); s.events.pending = s.events.pending.filter((p) => p.id !== c.id); delete st.cur; }
        st.rv = [];
      }
      st.mode = cmd.mode; delete st.notice;
      return ok(rep);
    }
    case 'setCrisisPrep': {
      if (crisisMode(s) === 'off') return fail('위기 사건이 꺼져 있습니다.');
      if (!CRISIS_PREPS.includes(cmd.prep)) return fail('없는 대비 수단입니다.');
      const st = s.crisis!, on = new Set(st.prep ?? []);
      if (cmd.on) on.add(cmd.prep); else on.delete(cmd.prep);
      const list = CRISIS_PREPS.filter((p) => on.has(p));
      if (list.length) st.prep = list; else delete st.prep;
      return ok();
    }
    case 'ackCrisis': if (s.crisis) delete s.crisis.notice; return ok();
    default: return null;
  }
}

// ---------- 화면용 ----------
export interface CrisisInfo {
  mode: CrisisMode; modeName: string; notice: boolean; delegated: boolean;
  cur: { name: string; what: string; pick: string | null; monthsLeft: number; until: string; effects: string; hit: number; bonus: number } | null;
  block: string | null; chance: number; weights: { name: string; share: number; why: string }[];
  prep: { id: CrisisPrep; name: string; on: boolean; upkeep: number; effect: string }[]; prepTotal: number;
  rivals: { name: string; who: string; monthsLeft: number; effect: string }[];
  quiet: string; count: number;
}
const PREP_EFFECT: Record<CrisisPrep, string> = {
  quality: `리콜·규제 조사·품질 논란이 ${Math.round((1 - C.prep.quality.weight!) * 100)}% 덜 일어나고, 일어나면 비용·판매 감소·평판 감점이 ${Math.round((1 - C.prep.quality.impact!) * 100)}% 작습니다.`,
  supply: `부품 공급 차질·공장 사고가 ${Math.round((1 - C.prep.supply.weight!) * 100)}% 덜 일어나고, 생산 한도 감소가 절반입니다.`,
  team: `모든 위기의 대응 비용 −${Math.round((1 - C.prep.team.cost!) * 100)}%, 기간 −${Math.round((1 - C.prep.team.months!) * 100)}%, 수습 뒤 평판 가산 +${Math.round((C.prep.team.bonus! - 1) * 100)}%.`,
};
export function crisisInfo(s: CarState): CrisisInfo {
  const mode = crisisMode(s), st = s.crisis, m = monthOf(s.week), c = st?.cur, ws = mode === 'off' ? [] : crisisWeights(s), sum = ws.reduce((a, x) => a + x.w, 0), block = blockReason(s, m);
  const eff = (x: CrisisNow) => { const p: string[] = []; if (x.dom < 1) p.push(`${x.what} 판매 −${pct(x.dom)}%`); if (x.all < 1) p.push(`${x.dom < 1 ? '다른 차' : '모든 차'} 판매 −${pct(x.all)}%`); if (x.cap < 1) p.push(`생산 한도 −${pct(x.cap)}%`); if (x.exp < 1) p.push(`해외 판매 −${pct(x.exp)}%`); return p.join(' · '); };
  return {
    mode, modeName: CRISIS_MODE_NAME[mode], notice: !!st?.notice, delegated: crisisDelegated(s),
    cur: c ? { name: nameOf(c.k), what: c.what, pick: c.pick === null ? null : RANDOM_EVENTS.find((d) => d.id === c.k)!.choices[c.pick].label, monthsLeft: c.pick === null ? 0 : c.until - m, until: c.pick === null ? '' : monthLabel(c.until - 1), effects: c.pick === null ? '' : eff(c), hit: r1(c.hit), bonus: r1(c.bonus) } : null,
    block, chance: block || sum <= 0 ? 0 : monthChance(s, ws), weights: ws.filter((x) => x.w > 0).map((x) => ({ name: x.name, share: x.w / sum, why: x.why })),
    prep: CRISIS_PREPS.map((id) => ({ id, name: PREP_NAME[id], on: prepOn(s, id), upkeep: prepUpkeep(s, id), effect: PREP_EFFECT[id] })), prepTotal: prepUpkeep(s),
    rivals: (st?.rv ?? []).filter((x) => m >= x.from && m < x.until).map((x) => ({ name: RIVAL_NAME[x.k], who: x.ids.map((i) => rivalName(s, i)).join('·'), monthsLeft: x.until - m, effect: `${x.mult < 1 ? '경쟁력' : '차가'} ${pct(x.mult)}% ${x.mult < 1 ? '약해짐' : '강해짐'}${x.disc ? `, 인수 값 −${Math.round(x.disc * 100)}%` : ''}${x.tech ? `, 「${TECHS.find((t) => t.id === x.tech)!.name}」 연구를 마치면 끝` : ''}` })),
    quiet: monthLabel(quietUntil(s)), count: st?.n ?? 0,
  };
}
/** 새 게임·옛 저장의 처음 상태 */
export const newCrisis = (mode: CrisisMode): CrisisState => ({ mode });
