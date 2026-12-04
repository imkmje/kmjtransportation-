// 7.2.0 라인업 로드맵: 앞으로 낼 차의 계획(이름·종류·차급·목표 연도·메모). 순수한 계획 도구라 돈·수요·평판·난수를 건드리지 않는다.
// 본사 항목은 개발을 시작하면 그 개발에 연결(pid)되고, 출시하면 세대(gen)가 남는다. 브랜드 자회사 항목은 그 브랜드의 개발·모델 이름으로 상태를 본다
import { config } from '../config';
import { BODIES } from '../data';
import { josa } from './josa';
import { yearOf } from './time';
import type { CarState, Command, CommandResult, Project, RoadmapFields, RoadmapItem, RoadmapState } from './types';

const R = config.roadmap;
const fail = (reason: string): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };

export type RmStatus = 'plan' | 'dev' | 'done' | 'gone';
/** 항목 상태: 계획 / 개발 중 / 출시 / 대상이 사라짐(차종·브랜드가 없음) */
export function rmStatus(s: CarState, it: RoadmapItem): RmStatus {
  if (it.sub !== undefined) {
    const sub = s.subs?.find((x) => x.id === it.sub);
    if (!sub) return 'gone';
    return sub.models.some((m) => m.name === it.name) ? 'done' : (sub.orders ?? []).some((o) => o.name === it.name) ? 'dev' : 'plan';
  }
  if (it.gen !== undefined) return 'done';
  if (it.pid !== undefined && s.projects.some((p) => p.id === it.pid)) return 'dev';
  if (it.kind === 'next' && !s.nameplates.some((n) => n.id === it.np && n.generations.length)) return 'gone';
  return 'plan';
}
/** 보이는 순서: 직접 정한 순서가 있으면 그대로, 아니면 목표 연도순(연도 미정은 뒤, 같으면 만든 순) */
export function rmList(s: CarState): RoadmapItem[] {
  const items = s.roadmap?.items ?? [];
  return s.roadmap?.manual ? [...items] : [...items].sort((a, b) => (a.year ?? 1e9) - (b.year ?? 1e9) || a.id - b.id);
}
/** 다음 세대 항목의 차종 이름(화면용, 없으면 '') */
export const rmName = (s: CarState, it: RoadmapItem): string => (it.kind === 'next' ? s.nameplates.find((n) => n.id === it.np)?.name ?? '' : it.name);

/** 이름 검사(새 차종·파생·브랜드): 기존 이름 규칙(빈 이름·nameMax자) + 판매 중인 차종·개발 중인 차·자회사 모델·다른 계획 항목과 겹치면 막는다(단종한 차종 이름은 새 차에도 쓸 수 있어 허용) */
export function rmNameError(s: CarState, name: string, self?: RoadmapItem): string | null {
  if (!name) return '이름을 입력하세요.';
  if ([...name].length > config.nameMax) return `이름은 ${config.nameMax}자까지 쓸 수 있습니다.`;
  const j = `「${name}」${josa(name, '은/는')}`;
  if ((s.roadmap?.items ?? []).some((x) => x !== self && x.kind !== 'next' && x.name === name && rmStatus(s, x) !== 'done')) return `${j} 로드맵에 이미 있는 이름입니다.`;
  if (s.nameplates.some((n) => n.name === name && n.generations.some((g) => g.status !== 'discontinued'))) return `${j} 판매 중인 차의 이름입니다.`;
  if (s.projects.some((p) => p.name === name && (p.kind === 'new' || (p.kind === 'derivative' && p.into === undefined)) && p.id !== self?.pid)) return `${j} 개발 중인 차의 이름입니다.`;
  if ((s.subs ?? []).some((x) => x.models.some((m) => m.name === name) || (x.orders ?? []).some((o) => o.name === name))) return `${j} 자회사 차의 이름입니다.`;
  return null;
}

/** 입력 값 검사·정리. 문제가 있으면 이유 */
function fieldsOf(s: CarState, c: RoadmapFields, self?: RoadmapItem): RoadmapFields | string {
  const kind = c.kind, y = yearOf(s.week);
  if (kind !== 'new' && kind !== 'next' && kind !== 'deriv') return '항목 종류는 새 차종·다음 세대·파생 모델 중에서 고르세요.';
  const out: RoadmapFields = { kind, name: '' };
  if (c.sub !== undefined && c.sub !== null) {
    const sub = s.subs?.find((x) => x.id === c.sub);
    if (!sub || !(sub.kind === 'premium' || sub.kind === 'value' || sub.kind === 'acquired')) // subs.ts isBrand와 같다
      return '차 이름을 직접 짓는 브랜드 자회사만 고를 수 있습니다.';
    if (kind !== 'new') return '브랜드 자회사 항목은 새 차종으로만 적을 수 있습니다.';
    out.sub = sub.id;
  }
  if (kind === 'next') {
    const n = s.nameplates.find((x) => x.id === c.np && x.generations.length);
    if (!n) return '다음 세대를 계획할 차종을 고르세요(출시한 차종만).';
    out.np = n.id;
  } else {
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    const same = self && self.kind !== 'next' && self.name === name;
    const ne = same && rmStatus(s, self) !== 'plan' ? null : rmNameError(s, name, self); // 개발을 시작한 항목은 같은 이름 그대로면 검사하지 않는다
    if (ne) return ne;
    out.name = name;
    if (kind === 'deriv' && c.np !== undefined && c.np !== null) { if (!s.nameplates.some((n) => n.id === c.np && n.generations.length)) return '바탕 차종을 찾을 수 없습니다.'; out.np = c.np; }
  }
  if (c.body !== undefined && c.body !== null && c.body !== '') { if (!BODIES.some((b) => b.id === c.body)) return '없는 차급입니다.'; out.body = c.body; }
  if (c.year !== undefined && c.year !== null) {
    if (!Number.isInteger(c.year) || c.year < config.time.startYear || c.year > y + R.yearsAhead) return `목표 연도는 ${y + R.yearsAhead}년까지 고를 수 있습니다.`;
    out.year = c.year;
  }
  const memo = typeof c.memo === 'string' ? c.memo.trim() : '';
  if ([...memo].length > R.memoMax) return `메모는 ${R.memoMax}자까지 쓸 수 있습니다.`;
  if (memo) out.memo = memo;
  if (c.mute) out.mute = true;
  return out;
}

const pick = (x: RoadmapFields): Partial<RoadmapItem> => ({ kind: x.kind, name: x.name, ...(x.np !== undefined ? { np: x.np } : {}), ...(x.body ? { body: x.body } : {}), ...(x.year !== undefined ? { year: x.year } : {}), ...(x.memo ? { memo: x.memo } : {}), ...(x.sub !== undefined ? { sub: x.sub } : {}), ...(x.mute ? { mute: true as const } : {}) });

export function roadmapCommand(s: CarState, cmd: Command): CommandResult | null {
  const rm = (): RoadmapState => (s.roadmap ??= { items: [], next: 1 });
  switch (cmd.type) {
    case 'roadmapAdd': {
      if ((s.roadmap?.items.length ?? 0) >= R.max) return fail(`로드맵 항목은 ${R.max}개까지 적을 수 있습니다. 끝난 항목을 지우세요.`);
      const f = fieldsOf(s, cmd); if (typeof f === 'string') return fail(f);
      const r = rm(); r.items.push({ id: r.next++, ...pick(f), made: yearOf(s.week) } as RoadmapItem);
      return OK;
    }
    case 'roadmapEdit': {
      const it = s.roadmap?.items.find((x) => x.id === cmd.id); if (!it) return fail('없는 로드맵 항목입니다.');
      const st = rmStatus(s, it);
      if (st !== 'plan' && (cmd.kind !== it.kind || (cmd.sub ?? undefined) !== it.sub || (it.kind === 'next' ? cmd.np !== it.np : (cmd.name ?? '').trim() !== it.name)))
        return fail('개발을 시작한 항목은 종류·이름·대상을 바꿀 수 없습니다(출시한 뒤에는 차 화면에서 이름을 바꿀 수 있습니다).');
      const f = fieldsOf(s, cmd, it); if (typeof f === 'string') return fail(f);
      for (const k of ['np', 'body', 'year', 'memo', 'sub', 'mute'] as const) delete it[k];
      Object.assign(it, pick(f));
      return OK;
    }
    case 'roadmapDel': {
      if (!s.roadmap?.items.some((x) => x.id === cmd.id)) return fail('없는 로드맵 항목입니다.');
      s.roadmap.items = s.roadmap.items.filter((x) => x.id !== cmd.id);
      return OK;
    }
    case 'roadmapMove': {
      const list = rmList(s), i = list.findIndex((x) => x.id === cmd.id), j = i + (cmd.dir === -1 ? -1 : 1);
      if (i < 0) return fail('없는 로드맵 항목입니다.');
      if (j < 0 || j >= list.length) return fail(cmd.dir === -1 ? '이미 맨 위입니다.' : '이미 맨 아래입니다.');
      [list[i], list[j]] = [list[j], list[i]];
      s.roadmap!.items = list; s.roadmap!.manual = true;
      return OK;
    }
    case 'roadmapSort': {
      if (!s.roadmap) return OK;
      delete s.roadmap.manual; s.roadmap.items = rmList(s);
      return OK;
    }
    default: return null;
  }
}

/** 개발을 시작하면(본사): 다음 세대(풀체인지·파생 차종의 다음 세대)는 그 차종의 계획 항목 중 목표 연도가 가장 이른 것, 새 차종·새 파생은 이름이 같은 계획 항목에 연결 */
export function rmStart(s: CarState, p: Project): void {
  if (!s.roadmap?.items.length) return;
  const next = p.kind === 'fullchange' ? p.targetId : p.kind === 'derivative' ? p.into : undefined;
  if (p.kind !== 'new' && p.kind !== 'derivative' && p.kind !== 'fullchange') return;
  const it = rmList(s).find((x) => x.sub === undefined && rmStatus(s, x) === 'plan' && (next !== undefined ? x.kind === 'next' && x.np === next : x.kind !== 'next' && x.name === p.name));
  if (it) it.pid = p.id;
}
/** 출시: 연결된 항목에 세대를 남긴다 */
export function rmLaunch(s: CarState, pid: number, genId: number): void {
  for (const it of s.roadmap?.items ?? []) if (it.pid === pid) { it.gen = genId; delete it.pid; }
}
/** 개발 취소: 항목은 계획으로 돌아간다 */
export function rmCancel(s: CarState, pid: number): void {
  for (const it of s.roadmap?.items ?? []) if (it.pid === pid) delete it.pid;
}
/** 목표 연도가 됐는데(지났는데) 아직 시작하지 않은 계획(알림을 끈 항목 제외) */
export const rmDue = (s: CarState): RoadmapItem[] => rmList(s).filter((x) => !x.mute && x.year !== undefined && x.year <= yearOf(s.week) && rmStatus(s, x) === 'plan');
/** 세대가 로드맵 계획으로 나온 것이면 그 항목(차 기록 한 줄용) */
export const rmOfGen = (s: CarState, genId: number): RoadmapItem | undefined => s.roadmap?.items.find((x) => x.gen === genId);
