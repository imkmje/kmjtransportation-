// 6.0.0 차 박물관·회사 연대기(설계서 9.13): 만든 차를 빠짐없이 담는지, 기록 보유 차, 연대기 사건(새로 생기는 일·옛 저장에서 되살림),
// 기록을 읽기만 하는지(균형 변화 0: 같은 시드의 봇이 5.9.0과 현금·평판·판매가 같다), 결정론
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { Game, SAVE_VERSION, allGens } from '../src/sim/game';
import { steadyExec } from '../src/sim/bots';
import { chronicle, chronicleYears, museumItems, museumRecords } from '../src/sim/museum';
import { monthOf } from '../src/sim/time';
import type { CarState } from '../src/sim/types';
import { cut780, ok, toMonthEnd } from './util';

vi.setConfig({ testTimeout: 180_000 });
const raw = (v: number | string) => JSON.parse(readFileSync(`car/tests/fixtures/save-v${v}.json`, 'utf8')) as CarState;
const load = (v: number | string = 17) => Game.fromJSON(raw(v));
const texts = (s: CarState) => chronicle(s).map((x) => x.text);

describe('6.0.0 차 박물관', () => {
  it('만든 차를 빠짐없이: 본사 모든 세대(단종·옛 세대 포함), 자회사·인수 브랜드 모델, 공개·완성한 특별한 차', () => {
    const g = load(), s = g.state, items = museumItems(s), keys = new Set(items.map((x) => x.key));
    const gens = allGens(s).filter((x) => x.editions.length);
    expect(gens.some((x) => x.status === 'discontinued')).toBe(true);
    for (const x of gens) expect(keys.has(`g${x.id}`)).toBe(true);
    for (const sub of s.subs!) for (const md of sub.models) expect(keys.has(`s${sub.id}:${md.body}`)).toBe(true);
    expect(items.length).toBe(gens.length + s.subs!.reduce((a, x) => a + x.models.length, 0));
    expect(items.filter((x) => x.group === 'brand').every((x) => x.sold === null)).toBe(true); // 자회사 모델은 모델별 누적 판매 기록이 없다
    // 연대순, 갈래·차급 값
    for (let i = 1; i < items.length; i++) expect(items[i].from).toBeGreaterThanOrEqual(items[i - 1].from);
    const a = items.find((x) => x.key === `g${gens[0].id}`)!;
    expect(a).toMatchObject({ group: 'hq', kind: 'gen', name: s.nameplates.find((n) => n.generations.includes(gens[0]))!.name, from: 1970, sold: gens[0].totalSold, review: gens[0].reviewAvg, months: gens[0].sales.length });
    expect(a.to).toBe(1974);
    // 콘셉트카: 만드는 중에는 없고 공개하면 들어온다
    ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'future', step: 0 }));
    expect(museumItems(g.state).some((x) => x.group === 'special')).toBe(false);
    for (let i = 0; i < 20 && g.state.special!.cars[0].status === 'build'; i++) toMonthEnd(g);
    const c = g.state.special!.cars[0], x = museumItems(g.state).find((y) => y.key === `x${c.id}`)!;
    expect(x).toMatchObject({ group: 'special', kind: 'concept', name: c.name, body: 'sedanL', status: '모터쇼 공개' });
  });

  it('기록 보유 차: 가장 많이 팔린 차·평론·판매 기간·수상·세대 수(같으면 먼저 나온 차)', () => {
    const s = load().state, items = museumItems(s), R = Object.fromEntries(museumRecords(s, items).map((r) => [r.key, r]));
    const gens = allGens(s).filter((x) => x.editions.length);
    const most = [...gens].sort((a, b) => b.totalSold - a.totalSold || a.launchMonth - b.launchMonth)[0];
    expect(R.sold.exhibit).toBe(`g${most.id}`); expect(R.sold.value).toBe(`${most.totalSold.toLocaleString('ko-KR')}대`);
    const rv = Math.max(...items.filter((x) => x.kind !== 'concept' && x.review !== null).map((x) => x.review!));
    expect(items.find((x) => x.key === R.review.exhibit)!.review).toBe(rv);
    expect(items.find((x) => x.key === R.review.exhibit)).toBe(items.find((x) => x.review === rv)); // 같으면 먼저(목록 앞) 나온 차
    expect(items.find((x) => x.key === R.long.exhibit)!.months).toBe(Math.max(...items.map((x) => x.months ?? 0)));
    expect(items.find((x) => x.key === R.awards.exhibit)!.awards.length).toBe(Math.max(...items.map((x) => x.awards.length)));
    const np = s.nameplates.reduce((b, n) => (n.generations.length > b.generations.length ? n : b));
    expect(R.gens.value).toBe(`${np.generations.length}세대`);
    // 차가 없는 새 게임은 기록이 없다
    expect(museumRecords(Game.create({ seed: 3 }).state)).toEqual([]);
  });
});

describe('6.0.0 회사 연대기', () => {
  it('옛 저장(형식 8, 1994년 판)에서 되살린다: 창립·첫 차·첫 흑자·본사 등급·공장·누적 판매 이정표·시대 사건', () => {
    const s = load(8).state, t = texts(s);
    expect(t).toContain(`${s.companyName} 창립`);
    expect(t.some((x) => x.startsWith('첫 차 「'))).toBe(true);
    expect(t.some((x) => x.startsWith('첫 흑자('))).toBe(true);
    for (let lv = 2; lv <= s.hqLevel; lv++) expect(t.some((x) => x.startsWith(`본사 ${lv}등급 「${config.hq.levels[lv - 1].name}」`))).toBe(true);
    expect(t.filter((x) => x.startsWith('공장 ')).length).toBeGreaterThan(0);
    expect(t).toContain('본사 누적 판매 100만 대 돌파');
    expect(t.some((x) => x.startsWith('시대 사건: '))).toBe(true);
    expect(chronicle(s).every((x) => x.m <= monthOf(s.week))).toBe(true);
  });

  it('형식 8~17 저장이 모두 열리고 박물관·연대기가 만들어진 뒤 이어 돌아간다(상태는 그대로)', () => {
    for (let v = 8; v <= 17; v++) {
      const g = load(v), before = JSON.stringify(g.state);
      expect(g.state.saveVersion).toBe(SAVE_VERSION); expect(SAVE_VERSION).toBe(28);
      expect(museumItems(g.state).length).toBeGreaterThan(0); expect(chronicle(g.state).length).toBeGreaterThan(0);
      chronicleYears(g.state); museumRecords(g.state);
      expect(JSON.stringify(g.state)).toBe(before); // 읽기만 한다
      toMonthEnd(g); expect(g.state.status).toBe('playing');
    }
  });

  it('형식 17 판(2006년): 해외 진출·자회사 설립·경쟁사 인수·수상(한 해 같은 차는 한 줄)', () => {
    const s = load(17).state, t = texts(s);
    expect(t.filter((x) => x.endsWith(' 진출')).length).toBe(s.world!.regions.length);
    expect(t.some((x) => x.startsWith('경쟁사 「') && x.endsWith('」 인수'))).toBe(true);
    const aw = chronicle(s).filter((x) => x.kind === 'award');
    expect(aw.length).toBeGreaterThan(0);
    expect(new Set(aw.map((x) => `${x.m}|${x.text.slice(0, x.text.lastIndexOf('」') + 1)}`)).size).toBe(aw.length); // 같은 해·같은 차는 한 줄
    expect(aw.some((x) => x.text.includes('관왕') && x.w === 3)).toBe(true);
  });

  it('앞으로 생기는 일: 본사 승급·해외 진출·자회사 설립·콘셉트카 공개가 그달 연대기에 들어간다', () => {
    const g = load(17), s = g.state; s.cash = 5e9; s.reputation = 400;
    const m = monthOf(s.week);
    ok(g.command({ type: 'upgradeHQ' }));
    ok(g.command({ type: 'foundSubsidiary', kind: 'value', name: '연대기 모터스' }));
    ok(g.command({ type: 'startConcept', body: 'sedanL', theme: 'tech', step: 0 }));
    let t = chronicle(s).filter((x) => x.m === m).map((x) => x.text);
    expect(t).toContain(`본사 6등급 「${config.hq.levels[5].name}」`);
    expect(t).toContain('자회사 「연대기 모터스」 설립(보급형 브랜드)');
    for (let i = 0; i < 20 && s.special!.cars[0].status === 'build'; i++) toMonthEnd(g);
    t = texts(g.state);
    expect(t).toContain(`콘셉트카 「${g.state.special!.cars[0].name}」 모터쇼 공개`);
    // 저장 왕복 뒤에도 같은 연대기(명령 기록·자회사 기록에서 다시 만든다)
    expect(chronicle(Game.fromJSON(g.toJSON()).state)).toEqual(chronicle(g.state));
  });

  it('한 해에 많으면 중요한 것 show건만 바로 보이고 나머지는 펼치기(달 순서 유지)', () => {
    const s = load(17).state, ys = chronicleYears(s);
    expect(ys[0].year).toBeGreaterThan(ys.at(-1)!.year); // 최근 해가 앞
    for (const y of ys) {
      expect(y.top.length).toBe(Math.min(config.museum.show, y.top.length + y.more.length));
      for (const L of [y.top, y.more]) for (let i = 1; i < L.length; i++) expect(L[i].m).toBeGreaterThanOrEqual(L[i - 1].m);
      if (y.more.length) expect(Math.min(...y.top.map((x) => x.w))).toBeGreaterThanOrEqual(Math.max(...y.more.map((x) => x.w)));
    }
    expect(ys.some((y) => y.more.length > 0)).toBe(true);
  });
});

describe('6.0.0 균형 변화 0·결정론', () => {
  it('같은 시드의 봇 25년(해마다 박물관·연대기를 읽음)이 5.9.0과 현금·평판·판매가 같다(7.8.0 새 차체는 자른다)', () => cut780(() => {
    // 5.9.0 커밋(a0972a9) 작업 트리에서 같은 봇으로 잰 값
    const want: Record<number, { cash: number; rep: number; sold12: number }> = { 1: { cash: 254171878, rep: 245.3, sold12: 160774 }, 3: { cash: 191295187, rep: 198.4, sold12: 133381 } }; // 7.6.0 권역 평판 공식으로 다시 잼
    for (const seed of [1, 3]) {
      const g = Game.create({ seed, difficulty: 'normal' }), bot = steadyExec({ best: true, world: true, world2: true, subs: true });
      for (let w = 0; w < 25 * 48 && g.state.status === 'playing'; w++) { bot.step(g); g.tick(); if (w % 48 === 47) { museumRecords(g.state); chronicleYears(g.state); } }
      const s = g.state;
      expect({ cash: Math.round(s.cash), rep: Math.round(s.reputation * 10) / 10, sold12: s.ledger.slice(-12).reduce((a, e) => a + e.sold, 0) }).toEqual(want[seed]);
    }
  }));

  it('결정론: 같은 저장을 두 번 열면 박물관·기록·연대기가 같다', () => {
    const a = load(17).state, b = load(17).state;
    expect(museumItems(a)).toEqual(museumItems(b)); expect(museumRecords(a)).toEqual(museumRecords(b)); expect(chronicleYears(a)).toEqual(chronicleYears(b));
  });
});
