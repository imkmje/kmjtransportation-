import bodiesJson from './bodies.json';
import powertrainsJson from './powertrains.json';
import optionsJson from './options.json';
import segmentsJson from './segments.json';
import compatJson from './compat.json';
import marketJson from './market.json';
import rivalsJson from './rivals.json';
import namesJson from './names.json';
import techJson from './tech.json';
import eventsJson from './events.json';
import variantsJson from './variants.json';
import criticsJson from './critics.json';
import staffWinsJson from './staffwins.json';
import notifyJson from './notify.json';
import subsJson from './subs.json';
import regionsJson from './regions.json';
import type { BodyDef, PowertrainDef, OptionDef, SegmentDef, RegionMarket, RegionDef, RivalDef, TechDef, EraEventDef, RandomEventDef, VariantDef, CriticDef, NotifyDef, Stat, Role } from '../sim/types';

export const BODIES = bodiesJson as unknown as BodyDef[];
export const POWERTRAINS = powertrainsJson as unknown as PowertrainDef[];
export const OPTIONS = optionsJson as unknown as OptionDef[];
export const SEGMENTS = segmentsJson as unknown as SegmentDef[];
/** 차체 × 고객층 궁합(◎ 1.2 / ○ 1.0 / △ 0.8 / × 0.6) */
export const COMPAT = compatJson as Record<string, Record<string, number>>;
export const MARKET = marketJson as unknown as Record<string, RegionMarket>;
export const RIVALS = rivalsJson as unknown as RivalDef[];
/** 4.0.0 해외 권역(7.10.0부터 8곳: 북미·유럽·동아시아·동남아·인도권·남미·중동·아프리카·오세아니아). 국내는 market.json */
export const REGIONS = regionsJson as unknown as RegionDef[];
export const regionById = (id: string): RegionDef => find(REGIONS, id, '권역');
/** 연구 기술(10장), 등장 연도 순 */
export const TECHS = techJson as unknown as TechDef[];
/** 시대 사건(11.1 고정 13개 + 1.2.0 가상 6개, 11.2 무작위 8종) */
export const ERA_EVENTS = eventsJson.era as unknown as EraEventDef[];
export const RANDOM_EVENTS = eventsJson.random as unknown as RandomEventDef[];
/** 1.3.0 파생 모델 4종 */
export const VARIANTS = variantsJson as unknown as VariantDef[];
/** 1.3.0 평론가(config.critics.list와 같은 순서)와 시승기 문장 조각 */
export const CRITICS = criticsJson as unknown as {
  critics: CriticDef[]; good: Record<Stat, string[]>; bad: Record<Stat, string[]>; price: Record<'cheap' | 'fair' | 'dear', string[]>;
  missing: string[]; fresh: string[]; range: Record<'short' | 'ok' | 'long', string[]>; stat: Record<Stat, string>;
};
/** 1.3.0 개발 중 직원 성과: 직무별 성과 종류와 문장 */
export const STAFF_WINS = staffWinsJson as unknown as { roles: Record<Exclude<Role, 'sales'>, string[]>; text: Record<string, string> };
/** 1.3.0 알림 유형 목록(화면의 알림 설정용) */
export const NOTIFY = notifyJson as unknown as NotifyDef[];
/** 3.0.0 자회사: 종류별 기본 이름({회사} = 본사 이름)·설명, 전략 설명, 브랜드의 능력치 모양, 자회사 모델 이름 목록 */
export const SUB_DATA = subsJson as { names: Record<string, string>; kinds: Record<string, string>; strategies: Record<string, string>; gain: Record<string, string>; cost: Record<string, string>; biz: Record<string, { desc: string; gain: string; cost: string }>; shape: Record<string, Record<string, number>>; models: string[] };
export const NAMES = namesJson as { defaultCompany: string; staff: string[]; cars: string[]; family: string[]; given: string[] }; // family·given: 채용 후보 이름(성 + 이름)

const find = <T extends { id: string }>(list: T[], id: string, what: string): T => { const x = list.find((v) => v.id === id); if (!x) throw new Error(`없는 ${what}: ${id}`); return x; };
export const bodyById = (id: string) => find(BODIES, id, '차체');
export const powertrainById = (id: string) => find(POWERTRAINS, id, '동력');
export const optionById = (id: string) => find(OPTIONS, id, '옵션');
export const segmentById = (id: string) => find(SEGMENTS, id, '고객층');
export const techById = (id: string) => find(TECHS, id, '기술');
