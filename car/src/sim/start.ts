// 1.5.0 새 게임 선택지: 시작 연도·시작 조건·도전 과제. 수치는 config.newGame. 상태의 start가 없으면(옛 저장) 1970년·보통·도전 없음
import { config } from '../config';
import { RIVALS, TECHS, techById } from '../data';
import { derivativePlan } from './derive';
import { eraTimeline, optionTech, REGION } from './events';
import { updateRivals } from './market';
import { yearOf } from './time';
import { won } from './won';
import type { CarState, Challenge, Command, GameEvent, ScenarioId, ScenarioRun, StartCondition } from './types';

const NG = config.newGame, SC = config.scenario, WPY = config.time.weeksPerMonth * config.time.monthsPerYear;
export const START_YEARS = NG.years;
export const CONDITIONS = Object.keys(NG.conditions) as StartCondition[];
export const CHALLENGES = Object.keys(NG.challenges) as Challenge[];

export const startOf = (s: Pick<CarState, 'start'>): NonNullable<CarState['start']> => s.start ?? { year: config.time.startYear, condition: 'normal', challenges: [] };
export const startYearOf = (s: Pick<CarState, 'start'>): number => startOf(s).year;
export const hasChallenge = (s: Pick<CarState, 'start'>, c: Challenge): boolean => startOf(s).challenges.includes(c);
/** 시작 연도별 값(표에 없는 해는 1970년 값) */
export const eraStartOf = (year: number) => NG.byYear[String(year) as keyof typeof NG.byYear] ?? NG.byYear['1970'];

/** 시작 현금 = 난이도 현금 × 시작 연도 배수 × 시작 조건 배수 */
export const startCash = (s: Pick<CarState, 'difficulty' | 'start'>): number => { const st = startOf(s); return Math.round(config.difficulty[s.difficulty ?? 'normal'].cash * eraStartOf(st.year).cash * NG.conditions[st.condition].cash); };
/** 새 게임 선택지 검사(없으면 null) */
export function startOptionsError(year: number, condition: StartCondition, challenges: Challenge[], scenario = false): string | null { // 6.2.0 scenario: 시나리오가 정한 연도(목록 밖일 수 있다)
  if (!scenario && !(START_YEARS as readonly number[]).includes(year)) return `시작 연도는 ${START_YEARS.join('·')}년 중에서 고르세요.`;
  if (!CONDITIONS.includes(condition)) return '없는 시작 조건입니다.';
  for (const c of challenges) {
    if (!CHALLENGES.includes(c)) return '없는 도전 과제입니다.';
    const min = NG.challenges[c].minYear;
    if (min && year < min) return `「${NG.challenges[c].name}」은 ${min}년 이후 시작에서만 고를 수 있습니다.`;
  }
  return new Set(challenges).size === challenges.length ? null : '같은 도전 과제를 두 번 골랐습니다.';
}

/** 늦은 시작: 시작 연도 − 여유 햇수까지 나온 기술(반복 기술 제외)과 그 선행 기술, 시작 때 이미 시작한 규제의 의무 장비 기술을 연구 완료로.
 *  경쟁사는 1970년부터 시작 달까지 달마다 갱신해(게임 난수를 쓰지 않는다) 그 시대 모델로 맞춘다. 과거 사건 뉴스는 만들지 않는다(사건은 달마다 그달 것만 알린다) */
export function applyLateStart(s: CarState, year: number): void {
  const m0 = (year - config.time.startYear) * config.time.monthsPerYear;
  s.week = (year - config.time.startYear) * WPY;
  if (m0 <= 0) return;
  const want = new Set(TECHS.filter((t) => !t.repeatable && t.year <= year - NG.techSlackYears).map((t) => t.id));
  for (const sp of eraTimeline(s.seed)) if (sp.start <= m0) for (const e of sp.def.effects) if (e.type === 'regulation' && e.region === REGION) for (const o of e.options ?? []) { const t = optionTech(o); if (t) want.add(t.id); }
  const add = (id: string) => { if (s.research.done.includes(id)) return; for (const q of techById(id).pre) add(q); s.research.done.push(id); };
  for (const t of TECHS) if (want.has(t.id)) add(t.id); // 자료 순서(결정론)
  for (let m = 1; m <= m0; m++) updateRivals(s.rivals, s.seed, m);
}

/** 새 차종이 생기는 명령인가(차종 세 개까지 과제) */
const newNames = (s: CarState): number => s.nameplates.length + s.projects.filter((p) => p.kind === 'new' || (p.kind === 'derivative' && p.into === undefined)).length;
/** 4.1.0 도전 과제 실패(되돌릴 수 없다). 그 과제를 고르지 않았거나 이미 실패면 그대로 */
export function failChallenge(s: CarState, id: Challenge, why: string): void {
  const st = s.start;
  if (!st?.challenges.includes(id) || st.failed?.some((f) => f.id === id)) return;
  (st.failed ??= []).push({ id, week: s.week, why });
}
/** 4.1.0 전기차만: 가솔린 등 전기 외 모델이 있는 경쟁사(인수하면 그 모델을 물려받는다) */
const hasNonEv = (rivalId: string): boolean => { const r = RIVALS.find((x) => x.id === rivalId); return !!r && !r.ev; };
/** 도전 과제·시나리오 판 조건이 막는 명령의 이유(없으면 null). 위임·자동 처리도 이 검사를 거친다(game.ts) */
export function challengeError(s: CarState, cmd: Command): string | null {
  return ruleError(s, cmd, startOf(s).challenges, ' (도전 과제)') ?? ruleError(s, cmd, scenRules(s), ' (시나리오 조건)');
}
function ruleError(s: CarState, cmd: Command, ch: readonly string[], tail: string): string | null {
  if (!ch.length) return null;
  const C = NG.challenges, R = SC.ruleText;
  if (ch.includes('bigOnly')) {
    if ((cmd.type === 'startProject' || cmd.type === 'startFullChange') && !SC.bigBodies.includes(cmd.body)) return `${R.bigOnly}.${tail}`;
    if ((cmd.type === 'foundSubsidiary' && cmd.kind === 'value') || cmd.type === 'acquireRival') return `${R.bigOnly}. 보급형 자회사를 세우거나 경쟁사를 인수할 수 없습니다.${tail}`;
  }
  if (ch.includes('hqMax') && cmd.type === 'upgradeHQ' && s.hqLevel >= scenHqMax(s)) return `${R.hqMax}.${tail}`;
  if (ch.includes('noExport') && (cmd.type === 'openRegion' || cmd.type === 'buildPlant' || cmd.type === 'formJV')) return `${R.noExport}.${tail}`;
  if (ch.includes('crisisFixed') && cmd.type === 'setCrisisMode' && cmd.mode !== 'often') return `${R.crisisFixed}.${tail}`;
  if (ch.includes('evOnly') && (cmd.type === 'startProject' || cmd.type === 'startFullChange') && cmd.powertrain !== C.evOnly.powertrain) return `「${C.evOnly.name}」: 전기 외 동력으로는 개발을 시작할 수 없습니다.${tail}`;
  if (ch.includes('evOnly') && cmd.type === 'acquireRival' && hasNonEv(cmd.rivalId)) return `「${C.evOnly.name}」: 이 회사는 전기차가 아닌 모델을 팔고 있어, 인수하면 가솔린 차를 물려받습니다. 인수할 수 없습니다.${tail}`; // 4.1.0
  if (ch.includes('evOnly') && cmd.type === 'foundSubsidiary' && (cmd.kind === 'premium' || cmd.kind === 'value')) return `「${C.evOnly.name}」: 브랜드 자회사는 가솔린 모델로 시작하므로 세울 수 없습니다. 부품 회사·할부 금융은 세울 수 있습니다.${tail}`;
  if (ch.includes('evOnly') && cmd.type === 'subPlanModel' && cmd.powertrain !== C.evOnly.powertrain) return `「${C.evOnly.name}」: 전기 외 동력으로는 개발을 시작할 수 없습니다.${tail}`;
  if (ch.includes('names3')) {
    const plan = cmd.type === 'startDerivative' ? derivativePlan(s, cmd.generationId, cmd.variant, { name: cmd.name }) : null;
    const adds = cmd.type === 'startProject' || (!!plan && typeof plan !== 'string' && !plan.into);
    if (adds && newNames(s) >= C.names3.max) return `「${C.names3.name}」: 차종은 ${C.names3.max}개까지만 낼 수 있습니다(개발 중인 새 차종 포함). 기존 차종의 풀체인지·페이스리프트는 됩니다.${tail}`;
  }
  if (ch.includes('noLoan') && cmd.type === 'borrow') return `「${C.noLoan.name}」: 대출을 받을 수 없습니다.${tail}`;
  if (ch.includes('noExec') && (cmd.type === 'appointExec' || cmd.type === 'postExecJob' || cmd.type === 'hireExec')) return `「${C.noExec.name}」: 임원을 둘 수 없습니다.${tail}`;
  return null;
}

/** 화면용: 이 판의 도전 과제와 진행(규칙으로 막으므로 늘 지켜지는 중, 햇수 = 시작부터 지난 해) */
export function challengeInfo(s: CarState): { id: Challenge; name: string; desc: string; years: number; failed: { year: number; why: string } | null }[] {
  const years = Math.max(0, yearOf(s.week) - startYearOf(s));
  return startOf(s).challenges.map((id) => { const f = startOf(s).failed?.find((x) => x.id === id); return { id, name: NG.challenges[id].name, desc: NG.challenges[id].desc, years: f ? Math.max(0, yearOf(f.week) - startYearOf(s)) : years, failed: f ? { year: yearOf(f.week), why: f.why } : null }; });
}

// ---------- 6.2.0 시나리오(설계서 9.15) ----------
type ScDef = (typeof SC.list)[keyof typeof SC.list] & { rep?: number; debt?: number; hq?: number; hqMax?: number; rivalMult?: number; crisis?: string };
export type ScenId = Exclude<ScenarioId, 'free'>;
export const SCENARIOS = Object.keys(SC.list) as ScenId[];
export const scenDef = (id: ScenId): ScDef => SC.list[id] as ScDef;
export const scenOf = (s: Pick<CarState, 'start'>): ScDef | null => (s.start?.scen ? scenDef(s.start.scen.id) : null);
export const scenRules = (s: Pick<CarState, 'start'>): readonly string[] => scenOf(s)?.rules ?? [];
export const scenHqMax = (s: Pick<CarState, 'start'>): number => scenOf(s)?.hqMax ?? Infinity;
/** 경쟁 차 세기 배수(후발 주자) */
export const scenRivalMult = (s: Pick<CarState, 'start'>): number => scenOf(s)?.rivalMult ?? 1;

/** 판 조건이 이 차체·동력을 막는가(화면의 잠긴 선택지와 봇이 쓴다). 막으면 이유 */
export function lockReason(s: Pick<CarState, 'start'>, k: 'body' | 'powertrain', id: string): string | null {
  const ch = [...startOf(s).challenges, ...scenRules(s)];
  if (k === 'powertrain' && ch.includes('evOnly') && id !== NG.challenges.evOnly.powertrain) return SC.ruleText.evOnly;
  if (k === 'body' && ch.includes('bigOnly') && !SC.bigBodies.includes(id)) return SC.ruleText.bigOnly;
  return null;
}

/** 새 게임: 시나리오의 시작 상황(현금·평판·빚·본사). Game.create가 startCash 뒤에 부른다 */
export function applyScenarioStart(s: CarState): void {
  const d = scenOf(s);
  if (!d) return;
  s.cash = Math.round(s.cash * d.cash);
  if (d.rep !== undefined) s.reputation = d.rep;
  if (d.debt) s.loan.balance = Math.round(startCash({ difficulty: s.difficulty, start: { year: d.year, condition: 'normal', challenges: [] } }) * d.debt);
  if (d.hq) s.hqLevel = Math.max(s.hqLevel, d.hq);
}

/** 목표 값(목표 종류별) */
export function goalValue(s: CarState): number {
  const d = scenOf(s);
  switch (d?.goal.k) {
    case 'rep': return s.reputation;
    case 'sold': return s.nameplates.reduce((a, n) => a + n.generations.reduce((b, g) => b + g.totalSold, 0), 0);
    case 'net': return s.cash - s.loan.balance;
    case 'profit12': return s.ledger.length >= config.time.monthsPerYear ? s.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.profit, 0) : 0;
    case 'motorWins': return (s.motor?.history ?? []).filter((h) => h.rank === 1).length;
    default: return 0;
  }
}
/** 기한: 이 해 12월 결산까지 목표를 잰다(시작 연도 + 햇수 − 1) */
export const scenDeadline = (s: Pick<CarState, 'start'>): number | null => { const d = scenOf(s); return d ? d.year + d.goal.years - 1 : null; };

/** 월말: 새로 닿은 목표 단계(알림). 기한이 지나면 결과를 정한다(판은 계속) */
export function scenMonth(s: CarState, ev: GameEvent[]): void {
  const run = s.start?.scen, d = scenOf(s);
  if (!run || !d || run.over) return;
  const last = d.year + d.goal.years - 1;
  if (yearOf(s.week) > last) {
    run.over = true;
    ev.push({ kind: 'company', text: `시나리오 「${d.name}」 기한(${last}년 말)이 지났습니다. 결과: ${run.tier ? `'${SC.tierNames[run.tier - 1]}' 달성` : '목표에 닿지 못함'}. 판은 그대로 이어집니다.` });
    return;
  }
  const v = goalValue(s);
  while (run.tier < d.goal.at.length && v >= d.goal.at[run.tier]) {
    run.at.push(s.week); run.tier++;
    ev.push({ kind: 'company', text: `시나리오 「${d.name}」 목표 '${SC.tierNames[run.tier - 1]}'에 닿았습니다(${goalText(d.goal.k, d.goal.at[run.tier - 1])}).${run.tier < d.goal.at.length ? ` 다음 단계는 ${goalText(d.goal.k, d.goal.at[run.tier])}입니다.` : ''}` });
  }
}
/** 목표 이름과 값 글(단위 포함) */
const GOAL_LABEL: Record<string, string> = { rep: '평판', sold: '누적 판매', net: '순현금(현금 − 대출)', profit12: '최근 12개월 이익', motorWins: '모터스포츠 우승' };
export function goalVal(k: string, v: number): string {
  switch (k) {
    case 'rep': return String(Math.round(v));
    case 'sold': return v < 10000 ? `${Math.round(v).toLocaleString('ko-KR')}대` : `${Math.round(v / 10000).toLocaleString('ko-KR')}만 대`; // 6.3.1 1만 대 아래는 '0만 대'로 보이던 것
    case 'net': case 'profit12': return Math.abs(v) < 1 ? '0원' : won(v);
    case 'motorWins': return `${Math.round(v)}회`;
    default: return String(v);
  }
}
export const goalText = (k: string, v: number): string => `${GOAL_LABEL[k] ?? k} ${goalVal(k, v)}`;
/** 화면용: 이 판의 시나리오(없으면 null) */
export function scenInfo(s: CarState): { id: ScenId; name: string; desc: string; rules: string[]; tier: number; tierName: string; next: string | null; now: string; pct: number; deadline: number; yearsLeft: number; over: boolean; goals: { name: string; text: string; got: boolean; year: number | null }[] } | null {
  const run = s.start?.scen, d = scenOf(s);
  if (!run || !d) return null;
  const v = goalValue(s), nx = d.goal.at[run.tier], prev = run.tier ? d.goal.at[run.tier - 1] : 0, deadline = d.year + d.goal.years - 1;
  return {
    id: run.id, name: d.name, desc: d.desc, rules: d.rules.map((r) => SC.ruleText[r as keyof typeof SC.ruleText]), tier: run.tier, tierName: run.tier ? SC.tierNames[run.tier - 1] : '',
    next: nx === undefined ? null : goalText(d.goal.k, nx), now: goalText(d.goal.k, v), pct: nx === undefined ? 1 : Math.max(0, Math.min(1, (v - prev) / Math.max(1e-9, nx - prev))),
    deadline, yearsLeft: Math.max(0, deadline - yearOf(s.week) + 1), over: !!run.over,
    goals: d.goal.at.map((a, i) => ({ name: SC.tierNames[i], text: goalText(d.goal.k, a), got: run.tier > i, year: run.at[i] !== undefined ? yearOf(run.at[i]) : null })),
  };
}
/** 새 게임 화면용 시나리오 목록 */
export const scenarioList = () => SCENARIOS.map((id) => { const d = scenDef(id); return { id, name: d.name, desc: d.desc, year: d.year, rules: d.rules.map((r) => SC.ruleText[r as keyof typeof SC.ruleText]), goal: `${GOAL_LABEL[d.goal.k]}: ${d.goal.at.map((a, i) => `${SC.tierNames[i]} ${goalVal(d.goal.k, a)}`).join(' · ')}`, years: d.goal.years, crisis: d.crisis ?? null }; });
export const newScenRun = (id: ScenId): ScenarioRun => ({ id, tier: 0, at: [] });
