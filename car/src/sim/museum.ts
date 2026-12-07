// 6.0.0 차 박물관과 회사 연대기(설계서 9.13): 이미 있는 기록(차종·세대, 자회사 모델, 특별한 차, 모터스포츠, 명령 기록, 연 기록, 뉴스)을 읽기만 한다.
// 상태를 바꾸지 않으므로 균형은 그대로이고, 옛 저장도 남은 기록만큼 그대로 보인다. 6.0.1: 지워지던 것은 짧은 기록(s.archive, archive.ts)으로 남긴다.
import { config } from '../config';
import { bodyById, ERA_EVENTS, regionById } from '../data';
import { eraTimeline } from './events';
import { allGens } from './game';
import { genSold } from './archive';
import { josa } from './josa';
import { tierName } from './lux';
import { themeOf } from './special';
import { subModelView } from './subs';
import { monthOf, yearOfMonth } from './time';
import { venueText } from './unveil';
import type { ArchLook, CarState, Generation } from './types';

const MPY = config.time.monthsPerYear, WPM = config.time.weeksPerMonth;
export type MuseumGroup = 'hq' | 'brand' | 'special';
/** 박물관의 차 한 대. from·to: 출시·단종 연도(to null = 판매 중), months: 판 개월(모르면 null), sold: 누적 판매(기록이 없으면 null), best: 한 달 최고 판매와 그 달 */
export interface Exhibit {
  key: string; group: MuseumGroup; kind: 'gen' | 'sub' | 'concept' | 'halo' | 'limited';
  name: string; label: string; maker: string; body: string; bodyName: string; status: string;
  from: number; to: number | null; months: number | null; sold: number | null; review: number | null; awards: string[]; best: { v: number; m: number } | null; quote: string | null; tags: string[];
  genId?: number; nameplateId?: number; subId?: number; specialId?: number;
  look?: ArchLook; baseGenId?: number; // 6.0.1 기록으로 남은 차의 모습(자회사 지난 세대·특별판), 우승 기념 한정판의 바탕 세대
  unveil?: { size: string; where: string; pre: number; star: number | null; out: string | null; art: string | null }; // 7.0.0 공개 행사·첫 시승 기사
}
export interface MuseumRecord { key: string; label: string; exhibit: string; value: string }

const STATUS = { onSale: '판매 중', ending: '단종 예정', discontinued: '단종' } as const;
const motorName = (id: string) => config.motorsport.series.find((x) => x.id === id)?.name ?? id;

function genExhibit(s: CarState, g: Generation): Exhibit {
  const np = s.nameplates.find((n) => n.generations.includes(g))!, from = yearOfMonth(g.launchMonth), to = g.endMonth === null ? null : yearOfMonth(g.endMonth);
  let best: Exhibit['best'] = null;
  g.sales.forEach((v, i) => { if (v > 0 && (!best || v > best.v)) best = { v, m: g.launchMonth + i }; });
  const crit = [...(g.critiques ?? [])].sort((a, b) => b.score - a.score)[0];
  const raced = (s.motor?.history ?? []).filter((h) => h.car === np.name && h.year >= from && (to === null || h.year <= to)), wins = raced.filter((h) => h.rank === 1);
  const tags = [g.masterpiece ? '명차' : '', g.opus ? '수작' : '', np.baseOf !== undefined ? '파생 모델' : '',
    raced.length ? `모터스포츠 ${raced.length}시즌${wins.length ? ` · 우승 ${wins.length}회(${[...new Set(wins.map((h) => motorName(h.series)))].join('·')})` : ''}` : '',
    g.show ? `${config.unveil.sizes[g.show.lv].name} · 사전 계약 ${g.show.pre.toLocaleString('ko-KR')}대` : '', g.show?.star !== undefined ? `시승 별점 ${g.show.star.toFixed(1)}` : ''].filter(Boolean);
  const sh = g.show, unveil = sh ? { size: config.unveil.sizes[sh.lv].name, where: venueText(sh.venue, sh.region), pre: sh.pre, star: sh.star ?? null, out: sh.out ?? null, art: sh.art ?? null } : undefined;
  return { key: `g${g.id}`, group: 'hq', kind: 'gen', name: np.name, label: `${g.number}세대`, maker: s.companyName, body: g.body, bodyName: bodyById(g.body).name, status: STATUS[g.status],
    from, to, months: g.sales.length, sold: g.totalSold, review: g.reviewAvg, awards: [...(g.awards ?? [])], best, quote: g.editions[0]?.headline ?? crit?.text ?? null, tags, genId: g.id, nameplateId: np.id, ...(unveil ? { unveil } : {}) };
}

/** 지금까지 만든 모든 차(연대순). 콘셉트카·초고급차는 공개·완성한 것만. 6.0.1부터 자회사 모델의 지난 세대와 한정판·특별판도(그 전 저장은 기록이 없다) */
export function museumItems(s: CarState): Exhibit[] {
  const m = monthOf(s.week), out: Exhibit[] = allGens(s).filter((g) => g.editions.length).map((g) => genExhibit(s, g));
  for (const sub of [...(s.subs ?? [])].sort((a, b) => a.id - b.id)) for (const md of sub.models) {
    const v = subModelView(s, sub, md);
    out.push({ key: `s${sub.id}:${md.body}`, group: 'brand', kind: 'sub', name: md.name, label: `${v.number}세대`, maker: sub.name, body: md.body, bodyName: v.bodyName, status: '판매 중',
      from: v.year, to: null, months: Math.max(0, m - md.start), sold: genSold(s, sub, md), review: v.critic, awards: (md.awards ?? []).filter((a) => Number(a.slice(0, 4)) >= v.year), best: null, quote: null, tags: v.how === 'badge' && v.fromName ? [`본사 「${v.fromName}」 바탕`] : [], subId: sub.id });
  }
  for (const a of s.archive?.gens ?? []) out.push({ key: `a${a.sid}:${a.bd}:${a.f}`, group: 'brand', kind: 'sub', name: a.nm, label: `${a.no}세대`, maker: a.mk, body: a.bd, bodyName: bodyById(a.bd).name, status: STATUS.discontinued,
    from: yearOfMonth(a.f), to: yearOfMonth(a.t), months: Math.max(0, a.t - a.f), sold: a.sold, review: a.cr, awards: [...(a.aw ?? [])], best: null, quote: null, tags: [], look: a.lk });
  (s.archive?.ltd ?? []).forEach((l, i) => out.push({ key: `l${i}`, group: 'special', kind: 'limited', name: l.nm, label: l.k === 'motor' ? '우승 기념 한정판' : '고급 브랜드 특별판', maker: l.mk, body: l.bd, bodyName: bodyById(l.bd).name, status: '한정 판매',
    from: yearOfMonth(l.m), to: yearOfMonth(l.m), months: null, sold: l.u, review: null, awards: [], best: null, quote: null, tags: [`「${l.base}」 바탕`], ...(l.lk ? { look: l.lk } : {}), ...(l.gid !== undefined ? { baseGenId: l.gid } : {}) }));
  for (const c of s.special?.cars ?? []) {
    if (c.status === 'build') continue;
    const halo = c.kind === 'halo', y = yearOfMonth(c.done);
    out.push({ key: `x${c.id}`, group: 'special', kind: c.kind, name: c.name, label: halo ? '한정판 초고급차' : '콘셉트카', maker: c.brandName, body: c.body, bodyName: bodyById(c.body).name,
      status: halo ? (c.status === 'onSale' ? '인도 중' : '인도 끝') : '모터쇼 공개', from: y, to: halo && c.status === 'onSale' ? null : y, months: null, sold: halo ? c.sold ?? 0 : null, review: c.review ?? null, awards: [], best: null, quote: null,
      tags: [halo ? `${(c.units ?? 0).toLocaleString('ko-KR')}대 한정` : `${themeOf(c.theme).name} · ${config.special.concept.steps[c.step]}`, c.brand !== null ? `「${c.brandName}」 이름` : '', c.elite ? '직속 전담팀' : ''].filter(Boolean), specialId: c.id }); // 6.0.1 주제·예산, 한정 대수
  }
  const order = { gen: 0, sub: 1, halo: 2, limited: 3, concept: 4 };
  return out.sort((a, b) => a.from - b.from || order[a.kind] - order[b.kind] || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** 기록 보유 차: 기록으로 셀 수 있는 것만. 같으면 먼저 나온 차 */
export function museumRecords(s: CarState, items = museumItems(s)): MuseumRecord[] {
  const out: MuseumRecord[] = [], top = (key: string, label: string, val: (x: Exhibit) => number | null, fmt: (v: number) => string) => {
    let b: { x: Exhibit; v: number } | null = null;
    for (const x of items) { const v = val(x); if (v !== null && v > 0 && (!b || v > b.v)) b = { x, v }; }
    if (b) out.push({ key, label, exhibit: b.x.key, value: fmt(b.v) });
  };
  top('sold', '가장 많이 팔린 차', (x) => x.sold, (v) => `${v.toLocaleString('ko-KR')}대`);
  top('review', '평론이 가장 높았던 차', (x) => (x.kind === 'concept' ? null : x.review), (v) => (Math.round(v * 10) / 10).toFixed(1));
  top('long', '가장 오래 팔린 차', (x) => x.months, (v) => `${Math.floor(v / MPY) ? `${Math.floor(v / MPY)}년 ` : ''}${v % MPY ? `${v % MPY}개월` : ''}`.trim());
  top('awards', '상을 가장 많이 받은 차', (x) => x.awards.length, (v) => `${v}회`);
  { // 가장 오래 이어진 이름(세대 수): 그 이름의 마지막 세대로
    let b: { id: number; n: number; key: string } | null = null;
    for (const np of [...s.nameplates].sort((a, c) => a.id - c.id)) { const n = np.generations.filter((g) => g.editions.length).length; if (n >= 2 && (!b || n > b.n)) b = { id: np.id, n, key: `g${np.generations.at(-1)!.id}` }; }
    if (b) out.push({ key: 'gens', label: '가장 오래 이어진 이름', exhibit: b.key, value: `${b.n}세대` });
  }
  return out;
}

// ---------- 회사 연대기 ----------
/** 사건 한 줄: m 달, w 중요도(3 늘 보임 · 2 시대 사건·수상 · 1 신차·공장 등), text */
export interface ChronItem { m: number; w: 1 | 2 | 3; kind: string; text: string }
export interface ChronYear { year: number; top: ChronItem[]; more: ChronItem[] }

export function chronicle(s: CarState): ChronItem[] {
  const now = monthOf(s.week), out: ChronItem[] = [], add = (m: number, w: 1 | 2 | 3, kind: string, text: string) => { if (m <= now) out.push({ m, w, kind, text }); };
  const since = s.archive ? s.archive.since ?? -Infinity : Infinity; // 6.0.1 기록이 남기 시작한 달(새 판은 처음부터, 기록이 아직 없는 판은 뉴스로)
  const start = ((s.start?.year ?? config.time.startYear) - config.time.startYear) * MPY, cmds = s.history.map((h) => ({ m: Math.floor(h.week / WPM), c: h.cmd }));
  add(start, 3, 'found', `${s.companyName} 창립`);
  // 차: 첫 차, 새 이름, 세대교체, 명차·수작
  const gens = allGens(s).filter((g) => g.editions.length), npOf = (g: Generation) => s.nameplates.find((n) => n.generations.includes(g))!;
  const dupName = (np: { id: number; name: string }) => (s.nameplates.some((x) => x.id !== np.id && x.name === np.name) ? `${np.name}(${yearOfMonth(s.nameplates.find((x) => x.id === np.id)!.generations[0].launchMonth)}년부터)` : np.name); // 이름이 같은 차종이 둘 이상이면 첫 출시 연도를 붙인다
  gens.forEach((g, i) => {
    const np = npOf(g);
    if (i === 0) add(g.launchMonth, 3, 'first', `첫 차 「${np.name}」 출시`);
    else add(g.launchMonth, 1, 'car', g.number === 1 ? `새 차 「${np.name}」 출시(${bodyById(g.body).name})` : `「${dupName(np)}」 ${g.number}세대 출시`);
    if (g.opus) add(g.launchMonth, 2, 'opus', `「${dupName(np)}」 ${g.number}세대, 직속 전담팀의 수작`);
    if (g.show) { const sh = g.show; add(g.launchMonth, sh.lv >= 3 ? 2 : 1, 'unveil', `「${dupName(np)}」 ${g.number}세대 ${config.unveil.sizes[sh.lv].name}(${venueText(sh.venue, sh.region)}), 사전 계약 ${sh.pre.toLocaleString('ko-KR')}대`); // 7.0.0 공개 행사·첫 시승 기사
      if (sh.star !== undefined && sh.am !== undefined) add(sh.am, 1, 'unveil', `「${dupName(np)}」 ${g.number}세대 첫 시승 기사 별점 ${sh.star.toFixed(1)}(${sh.out})`); }
  });
  // 첫 흑자(연 기록, 없으면 장부)
  { const ys = new Map<number, number>();
    for (const [y, l] of Object.entries(s.years ?? {})) if (l.months > 0) ys.set(Number(y), l.profit);
    for (const e of s.ledger) if (!s.years?.[e.year]) ys.set(e.year, (ys.get(e.year) ?? 0) + e.profit);
    const y = [...ys].filter(([, p]) => p > 0).sort((a, b) => a[0] - b[0])[0];
    if (y) add(Math.min(now, (y[0] - config.time.startYear) * MPY + MPY - 1), 3, 'profit', `첫 흑자(${y[0]}년)`); }
  // 본사·공장·배터리 공장: 명령 기록의 횟수로 등급을 되짚는다
  { const up = cmds.filter((x) => x.c.type === 'upgradeHQ'); let lv = s.hqLevel - up.length;
    for (const x of up) { lv++; add(x.m, 3, 'hq', `본사 ${lv}등급 「${config.hq.levels[lv - 1]?.name ?? ''}」`); } }
  { const up = cmds.filter((x) => x.c.type === 'expandFactory'); let lv = s.factory.level + (s.factory.build ? 1 : 0) - up.length;
    for (const x of up) { lv++; add(x.m, 1, 'factory', `공장 ${lv}등급 증설 착수`); } }
  { const up = cmds.filter((x) => x.c.type === 'buildBatteryPlant'); let lv = s.batteryPlant.level + (s.batteryPlant.build ? 1 : 0) - up.length;
    for (const x of up) { lv++; add(x.m, 1, 'battery', lv === 1 ? '배터리 공장 건설 착수' : `배터리 공장 ${lv}등급 증설 착수`); } }
  // 해외: 진출(권역 기록), 판매 법인(7.5.0, 명령 기록의 횟수로 등급을 되짚는다. 4등급만 중요도 2), 현지 공장(명령 기록)
  for (const r of s.world?.regions ?? []) {
    add(r.since, 3, 'region', `${regionName(r.id)} 진출`);
    const up = cmds.filter((x) => x.c.type === 'investOffice' && x.c.region === r.id); let lv = r.office - up.length;
    for (const x of up) { lv++; add(x.m, lv >= config.world.office.cost.length ? 2 : 1, 'office', `${regionName(r.id)} 판매 법인 ${lv}등급`); }
  }
  { const n = new Map<string, number>();
    for (const x of cmds) if (x.c.type === 'buildPlant') { const k = x.c.region, lv = (n.get(k) ?? 0) + 1; n.set(k, lv); add(x.m, lv === 1 ? 2 : 1, 'plant', `${regionName(k)} 현지 공장 ${lv === 1 ? '건설' : `${lv}등급 증설`} 착수`); } }
  // 자회사: 설립·인수(지금 있는 곳은 자회사 기록, 판 곳은 명령 기록), 상장, 매각, 고급 브랜드 격(뉴스)
  { const subs = s.subs ?? [];
    for (const x of cmds) {
      if (x.c.type === 'foundSubsidiary') { const kind = x.c.kind, now1 = subs.find((y) => y.founded === x.m && y.kind === kind && !y.from); add(x.m, 3, 'sub', `자회사 「${now1?.name ?? (x.c.name?.trim() || config.subs.kinds[kind].name)}」 설립(${config.subs.kinds[kind].name})`); }
      else if (x.c.type === 'acquireRival') { const id = x.c.rivalId; add(x.m, 3, 'sub', `경쟁사 「${s.rivals.find((r) => r.id === id)?.name ?? id}」 인수`); }
      else if (x.c.type === 'sellSubsidiary' && x.m < since) { const nm = newsAt(s, x.m, /자회사 「(.+?)」.*매각했습니다/); add(x.m, 2, 'sub', nm ? `자회사 「${nm}」 매각` : '자회사 매각'); } // 6.0.1 전 판: 뉴스에 남은 만큼
    }
    for (const x of subs) if (x.listedMonth !== undefined) add(x.listedMonth, 3, 'ipo', `「${x.name}」 상장`); }
  for (const n of s.events.news) { const r = /^「(.+?)」의 브랜드 격이 (.+?)(?:으로|로) 올랐습니다/.exec(n.text), nm = Math.floor(n.week / WPM); if (r && nm < since) add(nm, 3, 'lux', `「${r[1]}」 브랜드 격이 ${r[2]}${josa(r[2], '으로/로')} 오름`); } // 6.0.1 전 판: 뉴스가 남아 있는 만큼(최근 config.events.newsMax건)
  for (const l of s.archive?.log ?? []) { // 6.0.1 지워지지 않는 기록
    if (l.k === 'sell') add(l.m, 2, 'sub', `자회사 「${l.nm}」 매각`);
    else if (l.k === 'crisis' || l.k === 'rival') add(l.m, l.k === 'crisis' ? 2 : 1, l.k, l.nm); // 6.1.0 위기 사건(고른 대응)·경쟁사 사건
    else if (l.k === 'mob') add(l.m, 2, 'mob', l.nm); // 6.3.0 모빌리티 진출·철수
    else if (l.k === 'land') add(l.m, 3, 'land', l.nm); // 6.4.0 랜드마크 완공
    else { const tn = tierName(l.t ?? 0); add(l.m, l.up ? 3 : 2, 'lux', `「${l.nm}」 브랜드 격이 ${tn}${josa(tn, '으로/로')} ${l.up ? '오름' : '내려감'}`); }
  }
  for (const l of s.nemesis?.log ?? []) add(l.m, l.k === 'pick' || ((l.k === 'year' || l.k === 'bid') && l.text.includes(' 승')) ? 2 : 1, 'nemesis', `숙적 · ${l.k === 'pick' || l.k === 'end' ? l.text.split('. ')[0] + '.' : l.text}`); // 7.1.0 숙적 지목·끝·맞대결
  for (const l of s.archive?.ltd ?? []) add(l.m, 1, 'limited', l.k === 'motor' ? `우승 기념 한정판 「${l.nm}」 ${l.u.toLocaleString('ko-KR')}대` : `「${l.mk}」 특별판 「${l.nm}」 ${l.u.toLocaleString('ko-KR')}대`);
  // 수상: 본사 차는 세대 기록(지우지 않음), 자회사는 시상식 기록. 한 해 같은 차의 상은 한 줄로
  { const aw = new Map<string, { y: number; car: string; names: string[] }>(), put = (y: number, car: string, name: string) => { const k = `${y}|${car}`; const a = aw.get(k) ?? { y, car, names: [] }; a.names.push(name); aw.set(k, a); };
    for (const g of gens) for (const a of g.awards ?? []) { const r = /^(\d+)년 (.+)$/.exec(a); if (r) put(Number(r[1]), `「${dupName(npOf(g))}」`, r[2]); }
    for (const a of s.rivalry?.awards ?? []) if (a.who === 'sub') put(a.year, `${a.company} 「${a.car}」`, a.name);
    for (const a of aw.values()) add((a.y - config.time.startYear) * MPY + MPY - 1, a.names.includes('올해의 차') ? 3 : 2, 'award', `${a.car} ${a.names.join('·')}${a.names.length >= 3 ? `(${a.names.length}관왕)` : ''}`); }
  // 모터스포츠 우승(시즌 끝 = 그해 12월)
  for (const h of s.motor?.history ?? []) if (h.rank === 1) add((h.year - config.time.startYear) * MPY + MPY - 1, 3, 'motor', `${motorName(h.series)} 종합 우승(「${h.car}」)`);
  // 미래 기술 단계 완료
  for (const p of config.future.projects) { const f = s.future?.p[p.id]; f?.doneAt.forEach((m, i) => add(m, i === p.stages.length - 1 ? 3 : 2, 'future', `${p.name} ${i + 1}단계 「${p.stages[i].name}」 완료${f.first[i] ? '(세계 최초)' : ''}`)); }
  // 콘셉트카·초고급차
  for (const c of s.special?.cars ?? []) if (c.status !== 'build') add(c.done, 3, 'special', c.kind === 'concept' ? `콘셉트카 「${c.name}」 모터쇼 공개` : `한정판 초고급차 「${c.name}」 완성`);
  // 본사 누적 판매 이정표(세대 월별 판매의 합)
  { const per = new Map<number, number>();
    for (const g of gens) g.sales.forEach((v, i) => per.set(g.launchMonth + i, (per.get(g.launchMonth + i) ?? 0) + v));
    let sum = 0, k = 0; const ms = config.museum.milestones;
    for (const [m, v] of [...per].sort((a, b) => a[0] - b[0])) { sum += v; while (k < ms.length && sum >= ms[k]) { add(m, 3, 'sold', `본사 누적 판매 ${milestoneText(ms[k])} 돌파`); k++; } } }
  // 시대 사건(창립 뒤 시작한 것)
  for (const sp of eraTimeline(s.seed)) if (sp.start >= start) add(sp.start, 2, 'era', `시대 사건: ${ERA_EVENTS[sp.index].name}`);
  return out.sort((a, b) => a.m - b.m || b.w - a.w);
}

/** 연도별(최근 해가 앞). 한 해에 show건까지는 중요한 순으로 바로 보이고 나머지는 펼치기(각각 달 순서) */
export function chronicleYears(s: CarState, items = chronicle(s), show = config.museum.show): ChronYear[] {
  const by = new Map<number, ChronItem[]>();
  for (const x of items) { const y = yearOfMonth(x.m); by.set(y, [...(by.get(y) ?? []), x]); }
  return [...by].sort((a, b) => b[0] - a[0]).map(([year, xs]) => {
    const pick = new Set([...xs].sort((a, b) => b.w - a.w || a.m - b.m).slice(0, show));
    return { year, top: xs.filter((x) => pick.has(x)), more: xs.filter((x) => !pick.has(x)) };
  });
}

const regionName = (id: string): string => regionById(id).name;
const milestoneText = (n: number): string => (n >= 1e8 ? `${n / 1e8}억 대` : n >= 1e4 ? `${(n / 1e4).toLocaleString('ko-KR')}만 대` : `${n}대`);
/** 그달 뉴스에서 이름 하나(없으면 null) */
function newsAt(s: CarState, m: number, re: RegExp): string | null {
  for (const n of s.events.news) if (Math.floor(n.week / WPM) === m) { const r = re.exec(n.text); if (r) return r[1]; }
  return null;
}

/** 6.0.1 전에 저장한 판을 이어 하는가(그 전의 자회사 지난 세대·한정판·격 변화 기록이 없다) */
export const archiveFrom = (s: CarState): number | null => s.archive?.since ?? null;
