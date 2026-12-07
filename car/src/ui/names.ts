// 7.6.0 차 이름 묶음(설계 9.20.1): 주제별 이름 후보와 문자+숫자 이름. 화면 전용 계산(DOM 없음, 판매·평론과 무관)
import data from '../data/carnames.json';
import { REGIONS, RIVALS } from '../data';
import { rmNameError } from '../sim/roadmap';
import type { CarState } from '../sim/types';

export interface NameItem { n: string; from: string; fit: string[] }
export interface NameTheme { id: string; name: string; items: NameItem[] }
export const NAME_THEMES = data.themes as NameTheme[];
export const LETTERS = data.letters as { set: string[]; num: Record<string, number>; free: number[]; block: string[] };
export const LETTER_THEME = 'letter';

/** 경쟁사·현지 업체 모델 이름(이전 이름 포함) */
export const RIVAL_NAMES = new Set<string>([...RIVALS.flatMap((r) => [...Object.values(r.models), ...(r.legacy ?? [])]), ...REGIONS.flatMap((r) => (r.makers ?? []).flatMap((m) => Object.values(m.models ?? {})))]);

/** 고를 수 있는 이름인가: 로드맵 이름 검사(내 차·개발 중·다른 계획·자회사 모델, 단종한 이름은 허용)와 같고, 경쟁사 모델 이름도 막는다. self: 지금 고치는 계획의 이름(그대로 다시 고를 수 있게) */
export const nameFree = (s: CarState, name: string, self = ''): boolean => name === self || (!RIVAL_NAMES.has(name) && rmNameError(s, name) === null);

/** 주제의 이름: 고를 수 있는 것만, 차급(body)에 어울리는 이름 먼저(같으면 자료 순) */
export function themeNames(s: CarState, theme: string, body: string, self = ''): (NameItem & { good: boolean })[] {
  const t = NAME_THEMES.find((x) => x.id === theme);
  if (!t) return [];
  return t.items.filter((x) => nameFree(s, x.n, self)).map((x, i) => ({ ...x, good: !!body && x.fit.includes(body), i })).sort((a, b) => Number(b.good) - Number(a.good) || a.i - b.i).map(({ i: _i, ...x }) => x);
}

/** 문자+숫자 이름: 차급이 있으면 그 차급 숫자(작은 차 1 … 큰 차 9)부터 가까운 숫자, 없으면 1·3·5·7·9. 실제 모델명과 같은 조합(block)과 쓴 이름은 뺀다 */
export function letterNames(s: CarState, letter: string, body: string, self = '', max = 3): string[] {
  const d = LETTERS.num[body];
  const order = d ? [d, d + 1, d - 1, d + 2, d - 2].filter((x) => x >= 1 && x <= 9) : LETTERS.free;
  return order.map((x) => `${letter}${x}`).filter((n) => !LETTERS.block.includes(n) && nameFree(s, n, self)).slice(0, d ? max : order.length);
}

/** 이름의 유래 한 줄(묶음에 없는 이름이면 null) */
export function nameOrigin(name: string): { theme: string; from: string; fit: string[] } | null {
  for (const t of NAME_THEMES) { const x = t.items.find((y) => y.n === name); if (x) return { theme: t.name, from: x.from, fit: x.fit }; }
  const m = /^([A-Z])([1-9])$/.exec(name);
  if (m && LETTERS.set.includes(m[1])) return { theme: '문자+숫자', from: `${m[1]} 계열 ${m[2]}: 숫자가 클수록 큰 차(경차 1 … 대형 9)`, fit: Object.keys(LETTERS.num).filter((b) => LETTERS.num[b] === Number(m[2])) };
  return null;
}
