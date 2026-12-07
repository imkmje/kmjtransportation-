// 6.4.0 랜드마크(설계서 9.17): 본사와 따로 짓는 상징 건물. 한 번에 한 곳 공사, 건설비는 공사 기간에 나눠 월 결산에서 낸다.
// 완공하면 평판(한 번 + 해마다)과 건물마다 다른 지속 이득. 이득은 성향과 같은 칸(traitAdd)에 더해 다른 계산이 읽는다(trait.ts landAdd).
// 실패·무작위·철거 없음. 현금이 모자라면 그달 공사를 쉴 뿐이다. 쓰지 않은 판(s.land 없음, 위임 꺼짐)은 아무것도 바뀌지 않는다. 수치는 config.landmark
import { config } from '../config';
import { archLog } from './archive';
import { addNews } from './events';
import { addReport, delegationOn, monthlyFixed } from './execs';
import { josa } from './josa';
import { scenRules } from './start';
import { monthOf, yearOf } from './time';
import { addText, type TraitKey } from './trait';
import { openRegions, regionName } from './world';
import { won } from './won';
import type { CarState, CommandResult, GameEvent, LandState } from './types';

const L = config.landmark;
export type LandDef = typeof L.list[number];
export const LAND = L.list;
export const landById = (id: string): LandDef | undefined => L.list.find((d) => d.id === id);
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const landState = (s: CarState): LandState => (s.land ??= { b: {}, spent: 0 });
/** 위임: 기획 임원 '랜드마크 자동 건설' */
export const landDelegated = (s: CarState): boolean => delegationOn(s, 'product', 'autoLandmark');
/** 공사 중인 랜드마크 ID(없으면 null) */
export const landBuilding = (s: CarState): string | null => LAND.find((d) => (s.land?.b[d.id]?.left ?? 0) > 0)?.id ?? null;
/** 달마다 낼 공사비(마지막 달은 남은 몫) */
const payOf = (d: LandDef, paid: number): number => Math.min(d.cost - paid, d.cost / d.months);
/** 해외 플래그십 전시관을 지을 수 있는 권역: 판매 법인이 있는 해외 권역 */
export const landRegions = (s: CarState): string[] => (scenRules(s).includes('noExport') ? [] : openRegions(s).filter((r) => r.office >= 1).map((r) => r.id));

/** 착공할 수 없는 이유(지을 수 있으면 null). 지었거나 짓는 중이면 그 이유 */
export function landOpenError(s: CarState, id: string): string | null {
  const d = landById(id); if (!d) return '없는 랜드마크입니다.';
  if (!L.on) return '랜드마크가 꺼져 있습니다.';
  const b = s.land?.b[id];
  if (b) return b.left > 0 ? '공사 중입니다.' : '이미 지었습니다.';
  const o = d.open;
  if (yearOf(s.week) < o.year) return `${o.year}년부터 지을 수 있습니다.`;
  if (s.hqLevel < o.hq) return `본사 ${o.hq}등급(${config.hq.levels[o.hq - 1].name})부터 지을 수 있습니다.`;
  if (s.reputation < o.rep) return `평판 ${o.rep} 이상이어야 합니다(지금 ${Math.floor(s.reputation)}).`;
  if (d.region && !landRegions(s).length) return scenRules(s).includes('noExport') ? `${config.scenario.ruleText.noExport}. 해외 전시관도 지을 수 없습니다.` : '판매 법인이 있는 해외 권역이 있어야 합니다(세계 화면에서 투자).';
  const cur = landBuilding(s);
  if (cur) return `「${landById(cur)!.name}」 공사가 끝나야 착공할 수 있습니다(한 번에 한 곳).`;
  return null;
}

export function landCommand(s: CarState, cmd: { type: string; id?: string; region?: string }): CommandResult | null {
  if (cmd.type !== 'landBuild') return null;
  const d = landById(cmd.id ?? ''); if (!d) return fail('없는 랜드마크입니다.');
  const err = landOpenError(s, d.id); if (err) return fail(err);
  if (d.region && !landRegions(s).includes(cmd.region ?? '')) return fail('전시관을 지을 권역을 고르세요(판매 법인이 있는 해외 권역).');
  const room = s.cash - s.pendingDev - monthlyFixed(s) * L.reserveMonths;
  if (room < d.cost / d.months) return fail(`첫 달 공사비 ${won(d.cost / d.months)}${josa(won(d.cost / d.months), '을/를')} 내면 운영비 ${L.reserveMonths}개월 치가 남지 않습니다.`);
  start(s, d, cmd.region, 'user');
  return { ok: true };
}
function start(s: CarState, d: LandDef, region: string | undefined, by: 'user' | 'auto'): void {
  landState(s).b[d.id] = { since: monthOf(s.week), left: d.months, paid: 0, by, ...(d.region && region ? { region } : {}) };
}
const fullName = (s: CarState, id: string): string => { const d = landById(id)!, r = s.land?.b[id]?.region; return r ? `${regionName(r)} ${d.name}` : d.name; };

export interface LandMonthOut { spend: number; rep: { value: number; reason: string }[] }
/** 월 결산(다른 지출을 다 센 뒤): 위임 착공(1월), 공사비(현금 보호), 완공, 유지비, 평판. avail: 이 지출 전 결산 뒤 현금 */
export function landMonth(s: CarState, ev: GameEvent[], m: number, avail: number): LandMonthOut {
  const out: LandMonthOut = { spend: 0, rep: [] }, room = () => avail - out.spend - monthlyFixed(s) * L.reserveMonths;
  if (landDelegated(s) && m % config.time.monthsPerYear === 0 && !landBuilding(s)) autoPlan(s, room());
  const st = s.land; if (!st) return out;
  for (const d of LAND) { // 유지비·해마다 평판·권역 평판은 지난달까지 완공한 곳만
    const b = st.b[d.id]; if (!b || b.left > 0 || b.done === m) continue;
    out.spend += d.upkeep;
    if (d.repYear) out.rep.push({ value: d.repYear / config.time.monthsPerYear, reason: `랜드마크 「${d.name}」` });
    const r = d.region && b.region ? s.world?.regions.find((x) => x.id === b.region) : undefined;
    if (r && d.region) { r.rep += d.region.rep / config.time.monthsPerYear; if (r.rh?.length) r.rh[r.rh.length - 1] += d.region.rep / config.time.monthsPerYear; } // 7.6.0 '지난 12개월'에도 센다
  }
  for (const d of LAND) {
    const b = st.b[d.id]; if (!b || b.left <= 0) continue;
    const pay = payOf(d, b.paid);
    if (pay > room()) { // 현금 보호: 그달 공사를 쉰다(진척 없음)
      if (!b.hold) note(s, ev, b, `[랜드마크] 현금을 지키려고 「${fullName(s, d.id)}」 공사를 쉽니다(운영비 ${L.reserveMonths}개월 치는 남깁니다). 현금이 회복되면 다시 짓습니다.`);
      b.hold = true; continue;
    }
    if (b.hold) { delete b.hold; addNews(s, ev, `[랜드마크] 현금이 회복되어 「${fullName(s, d.id)}」 공사를 다시 시작했습니다.`, 'other', 'news', undefined, 'finance'); }
    out.spend += pay; b.paid += pay; b.left--;
    if (b.left === 0) {
      b.done = m;
      out.rep.push({ value: d.rep, reason: `랜드마크 「${d.name}」 완공` });
      const text = `[랜드마크] 「${fullName(s, d.id)}」${josa(d.name, '이/가')} 완공됐습니다. ${gainLines(d).map((x) => `${x.label} ${x.text}`).join(', ')}. 월 유지비 ${won(d.upkeep)}.`;
      addNews(s, ev, text, 'other', 'news', undefined, 'factory');
      if (b.by === 'auto') addReport(s, 'product', 'autoLandmark', text, [`누적 공사비 ${won(b.paid)}`], { tab: 'company', sub: 'land' }, true);
      archLog(s, { m, k: 'land', nm: `랜드마크 「${fullName(s, d.id)}」 완공` });
    }
  }
  st.spent += out.spend;
  return out;
}
/** 위임 중이면 보고함에도 남긴다 */
const note = (s: CarState, ev: GameEvent[], b: { by: 'user' | 'auto' }, text: string) => { addNews(s, ev, text, 'other', 'news', undefined, 'finance'); if (landDelegated(s) || b.by === 'auto') addReport(s, 'product', 'autoLandmark', text, [`현금 ${won(s.cash)}`], { tab: 'company', sub: 'land' }, true); };

/** 위임: 싼 것부터 건설비가 room × auto.share 안이면 하나 착공. 플래그십은 지난달 판매가 가장 많은 판매 법인 권역 */
function autoPlan(s: CarState, room: number): void {
  const cap = Math.max(0, room) * L.auto.share;
  const d = [...LAND].filter((x) => !landOpenError(s, x.id) && x.cost <= cap).sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1))[0];
  if (!d) return;
  const region = d.region ? landRegions(s).map((id) => s.world!.regions.find((r) => r.id === id)!).sort((a, b) => b.sold - a.sold || (a.id < b.id ? -1 : 1))[0].id : undefined;
  start(s, d, region, 'auto');
  addReport(s, 'product', 'autoLandmark', `랜드마크 「${region ? `${regionName(region)} ` : ''}${d.name}」${josa(d.name, '을/를')} 착공했습니다. 건설비 ${won(d.cost)}${josa(won(d.cost), '을/를')} ${d.months}개월에 나눠 냅니다. 건설비가 현금 여유의 ${Math.round(L.auto.share * 100)}% 안인 것 가운데 가장 싼 것을 골랐습니다.`, [`현금 ${won(s.cash)}`], { tab: 'company', sub: 'land' }, true);
}

// ---------- 화면용 ----------
/** 이득 줄: 성향과 같은 칸은 그 단위로, 평판·권역은 따로 */
export function gainLines(d: LandDef): { label: string; text: string }[] {
  const out = (Object.entries(d.add) as [TraitKey, number][]).map(([k, v]) => ({ label: config.trait.keys[k].label, text: addText(k, v) }));
  if (d.region) out.push({ label: '고른 권역 인지도 목표', text: `+${Math.round(d.region.aw * 100)}%p` }, { label: '고른 권역 평판', text: `해마다 +${d.region.rep}` });
  out.push({ label: '평판', text: `완공 때 +${d.rep}, 해마다 +${d.repYear}` });
  return out;
}
export function landInfo(s: CarState) {
  const m = monthOf(s.week), cur = landBuilding(s);
  const rows = LAND.map((d) => {
    const b = s.land?.b[d.id], why = landOpenError(s, d.id);
    const status: 'locked' | 'open' | 'building' | 'done' = b ? (b.left > 0 ? 'building' : 'done') : why ? 'locked' : 'open';
    return {
      id: d.id, name: d.name, desc: d.desc, status, why: status === 'locked' ? why : null, open: d.open, cost: d.cost, months: d.months, upkeep: d.upkeep, monthPay: d.cost / d.months,
      gains: gainLines(d), region: b?.region ?? null, regionName: b?.region ? regionName(b.region) : null, needRegion: !!d.region,
      left: b?.left ?? null, paid: b?.paid ?? 0, hold: !!b?.hold, since: b?.since ?? null, done: b?.done ?? null, by: b?.by ?? null,
    };
  });
  return {
    on: L.on, delegated: landDelegated(s), rows, building: cur, reserveMonths: L.reserveMonths, autoShare: L.auto.share,
    built: rows.filter((r) => r.status === 'done').length, upkeep: rows.reduce((a, r) => a + (r.status === 'done' && r.done !== m ? r.upkeep : 0), 0), spent: s.land?.spent ?? 0,
    regions: landRegions(s).map((id) => ({ id, name: regionName(id) })),
  };
}
