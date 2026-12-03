// 5.8.0 미래 기술 대형 과제(설계서 10.5): 후반에 수천억~수조 원을 여러 해에 걸쳐 쓰는 장기 과제(자율 주행·전고체 배터리·수소 연료 전지).
// 실패 없음: 단계마다 진척 금액을 채우면 끝난다. 투자가 적으면 기간만 늘고, 멈춰도 쌓인 진척은 남는다. 현금이 모자라면 단계를 낮추고 남는 만큼만 낸다(파산으로 가지 않는다).
// 과제를 쓰지 않은 판(s.future 없음)은 아무것도 바뀌지 않는다. 경쟁사의 단계 완료(시드 해시)는 표시와 독점 기간 계산에만 쓴다. 수치는 config.future
import { config } from '../config';
import { techById } from '../data';
import { eliteBusy, eliteMembers, specialEliteBusy } from './elite';
import { addNews } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { josa } from './josa';
import { motorEliteBusy } from './motor';
import { hash01 } from './rng';
import { monthOf, yearOf, yearOfMonth } from './time';
import { won } from './won';
import type { CarState, CommandResult, FutureProj, FutureState, GameEvent } from './types';
import { traitAdd } from './trait';
import { mobFutureAdd } from './mobility';

const F = config.future, MPY = config.time.monthsPerYear;
export type FutureDef = typeof F.projects[number];
export const FUTURE = F.projects;
export const futureById = (id: string): FutureDef | undefined => F.projects.find((p) => p.id === id);
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };
const LV_N = F.share.length;

export const futureState = (s: CarState): FutureState => (s.future ??= { p: {}, lab: 0, labBuild: null, elite: null, spent: 0, labSpent: 0 });
const projOf = (s: CarState, id: string): FutureProj => (futureState(s).p[id] ??= { lv: null, stage: 0, prog: 0, spent: 0, doneAt: [], first: [] });
/** 위임: 연구소장 '미래 기술 투자 자동 조정' */
export const futureDelegated = (s: CarState): boolean => delegationOn(s, 'research', 'autoFuture');
const finished = (d: FutureDef, p?: FutureProj): boolean => (p?.stage ?? 0) >= d.stages.length;

// ---------- 조건 ----------
/** 과제를 시작할 수 없는 이유(열렸으면 null) */
export function futureOpenError(s: CarState, id: string): string | null {
  const d = futureById(id); if (!d) return '없는 과제입니다.';
  if (!F.on) return '미래 기술 과제가 꺼져 있습니다.';
  const y = yearOf(s.week), o = d.open;
  if (y < o.year) return `${o.year}년부터 시작할 수 있습니다.`;
  if (s.hqLevel < o.hq) return `본사 ${o.hq}등급(${config.hq.levels[o.hq - 1].name})부터 시작할 수 있습니다.`;
  if (!s.research.done.includes(o.tech)) return `먼저 「${techById(o.tech).name}」${josa(techById(o.tech).name, '을/를')} 연구해야 합니다.`;
  return null;
}
/** 그 단계 투자의 연 금액(공동 개발이면 나눈 몫) */
export const annualOf = (d: FutureDef, lv: number, joint = false): number => d.full * F.share[lv] * (joint ? F.joint.costShare : 1);
/** 경쟁사가 그 단계를 끝내는 해(설정 연도 ± 시드 1년) */
export const rivalYear = (s: CarState, d: FutureDef, i: number): number =>
  d.stages[i].rival + Math.round((hash01(s.seed, 5801, F.projects.indexOf(d), i) * 2 - 1) * F.first.jitter);
/** 그 단계의 독점이 지금(m달) 이어지는가: 먼저 끝냈고 경쟁사가 아직 따라오지 않았다 */
const monopoly = (s: CarState, d: FutureDef, p: FutureProj, i: number, m: number): boolean => !!p.first[i] && yearOfMonth(m) < rivalYear(s, d, i);

// ---------- 속도 ----------
/** 속도 배수 부분(진척 = 낸 돈 × (1 + 합)): 전용 연구소, 직속 전담팀, 모터스포츠 우승, 배터리 공장(전고체만) */
export function speedParts(s: CarState, id: string): { lab: number; elite: number; motor: number; battery: number } {
  const f = s.future, m = monthOf(s.week);
  return {
    lab: f?.lab ? F.lab.levels[f.lab - 1].speed : 0,
    elite: f?.elite === id && eliteMembers(s).length ? F.elite.speed * Math.min(1, eliteMembers(s).length / F.elite.full) : 0,
    motor: (s.motor?.boosts ?? []).filter((b) => b.kind === 'research' && m < b.until).reduce((a, b) => a + b.value * F.motor, 0),
    battery: id === 'solid' ? F.battery * s.batteryPlant.level : 0,
  };
}
export const speedOf = (s: CarState, id: string): number => { const x = speedParts(s, id); return 1 + x.lab + x.elite + x.motor + x.battery + traitAdd(s, 'future') + mobFutureAdd(s, id); }; // 6.2.0 기술 중심, 6.3.0 호출 서비스의 주행 자료
/** 직속 전담팀이 과제에 배치되어 있는가(그동안 차를 개발하지 못한다) */
export const futureEliteBusy = (s: CarState): boolean => { const e = s.future?.elite; return !!e && !finished(futureById(e)!, s.future!.p[e]); };

// ---------- 이득(다른 계산이 부른다) ----------
type CarLike = { body: string; powertrain: string; options?: string[] };
const matches = (d: FutureDef, c: CarLike): boolean => {
  const t = d.target;
  if (t.options.length && c.options && !c.options.some((o) => t.options.includes(o))) return false; // 옵션을 모르는 차(자회사 추정 모델)는 본사 기술을 쓴다고 본다
  if (t.powertrains.length && !t.powertrains.includes(c.powertrain)) return false;
  return !t.bodies.length || t.bodies.includes(c.body);
};
/** 수요 배수: 끝낸 단계의 수요 가산 + 독점 중인 단계의 먼저 끝낸 가산, 과제마다 합해 demandCap까지. 과제를 쓰지 않았으면 1 */
export function futureDemandMult(s: CarState, c: CarLike, m: number): number {
  const f = s.future; if (!f) return 1;
  let k = 0;
  for (const d of F.projects) {
    const p = f.p[d.id]; if (!p?.stage || !matches(d, c)) continue;
    for (let i = 0; i < p.stage; i++) k += d.stages[i].demand + (monopoly(s, d, p, i, m) ? F.first.demand : 0);
  }
  return 1 + Math.min(F.demandCap, k);
}
/** 출시 평론 가산(대상 차) */
export function futureCritic(s: CarState, c: CarLike): number {
  const f = s.future; if (!f) return 0;
  return F.projects.reduce((a, d) => { const p = f.p[d.id]; return a + (p?.stage && matches(d, c) ? d.stages.slice(0, p.stage).reduce((b, x) => b + x.critic, 0) : 0); }, 0);
}
/** 동력 원가 가산 절감률(그 동력을 대상으로 하는 과제의 끝낸 단계 합, ptCutCap까지) */
export function futurePtCut(s: CarState, powertrain: string): number {
  const f = s.future; if (!f) return 0;
  return Math.min(F.ptCutCap, F.projects.reduce((a, d) => { const p = f.p[d.id]; return a + (p?.stage && d.target.powertrains.includes(powertrain) ? d.stages.slice(0, p.stage).reduce((b, x) => b + x.ptCut, 0) : 0); }, 0));
}
/** 6.3.0 무인 택시 사업의 선행 조건 표시용: 완전 자율 주행을 끝냈는가 */
export const fullAutonomy = (s: CarState): boolean => { const d = futureById('auto')!; return finished(d, s.future?.p.auto); };

// ---------- 명령 ----------
export function futureCommand(s: CarState, cmd: { type: string; project?: string | null; level?: number | null; on?: boolean }, spend: (c: number) => void): CommandResult | null {
  switch (cmd.type) {
    case 'setFuture': {
      const d = futureById(cmd.project ?? ''); if (!d) return fail('없는 과제입니다.');
      const lv = cmd.level;
      if (lv !== null && (!Number.isInteger(lv) || lv! < 0 || lv! >= LV_N)) return fail(`투자 단계는 0~${LV_N - 1} 중에서 고르세요.`);
      if (finished(d, s.future?.p[d.id])) return fail('이미 끝낸 과제입니다.');
      if (lv !== null) { const err = futureOpenError(s, d.id); if (err) return fail(err); }
      else if (!s.future?.p[d.id]) return fail('시작하지 않은 과제입니다.');
      const p = projOf(s, d.id); p.lv = lv ?? null; p.ack ??= 0;
      if (lv === null) { delete p.want; p.stop = true; } else { p.want = lv; delete p.stop; } // 5.8.1 고른 단계를 기억(현금 보호로 낮춘 뒤 돌아갈 곳), 직접 멈춤은 위임이어도 다음 1월까지
      return OK;
    }
    case 'setFutureJoint': {
      const d = futureById(cmd.project ?? ''); if (!d) return fail('없는 과제입니다.');
      if (finished(d, s.future?.p[d.id])) return fail('이미 끝낸 과제입니다.');
      if (cmd.on && !s.rivalry?.alliances.length) return fail('기술 제휴를 맺은 경쟁사가 있어야 공동 개발할 수 있습니다(경쟁사 화면).');
      const err = futureOpenError(s, d.id); if (err) return fail(err);
      const p = projOf(s, d.id); if (cmd.on) p.joint = true; else delete p.joint;
      return OK;
    }
    case 'setFutureElite': {
      const st = futureState(s);
      if (cmd.project === null || cmd.project === undefined) { st.elite = null; return OK; }
      const d = futureById(cmd.project); if (!d) return fail('없는 과제입니다.');
      if (finished(d, st.p[d.id])) return fail('이미 끝낸 과제입니다.');
      const err = futureOpenError(s, d.id); if (err) return fail(err);
      if (!eliteMembers(s).length) return fail('직속 전담팀원이 없습니다.');
      if (eliteBusy(s)) return fail('직속 전담팀이 차를 개발 중입니다. 개발이 끝난 뒤 배치할 수 있습니다.');
      if (motorEliteBusy(s)) return fail('직속 전담팀이 올해 모터스포츠에 배치되어 있습니다.');
      if (specialEliteBusy(s)) return fail('직속 전담팀이 초고급차를 개발 중입니다.'); // 5.9.0
      projOf(s, d.id); st.elite = d.id;
      return OK;
    }
    case 'buildFutureLab': {
      const err = labError(s); if (err) return fail(err);
      const st = futureState(s), lv = st.lab + 1, L = F.lab.levels[lv - 1];
      spend(L.cost); st.labSpent += L.cost;
      st.labBuild = { level: lv, doneMonth: monthOf(s.week) + L.months };
      return OK;
    }
    case 'ackFuture': {
      const d = futureById(cmd.project ?? ''); if (!d) return fail('없는 과제입니다.');
      const p = projOf(s, d.id); p.ack = p.stage;
      return OK;
    }
    default: return null;
  }
}
/** 전용 연구소를 (더) 지을 수 없는 이유 */
export function labError(s: CarState): string | null {
  const f = s.future, lv = (f?.lab ?? 0) + 1;
  if (f?.labBuild) return '연구소 공사 중입니다.';
  if (lv > F.lab.levels.length) return '연구소가 최고 등급입니다.';
  if (s.hqLevel < F.lab.hq) return `본사 ${F.lab.hq}등급(${config.hq.levels[F.lab.hq - 1].name})부터 지을 수 있습니다.`;
  if (F.projects.every((d) => finished(d, f?.p[d.id]))) return '모든 과제를 끝냈습니다.';
  if (s.cash < F.lab.levels[lv - 1].cost) return '현금이 모자랍니다.';
  return null;
}

// ---------- 매달(월 결산) ----------
export interface FutureMonth { spend: number; rep: { value: number; reason: string }[] }
/** 월 결산(장부 직전): 연구소 공사, 위임 계획, 현금 보호, 투자와 진척, 단계 완료. avail: 이번 달 과제를 빼기 전 결산 뒤 현금 */
export function futureMonth(s: CarState, ev: GameEvent[], m: number, avail: number): FutureMonth {
  const out: FutureMonth = { spend: 0, rep: [] };
  if (!s.future && F.projects.every((d) => futureOpenError(s, d.id))) return out; // 위임만 켜 두고 아직 열린 과제가 없으면 상태를 만들지 않는다
  const st = futureState(s);
  if (st.labBuild && m + 1 >= st.labBuild.doneMonth) {
    st.lab = st.labBuild.level; st.labBuild = null;
    news(s, ev, `[미래 기술] 전용 연구소 ${st.lab}등급 공사를 마쳤습니다. 모든 과제의 진척 속도가 ${Math.round(F.lab.levels[st.lab - 1].speed * 100)}% 빨라집니다.`);
  }
  if (futureDelegated(s) && (m % MPY === 0 || F.projects.some((d) => !futureOpenError(s, d.id) && !finished(d, st.p[d.id]) && st.p[d.id]?.lv == null && !st.p[d.id]?.stop))) autoPlan(s, m % MPY === 0);
  const live = F.projects.filter((d) => { const p = st.p[d.id]; return p && p.lv !== null && !finished(d, p) && !futureOpenError(s, d.id); });
  const allowed = Math.max(0, avail - monthlyFixed(s) * F.reserveMonths);
  const upkeep = live.length && st.lab ? F.lab.levels[st.lab - 1].upkeep : 0;
  const due = () => live.reduce((a, d) => { const p = st.p[d.id]; return a + annualOf(d, p.lv!, !!p.joint) / MPY; }, 0) + upkeep;
  const prev = live.map((d) => st.p[d.id].lv!);
  for (const d of live) { const p = st.p[d.id]; if (p.want !== undefined && p.lv! < p.want) p.lv = p.want; } // 5.8.1 현금 보호로 낮춘 단계는 고른 단계로 다시 올려 보고, 아래에서 모자라면 다시 낮춘다
  while (due() > allowed + 1e-6) { // 현금 보호: 가장 비싼 과제부터 한 칸씩
    const top = live.filter((d) => st.p[d.id].lv! > 0).sort((a, b) => annualOf(b, st.p[b.id].lv!, !!st.p[b.id].joint) - annualOf(a, st.p[a.id].lv!, !!st.p[a.id].joint) || (a.id < b.id ? -1 : 1))[0];
    if (!top) break;
    st.p[top.id].lv!--;
  }
  const lowered = live.filter((d, i) => st.p[d.id].lv! < prev[i]).map((d) => d.name), raised = live.filter((d, i) => st.p[d.id].lv! > prev[i]);
  for (const d of live) { const p = st.p[d.id]; if (p.want !== undefined && p.lv! < p.want) p.cut = m; else delete p.cut; }
  if (raised.length) news(s, ev, `[미래 기술] 현금이 회복되어 ${raised.map((d) => `${d.name} 투자를 ${F.levels[st.p[d.id].lv!]}`).join('·')}${josa(F.levels[st.p[raised.at(-1)!.id].lv!], '으로/로')} 다시 올렸습니다.`);
  const total = due(), ratio = total > 0 ? Math.min(1, allowed / total) : 1;
  if (lowered.length) note(s, ev, `[미래 기술] 현금을 지키려고 ${lowered.join('·')} 투자 단계를 낮췄습니다(운영비 ${F.reserveMonths}개월 치는 남깁니다). 쌓인 진척은 그대로입니다.`);
  if (ratio < 1 - 1e-9 && live.length) note(s, ev, `[미래 기술] 현금이 모자라 이번 달 과제 투자를 ${Math.round(ratio * 100)}%만 냈습니다. 진척은 낸 만큼 쌓이고 사라지지 않습니다.`);
  const up = upkeep * ratio; out.spend += up; st.labSpent += up;
  const y = yearOfMonth(m);
  for (const d of live) {
    const p = st.p[d.id], pay = annualOf(d, p.lv!, !!p.joint) / MPY * ratio;
    p.spent += pay; st.spent += pay; out.spend += pay;
    p.prog += pay / (p.joint ? F.joint.costShare : 1) * speedOf(s, d.id);
    while (p.stage < d.stages.length && p.prog >= d.stages[p.stage].cost - 1e-6) {
      const i = p.stage, x = d.stages[i], first = !p.joint && y < rivalYear(s, d, i);
      p.prog -= x.cost; p.stage++; p.doneAt.push(m); p.first.push(first);
      out.rep.push({ value: x.rep, reason: `${d.name} ${x.name}` });
      if (first) out.rep.push({ value: x.rep * F.first.rep, reason: `${d.name} ${x.name} 세계 최초` });
      const fin = p.stage >= d.stages.length;
      news(s, ev, `[미래 기술] ${d.name} ${i + 1}단계 「${x.name}」${josa(x.name, '을/를')} 마쳤습니다. ${d.targetName} 수요 +${Math.round(x.demand * 100)}%, 새로 내는 차 평론 +${x.critic}${x.ptCut ? `, 동력 원가 가산 −${Math.round(x.ptCut * 100)}%` : ''}${x.cap ? `, 본사 공장 생산 한도 +${Math.round(x.cap * 100)}%` : ''}${first ? `. 경쟁사보다 먼저 끝내 ${rivalYear(s, d, i)}년까지 수요가 ${Math.round(F.first.demand * 100)}% 더 늘어납니다` : p.joint ? '. 공동 개발이라 독점 기간은 없습니다' : '. 경쟁사가 이미 끝낸 단계라 독점 기간은 없습니다'}.${fin ? ' 과제를 모두 마쳤습니다.' : ''}`);
      if (fin) { p.lv = null; delete p.want; delete p.cut; p.prog = 0; if (st.elite === d.id) st.elite = null; }
    }
  }
  if (out.spend > 0) { const yl = (s.years ??= {})[y]; if (yl) yl.future = (yl.future ?? 0) + out.spend; }
  return out;
}
const news = (s: CarState, ev: GameEvent[], text: string) => addNews(s, ev, text, 'research', 'news', undefined, 'research');
/** 위임 중이면 보고함에도 남긴다(조용히 멈추지 않게) */
const note = (s: CarState, ev: GameEvent[], text: string) => { news(s, ev, text); if (futureDelegated(s)) addReport(s, 'research', 'autoFuture', text, [`현금 ${won(s.cash)}`], { tab: 'company', sub: 'research' }, true); };

/** 위임: 열린 과제마다 전력에서 시작해 연 투자 합이 현금의 autoShare를 넘지 않게 가장 비싼 과제부터 낮춘다. 낮음 아래로는 내리지 않는다(멈추지 않는다) */
export function autoPlan(s: CarState, jan = true): void {
  const st = futureState(s), cap = Math.max(0, s.cash) * F.autoShare, before = JSON.stringify(Object.fromEntries(Object.entries(st.p).map(([k, p]) => [k, p.lv])));
  const open = F.projects.filter((d) => !futureOpenError(s, d.id) && !finished(d, st.p[d.id]) && (jan || !st.p[d.id]?.stop)); // 5.8.1 직접 멈춘 과제는 1월에만 다시 정한다
  for (const d of open) projOf(s, d.id).lv = LV_N - 1;
  const total = () => open.reduce((a, d) => a + annualOf(d, st.p[d.id].lv!, !!st.p[d.id].joint), 0);
  while (total() > cap) {
    const top = open.filter((d) => st.p[d.id].lv! > 0).sort((a, b) => annualOf(b, st.p[b.id].lv!, !!st.p[b.id].joint) - annualOf(a, st.p[a.id].lv!, !!st.p[a.id].joint) || (a.id < b.id ? -1 : 1))[0];
    if (!top) break;
    st.p[top.id].lv!--;
  }
  for (const d of open) { st.p[d.id].ack ??= 0; st.p[d.id].want = st.p[d.id].lv!; delete st.p[d.id].stop; }
  const after = JSON.stringify(Object.fromEntries(Object.entries(st.p).map(([k, p]) => [k, p.lv])));
  if (open.length && after !== before) addReport(s, 'research', 'autoFuture', `미래 기술 투자를 정했습니다: ${open.map((d) => `${d.name} ${F.levels[st.p[d.id].lv!]}(연 ${won(annualOf(d, st.p[d.id].lv!, !!st.p[d.id].joint))})`).join(', ')}. 연 투자 합이 현금의 ${Math.round(F.autoShare * 100)}%를 넘으면 가장 비싼 과제부터 낮추되 낮음 아래로는 내리지 않습니다.`, [`현금 ${won(s.cash)}`], { tab: 'company', sub: 'research' }, true);
}

// ---------- 화면용 ----------
/** 남은 진척 금액(만원)과 지금 단계·속도로 끝나는 달(멈췄으면 null) */
export function eta(s: CarState, id: string, lv: number | null = s.future?.p[id]?.lv ?? null): { months: number | null; year: number | null; left: number } {
  const d = futureById(id)!, p = s.future?.p[id], stage = p?.stage ?? 0, left = d.stages.slice(stage).reduce((a, x) => a + x.cost, 0) - (p?.prog ?? 0);
  if (left <= 0) return { months: 0, year: null, left: 0 };
  if (lv === null) return { months: null, year: null, left };
  const per = annualOf(d, lv) / MPY * speedOf(s, id); // 공동 개발이어도 진척 속도는 같다(비용만 나눈다)
  const months = Math.ceil(left / per);
  return { months, year: yearOfMonth(monthOf(s.week) + months), left };
}
export function futureInfo(s: CarState) {
  const f = s.future, m = monthOf(s.week);
  const projects = F.projects.map((d) => {
    const p = f?.p[d.id], err = futureOpenError(s, d.id), stage = p?.stage ?? 0, fin = stage >= d.stages.length, lv = p?.lv ?? null;
    const sp = speedParts(s, d.id), E = eta(s, d.id);
    return {
      id: d.id, name: d.name, targetName: d.targetName, open: !err, why: err, openYear: d.open.year, hq: d.open.hq, tech: techById(d.open.tech).name,
      lv, stage, of: d.stages.length, prog: p?.prog ?? 0, fin, spent: p?.spent ?? 0, joint: !!p?.joint, elite: f?.elite === d.id, ack: p?.ack ?? null, cut: p?.cut ?? null, started: !!p,
      want: p?.want ?? lv, lowered: lv !== null && p?.want !== undefined && lv < p.want, // 5.8.1 현금 보호로 낮춘 동안: 고른 단계
      speed: 1 + sp.lab + sp.elite + sp.motor + sp.battery, parts: sp,
      eta: E, steps: F.levels.map((name, i) => ({ lv: i, name, annual: annualOf(d, i, !!p?.joint), etaYear: eta(s, d.id, i).year })),
      stages: d.stages.map((x, i) => ({ ...x, i, done: i < stage, doneAt: p?.doneAt[i] ?? null, first: !!p?.first[i], rivalYear: rivalYear(s, d, i), rivalDone: yearOf(s.week) >= rivalYear(s, d, i), monopoly: !!p && i < stage && monopoly(s, d, p, i, m) })),
      rivalStage: d.stages.filter((_, i) => yearOf(s.week) >= rivalYear(s, d, i)).length,
      total: d.stages.reduce((a, x) => a + x.cost, 0), full: d.full,
    };
  });
  return {
    on: F.on, delegated: futureDelegated(s), delegateKey: 'autoFuture', levels: F.levels, projects, spent: f?.spent ?? 0, labSpent: f?.labSpent ?? 0,
    lab: f?.lab ?? 0, labBuild: f?.labBuild ?? null, labLevels: F.lab.levels, labWhy: labError(s), labHq: F.lab.hq,
    elite: f?.elite ?? null, eliteN: eliteMembers(s).length, eliteBusy: eliteBusy(s) || motorEliteBusy(s) || specialEliteBusy(s), alliances: s.rivalry?.alliances.length ?? 0,
    annual: projects.reduce((a, p) => a + (p.lv !== null && !p.fin && p.open ? annualOf(futureById(p.id)!, p.lv, p.joint) : 0), 0) + (f?.lab && projects.some((p) => p.lv !== null && !p.fin) ? F.lab.levels[f.lab - 1].upkeep * MPY : 0),
    autoShare: F.autoShare, reserveMonths: F.reserveMonths, fullAuto: fullAutonomy(s),
  };
}
