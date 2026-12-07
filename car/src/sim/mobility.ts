// 6.3.0 모빌리티 신사업(설계서 9.16): 장기 대여·리스, 차량 공유, 호출 서비스, 무인 택시. 권역마다 진출비 + 규모 + 월 운영.
// 사업부는 내 차(투입 차)를 사서 굴린다: 그 차는 본사 공장이 만들어 판매 대수에 더한다(일반 주문을 밀어내지 않고 남는 한도 → 특근 순, game.ts).
// 사업 자체의 이익률은 본업보다 낮게, 대신 본업 이득(법인 판매 매력·소형·전기차 수요·연구 진척·재구매·평판)을 준다.
// 쓰지 않은 판(s.mob 없음)은 아무것도 바뀌지 않는다. 수치는 config.mobility
import { config } from '../config';
import { REGIONS, bodyById, techById } from '../data';
import { grades } from './cars';
import { addNews } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { fullAutonomy } from './future';
import { josa } from './josa';
import { REGION, currentEdition } from './market';
import { scenRules } from './start';
import { monthOf, yearOf } from './time';
import { openRegions, regionName } from './world';
import { won } from './won';
import { archLog } from './archive';
import { STATS, type CarState, type CommandResult, type GameEvent, type Generation, type MobState, type MobUnit, type Nameplate } from './types';

const M = config.mobility;
export type MobDef = typeof M.biz[number];
export const MOB = M.biz;
export const mobById = (id: string): MobDef | undefined => M.biz.find((b) => b.id === id);
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };
const SIZES = M.sizes.length;

export const mobState = (s: CarState): MobState => (s.mob ??= { u: {}, seen: [], spent: 0, earned: 0, units: 0 });
/** 위임: 기획 임원 '모빌리티 사업 자동 운영' */
export const mobDelegated = (s: CarState): boolean => delegationOn(s, 'product', 'autoMobility');
const units = (s: CarState): [MobDef, string, MobUnit][] => MOB.flatMap((d) => Object.entries(s.mob?.u[d.id] ?? {}).sort(([a], [b]) => regionOrder(a) - regionOrder(b)).map(([r, x]) => [d, r, x] as [MobDef, string, MobUnit]));
const regionOrder = (r: string): number => (r === REGION ? -1 : REGIONS.findIndex((x) => x.id === r)); // 권역 자료 순서
export const regionMult = (r: string): number => M.regionMult[r] ?? 1;
export const mobRegionName = (r: string): string => (r === REGION ? '국내' : regionName(r));
/** 차대수 목표 */
export const targetOf = (d: MobDef, r: string, lv: number): number => Math.round(d.fleet[lv] * regionMult(r));
export const entryOf = (d: MobDef, r: string): number => Math.round(d.entry * regionMult(r));
export const upkeepOfUnit = (d: MobDef, r: string, lv: number): number => Math.round(d.upkeep[lv] * regionMult(r));

// ---------- 조건 ----------
/** 그 사업을 시작할 수 없는 이유(열렸으면 null) */
export function mobOpenError(s: CarState, id: string): string | null {
  const d = mobById(id); if (!d) return '없는 사업입니다.';
  if (!M.on) return '모빌리티 사업이 꺼져 있습니다.';
  const o = d.open;
  if (o.auto && !fullAutonomy(s)) return '미래 기술 과제 「자율 주행」의 마지막 단계(완전 자율 주행)를 끝내야 열립니다.';
  if (yearOf(s.week) < o.year) return `${o.year}년부터 시작할 수 있습니다.`;
  if (s.hqLevel < o.hq) return `본사 ${o.hq}등급(${config.hq.levels[o.hq - 1].name})부터 시작할 수 있습니다.`;
  if (o.tech && !s.research.done.includes(o.tech)) return `먼저 「${techById(o.tech).name}」 연구를 마쳐야 합니다.`;
  return null;
}
/** 이 판에서 사업을 할 수 있는 권역: 국내 + 판매 법인이 있는 해외 권역 */
export const mobRegions = (s: CarState): string[] => [REGION, ...openRegions(s).filter((r) => r.office >= 1).map((r) => r.id).sort((a, b) => regionOrder(a) - regionOrder(b))];
/** 그 권역에 진출할 수 없는 이유 */
export function regionError(s: CarState, id: string, r: string): string | null {
  const e = mobOpenError(s, id); if (e) return e;
  if (r === REGION) return null;
  if (scenRules(s).includes('noExport')) return `${config.scenario.ruleText.noExport}. 해외 모빌리티 사업도 할 수 없습니다.`; // 6.2.0 판 조건
  const w = openRegions(s).find((x) => x.id === r);
  if (!w) return `${mobRegionName(r)}에 진출하지 않았습니다.`;
  if (w.office < 1) return `${mobRegionName(r)}에 판매 법인이 있어야 합니다(세계 화면에서 투자).`;
  return null;
}

// ---------- 투입 차 ----------
const selling = (s: CarState): { np: Nameplate; g: Generation }[] => s.nameplates.flatMap((np) => np.generations.filter((g) => g.status === 'onSale').map((g) => ({ np, g }))).sort((a, b) => a.g.id - b.g.id);
/** 투입 차 맞음(0~1). 사업에 맞지 않는 차(차급·필수 장비)는 null */
export function fitOf(s: CarState, d: MobDef, g: Generation): number | null {
  const ed = currentEdition(g), need = (d as { need?: string[] }).need;
  if (!d.bodies.includes(g.body)) return null;
  if (need && !ed.options.some((o) => need.includes(o))) return null;
  const gr = grades(ed.stats, yearOf(s.week));
  const base = STATS.reduce((a, k) => a + (d.w[k] ?? 0) * gr[k] / config.grade.max, 0);
  const opt = Object.entries(d.opts).reduce((a, [o, v]) => a + (ed.options.includes(o) ? v : 0), 0);
  return Math.min(1, Math.max(0, base + (d.pt[g.powertrain] ?? 0) + opt));
}
/** 고를 수 있는 내 차(판매 중, 맞는 차만, 맞음 순) */
export function carsFor(s: CarState, d: MobDef): { np: number; gen: number; name: string; fit: number }[] {
  return selling(s).map(({ np, g }) => ({ np: np.id, gen: g.id, name: np.name, fit: fitOf(s, d, g) })).filter((x): x is { np: number; gen: number; name: string; fit: number } => x.fit !== null).sort((a, b) => b.fit - a.fit || a.gen - b.gen);
}
/** 실제로 굴리는 차: 고른 차종이 판매 중이고 맞으면 그 차, 아니면 가장 맞는 차 */
export function unitGen(s: CarState, d: MobDef, x: MobUnit): { g: Generation; fit: number; auto: boolean } | null {
  const list = carsFor(s, d), pick = x.np !== null ? list.find((c) => c.np === x.np) : undefined, c = pick ?? list[0];
  if (!c) return null;
  return { g: s.nameplates.flatMap((n) => n.generations).find((g) => g.id === c.gen)!, fit: c.fit, auto: !pick };
}
const utilOf = (fit: number): number => Math.min(1, Math.max(0, M.util.base + M.util.fit * (fit - 0.5)));
const opMultOf = (fit: number): number => 1 + M.opFit * (0.5 - fit);
const priceOf = (g: Generation): number => currentEdition(g).price * M.fleetDisc;

// ---------- 본업 이득(다른 계산이 부른다) ----------
/** 그 사업의 규모 몫(국내 차대수 ÷ 국내 '크게' 목표, 최대 1). all이면 모든 권역 차대수 */
const scaleOf = (s: CarState, d: MobDef, all = false): number => {
  const u = s.mob?.u[d.id]; if (!u) return 0;
  const n = Object.entries(u).reduce((a, [r, x]) => a + (all || r === REGION ? x.n : 0), 0);
  return Math.min(1, n / d.fleet[SIZES - 1]);
};
const def = (id: string) => mobById(id)!;
/** 국내 법인·택시 고객 매력 가산(리스·무인 택시). company.salesFleetMult가 곱한다 */
export const mobFleetAdd = (s: CarState): number => (s.mob ? scaleOf(s, def('lease')) * def('lease').gain.fleet! + scaleOf(s, def('robo')) * def('robo').gain.fleet! : 0);
/** 국내 수요 배수(차량 공유: 소형·전기·청년 차, 무인 택시: 모든 차) */
export function mobDemandMult(s: CarState, g: Pick<Generation, 'body' | 'powertrain' | 'segment'>): number {
  if (!s.mob) return 1;
  const sh = def('share').gain, hit = sh.bodies!.includes(g.body) || g.powertrain === 'ev' || g.segment === sh.segment;
  return 1 + (hit ? scaleOf(s, def('share')) * sh.demand! : 0) + scaleOf(s, def('robo')) * def('robo').gain.demand!;
}
/** 이용자의 재구매: 그 차를 투입한 사업의 차대수 × rebuy(대/월, 국내 주문에 더한다) */
export function mobRebuy(s: CarState, g: Generation): number {
  if (!s.mob) return 0;
  return units(s).reduce((a, [d, , x]) => a + (x.last?.gen === g.id ? x.n * d.rebuy : 0), 0);
}
/** 연구 속도 배수(호출 서비스의 주행 자료: 전자·친환경 분야) */
export function mobResearchMult(s: CarState, field: string | undefined): number {
  const h = def('hail').gain; return s.mob && field && h.fields!.includes(field) ? 1 + scaleOf(s, def('hail'), true) * h.research! : 1;
}
/** 미래 기술 과제 속도 가산(호출 서비스: 자율 주행·전고체) */
export const mobFutureAdd = (s: CarState, id: string): number => { const h = def('hail').gain; return s.mob && h.projects!.includes(id) ? scaleOf(s, def('hail'), true) * h.future! : 0; };

// ---------- 명령 ----------
export function mobCommand(s: CarState, cmd: { type: string; biz?: string; region?: string; size?: number | null; car?: number | null }, spend: (c: number) => void): CommandResult | null {
  switch (cmd.type) {
    case 'mobSet': {
      const d = mobById(cmd.biz ?? ''); if (!d) return fail('없는 사업입니다.');
      const r = cmd.region ?? '', cur = s.mob?.u[d.id]?.[r], lv = cmd.size;
      if (lv === null) { if (!cur) return fail('진출하지 않은 권역입니다.'); cur.want = -1; cur.by = 'user'; return OK; } // 철수는 이달 결산에서(차를 판다)
      if (lv !== undefined && (!Number.isInteger(lv) || lv < 0 || lv >= SIZES)) return fail(`규모는 0~${SIZES - 1} 중에서 고르세요.`);
      if (cmd.car !== undefined && cmd.car !== null) { const c = carsFor(s, d).find((x) => x.np === cmd.car); if (!c) return fail('이 사업에 맞는 판매 중인 차가 아닙니다.'); }
      if (!cur) {
        const err = regionError(s, d.id, r); if (err) return fail(err);
        if (lv === undefined) return fail('규모를 고르세요.');
        const cost = entryOf(d, r); if (s.cash < cost) return fail(`진출비 ${won(cost)}${josa(won(cost), '이/가')} 모자랍니다.`);
        enter(s, d, r, lv, cmd.car ?? null, 'user', spend);
        return OK;
      }
      if (lv !== undefined) { cur.want = lv; cur.lv = lv; delete cur.cut; }
      if (cmd.car !== undefined) cur.np = cmd.car;
      cur.by = 'user';
      return OK;
    }
    case 'ackMob': { const st = mobState(s); for (const d of MOB) if (!mobOpenError(s, d.id) && !st.seen.includes(d.id)) st.seen.push(d.id); return OK; }
    default: return null;
  }
}
function enter(s: CarState, d: MobDef, r: string, lv: number, np: number | null, by: 'user' | 'auto', spend: (c: number) => void): void {
  const st = mobState(s), cost = entryOf(d, r), m = monthOf(s.week);
  spend(cost); st.inv = (st.inv ?? 0) + cost; st.spent += cost;
  (st.u[d.id] ??= {})[r] = { lv, want: lv, np, n: 0, val: 0, since: m, by, rev: 0, cost: cost, units: 0 };
  if (!st.seen.includes(d.id)) st.seen.push(d.id);
  archLog(s, { m, k: 'mob', nm: `${mobRegionName(r)} ${d.name} 진출(${M.sizes[lv]})` }); // 연대기
  st.rep = (st.rep ?? 0) + d.enterRep * (r === REGION ? 1 : 0.5);
}

// ---------- 매달(월 결산) ----------
/** 이번 달 사업부 주문(차 세대마다). price: 대당 사는 값 */
export interface MobOrder { key: string; gen: number; want: number; price: number }
/** 월 결산 앞(판매 계산 전): 위임 계획, 철수할 사업 표시, 현금 보호(규모 낮춤·회복), 이번 달 차 주문. spend: 위임 진출비 */
export function mobPlan(s: CarState, ev: GameEvent[], m: number, spend: (c: number) => void): MobOrder[] {
  if (!s.mob && MOB.every((d) => mobOpenError(s, d.id))) return [];
  if (mobDelegated(s) && (m % config.time.monthsPerYear === 0 || MOB.some((d) => !mobOpenError(s, d.id) && !s.mob?.u[d.id]))) autoPlan(s, m % config.time.monthsPerYear === 0, spend);
  if (!s.mob) return [];
  const live = units(s).filter(([, , x]) => x.want >= 0);
  const prev = live.map(([, , x]) => x.lv);
  for (const [, , x] of live) x.lv = x.want; // 현금 보호로 낮춘 규모는 고른 규모로 다시 올려 보고, 모자라면 다시 낮춘다
  const plan = (d: MobDef, r: string, x: MobUnit, halt: boolean) => {
    const cg = unitGen(s, d, x), t = targetOf(d, r, x.lv), ret = x.n / d.life, after = x.n - ret;
    const buy = !cg || halt ? 0 : Math.max(0, Math.min(t - after, t / M.rampMonths + ret));
    const fit = cg?.fit ?? 0, rev = x.val * d.rev * utilOf(fit), cost = x.val * d.op * opMultOf(fit) + upkeepOfUnit(d, r, x.lv);
    return { cg, buy, due: buy * (cg ? priceOf(cg.g) : 0) + cost - rev };
  };
  const allowed = s.cash - s.pendingDev - monthlyFixed(s) * M.reserveMonths; // 6.3.1 이번 달 쌓인 개발비(결산 때 나감)도 빼고 본다(미래 기술처럼 이번 달 개발비를 낸 뒤 기준. 빼지 않으면 월말 현금이 마이너스가 될 수 있었다)
  const due = (halt = false) => live.reduce((a, [d, r, x]) => a + plan(d, r, x, halt).due, 0);
  while (due() > allowed + 1e-6) {
    const top = live.filter(([, , x]) => x.lv > 0).sort((a, b) => plan(b[0], b[1], b[2], false).due - plan(a[0], a[1], a[2], false).due || (a[0].id + a[1] < b[0].id + b[1] ? -1 : 1))[0];
    if (!top) break;
    top[2].lv--;
  }
  const buyCost = live.reduce((a, [d, r, x]) => { const p = plan(d, r, x, false); return a + p.buy * (p.cg ? priceOf(p.cg.g) : 0); }, 0);
  const halt = due() > allowed + 1e-6 || s.cash - s.pendingDev - buyCost < 0; // 7.1.1 결산 뒤 현금이 마이너스인 달, 또는 차를 사면 마이너스가 되는 달은 새 차를 사지 않는다(이용료로 산 값을 메우는 계산이 마이너스 현금에서도 사게 두었다). 운영·이용료는 그대로
  const lowered = live.filter(([, , x], i) => x.lv < prev[i]), raised = live.filter(([, , x], i) => x.lv > prev[i] && x.cut !== undefined);
  for (const [, , x] of live) { if (x.lv < x.want) x.cut = m; else delete x.cut; }
  const nm = (d: MobDef, r: string) => `${mobRegionName(r)} ${d.name}`;
  if (lowered.length) note(s, ev, `[모빌리티] 현금을 지키려고 ${lowered.map(([d, r, x]) => `${nm(d, r)}${josa(d.name, '을/를')} ${M.sizes[x.lv]}`).join('·')}${josa(M.sizes[lowered.at(-1)![2].lv], '으로/로')} 낮췄습니다(운영비 ${M.reserveMonths}개월 치는 남깁니다). 현금이 회복되면 고른 규모로 돌아갑니다.`);
  if (raised.length) addNews(s, ev, `[모빌리티] 현금이 회복되어 ${raised.map(([d, r, x]) => `${nm(d, r)}${josa(d.name, '을/를')} ${M.sizes[x.lv]}`).join('·')}${josa(M.sizes[raised.at(-1)![2].lv], '으로/로')} 되돌렸습니다.`, 'other', 'news', undefined, 'finance');
  if (halt && live.length) note(s, ev, '[모빌리티] 현금이 모자라 이번 달은 사업부가 차를 사지 않습니다. 운영은 이어 갑니다.');
  return live.flatMap(([d, r, x]) => { const p = plan(d, r, x, halt); return p.cg && p.buy > 0 ? [{ key: `${d.id}:${r}`, gen: p.cg.g.id, want: Math.floor(p.buy), price: priceOf(p.cg.g) }] : []; });
}
/** 위임 중이면 보고함에도 남긴다 */
const note = (s: CarState, ev: GameEvent[], text: string) => { addNews(s, ev, text, 'other', 'news', undefined, 'finance'); if (mobDelegated(s)) addReport(s, 'product', 'autoMobility', text, [`현금 ${won(s.cash)}`], { tab: 'company', sub: 'mob' }, true); };

export interface MobMonthOut { spend: number; rev: number; inv: number; units: number; rep: { value: number; reason: string }[] }
/** 월 결산(판매 계산 뒤): 수명 다한 차 매각, 받은 차 더하기, 이용료·운영비·유지비, 철수, 평판. got: 주문 키 → 받은 대수 */
export function mobSettle(s: CarState, ev: GameEvent[], m: number, orders: MobOrder[], got: number[]): MobMonthOut {
  const out: MobMonthOut = { spend: 0, rev: 0, inv: 0, units: 0, rep: [] };
  const st = s.mob; if (!st) return out;
  out.inv = st.inv ?? 0; delete st.inv;
  for (const [d, r, x] of units(s)) {
    const key = `${d.id}:${r}`;
    if (x.want < 0) { // 철수: 남은 차를 장부 값 × 중고 비율로 판다
      const sale = x.val * d.residual; out.rev += sale; x.rev += sale; st.earned += sale;
      delete st.u[d.id][r]; if (!Object.keys(st.u[d.id]).length) delete st.u[d.id];
      addNews(s, ev, `[모빌리티] ${mobRegionName(r)} ${d.name}에서 철수했습니다. 차 ${Math.round(x.n).toLocaleString()}대를 ${won(sale)}에 팔았습니다.`, 'other', 'news', undefined, 'finance');
      archLog(s, { m, k: 'mob', nm: `${mobRegionName(r)} ${d.name} 철수` });
      continue;
    }
    const cg = unitGen(s, d, x), fit = cg?.fit ?? 0, ret = x.n / d.life, avg = x.n > 0 ? x.val / x.n : 0;
    const sale = avg * ret * d.residual; x.val -= avg * ret; x.n -= ret;
    const i = orders.findIndex((o) => o.key === key), buy = i < 0 ? 0 : got[i], pay = i < 0 ? 0 : buy * orders[i].price;
    x.n += buy; x.val += pay; x.units += buy; st.units += buy; out.units += buy;
    const util = utilOf(fit), rev = x.val * d.rev * util + sale, cost = x.val * d.op * opMultOf(fit) + upkeepOfUnit(d, r, x.lv) + pay;
    x.rev += rev; x.cost += cost; st.earned += rev; st.spent += cost; out.rev += rev; out.spend += cost;
    x.last = { buy, util, rev, cost, gen: cg?.g.id ?? null }; // 6.3.1 맞는 차가 없어도 있는 차는 이 이용률로 번다(화면이 0%로 보이던 것)
  }
  const rep = units(s).reduce((a, [d, r, x]) => a + d.rep * Math.min(1, x.n / d.fleet[SIZES - 1]) * (r === REGION ? 1 : 0.5), 0) + (st.rep ?? 0);
  delete st.rep;
  if (rep > 0) out.rep.push({ value: rep, reason: '모빌리티 사업' });
  return out;
}

/** 위임: 열린 사업마다(국내 → 해외 판매 법인 권역) 진출비 + 첫해 차 구입 어림이 현금의 auto.share 안인 가장 큰 규모로 진출, 진출한 지 upMonths개월이 지난 사업은 같은 기준으로 한 칸 키운다.
 *  사용자가 직접 정한 사업(by 'user')은 건드리지 않는다. 투입 차는 자동(가장 맞는 차) */
export function autoPlan(s: CarState, jan: boolean, spend: (c: number) => void): void {
  const m = monthOf(s.week), did: string[] = [];
  for (const d of MOB) {
    if (mobOpenError(s, d.id)) continue;
    const auto0 = { lv: 0, want: 0, np: null, n: 0, val: 0, since: m, by: 'auto' as const, rev: 0, cost: 0, units: 0 }, cg = unitGen(s, d, auto0);
    if (!cg) continue;
    for (const r of mobRegions(s)) {
      if (regionError(s, d.id, r)) continue;
      const cur = s.mob?.u[d.id]?.[r];
      if (cur && (cur.by === 'user' || !jan || m - cur.since < M.auto.upMonths || cur.want >= SIZES - 1 || cur.want < 0)) continue;
      const cap = Math.max(0, s.cash - monthlyFixed(s) * M.reserveMonths) * M.auto.share;
      const cost = (lv: number) => (cur ? 0 : entryOf(d, r)) + Math.min(targetOf(d, r, lv), targetOf(d, r, lv) / M.rampMonths * config.time.monthsPerYear) * priceOf(cg.g);
      let lv = -1; for (let k = cur ? cur.want + 1 : 0; k < SIZES; k++) if (cost(k) <= cap) lv = k;
      if (lv < 0) continue;
      if (cur) { cur.want = cur.lv = lv; did.push(`${mobRegionName(r)} ${d.name} ${M.sizes[lv]}${josa(M.sizes[lv], '으로/로')} 키움`); }
      else { enter(s, d, r, lv, null, 'auto', spend); did.push(`${mobRegionName(r)} ${d.name} ${M.sizes[lv]} 규모로 진출(진출비 ${won(entryOf(d, r))})`); }
    }
  }
  if (did.length) addReport(s, 'product', 'autoMobility', `모빌리티 사업을 정했습니다: ${did.join(', ')}. 투입 차는 가장 맞는 판매 중인 차로 둡니다. 진출비와 첫해 차 구입 어림이 현금의 ${Math.round(M.auto.share * 100)}% 안인 규모만 고릅니다.`, [`현금 ${won(s.cash)}`], { tab: 'company', sub: 'mob' }, true);
}

// ---------- 화면용 ----------
const pctTxt = (x: number) => `+${Math.round(x * 100)}%`;
export function mobInfo(s: CarState) {
  const regions = mobRegions(s);
  const biz = MOB.map((d) => {
    const why = mobOpenError(s, d.id), list = carsFor(s, d);
    const rows = Object.entries(s.mob?.u[d.id] ?? {}).sort(([a], [b]) => regionOrder(a) - regionOrder(b)).map(([r, x]) => {
      const cg = unitGen(s, d, x), L = x.last;
      return {
        region: r, regionName: mobRegionName(r), settled: !!L, lv: x.lv, want: x.want, lowered: x.lv < x.want, quitting: x.want < 0, by: x.by, np: x.np,
        car: cg ? { gen: cg.g.id, name: s.nameplates.find((n) => n.generations.includes(cg.g))!.name, fit: cg.fit, auto: cg.auto } : null,
        n: Math.round(x.n), target: targetOf(d, r, Math.max(0, x.lv)), util: L?.util ?? (cg ? utilOf(cg.fit) : 0),
        monthRev: L?.rev ?? 0, monthCost: L?.cost ?? 0, buy: L?.buy ?? 0, rev: x.rev, cost: x.cost, units: Math.round(x.units), since: x.since, upkeep: upkeepOfUnit(d, r, Math.max(0, x.lv)),
      };
    });
    const free = regions.filter((r) => !s.mob?.u[d.id]?.[r]).map((r) => ({ region: r, name: mobRegionName(r), why: regionError(s, d.id, r), entry: entryOf(d, r), targets: M.sizes.map((_, i) => targetOf(d, r, i)) }));
    const g = d.gain as { fleet?: number; demand?: number; research?: number; future?: number }, sc = scaleOf(s, d, d.id === 'hail');
    const gains: { label: string; now: string; max: string }[] = [];
    if (g.fleet) gains.push({ label: '법인·택시 고객의 내 차 매력', now: pctTxt(sc * g.fleet), max: pctTxt(g.fleet) });
    if (g.demand) gains.push({ label: d.id === 'share' ? '소형·전기·청년 차 국내 수요' : '내 차 국내 수요', now: pctTxt(sc * g.demand), max: pctTxt(g.demand) });
    if (g.research) gains.push({ label: '전자·친환경 연구 속도', now: pctTxt(sc * g.research), max: pctTxt(g.research) });
    if (g.future) gains.push({ label: '미래 기술 자율 주행·전고체 속도', now: pctTxt(sc * g.future), max: pctTxt(g.future) });
    const rebuy = rows.reduce((a, x) => a + x.n * d.rebuy, 0);
    return {
      id: d.id, name: d.name, short: d.short, desc: d.desc, open: !why, why, openYear: d.open.year, hq: d.open.hq, auto: d.open.auto,
      rows, free, cars: list.filter((c, i) => list.findIndex((x) => x.np === c.np) === i).map((c) => ({ ...c, util: utilOf(c.fit) })), // 차종마다 가장 맞는 세대 하나
      fitText: d.fitText, bodies: d.bodies.map((b) => bodyById(b).name),
      gains, scale: sc, rebuy, entry: d.entry, life: d.life, units: rows.reduce((a, x) => a + x.units, 0),
      monthProfit: rows.reduce((a, x) => a + x.monthRev - x.monthCost, 0), profit: rows.reduce((a, x) => a + x.rev - x.cost, 0),
    };
  });
  const last = s.ledger.at(-1);
  return {
    on: M.on, delegated: mobDelegated(s), delegateKey: 'autoMobility', sizes: M.sizes, biz, regions,
    spent: s.mob?.spent ?? 0, earned: s.mob?.earned ?? 0, units: Math.round(s.mob?.units ?? 0), lastUnits: last?.mobUnits ?? 0,
    lastProfit: last ? (last.mobRev ?? 0) - (last.mob ?? 0) - (last.mobInv ?? 0) : 0, reserveMonths: M.reserveMonths, overtime: M.overtime, fleetDisc: M.fleetDisc,
    unseen: MOB.filter((d) => !mobOpenError(s, d.id) && !s.mob?.seen.includes(d.id) && !s.mob?.u[d.id]).map((d) => d.name),
  };
}
