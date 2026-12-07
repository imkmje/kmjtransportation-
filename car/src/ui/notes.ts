// 7.6.0 알림 줄이기(설계 13 알림 방침): 종류별 "화면에 띄움 / 기록함만". 화면 전용(DOM 없음, sim 불변)
import { NOTIFY } from '../data';

export const NOTE_KEY = 'car-company-notify2'; // 7.6.0 새 키(기본값이 바뀌어서). 옛 키(car-company-notify)에서 끈 종류는 '기록함만'으로 옮긴다
export const NOTE_KEY_OLD = 'car-company-notify';
/** 화면 쪽 종류의 기본값: 자동 멈춤 안내(정할 일)·조작 안내·연 보고서 알림은 화면에 */
const UI_SCREEN: Record<string, boolean> = { pause: true, act: true, year: true, pauseStop: true, choice: true };
/** 종류의 기본값(화면에 띄움 = true) */
export const noteDefault = (cat: string): boolean => NOTIFY.find((x) => x.id === cat)?.screen ?? UI_SCREEN[cat] ?? true;

/** 저장값 읽기: 새 키 값이 있으면 그대로, 없으면 옛 키에서 끈 종류만 '기록함만', 나머지는 기본값. yearOpen: 연 보고서·10년 회고를 자동으로 열기(기본 끔) */
export function readNoteSet(raw: string | null, rawOld: string | null, cats: string[]): { cats: Record<string, boolean>; yearOpen: boolean } {
  const parse = (x: string | null): Record<string, unknown> => { try { const o = JSON.parse(x ?? '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
  const o = parse(raw), old = parse(rawOld), c = (o.cats && typeof o.cats === 'object' ? o.cats : {}) as Record<string, unknown>;
  return { cats: Object.fromEntries(cats.map((k) => [k, typeof c[k] === 'boolean' ? c[k] as boolean : old[k] === false ? false : noteDefault(k)])), yearOpen: o.yearOpen === true };
}

/** 이 알림을 화면에 띄우는가: 끌 수 없는 종류(경고·결정 대기·시간을 멈춘 자동 멈춤)와 내가 방금 한 조작의 결과는 늘, 나머지는 종류 설정대로 */
export const noteShown = (fixed: boolean, action: boolean, on: boolean): boolean => fixed || action || on;

/** 기록함만에 둔 일상 알림이 (사용자가 켜서) 화면에 뜰 때는 짧게 */
export const noteMs = (cat: string | undefined, ms: number, dailyMs = 4000): number => (cat && !noteDefault(cat) ? Math.min(ms, dailyMs) : ms);
