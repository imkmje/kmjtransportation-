// 테스트 공용 도우미(테스트 파일이 아니라 직접 실행되지 않는다)
import { readFileSync } from 'node:fs';
import { config } from '../src/config';
import { Game, allGens } from '../src/sim/game';
import { BODIES, COMPAT, ERA_EVENTS, MARKET, POWERTRAINS, REGIONS, RIVALS, TECHS, VARIANTS, techById } from '../src/data';
import { REGION_IDS } from '../src/sim/world';
import type { Generation, ProjectSpec, RegionDef } from '../src/sim/types';

/** 테스트용: 기술을 연구 완료로 표시(선행 기술 포함, 이미 한 것은 건너뜀). ids를 빼면 반복 기술을 뺀 전부 */
export function grant(g: Game, ...ids: string[]): void {
  const add = (id: string) => { if (g.state.research.done.includes(id)) return; for (const q of techById(id).pre) add(q); g.state.research.done.push(id); };
  for (const id of ids.length ? ids : TECHS.filter((t) => !t.repeatable).map((t) => t.id)) add(id);
}

export const SPEC: ProjectSpec = { name: '테스트카', body: 'sedanS', segment: 'worker', powertrain: 'gasoline', tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1] };

export function ok(r: { ok: boolean; reason?: string }): void { if (!r.ok) throw new Error(r.reason); }

/** 개발을 시작해 시험 testWeeks주까지 진행한 게임 */
export function devReady(seed = 1, testWeeks = 2, spec: Partial<ProjectSpec> = {}): { g: Game; pid: number } {
  const g = Game.create({ difficulty: 'normal', seed });
  ok(g.command({ type: 'startProject', ...SPEC, ...spec }));
  const pid = g.state.projects[0].id;
  while (!g.state.projects[0].waiting && (g.state.projects[0].phase === 'design' || g.state.projects[0].testWeeks < testWeeks)) g.tick(); // 결함을 다 잡으면 출시 대기(시험 주가 더 늘지 않는다)
  return { g, pid };
}

/** 첫 차를 출시한 게임 */
export function launched(seed = 1, price = 1200, marketing = 1, testWeeks = 2): { g: Game; gen: Generation } {
  const { g, pid } = devReady(seed, testWeeks);
  ok(g.command({ type: 'launch', projectId: pid, price, marketing, color: 'red', wheels: 0 }));
  return { g, gen: allGens(g.state)[0] };
}

/** 다음 월말 정산까지 진행 */
export function toMonthEnd(g: Game): void { do g.tick(); while (g.state.week % 4 !== 0); }
/** 7.3.0: 새 공장 등급(국내 8~10·현지 4)을 잘라 7.2.1의 등급 표로 fn을 돌린다. 새 등급을 쓰지 않는 판은 임원의 새 등급 제안만 빼면 7.2.1과 같다는 확인용.
 *  7.5.0: 판매 법인 4등급도 자른다(임원의 판매 법인 4등급 제안이 보고에 남지 않게) */
export function oldTiers<T>(fn: () => T): T {
  const F = config.factory.levels, P = config.world.plant.levels, f = F.splice(7), p = P.splice(3), o = oldOffice(), b = oldBodies();
  try { return fn(); } finally { F.push(...f); P.push(...p); o(); b(); }
}
/** 7.8.0: 새 차체 6종(차체·연구·시장 칸·권역·경쟁사 칸·궁합)을 잘라 7.7.0의 표로 만든다. 되돌리는 함수를 돌려준다(키는 끝에 다시 붙어 자료 순서 그대로) */
export function oldBodies(): () => void {
  const NEW = config.rivals.bodies780, undo: (() => void)[] = [];
  undo.push(oldRegions()); // 7.10.0 권역 표를 먼저 7.9.0 것으로(아래에서 그 표의 새 차체 칸을 자른다)
  const cutKeys = (o: Record<string, unknown>) => { const kept = NEW.filter((k) => k in o).map((k) => [k, o[k]] as const); for (const [k] of kept) delete o[k]; undo.push(() => { for (const [k, v] of kept) o[k] = v; }); };
  const cutList = <T>(a: T[], drop: (x: T) => boolean) => { const kept = a.map((x, i) => [i, x] as const).filter(([, x]) => drop(x)); for (const [i] of [...kept].reverse()) a.splice(i, 1); undo.push(() => { for (const [i, x] of kept) a.splice(i, 0, x); }); };
  cutList(BODIES, (b) => NEW.includes(b.id));
  cutList(TECHS, (t) => t.effects.some((e) => e.type === 'body' && NEW.includes(e.id)));
  cutKeys(COMPAT);
  const M = MARKET.domestic; cutKeys(M.bodyShare); cutKeys(M.mix); if (M.trend) cutKeys(M.trend);
  for (const R of REGIONS) { cutKeys(R.bodyShare); for (const m of R.makers ?? []) { cutKeys(m.cells); cutKeys(m.models); } }
  for (const r of RIVALS) { cutKeys(r.cells); cutKeys(r.models); }
  const ids = (a: string[]) => cutList(a, (x) => NEW.includes(x)); // 차급 목록 설정(자회사 영역·시상식·모터스포츠·초고급차·모빌리티·거리 택시·판 조건·첫 모델 해시 칸)
  for (const k of Object.values(config.subs.kinds)) if ('bodies' in k && Array.isArray(k.bodies)) ids(k.bodies as string[]);
  for (const c of config.rivalry.awards.cats) if (c.bodies) ids(c.bodies);
  ids(config.motorsport.sports); for (const x of config.motorsport.series) ids(x.bodies);
  ids(config.special.halo.bodies); ids(config.special.shop.hqBodies);
  for (const b of config.mobility.biz) { ids(b.bodies); const gn = b.gain as { bodies?: string[] }; if (gn.bodies) ids(gn.bodies); }
  for (const e of ERA_EVENTS) cutList(e.effects, (x) => x.type === 'trend' && NEW.includes(x.id)); // SUV 붐의 크로스오버·오프로더
  for (const v of VARIANTS) ids(v.bodies);
  ids(config.street.taxiBodies); ids(config.scenario.bigBodies); ids(config.rivals.lateCells as string[]);
  undo.push(oldPts());
  return () => { for (const u of undo.reverse()) u(); };
}
/** 7.9.0: 새 동력 2종(LPG·플러그인 하이브리드)을 잘라 7.8.0의 표로 만든다: 동력 목록, LPG 연구, 플러그인 하이브리드 연구의 해금 효과(단계 효과는 그대로).
 *  나머지 자료(유행·권역 배수·점유 곡선·모빌리티·규제 목록)는 그 동력의 차가 있을 때만 읽혀 그대로 둔다. 되돌리는 함수를 돌려준다 */
export const NEW_PT = ['lpg', 'phev'];
export function oldPts(): () => void {
  const undo: (() => void)[] = [oldRegions()]; // 7.10.0 권역도 7.9.0 표로
  const cutList = <T>(a: T[], drop: (x: T) => boolean) => { const kept = a.map((x, i) => [i, x] as const).filter(([, x]) => drop(x)); for (const [i] of [...kept].reverse()) a.splice(i, 1); undo.push(() => { for (const [i, x] of kept) a.splice(i, 0, x); }); };
  cutList(POWERTRAINS, (p) => NEW_PT.includes(p.id));
  cutList(TECHS, (t) => t.effects.length > 0 && t.effects.every((e) => e.type === 'powertrain' && NEW_PT.includes(e.id)));
  for (const t of TECHS) cutList(t.effects, (e) => e.type === 'powertrain' && NEW_PT.includes(e.id));
  for (const e of ERA_EVENTS) for (const x of e.effects) if (x.type === 'regulation' && x.powertrains?.some((p) => NEW_PT.includes(p))) { // 유럽 내연기관 금지: 목록과 뉴스 문장(뉴스는 해시에 들어간다)
    const d = e as unknown as { start: string }, st = d.start; cutList(x.powertrains, (p) => NEW_PT.includes(p)); d.start = st.replaceAll('·LPG', ''); undo.push(() => { d.start = st; });
  }
  return () => { for (const u of undo.reverse()) u(); };
}
/** 7.9.0: 새 동력을 잘라 fn을 돌린다(7.8.0 해시 비교용) */
export function cut790<T>(fn: () => T): T { const b = oldPts(); try { return fn(); } finally { b(); } }
/** 7.5.0: 판매 법인 4등급만 자른다(7.4.0의 판매 법인 표). 되돌리는 함수를 돌려준다 */
export function oldOffice(): () => void {
  const O = config.world.office, C = config.world.capShare, cut = [O.cost.splice(3), O.upkeep.splice(3), O.hq.splice(3), O.rep.splice(3), O.aw.splice(4), O.rate.splice(4), C.splice(4)];
  return () => { O.cost.push(...cut[0]); O.upkeep.push(...cut[1]); O.hq.push(...cut[2]); O.rep.push(...cut[3]); O.aw.push(...cut[4]); O.rate.push(...cut[5]); C.push(...cut[6]); };
}
/** 7.8.0: 새 차체를 잘라 fn을 돌린다(7.7.0 해시 비교용) */
export function cut780<T>(fn: () => T): T { const b = oldBodies(); try { return fn(); } finally { b(); } }
/** 7.10.0: 해외 권역 표를 7.9.0 것(북미·유럽·신흥 시장, fixtures/regions-v790.json)으로 바꾼다. 경쟁사 권역 배수의 신흥 시장 값·모빌리티 권역 배수도 되돌린다.
 *  이미 옛 표면 아무것도 하지 않는다(겹쳐 불러도 된다). 되돌리는 함수를 돌려준다 */
export const EM790: Record<string, number> = { hyundae: 1.15, porty: 0.95, toyoda: 1.1, bmv: 0.85, hondi: 1.1, tesler: 0.8 };
export function oldRegions(): () => void {
  if (REGIONS.some((r) => r.id === 'em')) return () => {};
  const p2 = oldWorld2(); // 7.11.0 세계 시장 2부도 끈다(7.10.0 → 7.9.0 순서로 잘라 낸다)
  const now = REGIONS.splice(0), ids = REGION_IDS.splice(0), old = JSON.parse(readFileSync('car/tests/fixtures/regions-v790.json', 'utf8')) as RegionDef[], mob = config.mobility.regionMult;
  REGIONS.push(...old); REGION_IDS.push(...old.map((r) => r.id));
  for (const r of RIVALS) r.regions.em = EM790[r.id];
  mob.em = 0.5;
  return () => { REGIONS.splice(0, REGIONS.length, ...now); REGION_IDS.splice(0, REGION_IDS.length, ...ids); for (const r of RIVALS) delete r.regions.em; delete mob.em; p2(); };
}
/** 7.10.0: 새 권역을 잘라(7.9.0 권역 표로) fn을 돌린다(7.9.0 해시 비교용) */
export function cut7100<T>(fn: () => T): T { const b = oldRegions(); try { return fn(); } finally { b(); } }
/** 7.11.0: 세계 시장 확장 2부(합작 법인·현지 전략 모델·현지 연구소·권역 규제 목록·환율 흐름·판매 법인 이득 등급·유지비의 lateMult 제외·봇과 임원의 새 규칙)를 끈다. 되돌리는 함수를 돌려준다 */
export function oldWorld2(): () => void { const X = config.world.p2, was = X.on, r = oldRivals(); X.on = false; return () => { X.on = was; r(); }; } // 7.12.0 경쟁사 다양화·협력도 끈다(7.11.0 → 7.10.0 순서로 잘라 낸다)
/** 7.11.0: 2부를 끄고 fn을 돌린다(7.10.0 해시 비교용) */
export function cut7110<T>(fn: () => T): T { const b = oldWorld2(); try { return fn(); } finally { b(); } }
/** 7.12.0: 경쟁사 다양화(새 경쟁사 6곳·세력 곡선·본거지 현지 경쟁사·고친 모델 이름)와 경쟁사 협력을 끈다. 이미 잘랐으면 아무것도 하지 않는다. 되돌리는 함수를 돌려준다 */
export const RENAMED_7120: Record<string, Record<string, string>> = { porty: { sports: '머스탕' }, toyoda: { minivan: '시엔나', sedanC: '코로나도' } };
export const MAKER_RENAMED_7120: Record<string, Record<string, string>> = { jilio: { suv: '보유에', cuv: '싱유에', sedanL: '싱루이' }, protom: { van: '주아라' }, kodra: { pickup: '바르도' } };
export function oldRivals(): () => void {
  const B = config.rivals.base6 as readonly string[];
  if (RIVALS.every((r) => B.includes(r.id))) return () => {};
  const undo: (() => void)[] = [];
  const K = config.compete, kOn = K.on; K.on = false; undo.push(() => { K.on = kOn; }); // 7.13.0 경쟁 현실화도 끈다
  const kept = RIVALS.map((r, i) => [i, r] as const).filter(([, r]) => !B.includes(r.id));
  for (const [i] of [...kept].reverse()) RIVALS.splice(i, 1);
  undo.push(() => { for (const [i, r] of kept) RIVALS.splice(i, 0, r); });
  for (const r of RIVALS) {
    const p = r.power; if (p) { delete r.power; undo.push(() => { r.power = p; }); }
    for (const [b, n] of Object.entries(RENAMED_7120[r.id] ?? {})) { const now = r.models[b]; r.models[b] = n; undo.push(() => { r.models[b] = now; }); }
  }
  for (const R of REGIONS) for (const mk of R.makers ?? []) for (const [b, n] of Object.entries(MAKER_RENAMED_7120[mk.id] ?? {})) { const now = mk.models[b]; mk.models[b] = n; undo.push(() => { mk.models[b] = now; }); }
  for (const [sid, old] of [['rally', { porty: 80, toyoda: 78, bmv: 72, hyundae: 70, hondi: 62 }], ['formula', { bmv: 84, hondi: 80, toyoda: 78, porty: 74, hyundae: 66 }]] as const) { const x = config.motorsport.series.find((y) => y.id === sid)!, now = x.rivals; x.rivals = { ...old }; undo.push(() => { x.rivals = now; }); }
  const ind = REGIONS.find((r) => r.id === 'ind') as { tariff: number[]; priceMult: number } | undefined; if (ind) { const tf = ind.tariff, pm = ind.priceMult; ind.tariff = [0.6, 0.6, 0.45, 0.3, 0.18, 0.12, 0.1]; ind.priceMult = 0.9; undo.push(() => { ind.tariff = tf; ind.priceMult = pm; }); } // 7.12.0 인도권 관세·가격 배수
  const C = config.coop as { on: boolean } | undefined, was = C?.on; if (C) C.on = false; undo.push(() => { if (C) C.on = was!; });
  return () => { for (const u of undo.reverse()) u(); };
}
/** 7.13.0: 경쟁 현실화를 끄고(= 경쟁 세기 약함, 7.12.0 방식) fn을 돌린다(7.12.0 해시 비교용) */
export function cut7130<T>(fn: () => T): T { const K = config.compete, was = K.on; K.on = false; try { return fn(); } finally { K.on = was; } }
/** 7.12.0: 경쟁사 다양화·협력을 끄고 fn을 돌린다(7.11.0 해시 비교용) */
export function cut7120<T>(fn: () => T): T { const b = oldRivals(); try { return fn(); } finally { b(); } }
