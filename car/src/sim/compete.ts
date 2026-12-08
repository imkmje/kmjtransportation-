/** 7.13.0 경쟁 현실화: 경쟁 세기(약함 = 7.12.0 방식, 보통, 강함)에 따라
 *  (1) 회사가 늘면 경쟁 몫 합이 커지고(몫 다툼), (2) 회사마다 실적으로 기세(form)가 오르내리며 밀린 회사는 차급을 접고,
 *  (3) 내가 장악한 차급에는 세대교체를 앞당기며, (4) 전기차 신흥 업체가 충전 인프라만큼 커진다. 1980년부터 1990년까지 서서히 켜진다(첫 10년 보호) */
import { config } from '../config';
import { bodyById } from '../data';
import { addNews, chargingInfra } from './events';
import { josa } from './josa';
import { activeRivals, isOut, myCellShare, rivalModelsIn } from './rivals';
import { yearOfMonth } from './time';
import type { CarState, CommandResult, CompeteLevel, GameEvent, Generation, RivalState } from './types';

export const COMPETE_LEVELS: readonly CompeteLevel[] = ['weak', 'normal', 'strong'];
export const COMPETE_NAME: Record<CompeteLevel, string> = { weak: '약함', normal: '보통', strong: '강함' };
const C = () => config.compete;
/** 이 판의 경쟁 세기: 고른 값, 없으면 난이도(쉬움 약함 · 보통 보통 · 어려움 강함). lateYear 이후에 시작한 판은 약함(회사가 다 들어온 시장에 맨몸으로 들어가 측정에서 파산이 늘었다. 설정에서 올릴 수 있다) */
export const competeLevel = (s: CarState): CompeteLevel =>
  s.compete?.level ?? ((s.start?.year ?? config.time.startYear) >= C().lateYear ? 'weak' : C().byDiff[s.difficulty ?? 'normal']);
/** 세기 수치(약함이거나 꺼져 있으면 null: 7.12.0과 같은 계산) */
export const competeP = (s: CarState) => (C().on ? C().levels[competeLevel(s)] : null);
/** 켜지는 정도 0~1(from년부터 to − from년 동안 직선, 시작 연도 + protect년이 더 늦으면 그때부터) */
export const competeOn = (s: CarState, m: number): number => {
  if (!competeP(s)) return 0;
  const y = config.time.startYear + m / config.time.monthsPerYear, from = Math.max(C().from, (s.start?.year ?? config.time.startYear) + C().protect); // 늦게 시작한 판도 첫 protect년은 보호
  return Math.min(1, Math.max(0, (y - from) / (C().to - C().from)));
};

/** 달마다(경쟁 차 갱신 직전): 1월에 기세·철수·몫 기록, 장악한 차급의 세대교체 앞당김, 그리고 회사마다 판매 계산 배수 f */
export function competeMonth(s: CarState, ev: GameEvent[], m: number): void {
  const p = competeP(s), on = competeOn(s, m);
  if (!p || on <= 0) { for (const r of s.rivals) if (r.f !== undefined) delete r.f; return; }
  s.compete ??= {};
  if (m % config.time.monthsPerYear === 0) yearly(s, ev, m, on);
  accel(s, ev, m, on);
  const e = config.market.shareExp, n = activeRivals(s).length, crowd = 1 + p.crowd * on * Math.max(0, n - C().refN) / C().refN, inf = chargingInfra(s.seed, m);
  for (const r of s.rivals) {
    const ev2 = C().evIds.includes(r.id) ? 1 + p.ev * on * inf : 1;
    const f = (r.form ?? 1) * (crowd * ev2) ** (1 / e);
    if (Math.abs(f - 1) < 1e-9) delete r.f; else r.f = f;
  }
}

/** 경쟁사의 한 차급 몫 어림: (1 − 내 몫) × 그 회사 A^지수 ÷ 경쟁사 합 */
function rivalShare(s: CarState, r: RivalState, body: string, mine: number): number {
  const e = config.market.shareExp, tot = s.rivals.reduce((a, q) => a + (isOut(s, q.id) ? 0 : (q.cells[body] ?? 0) ** e), 0);
  return tot > 0 ? (1 - mine) * (r.cells[body] ?? 0) ** e / tot : 0;
}

function yearly(s: CarState, ev: GameEvent[], m: number, on: number): void {
  const p = competeP(s)!, st = s.compete!, y = yearOfMonth(m) - 1;
  const bodies = [...new Set(s.rivals.flatMap((r) => Object.keys(r.models)))].sort();
  const mine = Object.fromEntries(bodies.map((b) => [b, myCellShare(s, b)]));
  const rec: Record<string, number> = {};
  for (const b of bodies) if (mine[b] > 0) rec[b] = Math.round(mine[b] * 1000) / 1000;
  st.hist = { ...(st.hist ?? {}), [y]: rec };
  for (const k of Object.keys(st.hist)) if (+k < y - C().histYears) delete st.hist[k];
  for (const r of s.rivals) {
    if (isOut(s, r.id)) continue;
    const bs = Object.keys(r.models).sort();
    if (!bs.length) continue;
    let perf = 0;
    const sh: Record<string, number> = {};
    for (const b of bs) { const nb = s.rivals.filter((q) => q.models[b] && !isOut(s, q.id)).length; sh[b] = rivalShare(s, r, b, mine[b]); perf += sh[b] * (nb + 1); }
    perf /= bs.length;
    const was = r.form ?? 1, form = Math.min(p.form.max, Math.max(p.form.min, was + p.form.rate * on * (perf - 1)));
    r.form = Math.round(form * 1e4) / 1e4;
    if (Math.abs(r.form - was) >= C().newsStep && Math.floor(r.form / C().newsStep) !== Math.floor(was / C().newsStep)) addNews(s, ev, `${r.name}, ${r.form > was ? '판매 호조로 신차 연구에 힘을 싣는다(기세 상승)' : '판매 부진으로 투자를 줄인다(기세 하락)'}.`, 'rival', 'news', undefined, 'rival');
    if (r.form <= p.fold.form && bs.length > C().fold.keep) { // 밀린 회사는 가장 약한 차급을 접는다(한 해에 하나)
      const b = bs.reduce((a, x) => (sh[x] < sh[a] ? x : a), bs[0]);
      if (sh[b] < p.fold.share) {
        delete r.models[b]; delete r.cells[b]; if (r.sis) delete r.sis[b]; r.gone = [...(r.gone ?? []), b]; // gone: 불러올 때 빈 칸을 채우는 변환이 되살리지 않게
        addNews(s, ev, `${r.name}, ${bodyById(b).name}에서 철수. 판매 부진으로 이 차급 모델을 단종하고 다음 차를 내지 않는다.`, 'rival', 'news', undefined, 'rival');
      }
    }
  }
}

/** 내가 장악한 차급(내 몫 ≥ accel.share): 그 차급의 가장 센 경쟁 모델이 주기 절반을 넘었으면 이번 달 새 모델로(차급마다 cool개월에 한 번) */
function accel(s: CarState, ev: GameEvent[], m: number, on: number): void {
  const p = competeP(s)!, st = s.compete!;
  if (on < 1) return;
  for (const b of [...new Set(s.rivals.flatMap((r) => Object.keys(r.models)))].sort()) {
    if (myCellShare(s, b) < p.accel.share || m - (st.acc?.[b] ?? -Infinity) < C().accelCool) continue;
    const cand = s.rivals.filter((r) => r.models[b] && !isOut(s, r.id) && m - r.models[b].start >= r.models[b].cycle * C().accelAge && m - r.models[b].start < r.models[b].cycle)
      .sort((a, c) => (c.cells[b] ?? 0) - (a.cells[b] ?? 0) || (a.id < c.id ? -1 : 1))[0];
    if (!cand) continue;
    cand.models[b] = { ...cand.models[b], cycle: m - cand.models[b].start };
    st.acc = { ...(st.acc ?? {}), [b]: m };
    const my = s.nameplates.find((n) => n.generations.some((g) => g.body === b && g.status === 'onSale'))?.name;
    addNews(s, ev, `${cand.name}, ${my ? `「${my}」${josa(my, '이/가')} 장악한 ` : ''}${bodyById(b).name} 시장에 맞서 새 모델을 앞당겨 낸다.`, 'rival', 'news', undefined, 'rival');
  }
}

/** 화면용: 한 세대의 경쟁 한 줄(차 상세·전 차종 비교). 경쟁 세기가 약함이어도 보여 준다 */
export interface CompeteLine { n: number; top: { company: string; name: string; critic: number } | null; share: number; prev: number | null; delta: number | null; losing: boolean; advice: string[] }
export function competeLine(s: CarState, g: Generation): CompeteLine {
  const ms = rivalModelsIn(s, g.body), top = [...ms].sort((a, b) => b.critic - a.critic || (a.rivalId < b.rivalId ? -1 : 1))[0];
  const share = myCellShare(s, g.body), h = s.compete?.hist, ys = h ? Object.keys(h).map(Number).sort((a, b) => b - a) : [], prev = ys.length ? h![ys[0]][g.body] ?? null : null;
  const delta = prev === null ? null : share - prev, L = C().lose;
  const losing = g.status === 'onSale' && delta !== null && delta <= -L.drop && share < prev! * (1 - L.rel);
  const advice: string[] = [];
  if (losing) {
    if (!g.editions.some((e) => e.kind === 'facelift')) advice.push('페이스리프트(낡은 정도를 되돌림)');
    advice.push(top && top.critic > (g.reviewAvg ?? 0) ? `세대교체(상대 「${top.name}」 평론 ${top.critic.toFixed(1)}가 더 높음)` : '세대교체');
    advice.push('가격 낮추기(자동 가격 · 최고 이익)');
  }
  return { n: ms.length, top: top ? { company: top.company, name: top.name, critic: top.critic } : null, share, prev, delta, losing, advice };
}
/** 차급별 몫 추이(지난 해들, 오래된 순) */
export const shareTrend = (s: CarState, body: string): { year: number; share: number }[] =>
  Object.entries(s.compete?.hist ?? {}).map(([y, r]) => ({ year: +y, share: r[body] ?? 0 })).sort((a, b) => a.year - b.year);

/** 명령: 경쟁 세기 바꾸기, 옛 저장 안내 확인 */
export function competeCommand(s: CarState, cmd: { type: 'setCompete'; level: CompeteLevel } | { type: 'ackCompete' }): CommandResult {
  if (cmd.type === 'ackCompete') { if (s.compete) delete s.compete.notice; return { ok: true }; }
  if (!COMPETE_LEVELS.includes(cmd.level)) return { ok: false, reason: '없는 경쟁 세기입니다.' };
  s.compete = { ...(s.compete ?? {}), level: cmd.level };
  delete s.compete.notice;
  return { ok: true };
}
/** 회사 기세(화면): 1이면 보통 */
export const formOf = (r: RivalState): number => r.form ?? 1;
