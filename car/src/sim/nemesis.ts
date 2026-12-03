// 7.1.0 숙적 구도(설계서 9.19): 경쟁사 하나가 숙적이 된다. 맞대결 비교 기사·연간 판매 대결·인재 영입 경쟁·인수 다툼.
// 원칙: 이기면 얻고, 져도 내 현금·직원·판매·평판은 줄지 않는다(놓친 인재·매물이 숙적에게 가 숙적 차가 조금 강해질 뿐, 상한 growMax).
// 6.1.0 경쟁사 사건과 같은 달·같은 회사로 겹치지 않게 한다(그달 사건이 난 회사는 이 달 대결·기사를 미룬다). 무작위는 시드 해시(게임 난수를 쓰지 않는다).
// s.nemesis가 없으면(끈 판) 아무것도 하지 않는다(7.0.0과 같은 결과). 수치는 config.nemesis
import { config } from '../config';
import { NAMES, bodyById } from '../data';
import { salaryOf } from './cars';
import { staffCap, staffCount } from './company';
import { addNews } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { startHist } from './history';
import { josa } from './josa';
import { basePriceOf, cellMonthly } from './market';
import { activeRivals, isOut, rivalModelView } from './rivals';
import { acquireAt, acquireError, dropRival, rivalShares, rivalValue } from './rivalry';
import { hash01, hash32 } from './rng';
import { startOf } from './start';
import { monthLabel, monthOf, monthTime, yearOfMonth } from './time';
import { articleScores, keyName } from './unveil';
import { won } from './won';
import type { CarState, GameEvent, Generation, NemArticle, NemChoice, NemesisState, NemRec, PendingChoice, Role } from './types';

const N = config.nemesis, MPY = config.time.monthsPerYear;
type Rep = { value: number; reason: string };
const ROLE_KO: Record<Role, string> = { designer: '디자이너', engineer: '엔지니어', tester: '테스터', sales: '영업' };
const KEYS = ['D', 'Q', 'P', 'E', 'V'] as const; // 디자인·품질·성능·연비·가격 대비
const pct = (x: number) => `${Math.round(x * 100)}%`;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const monthChance = (perYear: number): number => 1 - (1 - perYear) ** (1 / MPY);

export const emptyRec = (): NemRec => ({ art: [0, 0, 0], year: [0, 0, 0], talent: [0, 0, 0], bid: [0, 0, 0] });
export const newNemesis = (): NemesisState => ({ rec: emptyRec(), streak: 0, boost: [], grow: {}, taken: [], arts: [], done: [], yrs: [], past: [], lastT: -9999, lastB: -9999, log: [] });
/** 숙적 구도가 켜진 판인가 */
export const nemOn = (s: Pick<CarState, 'nemesis'>): boolean => N.on && !!s.nemesis;
/** 지금 숙적(없거나 시장에서 빠졌으면 null) */
export const nemId = (s: CarState): string | null => (nemOn(s) && s.nemesis!.id && !isOut(s, s.nemesis!.id) ? s.nemesis!.id : null);
export const nemDelegated = (s: CarState): boolean => delegationOn(s, 'product', 'autoNemesis');
const nameOf = (s: CarState, id: string): string => s.rivals.find((r) => r.id === id)?.name ?? id;
const news = (s: CarState, ev: GameEvent[], text: string, alert = true) => addNews(s, alert ? ev : [], text, 'rival', 'news', undefined, 'rival');
const nlog = (s: CarState, k: string, text: string, m = monthOf(s.week)) => { const L = s.nemesis!.log; L.push({ m, k, text }); if (L.length > N.logMax) L.splice(0, L.length - N.logMax); };
/** 6.1.0 경쟁사 사건이 이 달 시작된 회사(이 달에는 그 회사로 숙적 일을 띄우지 않는다) */
export const busy = (s: CarState, id: string, m: number): boolean => !!s.crisis?.rv?.some((x) => x.from === m && x.ids.includes(id));
const pendingNem = (s: CarState): boolean => s.events.pending.some((p) => p.nm);
/** 현금 여유: 현금 − 쌓인 개발비 − 운영비 6개월 치(6.3.1 기준) */
export const nemRoom = (s: CarState): number => s.cash - s.pendingDev - monthlyFixed(s) * N.reserveMonths;

// ---------- 숙적 정하기 ----------
/** 국내에서 맞붙는 정도: 내가 파는 차급마다 내 점유와 그 회사 점유 중 작은 쪽 × 차급 월 규모의 합(한 달에 겹치는 판매 대수 어림). 큰 것부터 */
export function closeness(s: CarState): { id: string; v: number; bodies: string[] }[] {
  const t = monthTime(monthOf(s.week)), mine = new Map<string, number>();
  for (const n of s.nameplates) for (const g of n.generations) if (g.status !== 'discontinued') mine.set(g.body, (mine.get(g.body) ?? 0) + (g.sales.at(-1) ?? 0));
  const out = new Map<string, { v: number; bodies: [string, number][] }>();
  for (const body of [...mine.keys()].sort()) {
    const size = cellMonthly(body, t); if (size <= 0) continue;
    const me = Math.min(1, (mine.get(body) ?? 0) / size);
    for (const x of rivalShares(s, body)) { const v = Math.min(me, x.share) * size; if (v <= 0) continue; const o = out.get(x.id) ?? { v: 0, bodies: [] }; o.v += v; o.bodies.push([body, v]); out.set(x.id, o); }
  }
  return [...out].map(([id, o]) => ({ id, v: o.v, bodies: o.bodies.sort((a, b) => b[1] - a[1]).map((x) => x[0]) })).sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
}
const startMonth = (s: CarState): number => (startOf(s).year - config.time.startYear) * MPY;
/** 숙적을 바꾼다(지난 숙적은 기록으로) */
function setNem(s: CarState, ev: GameEvent[], id: string, by: 'auto' | 'user', m: number, why: string, endWhy: string): void {
  const st = s.nemesis!;
  if (st.id) st.past.push({ id: st.id, name: nameOf(s, st.id), from: st.since ?? m, to: m, rec: st.rec, why: endWhy });
  st.id = id; st.since = m; st.by = by; st.rec = emptyRec(); st.streak = 0; delete st.cur; delete st.lead; delete st.again;
  if (by === 'user') st.pick = m;
  const nm = nameOf(s, id), text = `${nm}${josa(nm, '이/가')} 숙적이 되었습니다. ${why}`;
  news(s, ev, `[숙적] ${text}`); nlog(s, 'pick', text, m);
}
/** 연말(또는 미룬 달) 자동 기준: 처음이면 바로, 자동으로 정한 숙적은 다른 회사가 autoYears년 연속 1위이고 minYears년이 지났을 때 바꾼다 */
function autoPick(s: CarState, ev: GameEvent[], m: number): void {
  const st = s.nemesis!, top = closeness(s)[0];
  if (!top || m < startMonth(s) + N.startYears * MPY - 1) return;
  if (busy(s, top.id, m) || (st.id && pendingNem(s))) { st.again = m + 1; return; } // 6.1.0 경쟁사 사건이 난 달은 다음 달로. 7.1.1 영입 경쟁·인수 다툼 결정이 걸려 있어도 다음 달로(바꾸면 놓친 인재·매물이 지난 숙적에게 갔다)
  const bn = top.bodies.slice(0, 2).map((b) => bodyById(b).name).join('·');
  if (st.again !== m) st.lead = st.lead?.id === top.id ? { id: top.id, n: st.lead.n + 1 } : { id: top.id, n: 1 };
  delete st.again;
  if (!st.id) return setNem(s, ev, top.id, 'auto', m, `국내 ${bn} 차급에서 판매가 가장 가깝게 붙은 회사입니다.`, '');
  if (st.by === 'user' || st.id === top.id || st.lead!.n < N.autoYears || m - (st.since ?? m) < N.minYears * MPY) return;
  setNem(s, ev, top.id, 'auto', m, `${N.autoYears}년 연속 국내 ${bn} 차급에서 판매가 가장 가깝게 붙었습니다.`, `${nameOf(s, top.id)}에게 자리를 넘김`);
}
/** 직접 지목할 수 없는 이유(할 수 있으면 null) */
export function pickError(s: CarState, id: string): string | null {
  const st = s.nemesis, m = monthOf(s.week);
  if (!st || !N.on) return '숙적 구도가 꺼져 있습니다(새 게임 세부 설정).';
  if (!s.rivals.some((r) => r.id === id) || isOut(s, id)) return '없는 경쟁사입니다.';
  if (st.id === id && !isOut(s, id)) return '이미 숙적입니다.';
  if (st.pick !== undefined && m < st.pick + N.pickYears * MPY) return `직접 지목은 ${N.pickYears}년에 한 번입니다(${monthLabel(st.pick + N.pickYears * MPY)}부터).`;
  if (pendingNem(s)) return '진행 중인 영입 경쟁·인수 다툼을 정한 뒤 바꿀 수 있습니다.';
  return null;
}
export function setNemesisCmd(s: CarState, id: string): GameEvent[] {
  const ev: GameEvent[] = [], st = s.nemesis!, old = st.id && !isOut(s, st.id) ? nameOf(s, st.id) : null;
  setNem(s, ev, id, 'user', monthOf(s.week), '직접 지목했습니다.', old ? '직접 바꿈' : '');
  return ev;
}

// ---------- 월초: 빠진 숙적, 영입 경쟁·인수 다툼 ----------
export function nemMonthStart(s: CarState, ev: GameEvent[]): void {
  if (!nemOn(s)) return;
  const st = s.nemesis!, m = monthOf(s.week);
  st.boost = st.boost.filter((b) => m < b.until);
  if (st.bonus && m >= st.bonus.until) delete st.bonus;
  if (st.id && isOut(s, st.id)) { // 인수되어 시장에서 빠짐: 다음 회사(맞붙는 회사가 없으면 연말까지 없음)
    const old = st.id, nm = nameOf(s, old), next = closeness(s).find((x) => x.id !== old && !busy(s, x.id, m));
    const t = `${nm}${josa(nm, '이/가')} 인수되어 시장에서 빠졌습니다. 숙적 관계가 끝났습니다.`;
    st.past.push({ id: old, name: nm, from: st.since ?? m, to: m, rec: st.rec, why: '인수되어 시장에서 빠짐' });
    delete st.id; delete st.since; delete st.by; delete st.cur; st.rec = emptyRec(); st.streak = 0;
    news(s, ev, `[숙적] ${t}`); nlog(s, 'end', t, m);
    if (next) setNem(s, ev, next.id, 'auto', m, '지난 숙적이 빠져 국내에서 판매가 가장 가깝게 붙은 회사로 바꿨습니다.', '');
  }
  const id = nemId(s);
  if (!id || pendingNem(s) || busy(s, id, m)) return;
  const T = N.talent, B = N.bid;
  if (s.hqLevel >= T.hqMin && m >= st.lastT + T.gapYears * MPY && hash01(s.seed, 960, m) < monthChance(T.perYear)) { startTalent(s, ev, m); return; }
  if (st.taken.length < B.maxTaken && m >= st.lastB + B.gapYears * MPY && hash01(s.seed, 962, m) < monthChance(B.perYear)) {
    const c = bidTargets(s, m);
    if (c.length) startBid(s, ev, m, c[Math.floor(hash01(s.seed, 963, m) * c.length)]);
  }
}
/** 이길 확률: 단계 기본 + 평판(상한) + 본사 등급 */
const winP = (s: CarState, base: number): number => r1(clamp(base + Math.min(N.talent.repPMax, s.reputation * N.talent.repP) + Math.max(0, s.hqLevel - 3) * N.talent.hqP, 0.05, 0.95) * 100) / 100;
function hashName(s: CarState, k: number): string {
  const used = new Set([...s.staff, ...s.candidates, ...(s.rivalry?.talent ?? [])].map((x) => x.name));
  for (let i = 0; i < 20; i++) { const n = NAMES.family[hash32(s.seed, 964, k, i) % NAMES.family.length] + NAMES.given[hash32(s.seed, 965, k, i) % NAMES.given.length]; if (!used.has(n)) return n; }
  return `${NAMES.family[0]}${NAMES.given[k % NAMES.given.length]}`;
}
function pushChoice(s: CarState, ev: GameEvent[], eventId: string, name: string, text: string, nm: NemChoice): void {
  const id = s.nextId++;
  s.events.pending.push({ id, eventId, text, week: s.week, deadline: s.week + config.events.choiceWeeks, genId: null, fx: null, nm });
  addNews(s, ev, `[${name}] ${text}`, 'choice', 'choice', id, 'rival');
}
/** 인재 영입 경쟁을 띄운다(점검용으로도 부른다) */
export function startTalent(s: CarState, ev: GameEvent[], m = monthOf(s.week)): void {
  const st = s.nemesis!, T = N.talent, id = nemId(s); if (!id) return;
  st.lastT = m;
  const roles: Role[] = ['designer', 'engineer', 'tester', 'sales'], role = roles[hash32(s.seed, 966, m) % 4];
  const top = [...s.staff].sort((a, b) => b.ability - a.ability || a.id - b.id).slice(0, 3), avg = top.length ? top.reduce((a, x) => a + x.ability, 0) / top.length : T.minAbility;
  const ability = Math.round(clamp(avg + T.addMin + hash01(s.seed, 967, m) * (T.addMax - T.addMin), T.minAbility, T.maxAbility)), potential = Math.min(100, ability + 2 + (hash32(s.seed, 968, m) % 5));
  const name = hashName(s, m), sal = salaryOf(ability), rn = nameOf(s, id);
  const costs = T.offers.map((o) => Math.round(sal * o.fee)), pay = T.offers.map((o) => Math.round(sal * o.pay)), p = T.offers.map((o) => winP(s, o.p));
  const lost = `놓치거나 건너뛰면 돈은 들지 않고 ${name}${josa(name, '은/는')} ${rn}${josa(rn, '으로/로')} 갑니다(${rn} 차 경쟁력 +${pct(T.grow)}). 내 직원은 그대로입니다.`;
  const results = [...T.offers.map((_o, i) => `계약금 ${won(costs[i])}(영입했을 때만), 월급 ${won(sal + pay[i])}. 영입 가능성 약 ${pct(p[i])}.`), `제안하지 않습니다. 내 회사에서 줄어드는 것은 없습니다.`];
  const text = `이름 있는 ${ROLE_KO[role]} ${name}(능력 ${ability}, 잠재력 ${potential})${josa(name, '이/가')} 회사를 옮기려 합니다. 숙적 ${rn}도 영입에 나섰습니다. 제안 조건을 정하세요. ${lost}`;
  pushChoice(s, ev, 'nemTalent', '인재 영입 경쟁', text, { k: 'talent', rival: id, name, role, ability, potential, pay, costs, p, results });
}
/** 인수 다툼 대상: 숙적이 아닌, 이 달 경쟁사 사건이 없는, 지금 인수할 수 있는 회사(남은 경쟁사가 minLeft곳 아래로 줄지 않게) */
export function bidTargets(s: CarState, m = monthOf(s.week)): string[] {
  const id = nemId(s); if (!id || activeRivals(s).length - 1 < N.bid.minLeft) return [];
  return activeRivals(s).filter((r) => r.id !== id && !busy(s, r.id, m) && acquireError(s, r.id) === null).map((r) => r.id);
}
export function startBid(s: CarState, ev: GameEvent[], m: number, target: string): void {
  const st = s.nemesis!, B = N.bid, id = nemId(s); if (!id) return;
  st.lastB = m;
  const base = rivalValue(s, target).price, rn = nameOf(s, id), tn = nameOf(s, target);
  const costs = B.levels.map((l) => Math.round(base * l.mult / 10000) * 10000), p = B.levels.map((l) => winP(s, l.p));
  const lost = `떨어지거나 건너뛰면 돈은 들지 않고 ${tn}${josa(tn, '은/는')} ${rn}에 인수되어 경쟁사 목록에서 빠집니다(${rn} 차 경쟁력 +${pct(B.grow)}). 내 자회사는 그대로입니다.`;
  const results = [...B.levels.map((_l, i) => `${won(costs[i])}에 입찰(낙찰됐을 때만 냅니다). 낙찰 가능성 약 ${pct(p[i])}. 낙찰되면 ${tn}${josa(tn, '을/를')} 인수해 인수 브랜드로 이어 팝니다.`), `입찰하지 않습니다. 내 회사에서 줄어드는 것은 없습니다.`];
  const text = `${tn}${josa(tn, '이/가')} 매물로 나왔습니다(인수 값 ${won(base)}). 숙적 ${rn}도 인수를 노립니다. 입찰가를 정하세요. ${lost}`;
  pushChoice(s, ev, 'nemBid', '인수 다툼', text, { k: 'bid', rival: id, target, costs, p, results });
}
/** 고를 수 없는 이유(건너뛰기는 늘 된다) */
export function nemChoiceError(s: CarState, pc: PendingChoice, idx: number): string | null {
  const x = pc.nm; if (!x || idx >= x.costs.length) return null;
  const cost = x.costs[idx];
  if (x.k === 'talent') {
    if (staffCount(s) > staffCap(s)) return `직원이 정원(${staffCap(s)}명)을 이미 넘었습니다. 한 명을 내보내거나 본사 등급을 올린 뒤 고르세요. 건너뛸 수도 있습니다.`; // 정원이 꽉 찬 판은 1명까지 넘겨 받는다
  } else {
    const e = acquireError(s, x.target!);
    if (e && !e.startsWith('현금')) return e;
  }
  return s.cash < cost ? `현금이 모자랍니다(${x.k === 'talent' ? '계약금' : '입찰가'} ${won(cost)}).` : null;
}
/** 놓친 인재·매물로 숙적이 강해진다. 모든 회사를 합해 growMax까지(숙적이 여러 번 바뀌어도 시장 전체로 이 이상은 아니다) */
const grow = (s: CarState, id: string, v: number): void => { const g = s.nemesis!.grow, used = Object.values(g).reduce((a, x) => a + x, 0), add = Math.max(0, Math.min(v, N.growMax - used)); if (add > 0) g[id] = Math.round(((g[id] ?? 0) + add) * 1000) / 1000; };
/** 결정의 결과(applyChoice가 부른다). 결과 글과 평판 가산을 돌려준다. 이길지는 결정 ID의 해시 하나로 정해(단계가 높을수록 늘 유리) 결정론 */
export function nemApply(s: CarState, pc: PendingChoice, idx: number, ev: GameEvent[], spend: (c: number) => void): { text: string; rep: Rep[] } {
  const x = pc.nm!, st = s.nemesis, m = monthOf(s.week);
  if (!st) return { text: x.results[idx] ?? '', rep: [] };
  const rn = nameOf(s, x.rival), roll = hash01(s.seed, 969, pc.id), skip = idx >= x.costs.length || !!nemChoiceError(s, pc, idx), win = !skip && roll < x.p[idx];
  if (x.k === 'talent') {
    const nm = x.name!;
    if (win) {
      spend(x.costs[idx]);
      s.staff.push(startHist({ id: s.nextId++, name: nm, role: x.role!, ability: x.ability!, potential: x.potential!, condition: 1, projectId: null, trainings: [], restUntil: null, lab: false, pay: x.pay![idx] }, s.week));
      st.rec.talent[0]++;
      const over = staffCount(s) > staffCap(s) ? ` 직원이 정원(${staffCap(s)}명)을 1명 넘었습니다. 넘는 동안은 새로 채용할 수 없고, 누구를 내보낼지(또는 그대로 둘지)는 직원 화면에서 정하면 됩니다.` : '';
      const t = `${nm}(${ROLE_KO[x.role!]}, 능력 ${x.ability})${josa(nm, '을/를')} 영입했습니다. ${rn}보다 나은 조건이었습니다. 계약금 ${won(x.costs[idx])}.${over}`;
      nlog(s, 'talent', `인재 영입 경쟁 승: ${nm}(${ROLE_KO[x.role!]}, 능력 ${x.ability}) 영입`, m); news(s, ev, `[인재 영입 경쟁] ${t}`, false);
      return { text: t, rep: [] };
    }
    grow(s, x.rival, N.talent.grow); if (!skip) st.rec.talent[1]++;
    const t = `${nm}${josa(nm, '은/는')} ${rn}${josa(rn, '으로/로')} 갔습니다.${skip ? '' : ' 제안 조건이 모자랐습니다.'} 돈은 들지 않았고 내 직원은 그대로입니다. ${rn} 경쟁력 +${pct(N.talent.grow)}.`;
    nlog(s, 'talent', `인재 영입 경쟁 ${skip ? '불참' : '패'}: ${nm}${josa(nm, '은/는')} ${rn}${josa(rn, '으로/로')}`, m); news(s, ev, `[인재 영입 경쟁] ${t}`, false);
    return { text: t, rep: [] };
  }
  const tn = nameOf(s, x.target!);
  if (win) {
    acquireAt({ s, spend }, x.target!, x.costs[idx], ev);
    st.rec.bid[0]++;
    const t = `${tn}${josa(tn, '을/를')} ${won(x.costs[idx])}에 낙찰받아 인수했습니다. ${rn}보다 높은 값이었습니다.`;
    nlog(s, 'bid', `인수 다툼 승: ${tn} 인수(${won(x.costs[idx])})`, m);
    return { text: t, rep: [] };
  }
  if (!skip) st.rec.bid[1]++;
  if (!s.rivals.some((r) => r.id === x.target) || isOut(s, x.target!) || isOut(s, x.rival)) return { text: `${tn} 인수 다툼이 끝났습니다.`, rep: [] };
  dropRival(s, x.target!); st.taken.push({ id: x.target!, by: x.rival, m }); grow(s, x.rival, N.bid.grow);
  const t = `${rn}${josa(rn, '이/가')} ${tn}${josa(tn, '을/를')} 인수했습니다.${skip ? '' : ' 입찰가가 모자랐습니다.'} 돈은 들지 않았습니다. ${tn}${josa(tn, '은/는')} 경쟁사 목록에서 빠지고 ${rn} 경쟁력 +${pct(N.bid.grow)}.`;
  nlog(s, 'bid', `인수 다툼 ${skip ? '불참' : '패'}: ${rn}${josa(rn, '이/가')} ${tn} 인수`, m); news(s, ev, `[인수 다툼] ${t}`, false);
  return { text: t, rep: [] };
}
/** 위임(기획 임원 '숙적 영입·입찰 자동 결정'): 현금 여유 × share 안인 가장 높은 단계, 없으면 건너뛰기 */
export function nemAuto(s: CarState, pc: PendingChoice): { choice: number; why: string } | null {
  const x = pc.nm; if (!x) return null;
  const cap = Math.max(0, nemRoom(s)) * N.auto.share, what = x.k === 'talent' ? '계약금' : '입찰가';
  for (let i = x.costs.length - 1; i >= 0; i--) if (x.costs[i] <= cap && !nemChoiceError(s, pc, i)) return { choice: i, why: `${what} ${won(x.costs[i])}${josa(won(x.costs[i]), '이/가')} 현금 여유의 ${pct(N.auto.share)}(${won(cap)}) 안인 가장 높은 단계를 골랐습니다. 이길 가능성 약 ${pct(x.p[i])}.` };
  const err = nemChoiceError(s, pc, 0);
  return { choice: x.costs.length, why: err && !err.startsWith('현금') ? `${err.split('.')[0]}. 건너뛰었습니다.` : `가장 낮은 ${what}(${won(x.costs[0])})도 현금 여유의 ${pct(N.auto.share)}(${won(cap)})를 넘어 건너뛰었습니다.` };
}
export const reportNemAuto = (s: CarState, pc: PendingChoice, label: string, why: string, result: string): void =>
  addReport(s, 'product', 'autoNemesis', `[${pc.nm!.k === 'talent' ? '인재 영입 경쟁' : '인수 다툼'}] ${label}. ${why} 결과: ${result}`, [pc.text], { tab: 'rivals' }, true);

// ---------- 월말: 비교 기사·판매 대결·자동 기준 ----------
/** 비교 기사 승리로 붙은 그 차급 국내 수요 배수(없으면 1) */
export const nemDemand = (s: CarState, g: Pick<Generation, 'body'>, m: number): number => (s.nemesis?.boost ?? []).reduce((a, b) => (b.body === g.body && m < b.until ? a * (1 + b.v) : a), 1);
/** 연간 대결 승리로 붙은 국내 인지도 목표 가산(없으면 0) */
export const nemAw = (s: CarState, m: number): number => (s.nemesis?.bonus && m < s.nemesis.bonus.until ? s.nemesis.bonus.aw : 0);
/** 비교 기사 점수: 내 차는 7.0.0 기사 점수(능력치 등급·가격 대비), 숙적 차는 경쟁 모델의 보이는 등급(rivalModelView)과 같은 식의 가격 대비(시장 기준가 ÷ 그 차 값) */
export function compareScores(s: CarState, g: Generation, base: number): { rows: NemArticle['rows']; win: -1 | 0 | 1; rcar: string } | null {
  const id = nemId(s); if (!id) return null;
  const ri = s.rivals.findIndex((r) => r.id === id); if (!s.rivals[ri].models[g.body]) return null;
  const v = rivalModelView(s, ri, g.body), a = articleScores(g, base), tie = N.art.tie;
  const b: Record<string, number> = { D: v.grades.D, Q: v.grades.Q, P: v.grades.P, E: v.grades.E, V: clamp(5 + (basePriceOf(s, g.body) / Math.max(1, v.price) - 1) * 20, 0, 10) };
  const rows = KEYS.map((k) => { const d = a[k] - b[k]; return { k, a: r1(a[k]), b: r1(b[k]), w: (d > tie ? 1 : d < -tie ? -1 : 0) as -1 | 0 | 1 }; });
  const w = rows.filter((x) => x.w > 0).length, l = rows.filter((x) => x.w < 0).length, sum = rows.reduce((x, r) => x + r.a - r.b, 0);
  return { rows, win: w !== l ? (w > l ? 1 : -1) : sum > tie ? 1 : sum < -tie ? -1 : 0, rcar: `${v.name} ${v.number}세대` };
}
function writeArticle(car: string, rcar: string, rn: string, rows: NemArticle['rows'], win: -1 | 0 | 1): string {
  const names = (w: number) => rows.filter((x) => x.w === w).map((x) => keyName(x.k)).join('·');
  const parts = [names(1) ? `「${car}」는 ${names(1)}에서 앞섰다` : '', names(-1) ? `「${rcar}」는 ${names(-1)}에서 나았다` : '', names(0) ? `${names(0)}${josa(names(0), '은/는')} 비슷했다` : ''].filter(Boolean);
  return `「${car}」와 ${rn} 「${rcar}」를 같은 조건에서 비교했다. ${parts.join('. ')}. 종합 판정: ${win > 0 ? `「${car}」 우세` : win < 0 ? `「${rcar}」 우세` : '우열을 가리기 어렵다'}.`;
}
/** 월말(판매 뒤): 비교 기사(한 달 한 건), 판매 대결 누적·12월 판정, 자동 기준. dom = 이달 내 국내 판매 */
export function nemMonthEnd(s: CarState, ev: GameEvent[], gens: Generation[], m: number, dom: number, nameOf2: (g: Generation) => string, baseOf: (g: Generation) => number): Rep[] {
  if (!nemOn(s)) return [];
  const st = s.nemesis!, rep: Rep[] = [], id = nemId(s);
  if (id && !busy(s, id, m)) { // 비교 기사
    const A = N.art, g = gens.filter((x) => x.status === 'onSale' && m - x.launchMonth >= A.after && m - x.launchMonth < A.window && !st.done.includes(x.id) && s.rivals.find((r) => r.id === id)!.models[x.body]).sort((a, b) => a.id - b.id)[0];
    const c = g && compareScores(s, g, baseOf(g));
    if (g && c) {
      st.done.push(g.id);
      const car = `${nameOf2(g)} ${g.number}세대`, rn = nameOf(s, id), out = config.unveil.outlets[hash32(s.seed, g.id, 970) % config.unveil.outlets.length], text = writeArticle(car, c.rcar, rn, c.rows, c.win);
      st.arts.push({ m, gen: g.id, car, rival: id, rcar: c.rcar, out, rows: c.rows, win: c.win, text }); if (st.arts.length > A.keep) st.arts.splice(0, st.arts.length - A.keep);
      st.rec.art[c.win > 0 ? 0 : c.win < 0 ? 1 : 2]++;
      if (c.win > 0) { g.awareness = Math.min(1, g.awareness + A.aw); st.boost.push({ body: g.body, until: m + 1 + A.months, v: A.demand }); rep.push({ value: A.rep, reason: `「${nameOf2(g)}」 비교 기사` }); }
      news(s, ev, `[비교 기사] ${out}: ${text}${c.win > 0 ? ` 「${nameOf2(g)}」 인지도 +${pct(A.aw)}p, ${bodyById(g.body).name} 국내 수요 +${pct(A.demand)}(${A.months}개월).` : ''}`, c.win > 0);
      nlog(s, 'art', `비교 기사 ${c.win > 0 ? '승' : c.win < 0 ? '패' : '무'}: 「${car}」 대 ${rn} 「${c.rcar}」(${out})`, m);
    }
  }
  if (id) { // 판매 대결 누적
    const y = yearOfMonth(m);
    if (!st.cur || st.cur.y !== y || st.cur.id !== id) st.cur = { y, id, me: 0, them: 0, n: 0 };
    st.cur.me += dom; st.cur.them += rivalValue(s, id).monthly; st.cur.n++;
  } else delete st.cur;
  if (m % MPY === MPY - 1) { // 12월: 판정
    const c = st.cur; delete st.cur;
    if (c && c.n >= MPY) {
      const Y = N.year, d = (c.me - c.them) / Math.max(1, c.me, c.them), win = (d > Y.tie ? 1 : d < -Y.tie ? -1 : 0) as -1 | 0 | 1, rn = nameOf(s, c.id);
      st.rec.year[win > 0 ? 0 : win < 0 ? 1 : 2]++;
      st.streak = win > 0 ? st.streak + 1 : 0;
      const k = Math.max(0, st.streak - 1), rv = win > 0 ? Math.min(Y.repMax, Y.rep + Y.repStep * k) : 0, aw = win > 0 ? Math.min(Y.awMax, r1((Y.aw + Y.awStep * k) * 1000) / 1000) : 0;
      if (win > 0) { st.bonus = { aw, until: m + 1 + MPY }; rep.push({ value: rv, reason: `${c.y}년 숙적 판매 대결` }); }
      st.yrs.push({ y: c.y, id: c.id, me: Math.round(c.me), them: Math.round(c.them), win, rep: rv, aw, streak: st.streak });
      const line = `${c.y}년 국내 판매 ${Math.round(c.me).toLocaleString('ko-KR')}대 대 ${rn} 약 ${(Math.round(c.them / 100) * 100).toLocaleString('ko-KR')}대`;
      const t = `${line}. ${win > 0 ? `이겼습니다${st.streak >= 2 ? `(${st.streak}연승)` : ''}. 평판 +${rv}, 내년 광고 효과(국내 인지도 목표) +${pct(aw)}p.` : win < 0 ? '졌습니다. 잃는 것은 없습니다.' : '비겼습니다.'}`;
      news(s, ev, `[판매 대결] ${t}`, win > 0); nlog(s, 'year', `판매 대결 ${win > 0 ? '승' : win < 0 ? '패' : '무'}: ${line}`, m);
    }
  }
  if (m % MPY === MPY - 1 || st.again === m) autoPick(s, ev, m);
  return rep;
}

// ---------- 화면용 ----------
const recSum = (r: NemRec): [number, number, number] => [0, 1, 2].map((i) => r.art[i] + r.year[i] + r.talent[i] + r.bid[i]) as [number, number, number];
export function nemesisInfo(s: CarState) {
  const st = s.nemesis; if (!st || !N.on) return null;
  const m = monthOf(s.week), id = nemId(s), close = closeness(s), r = id ? s.rivals.find((x) => x.id === id)! : null;
  const vs = id ? rivalValue(s, id) : null, ri = id ? s.rivals.findIndex((x) => x.id === id) : -1;
  return {
    id, name: r?.name ?? null, since: st.since ?? null, by: st.by ?? null, grow: id ? st.grow[id] ?? 0 : 0, monthly: vs ? Math.round(vs.monthly) : 0,
    models: r ? Object.keys(r.models).sort().map((b) => { const v = rivalModelView(s, ri, b); return { body: b, bodyName: bodyById(b).name, name: v.name, number: v.number, critic: v.critic }; }) : [],
    rec: st.rec, total: recSum(st.rec), streak: st.streak, bonus: st.bonus && m < st.bonus.until ? st.bonus : null,
    cur: st.cur && st.cur.id === id ? { ...st.cur, me: Math.round(st.cur.me), them: Math.round(st.cur.them) } : null,
    pending: s.events.pending.filter((p) => p.nm).map((p) => ({ id: p.id, kind: p.nm!.k, text: p.text, weeksLeft: p.deadline - s.week })),
    arts: [...st.arts].reverse(), yrs: [...st.yrs].reverse(), past: [...st.past].reverse().map((p) => ({ ...p, total: recSum(p.rec) })),
    taken: st.taken.map((x) => ({ ...x, name: nameOf(s, x.id), byName: nameOf(s, x.by) })),
    close: close.slice(0, 3).map((x) => ({ id: x.id, name: nameOf(s, x.id), v: Math.round(x.v), bodies: x.bodies.slice(0, 2).map((b) => bodyById(b).name) })),
    lead: st.lead ?? null, pickNext: st.pick !== undefined ? st.pick + N.pickYears * MPY : null, delegated: nemDelegated(s),
    nextArt: id ? s.nameplates.flatMap((n) => n.generations).filter((g) => g.status === 'onSale' && !st.done.includes(g.id) && m - g.launchMonth < N.art.window && s.rivals.find((x) => x.id === id)!.models[g.body]).length : 0,
  };
}
/** 연 보고서 한 줄(그해 판매 대결) */
export const nemYear = (s: CarState, y: number) => s.nemesis?.yrs.find((x) => x.y === y) ?? null;
export const nemTakenBy = (s: CarState, id: string): string | null => { const t = s.nemesis?.taken.find((x) => x.id === id); return t ? nameOf(s, t.by) : null; };
