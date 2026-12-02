// 6.0.1 박물관·연대기용 짧은 기록(형식 19). 판매·현금·평판 계산은 이 기록을 읽지 않는다(쓰기만 한다).
// 자회사 모델의 지난 세대, 모델별 누적 판매, 판매가 끝나면 사라지던 한정판·특별판, 뉴스가 밀리면 사라지던 격 변화·자회사 매각.
import { monthOf, yearOfMonth } from './time';
import type { ArchiveState, ArchLook, CarState, SubModel, Subsidiary } from './types';

/** 기록(처음 쓸 때 만든다). since: 이 달부터 기록이 남는다(6.0.1 전 저장을 변환한 판만 있음) */
export const archive = (s: CarState): ArchiveState => (s.archive ??= { gens: [], ltd: [], log: [], run: {} });
const runKey = (sub: Subsidiary, md: SubModel) => `${sub.id}:${md.body}`;
/** 이번 세대의 누적 판매(기록이 없는 세대 = 6.0.1 전 저장에서 이미 팔던 세대는 null) */
export const genSold = (s: CarState, sub: Subsidiary, md: SubModel): number | null => (md.start < (s.archive?.since ?? -Infinity) ? null : s.archive?.run[runKey(sub, md)] ?? 0);
/** 이달 판매를 모델 누적에 더한다 */
export const archRun = (s: CarState, sub: Subsidiary, md: SubModel, n: number): void => { if (n) { const r = archive(s).run, k = runKey(sub, md); r[k] = (r[k] ?? 0) + n; } };
/** 세대가 끝날 때(세대교체·단종·매각): 그 세대의 짧은 기록을 남기고 누적을 비운다. v: 그때 모습(subModelView) */
export function archSubGen(s: CarState, sub: Subsidiary, md: SubModel, v: { critic: number; powertrain: string; tier: number; paint: string; chassisSeed: number; faceSeed: number; face: { lamp: string; grille: string } | null }): void {
  const a = archive(s), m = monthOf(s.week), sold = genSold(s, sub, md), y0 = yearOfMonth(md.start), y1 = yearOfMonth(m);
  const aw = (md.awards ?? []).filter((x) => { const y = Number(x.slice(0, 4)); return y >= y0 && y < y1; });
  a.gens.push({ sid: sub.id, mk: sub.name, nm: md.name, bd: md.body, no: md.n + 1, f: md.start, t: m, sold, cr: Math.round(v.critic * 10) / 10, ...(aw.length ? { aw } : {}), lk: archLook(v) });
  delete a.run[runKey(sub, md)];
}
export const archLook = (v: { powertrain: string; tier: number; paint: string; chassisSeed: number; faceSeed: number; face: { lamp: string; grille: string } | null }): ArchLook =>
  ({ pt: v.powertrain, tier: v.tier, c: v.paint, cs: v.chassisSeed, fs: v.faceSeed, ...(v.face ? { f: [v.face.lamp, v.face.grille] as [string, string] } : {}) });
/** 한정판·특별판(판매가 끝나도 남긴다). k: motor 우승 기념 한정판(gid 바탕 본사 세대) · lux 고급 브랜드 특별판(lk 바탕 모델 모습) */
export const archLimited = (s: CarState, x: ArchiveState['ltd'][number]): void => { archive(s).ltd.push(x); };
/** 연대기 한 줄(뉴스가 밀려도 남긴다): 고급 브랜드 격 변화(t 새 격), 자회사 매각 */
export const archLog = (s: CarState, x: ArchiveState['log'][number]): void => { archive(s).log.push(x); };
