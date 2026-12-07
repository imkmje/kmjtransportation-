// 7.6.0 차 이름 묶음(자료·문자+숫자·쓴 이름 제외), 권역 평판 성장(상한·평론·판매 법인 가산, 결정론), 알림 분류(화면에 띄움/기록함만)
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { config } from '../src/config';
import { BODIES, NAMES, NOTIFY, SUB_DATA } from '../src/data';
import { Game } from '../src/sim/game';
import * as WD from '../src/sim/world';
import * as NM from '../src/ui/names';
import * as NT from '../src/ui/notes';
import type { CarState, Generation } from '../src/sim/types';
import { toMonthEnd } from './util';

vi.setConfig({ testTimeout: 300_000 });
const FIX = 'car/tests/fixtures/save-v22.json'; // 2024년 판: 3권역 판매 법인 3등급
const load = () => Game.fromJSON(JSON.parse(readFileSync(FIX, 'utf8')) as CarState);
const fresh = () => Game.create({ seed: 7, difficulty: 'normal' } as never).state;
// 실제 양산차 모델·브랜드 이름(그대로 쓰면 안 되는 것, 지시와 작성 때 피한 것)
const REAL = ['네온', '코발트', '갤럭시', '이클립스', '델타', '소나타', '벡트라', '인피니티', '머큐리', '새턴', '오메가', '시그마', '타우루스', '시로코', '미스트랄', '제피르', '타이푼', '토네이도', '사이클론', '우라칸',
  '레반테', '그레칼레', '보라', '기블리', '포르테', '템포', '코다', '라르고', '마에스트로', '론도', '카덴차', '옵티마', '맥시마', '스칼라', '인테그라', '프리메라', '크로마', '플라티나', '제타', '카파', '입실론', '아스트라',
  '오리온', '베가', '타이탄', '유로파', '폴라리스', '펄사', '스텔라', '세레나', '마리나', '볼트', '라이트닝', '알페온', '피에로', '익스플로러', '아반떼', '헬리카', '알레그로', '제니스', '오닉스', '악시아', '세레니티'];
const REAL_CODES = ['K3', 'K5', 'K7', 'K8', 'K9', 'X1', 'X3', 'X5', 'X7', 'S5', 'A4', 'Q5', 'M3', 'M5', 'Z4', 'G6', 'N7', 'C3', 'R8', 'T5', 'H6', 'L9', 'U8', 'P7'];

describe('7.6.0 이름 묶음 자료', () => {
  const all = NM.NAME_THEMES.flatMap((t) => t.items.map((x) => x.n));
  it('주제 6개(원소·우주·수학·그리스 문자·날씨·바람·음악 용어), 각 15~20개, 겹치는 이름 없음, 길이는 nameMax 안', () => {
    expect(NM.NAME_THEMES.map((t) => t.name)).toEqual(['원소', '우주', '수학', '그리스 문자', '날씨·바람', '음악 용어']);
    for (const t of NM.NAME_THEMES) { expect(t.items.length).toBeGreaterThanOrEqual(15); expect(t.items.length).toBeLessThanOrEqual(20); }
    expect(new Set(all).size).toBe(all.length);
    for (const n of all) { expect([...n].length).toBeGreaterThan(1); expect([...n].length).toBeLessThanOrEqual(config.nameMax); expect(/^[가-힣]+$/.test(n)).toBe(true); }
  });
  it('유래 한 줄이 있고, 어울리는 차종은 있는 차체 id(없으면 어느 차에나)', () => {
    const ids = new Set(BODIES.map((b) => b.id));
    for (const t of NM.NAME_THEMES) for (const x of t.items) { expect(x.from.length).toBeGreaterThan(4); for (const b of x.fit) expect(ids.has(b)).toBe(true); }
    expect(Object.keys(NM.LETTERS.num).sort()).toEqual([...ids].sort());
  });
  it('기본 이름·자회사 이름 목록·경쟁사·현지 업체 모델 이름, 실제 차 이름과 겹치지 않는다', () => {
    for (const n of all) { expect(NAMES.cars).not.toContain(n); expect(SUB_DATA.models).not.toContain(n); expect(NM.RIVAL_NAMES.has(n)).toBe(false); expect(REAL).not.toContain(n); }
    expect(NM.RIVAL_NAMES.has('세실리오')).toBe(true); // 경쟁사 모델 이름을 실제로 모았다
  });
});

describe('7.6.0 문자+숫자 이름', () => {
  const s = fresh();
  it('차급이 있으면 그 차급 숫자부터(작은 차 낮은 숫자, 큰 차 높은 숫자)', () => {
    expect(NM.letterNames(s, 'N', 'kei')[0]).toBe('N1'); expect(NM.letterNames(s, 'N', 'sedanS')[0]).toBe('N3');
    expect(NM.letterNames(s, 'N', 'sedanM')[0]).toBe('N5'); expect(NM.letterNames(s, 'N', 'sedanL')[0]).toBe('N9');
    expect(NM.letterNames(s, 'W', 'suvL')).toEqual(['W9', 'W8', 'W7']);
  });
  it('차급이 없으면 1·3·5·7·9 후보, 실제 모델명과 같은 조합은 빠진다', () => {
    expect(NM.letterNames(s, 'W', '')).toEqual(['W1', 'W3', 'W5', 'W7', 'W9']);
    expect(NM.letterNames(s, 'N', '')).toEqual(['N1', 'N3', 'N5', 'N9']); // N7(실제 모델)은 없다
    expect(NM.letterNames(s, 'N', 'minivan')).toEqual(['N6', 'N9', 'N5']); // 7·8을 건너뛴다
    for (const L of NM.LETTERS.set) for (const b of ['', ...BODIES.map((x) => x.id)]) for (const n of NM.letterNames(s, L, b)) expect(REAL_CODES).not.toContain(n);
  });
  it('유래 한 줄: 묶음 이름과 문자+숫자, 그 밖은 없음', () => {
    expect(NM.nameOrigin('헬리온')).toEqual({ theme: '원소', from: '헬륨: 수소 다음으로 가벼운 기체', fit: ['kei', 'sedanS'] });
    expect(NM.nameOrigin('N9')!.fit).toEqual(['sedanL', 'suvL', 'super']); // 7.8.0 슈퍼카도 9
    expect(NM.nameOrigin('아리아')).toBeNull(); expect(NM.nameOrigin('K5')).toBeNull();
  });
});

describe('7.6.0 이름 묶음 순서·쓴 이름 제외', () => {
  it('차급에 어울리는 이름이 먼저, 나머지는 자료 순', () => {
    const s = fresh(), L = NM.themeNames(s, 'element', 'sedanL');
    expect(L.slice(0, 3).map((x) => x.n)).toEqual(['오스미아', '플라테아', '아우레아']); expect(L.slice(0, 3).every((x) => x.good)).toBe(true);
    expect(L.slice(3).every((x) => !x.good)).toBe(true); expect(L.length).toBe(18);
    expect(NM.themeNames(s, 'element', '').map((x) => x.n)).toEqual(NM.NAME_THEMES[0].items.map((x) => x.n));
  });
  it('판매 중인 차·로드맵의 다른 계획·자회사 모델·경쟁사 모델 이름은 빠지고, 고치는 계획 자신의 이름은 남는다', () => {
    const g = load(), s = g.state, np = s.nameplates.find((n) => n.generations.some((x) => x.status !== 'discontinued'))!;
    const name = NM.NAME_THEMES[1].items[0].n; // 요비안
    expect(NM.themeNames(s, 'space', '').some((x) => x.n === name)).toBe(true);
    const keep = np.name; np.name = name;
    expect(NM.themeNames(s, 'space', '').some((x) => x.n === name)).toBe(false); np.name = keep;
    expect(g.command({ type: 'roadmapAdd', kind: 'new', name: '코메타' }).ok).toBe(true);
    expect(NM.themeNames(s, 'space', '').some((x) => x.n === '코메타')).toBe(false);
    expect(NM.themeNames(s, 'space', '', '코메타').some((x) => x.n === '코메타')).toBe(true); // 그 계획을 고칠 때
    expect(g.command({ type: 'roadmapAdd', kind: 'new', name: 'N5' }).ok).toBe(true);
    expect(NM.letterNames(s, 'N', 'sedanM')[0]).toBe('N6');
    const sub = s.subs?.find((x) => x.models.length);
    if (sub) { const m = sub.models[0], k = m.name; m.name = '티타노'; expect(NM.nameFree(s, '티타노')).toBe(false); m.name = k; }
    expect(NM.nameFree(s, '세실리오')).toBe(false);
  });
  it('단종한 차의 이름은 다시 고를 수 있다(로드맵 이름 검사와 같은 규칙)', () => {
    const s = load().state, np = s.nameplates.find((n) => n.generations.length && n.generations.every((x) => x.status === 'discontinued'));
    if (!np) return;
    const keep = np.name; np.name = '프레스티아';
    expect(NM.nameFree(s, '프레스티아')).toBe(true); np.name = keep;
  });
});

describe('7.6.0 권역 평판 성장', () => {
  const W = config.world;
  it('수치: 한 해 상한 8, 평론 1점마다 +5%, 판매 법인 0~4등급 가산, 현지 공장 등급 +10%', () => {
    expect(W.repYearMax).toBe(8); expect(W.repCrit).toBe(0.05); expect(W.repOffice).toEqual([0, 0.05, 0.1, 0.15, 0.25]); expect(W.repOffice.length).toBe(W.capShare.length); expect(W.plant.rep).toBe(0.1);
  });
  it('판매 몫은 한 해 상한에서 멈추고, 평론·판매 법인·현지 공장 가산을 곱한다', () => {
    const per = (sold: number, c = 0, o = 0, p = 0) => WD.repGain(sold, c, o, p) * 12;
    expect(per(0)).toBe(0);
    expect(per(1000)).toBeCloseTo(3, 9); // 한 해 12,000대 → +3
    expect(per(10000)).toBeCloseTo(8, 9); expect(per(100000)).toBeCloseTo(8, 9); // 상한
    expect(per(10000, 7)).toBeCloseTo(8 * 1.1, 9); expect(per(10000, 4)).toBeCloseTo(8, 9); // 평론 5 이하는 가산 없음
    expect(per(10000, 0, 4)).toBeCloseTo(8 * 1.25, 9); expect(per(10000, 0, 0, 3)).toBeCloseTo(8 * 1.3, 9);
    expect(per(10000, 9, 4, 4)).toBeCloseTo(8 * 1.2 * 1.25 * 1.4, 9);
  });
  it('7.5.0 수치(상한 3, 가산 없음)로 돌리면 옛 공식과 같다', () => {
    const keep = { m: W.repYearMax, c: W.repCrit, o: [...W.repOffice] };
    Object.assign(W, { repYearMax: 3, repCrit: 0, repOffice: [0, 0, 0, 0, 0] });
    try { for (const [sold, lv] of [[100, 0], [500, 2], [5000, 4]]) expect(WD.repGain(sold, 8, 3, lv)).toBeCloseTo(Math.min(3, (sold * 12) / W.repSoldDiv) / 12 * (1 + W.plant.rep * lv), 12); }
    finally { Object.assign(W, { repYearMax: keep.m, repCrit: keep.c, repOffice: keep.o }); }
  });
  it('평론 평균은 그 권역 판매 대수로 가중한다', () => {
    const g = (sold: number, reviewAvg: number) => ({ reviewAvg, world: { na: { sold } } }) as unknown as Generation;
    expect(WD.regionCritic([g(300, 8), g(100, 4), g(0, 1)], 'na')).toBeCloseTo(7, 9); expect(WD.regionCritic([g(0, 8)], 'na')).toBe(0); expect(WD.regionCritic([g(5, 8)], 'eu')).toBe(0);
  });
  it('실제 판: 지난 12개월 기록(rh)이 평판 증가와 같고, 화면 값(지난 12개월·한 해 최대)이 맞으며, 같은 저장이면 같은 결과', () => {
    const a = load(), b = load(), r0 = Object.fromEntries(a.state.world!.regions.map((r) => [r.id, r.rep]));
    for (let i = 0; i < 12; i++) { toMonthEnd(a); toMonthEnd(b); }
    for (const r of a.state.world!.regions) {
      expect(r.rh!.length).toBe(12);
      const v = WD.regionViews(a.state).find((x) => x.id === r.id)!;
      expect(v.rep12).toBeCloseTo(r.rep - r0[r.id], 6); expect(v.rep12).toBeGreaterThan(0);
      expect(v.repMax).toBeCloseTo(W.repYearMax * WD.repMults(v.repCrit, r.office, WD.plantLevel(r)), 9);
      expect(Math.max(...r.rh!) * 12).toBeLessThanOrEqual(v.repMax * 1.5); // 한 달 몫은 그 달 조건의 상한 안(평론은 달마다 조금 바뀐다)
    }
    expect(JSON.stringify(a.state.world)).toBe(JSON.stringify(b.state.world));
  });
});

describe('7.6.0 알림 분류', () => {
  it('기본값: 경고·정할 일(연구·개발 단계·공장)·연 보고서 안내는 화면에, 월 결산·임원 보고·경쟁사·일상 소식은 기록함만', () => {
    const on = NOTIFY.filter((x) => x.screen).map((x) => x.id), off = NOTIFY.filter((x) => !x.screen).map((x) => x.id);
    expect(on).toEqual(['research', 'dev', 'factory', 'warning']);
    for (const k of ['finance', 'exec', 'rival', 'market', 'launch', 'sub', 'auto', 'world', 'training', 'hiring']) expect(off).toContain(k);
    for (const k of ['year', 'pause', 'act', 'choice', 'pauseStop']) expect(NT.noteDefault(k)).toBe(true);
    expect(NOTIFY.find((x) => x.id === 'warning')!.locked).toBe(true);
  });
  it('끌 수 없는 종류와 조작 결과는 늘 띄우고, 나머지는 설정대로', () => {
    expect(NT.noteShown(true, false, false)).toBe(true); expect(NT.noteShown(false, true, false)).toBe(true);
    expect(NT.noteShown(false, false, false)).toBe(false); expect(NT.noteShown(false, false, true)).toBe(true);
    expect(NT.noteMs('finance', 9000)).toBe(config.notify.dailyMs); expect(NT.noteMs('warning', 12000)).toBe(12000); expect(NT.noteMs(undefined, 9000)).toBe(9000);
  });
  it('저장값 읽기: 새 키가 없으면 기본값 + 옛 키에서 끈 종류는 기록함만, 깨진 값은 기본값, 연 보고서 자동 열기 기본 끔', () => {
    const cats = ['finance', 'research', 'rival', 'year'];
    expect(NT.readNoteSet(null, null, cats)).toEqual({ cats: { finance: false, research: true, rival: false, year: true }, yearOpen: false });
    expect(NT.readNoteSet(null, '{"research":false,"finance":true}', cats).cats).toEqual({ finance: false, research: false, rival: false, year: true });
    expect(NT.readNoteSet('{"cats":{"finance":true},"yearOpen":true}', '{"finance":false}', cats)).toEqual({ cats: { finance: true, research: true, rival: false, year: true }, yearOpen: true });
    expect(NT.readNoteSet('나쁜 값', '{', cats).cats.research).toBe(true);
  });
});
