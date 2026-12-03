// 6.2.0 회사 성향(설계서 9.15): 장점만 있는 가산과 판마다 한 번 열리는 이정표(칭호·뉴스·평판). 수치는 config.trait
// 다른 계산(연구·개발·공장·위기·모터스포츠·고급 브랜드·세계 시장·직원)이 traitAdd로 읽는다. 성향이 없으면 0(결과가 6.1.0과 같다)
import { config } from '../config';
import { yearOf } from './time';
import type { CarState, GameEvent, TraitId } from './types';

const T = config.trait;
export type TraitKey = keyof typeof T.keys;
type Def = (typeof T.list)[keyof typeof T.list];
export const TRAITS = Object.keys(T.list) as Exclude<TraitId, 'none'>[];
export const traitDef = (id: Exclude<TraitId, 'none'>): Def => T.list[id];

/** 성향 가산(없으면 0). 예: 연구 속도 +10%면 0.1 */
/** 6.4.0 완공한 랜드마크의 같은 칸 가산(성향 가산에 더한다). 랜드마크가 없으면 0 */
export const landAdd = (s: Pick<CarState, 'land'>, k: TraitKey): number => { let v = 0; if (s.land) for (const d of config.landmark.list) if (s.land.b[d.id]?.left === 0) v += d.add[k] ?? 0; return v; };
/** 6.4.0 해외 플래그십 전시관: 그 권역 인지도 목표 가산 */
export const landRegionAw = (s: Pick<CarState, 'land'>, rid: string): number => { let v = 0; if (s.land) for (const d of config.landmark.list) { const b = s.land.b[d.id]; if (d.region && b?.left === 0 && b.region === rid) v += d.region.aw; } return v; };
/** 성향 가산 + 랜드마크 가산(6.4.0). 둘 다 없으면 0(결과가 6.1.0과 같다) */
export const traitAdd = (s: Pick<CarState, 'trait' | 'land'>, k: TraitKey): number => (s.trait ? ((T.list[s.trait.id].add as Partial<Record<TraitKey, number>>)[k] ?? 0) : 0) + (s.land ? landAdd(s, k) : 0);

/** 화면용 가산 한 줄: "+10%", "−3%", "+0.15점", "+4" */
export function addText(k: TraitKey, v: number): string {
  const u = T.keys[k].unit;
  return u === 'pct' ? `+${Math.round(v * 100)}%` : u === 'cut' ? `−${Math.round(v * 100)}%` : u === 'pp' ? `+${Math.round(v * 100)}%p` : u === 'pt' ? `+${v}점` : `+${v}`;
}
export const traitLines = (id: Exclude<TraitId, 'none'>): { label: string; text: string }[] =>
  (Object.entries(T.list[id].add) as [TraitKey, number][]).map(([k, v]) => ({ label: T.keys[k].label, text: addText(k, v) }));

/** 이정표가 재는 값 */
function measure(s: CarState, k: string): number {
  const gens = s.nameplates.flatMap((n) => n.generations);
  switch (k) {
    case 'research': return s.research.done.length;
    case 'future': return Object.values(s.future?.p ?? {}).reduce((a, p) => a + p.stage, 0);
    case 'review8': return gens.filter((g) => g.editions.length && g.reviewAvg >= 8).length;
    case 'sold': return gens.reduce((a, g) => a + g.totalSold, 0);
    case 'factory': return s.factory.level;
    case 'noRecall': return gens.some((g) => (g.recalls ?? 0) > 0) ? 0 : yearOf(s.week) - (s.start?.year ?? config.time.startYear);
    case 'motorWins': return (s.motor?.history ?? []).filter((h) => h.rank === 1).length;
    case 'luxSub': return (s.subs ?? []).filter((x) => x.lux).length;
    case 'luxTier': return Math.max(-1, ...(s.subs ?? []).map((x) => x.lux?.tier ?? -1));
    case 'regions': return s.world?.regions.length ?? 0;
    case 'ace': return s.staff.filter((x) => x.ability >= 90).length;
    case 'staff': return s.staff.length;
    default: return 0;
  }
}

const NEED: Record<string, (at: number) => string> = {
  research: (n) => `연구 ${n}건`, future: (n) => `미래 기술 과제 ${n}단계`, review8: (n) => `평론 8점 넘는 차 ${n}대`, sold: (n) => `누적 판매 ${n / 10000}만 대`,
  factory: (n) => `공장 ${n}등급`, noRecall: (n) => `창립 ${n}년 동안 리콜 0회`, motorWins: (n) => `모터스포츠 우승 ${n}회`, luxSub: () => '고급 브랜드 설립',
  luxTier: () => '고급 브랜드 최고급 격', regions: (n) => `해외 ${n}권역 진출`, ace: () => '능력 90 넘는 직원', staff: (n) => `직원 ${n}명`,
};

/** 월말: 새로 이룬 이정표(칭호·뉴스·평판). 평판 가산을 돌려준다(game.ts가 addRep) */
export function traitMonth(s: CarState, ev: GameEvent[]): { value: number; reason: string }[] {
  const t = s.trait;
  if (!t) return [];
  const out: { value: number; reason: string }[] = [];
  for (const m of T.list[t.id].miles) {
    if (t.got.includes(m.id) || measure(s, m.k) < m.at) continue;
    t.got.push(m.id);
    ev.push({ kind: 'news', category: 'other', text: `${s.companyName}: ${m.news} 칭호 「${m.title}」.` });
    out.push({ value: T.milestoneRep, reason: `칭호 「${m.title}」` });
  }
  return out;
}

/** 화면용: 이 판의 성향과 이정표 */
export function traitInfo(s: CarState): { id: TraitId; name: string; desc: string; lines: { label: string; text: string }[]; miles: { title: string; need: string; got: boolean; now: number; at: number }[]; canPick: boolean; notice: boolean } {
  const canPick = !!s.traitPick, notice = !!s.traitPick?.notice;
  if (!s.trait) return { id: 'none', name: '성향 없음', desc: '', lines: [], miles: [], canPick, notice };
  const d = T.list[s.trait.id];
  return { id: s.trait.id, name: d.name, desc: d.desc, lines: traitLines(s.trait.id), canPick, notice,
    miles: d.miles.map((m) => ({ title: m.title, need: NEED[m.k]?.(m.at) ?? '', got: s.trait!.got.includes(m.id), now: measure(s, m.k), at: m.at })) };
}

/** 성향 고르기(새 게임·옛 판 한 번) */
export function setTrait(s: CarState, id: TraitId): void {
  if (id === 'none') delete s.trait; else s.trait = { id, since: s.week, got: [] };
}
