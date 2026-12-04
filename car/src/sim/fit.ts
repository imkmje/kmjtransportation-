// 7.2.0 치트 '잘 맞는 차종·고객층 보기'(읽기 전용, 상태를 바꾸지 않는다). 값은 판매 계산(market.ts monthlyDemand·regionDemand)이 쓰는 그대로:
// 손님 비중 = market.json 국내 mix[차급][고객층] × 시대 사건의 고객층 수요 배수(eraNow.seg). 해외 권역도 같은 mix를 쓴다.
// 궁합 = compat.json(attractiveness의 compat). 가중치 = segments.json w에 시대 사건(eraWeights), 해외 권역이면 권역 취향(regionWeights)을 곱해 합 1로.
// 매력 = attractiveness(표시 등급, 차급, 고객층, 가중치, 유행 1, 궁합) — 유행은 차급·동력에만 걸려 고객층 순위를 바꾸지 않아 1로 둔다
import { BODIES, COMPAT, MARKET, SEGMENTS, regionById } from '../data';
import { eraNow, eraWeights } from './events';
import { REGION, attractiveness, regionWeights } from './market';
import { unlockedIds } from './research';
import { monthOf } from './time';
import type { CarState, Stats } from './types';

export interface FitSeg { seg: string; share: number; compat: number }
/** 차급의 고객층별 손님 비중·궁합(비중이 큰 순, 같으면 궁합·ID 순) */
export function bodyFit(s: CarState, body: string): FitSeg[] {
  const n = eraNow(s.seed, monthOf(s.week)), mix = MARKET[REGION].mix[body] ?? {};
  return SEGMENTS.map((g) => ({ seg: g.id, share: (mix[g.id] ?? 0) * (n.seg[g.id] ?? 1), compat: COMPAT[body]?.[g.id] ?? 1 }))
    .sort((a, b) => b.share - a.share || b.compat - a.compat || (a.seg < b.seg ? -1 : 1));
}
/** 고객층이 보는 가중치(지금 시대, region: 해외 권역 ID 또는 생략 = 국내) */
export function segWeights(s: CarState, seg: string, region = REGION): Stats {
  const ww = eraWeights(SEGMENTS.find((g) => g.id === seg)!.w, eraNow(s.seed, monthOf(s.week)));
  return region === REGION ? ww : regionWeights(ww, regionById(region).w);
}
/** 전체 표: 차급마다(열린 것 표시) 고객층 순위, 고객층마다 차급 순위(비중 순) */
export function fitTable(s: CarState) {
  const open = unlockedIds(s, 'body');
  const bodies = BODIES.map((b) => ({ body: b.id, open: open.has(b.id), segs: bodyFit(s, b.id) }));
  const segs = SEGMENTS.map((g) => ({ seg: g.id, bodies: bodies.map((b) => ({ body: b.body, open: b.open, ...b.segs.find((x) => x.seg === g.id)! })).filter((x) => x.share > 0).sort((a, b) => b.share - a.share || b.compat - a.compat || (a.body < b.body ? -1 : 1)) }));
  return { bodies, segs };
}
/** 등급(표시 등급)을 가진 차가 고객층마다 받는 매력(높은 순). region: 가중치 권역 */
export function carFit(s: CarState, grades: Stats, body: string, region = REGION): { seg: string; attract: number; share: number; compat: number }[] {
  return bodyFit(s, body).map((f) => ({ ...f, attract: attractiveness(grades, body, f.seg, segWeights(s, f.seg, region), 1, f.compat) }))
    .sort((a, b) => b.attract - a.attract || (a.seg < b.seg ? -1 : 1));
}
