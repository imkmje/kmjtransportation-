// 7.12.0 경쟁사와의 협력(사용자 승인 목록): 엔진 공급(팔기·사 오기), 차 공동 개발, 기술 제휴의 공동 연구·기술 빌려주기.
// 무작위 없음. 끊어도 벌칙 없음. 숙적과는 맺을 수 없다. 쓰지 않은 판(s.coop 없음, 위임 꺼짐)은 아무것도 바뀌지 않는다. 수치는 config.coop
import { config } from '../config';
import { RIVALS, TECHS, bodyById, powertrainById, techById } from '../data';
import { addNews } from './events';
import { addReport, delegationOn } from './execs';
import { josa } from './josa';
import { nemId } from './nemesis';
import { isDone, researchCost, unlockedIds } from './research';
import { activeRivals } from './rivals';
import { monthOf, yearOf } from './time';
import { won } from './won';
import type { CarState, Command, CommandResult, CoopState, GameEvent, Project, TechDef } from './types';

const C = config.coop;
const fail = (reason: string): CommandResult => ({ ok: false, reason });
export const coopState = (s: CarState): CoopState => (s.coop ??= { eng: [], lic: [], sum: { eng: 0, lic: 0, dev: 0, joint: 0 }, n: { eng: 0, buy: 0, dev: 0, joint: 0, lic: 0 } });
export const coopDelegated = (s: CarState): boolean => delegationOn(s, 'product', 'autoCoop');
const nameOf = (s: CarState, id: string): string => s.rivals.find((r) => r.id === id)?.name ?? '';
const ptName = (pt: string): string => powertrainById(pt).name;
/** 동력을 여는 기술(연구로만 열리는 동력 5종) */
const ptTech = (pt: string): TechDef | undefined => TECHS.find((t) => t.effects.some((e) => e.type === 'powertrain' && e.id === pt));
const alliance = (s: CarState, id: string) => s.rivalry?.alliances.find((a) => a.rivalId === id);

/** 이 경쟁사와 협력할 수 없는 이유(되면 null) */
export function coopError(s: CarState, id: string): string | null {
  if (!C.on) return '협력이 꺼져 있습니다.';
  if (!activeRivals(s).some((r) => r.id === id)) return '없는 경쟁사입니다.';
  if (yearOf(s.week) < C.fromYear) return `협력은 ${C.fromYear}년부터 맺을 수 있습니다.`;
  if (nemId(s) === id) return '숙적과는 협력할 수 없습니다.';
  if (s.hqLevel < C.hqMin) return `협력은 본사 ${C.hqMin}등급부터 맺을 수 있습니다.`;
  if (s.reputation < C.repMin) return `협력은 평판 ${C.repMin} 이상부터 맺을 수 있습니다(지금 ${Math.floor(s.reputation)}).`;
  return null;
}
/** 엔진을 팔 때 달마다 받는 값 */
export const engineFee = (s: CarState, pt: string): number => { const t = ptTech(pt); return t ? Math.round(researchCost(s, t).money * C.engine.sellRate) : 0; };
/** 기술을 빌려줄 때 달마다 받는 값 */
export const licFee = (s: CarState, t: TechDef): number => Math.round(researchCost(s, t).money * C.lic.rate);
/** 팔 수 있는 동력: 내가 연구로 연 동력(사 온 것 제외) */
const ownPts = (s: CarState): string[] => [...unlockedIds(s, 'powertrain')].filter((pt) => ptTech(pt) && isDone(s, ptTech(pt)!.id));
/** 사 올 수 있는 동력: 그해까지 나왔고 아직 쓸 수 없는 것 */
const buyPts = (s: CarState): string[] => TECHS.filter((t) => t.year <= yearOf(s.week)).flatMap((t) => t.effects.flatMap((e) => (e.type === 'powertrain' ? [e.id] : []))).filter((pt) => !unlockedIds(s, 'powertrain').has(pt));
/** 빌려줄 수 있는 내 기술: 최근 몇 해 안에 나온 마친 기술, 그 회사가 앞선 분야가 아닌 것 */
const licTechs = (s: CarState, id: string): TechDef[] => {
  const f = RIVALS.find((r) => r.id === id)?.field, y = yearOf(s.week);
  return TECHS.filter((t) => !t.repeatable && t.year >= y - C.lic.years && t.field !== f && isDone(s, t.id));
};

/** 경쟁사 화면용: 이 회사와의 협력 현황과 고를 수 있는 것 */
export function coopView(s: CarState, id: string) {
  const st = s.coop, m = monthOf(s.week), a = alliance(s, id), err = coopError(s, id);
  const eng = (st?.eng ?? []).filter((d) => d.rivalId === id).map((d) => ({ pt: d.pt, name: ptName(d.pt), buy: d.buy, fee: d.fee ?? 0, monthsLeft: d.until === undefined ? null : d.until - m }));
  const sellN = (st?.eng ?? []).filter((d) => !d.buy).length;
  const sell = ownPts(s).filter((pt) => !eng.some((d) => d.pt === pt && !d.buy)).map((pt) => ({ pt, name: ptName(pt), fee: engineFee(s, pt) }));
  const buy = buyPts(s).filter((pt) => !(st?.eng ?? []).some((d) => d.buy && d.pt === pt)).map((pt) => ({ pt, name: ptName(pt) }));
  const dev = s.projects.filter((p) => p.coop === id).map((p) => ({ id: p.id, name: p.name, body: bodyById(p.body).name }));
  const devOpen = s.projects.filter((p) => devOk(p) && !p.coop).map((p) => ({ id: p.id, name: p.name, body: bodyById(p.body).name }));
  const devN = s.projects.filter((p) => p.coop).length;
  const sis = Object.entries(s.rivals.find((r) => r.id === id)?.sis ?? {}).filter(([, u]) => u > m).map(([b, u]) => ({ body: bodyById(b).name, monthsLeft: u - m }));
  const lic = (st?.lic ?? []).filter((d) => d.rivalId === id).map((d) => ({ techId: d.techId, name: techById(d.techId).name, fee: d.fee, monthsLeft: d.until - m }));
  return {
    err, allied: !!a, eng, sell: sellN >= C.engine.sellMax ? [] : sell, sellFull: sellN >= C.engine.sellMax, buy, dev, devOpen: devN >= C.dev.max ? [] : devOpen, devFull: devN >= C.dev.max, sis,
    joint: a && !a.joint ? s.research.active.map((x) => ({ techId: x.techId, name: techById(x.techId).name, left: x.need - x.points })) : [], jointUsed: a?.joint ? techById(a.joint).name : null,
    lic, licOpen: a && !lic.length ? licTechs(s, id).filter((t) => !(st?.lic ?? []).some((d) => d.techId === t.id && d.rivalId === id)).map((t) => ({ techId: t.id, name: t.name, fee: licFee(s, t) })) : [],
    sum: st?.sum ?? null,
  };
}
const devOk = (p: Project): boolean => p.kind === 'new' || p.kind === 'fullchange';

/** 명령(Game이 부른다). 돈이 바로 오가는 것은 없다: 수입·환급은 그달 결산에 들어온다 */
export function coopCommand(s: CarState, cmd: Command, ev: GameEvent[] = []): CommandResult | null {
  const m = monthOf(s.week);
  switch (cmd.type) {
    case 'coopEngine': {
      const err = coopError(s, cmd.rivalId); if (err) return fail(err);
      const st = coopState(s), rn = nameOf(s, cmd.rivalId);
      if (cmd.buy) {
        if (!buyPts(s).includes(cmd.pt)) return fail('사 올 수 있는 동력이 아닙니다(이미 쓸 수 있거나 아직 나오지 않았습니다).');
        if (st.eng.some((d) => d.buy && d.pt === cmd.pt)) return fail('이미 사 오는 동력입니다.');
        st.eng.push({ rivalId: cmd.rivalId, pt: cmd.pt, buy: true, from: m }); st.n.buy++;
        note(s, ev, `${rn}에서 ${ptName(cmd.pt)} 엔진을 사 오기로 했습니다. 이 동력으로 차를 개발할 수 있고, 대당 원가가 +${Math.round(C.engine.buyCost * 100)}% 붙습니다. 직접 연구를 마치면 저절로 끝납니다.`);
      } else {
        if (!ownPts(s).includes(cmd.pt)) return fail('직접 연구로 연 동력만 팔 수 있습니다.');
        if (st.eng.some((d) => !d.buy && d.pt === cmd.pt && d.rivalId === cmd.rivalId)) return fail('이미 이 회사에 파는 동력입니다.');
        if (st.eng.filter((d) => !d.buy).length >= C.engine.sellMax) return fail(`엔진 판매는 동시에 ${C.engine.sellMax}건까지입니다.`);
        const fee = engineFee(s, cmd.pt);
        st.eng.push({ rivalId: cmd.rivalId, pt: cmd.pt, buy: false, from: m, until: m + C.engine.sellMonths, fee }); st.n.eng++;
        note(s, ev, `${rn}에 ${ptName(cmd.pt)} 엔진을 공급합니다. ${C.engine.sellMonths}개월 동안 달마다 ${won(fee)}.`);
      }
      return { ok: true, events: ev };
    }
    case 'coopDev': {
      const err = coopError(s, cmd.rivalId); if (err) return fail(err);
      const p = s.projects.find((x) => x.id === cmd.projectId);
      if (!p || !devOk(p)) return fail('새 차종·풀체인지 개발에만 공동 개발을 붙일 수 있습니다.');
      if (p.coop) return fail('이미 공동 개발 중입니다.');
      if (s.projects.filter((x) => x.coop).length >= C.dev.max) return fail(`공동 개발은 동시에 ${C.dev.max}건까지입니다.`);
      p.coop = cmd.rivalId; coopState(s).n.dev++;
      note(s, ev, `「${p.name}」을 ${nameOf(s, cmd.rivalId)}${josa(nameOf(s, cmd.rivalId), '과/와')} 공동 개발합니다. 남은 개발비의 ${Math.round(C.dev.share * 100)}%를 상대가 냅니다. 출시하면 상대도 ${bodyById(p.body).name}에 자매 모델을 냅니다.`);
      return { ok: true, events: ev };
    }
    case 'coopJoint': {
      const err = coopError(s, cmd.rivalId); if (err) return fail(err);
      const a = alliance(s, cmd.rivalId), act = s.research.active.find((x) => x.techId === cmd.techId);
      if (!a) return fail('기술 제휴 중인 회사와만 공동 연구를 할 수 있습니다.');
      if (a.joint) return fail('이 제휴에서는 이미 공동 연구를 했습니다.');
      if (!act) return fail('진행 중인 연구만 공동 연구로 돌릴 수 있습니다.');
      const t = techById(act.techId), back = Math.round(researchCost(s, t).money * C.joint.cut), st = coopState(s);
      act.need = Math.round(act.points + (act.need - act.points) * (1 - C.joint.cut)); a.joint = t.id;
      st.sum.joint += back; st.n.joint++; st.back = (st.back ?? 0) + back;
      note(s, ev, `「${t.name}」을 ${nameOf(s, cmd.rivalId)}${josa(nameOf(s, cmd.rivalId), '과/와')} 공동 연구합니다. 남은 연구량 −${Math.round(C.joint.cut * 100)}%, 연구비 ${won(back)}은 이달 결산에 돌려받습니다.`);
      return { ok: true, events: ev };
    }
    case 'coopLicense': {
      const err = coopError(s, cmd.rivalId); if (err) return fail(err);
      if (!alliance(s, cmd.rivalId)) return fail('기술 제휴 중인 회사에만 기술을 빌려줄 수 있습니다.');
      const st = coopState(s), t = licTechs(s, cmd.rivalId).find((x) => x.id === cmd.techId);
      if (st.lic.some((d) => d.rivalId === cmd.rivalId)) return fail('이 회사에는 이미 기술을 빌려주고 있습니다.');
      if (!t) return fail('빌려줄 수 있는 기술이 아닙니다(최근에 마친 내 기술, 그 회사가 앞선 분야 제외).');
      const fee = licFee(s, t);
      st.lic.push({ rivalId: cmd.rivalId, techId: t.id, from: m, until: m + C.lic.months, fee }); st.n.lic++;
      note(s, ev, `${nameOf(s, cmd.rivalId)}에 「${t.name}」 기술을 빌려줍니다. ${C.lic.months}개월 동안 달마다 ${won(fee)}.`);
      return { ok: true, events: ev };
    }
    case 'coopEnd': {
      const st = s.coop, rn = nameOf(s, cmd.rivalId);
      if (cmd.kind === 'dev') {
        const p = s.projects.find((x) => x.id === cmd.projectId && x.coop === cmd.rivalId); if (!p) return fail('공동 개발 중인 차가 아닙니다.');
        delete p.coop; log(s, `「${p.name}」 공동 개발을 끝냈습니다. 남은 개발비는 모두 직접 냅니다.`); return { ok: true };
      }
      if (!st) return fail('맺은 협력이 없습니다.');
      if (cmd.kind === 'eng') {
        const d = st.eng.find((x) => x.rivalId === cmd.rivalId && x.pt === cmd.pt); if (!d) return fail('맺은 엔진 공급이 아닙니다.');
        if (d.buy && s.projects.some((p) => p.powertrain === d.pt)) return fail(`${ptName(d.pt)}으로 개발 중인 차가 있어 아직 끝낼 수 없습니다.`);
        if (d.buy && s.nameplates.some((n) => n.generations.some((g) => g.status !== 'discontinued' && g.powertrain === d.pt))) return fail(`${ptName(d.pt)} 차를 팔고 있어 아직 끝낼 수 없습니다. 단종하거나 직접 연구를 마치면 끝납니다.`);
        st.eng = st.eng.filter((x) => x !== d); log(s, `${rn}${josa(rn, '과/와')}의 ${ptName(d.pt)} 엔진 ${d.buy ? '구매' : '공급'}를 끝냈습니다.`); return { ok: true };
      }
      const d = st.lic.find((x) => x.rivalId === cmd.rivalId); if (!d) return fail('빌려준 기술이 없습니다.');
      st.lic = st.lic.filter((x) => x !== d); log(s, `${rn}에 빌려준 「${techById(d.techId).name}」 사용 계약을 끝냈습니다.`); return { ok: true };
    }
    default: return null;
  }
}
const log = (s: CarState, text: string) => { const st = s.rivalry; if (st) { st.log.push({ week: s.week, text }); if (st.log.length > config.rivalry.logMax) st.log.splice(0, st.log.length - config.rivalry.logMax); } };
const note = (s: CarState, ev: GameEvent[], text: string) => { addNews(s, ev, text, 'rival', 'news', undefined, 'rival'); log(s, text); };

/** 출시 때(공동 개발이면 상대가 그 차급에 자매 모델) */
export function coopLaunch(s: CarState, p: Project, ev: GameEvent[]): void {
  if (!p.coop) return;
  const r = s.rivals.find((x) => x.id === p.coop); if (!r) return;
  (r.sis ??= {})[p.body] = monthOf(s.week) + C.dev.months;
  note(s, ev, `${r.name}, 공동 개발한 ${bodyById(p.body).name} 자매 모델을 냈습니다(${C.dev.months}개월, 그 차급 점유 점수 +${Math.round(C.dev.boost * 100)}%).`);
}

/** 월 결산: 엔진 대금·기술 사용료·공동 연구 환급을 받고, 끝난 계약을 정리한다. 위임이면 협력을 맺는다. 수입(만원)을 돌려준다 */
export function coopMonth(s: CarState, ev: GameEvent[], m: number): number {
  if (!C.on) return 0;
  const del = coopDelegated(s), idea = !del && !!s.execs?.seats.product && m % config.time.monthsPerYear === 0;
  if (idea && !s.coop) { const plan = coopPlan(s); if (plan.length) proposal(s, plan); }
  if (!s.coop && !del) return 0;
  const st = coopState(s);
  let rev = st.back ?? 0; delete st.back;
  for (const d of [...st.eng]) {
    const gone = !activeRivals(s).some((r) => r.id === d.rivalId);
    if (d.buy) { const t = ptTech(d.pt); if (gone || (t && isDone(s, t.id))) { st.eng = st.eng.filter((y) => y !== d); log(s, `${ptName(d.pt)} 엔진 구매를 끝냈습니다(${gone ? '상대 회사가 시장에서 빠짐' : '직접 연구 완료'}).`); } continue; }
    if (gone || m >= d.until!) { st.eng = st.eng.filter((y) => y !== d); note(s, gone ? [] : ev, `[엔진 공급 만료] ${nameOf(s, d.rivalId)}에 대한 ${ptName(d.pt)} 엔진 공급 계약이 끝났습니다.`); continue; }
    rev += d.fee ?? 0; st.sum.eng += d.fee ?? 0;
  }
  for (const d of [...st.lic]) {
    if (m >= d.until || !activeRivals(s).some((r) => r.id === d.rivalId)) { st.lic = st.lic.filter((y) => y !== d); log(s, `${nameOf(s, d.rivalId)}에 빌려준 「${techById(d.techId).name}」 사용 계약이 끝났습니다.`); continue; }
    rev += d.fee; st.sum.lic += d.fee;
  }
  for (const p of s.projects) if (p.coop && !activeRivals(s).some((r) => r.id === p.coop)) delete p.coop;
  if (del) for (const c of coopPlan(s)) { const r = coopCommand(s, c, []); if (r?.ok) addReport(s, 'product', 'autoCoop', lastText(s), [], { tab: 'rivals' }, true); }
  else if (idea) { const plan = coopPlan(s); if (plan.length) proposal(s, plan); }
  return rev;
}
/** 기획 임원 제안(해마다 1월, 위임하지 않았을 때) */
const proposal = (s: CarState, plan: Command[]) => addReport(s, 'product', 'coopIdea', `경쟁사와 맺을 수 있는 협력이 ${plan.length}건 있습니다. 경쟁사 화면의 회사 상세에서 맺을 수 있습니다.`, plan.slice(0, 4).map((c) => planLabel(s, c)), { tab: 'rivals' }, false, null, `coop${yearOf(s.week)}`);
const lastText = (s: CarState): string => s.rivalry?.log[s.rivalry.log.length - 1]?.text ?? '';
const planLabel = (s: CarState, c: Command): string => {
  switch (c.type) {
    case 'coopEngine': return `${nameOf(s, c.rivalId)}: ${ptName(c.pt)} 엔진 ${c.buy ? '사 오기' : `팔기(월 ${won(engineFee(s, c.pt))})`}`;
    case 'coopDev': return `${nameOf(s, c.rivalId)}: 「${s.projects.find((p) => p.id === c.projectId)?.name ?? ''}」 공동 개발`;
    case 'coopJoint': return `${nameOf(s, c.rivalId)}: 「${techById(c.techId).name}」 공동 연구`;
    case 'coopLicense': return `${nameOf(s, c.rivalId)}: 「${techById(c.techId).name}」 빌려주기`;
    default: return '';
  }
};

/** 자동 협력 계획(기획 임원 위임·제안, 봇이 같이 쓴다): 이득만 있는 것부터.
 *  엔진 팔기(빈 자리만큼, 사용료가 큰 동력부터, 아직 사지 않은 회사), 엔진 사 오기(나온 지 2년 넘었고 연구 중이 아닌 동력),
 *  공동 개발(설계 단계인 새 차종·풀체인지, 그 차급에서 가장 약한 회사), 공동 연구(제휴마다 남은 연구량이 가장 큰 것), 기술 빌려주기(제휴마다 사용료가 가장 큰 것) */
export function coopPlan(s: CarState): Command[] {
  const ok = activeRivals(s).filter((r) => !coopError(s, r.id)).map((r) => r.id).sort();
  if (!ok.length) return [];
  const out: Command[] = [], st = s.coop, y = yearOf(s.week);
  let room = C.engine.sellMax - (st?.eng.filter((d) => !d.buy).length ?? 0);
  for (const pt of ownPts(s).sort((a, b) => engineFee(s, b) - engineFee(s, a) || (a < b ? -1 : 1))) {
    for (const id of ok) {
      if (room <= 0) break;
      if (st?.eng.some((d) => !d.buy && d.rivalId === id) || out.some((c) => c.type === 'coopEngine' && c.rivalId === id)) continue;
      out.push({ type: 'coopEngine', rivalId: id, pt, buy: false }); room--; break;
    }
  }
  for (const pt of buyPts(s)) {
    const t = ptTech(pt)!;
    if (t.year <= y && !st?.eng.some((d) => d.buy && d.pt === pt)) out.push({ type: 'coopEngine', rivalId: ok[0], pt, buy: true }); // 7.13.0 나온 해부터(연구 중이어도: 직접 연구를 마치면 저절로 끝나므로 그동안 먼저 쓴다). 7.12.0은 2년 늦은 것만이라 봇이 0건
  }
  let devRoom = C.dev.max - s.projects.filter((p) => p.coop).length;
  for (const p of s.projects.filter((x) => devOk(x) && !x.coop && x.phase === 'design').sort((a, b) => a.id - b.id)) {
    if (devRoom-- <= 0) break;
    const id = [...ok].sort((a, b) => (s.rivals.find((r) => r.id === a)!.cells[p.body] ?? 0) - (s.rivals.find((r) => r.id === b)!.cells[p.body] ?? 0) || (a < b ? -1 : 1))[0];
    out.push({ type: 'coopDev', rivalId: id, projectId: p.id });
  }
  for (const id of ok) {
    const a = alliance(s, id); if (!a) continue;
    const act = !a.joint ? [...s.research.active].sort((p, q) => (q.need - q.points) - (p.need - p.points) || (p.techId < q.techId ? -1 : 1))[0] : undefined;
    if (act && !out.some((c) => c.type === 'coopJoint' && c.techId === act.techId)) out.push({ type: 'coopJoint', rivalId: id, techId: act.techId });
    if (!st?.lic.some((d) => d.rivalId === id)) { const t = licTechs(s, id).sort((p, q) => licFee(s, q) - licFee(s, p) || (p.id < q.id ? -1 : 1))[0]; if (t) out.push({ type: 'coopLicense', rivalId: id, techId: t.id }); }
  }
  return out;
}
