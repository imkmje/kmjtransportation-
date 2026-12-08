// 카 컴퍼니 화면(바닐라 TS + DOM, 에어 게임 방식). sim 상태는 읽기만 하고 바꿀 때는 game.command(...)만 쓴다.
import { config } from '../config';
import { BODIES, OPTIONS, POWERTRAINS, REGIONS, RIVALS, SEGMENTS, SUB_DATA, TECHS, bodyById, optionById, powertrainById, segmentById } from '../data';
import { Game, SAVE_VERSION, allGens, sellingGens } from '../sim/game';
import * as Q from '../sim/queries';
import * as WD from '../sim/world';
import { currentEdition } from '../sim/market';
import { monthOf, yearOf, yearOfMonth } from '../sim/time';
import { diffOf } from '../sim/difficulty';
import { STATS, type Challenge, type ScenarioId, type TraitId, type StartCondition, type ExecRole, type Battery, type Budget, type CommandResult, type Difficulty, type NewsCategory, type DevWeekEvent, type GameEvent, type Generation, type NotifyTopic, type PricePolicy, type Project, type ProjectSpec, type Role, type Staff, type StaffWin, type Stat, type Stats, type SubKind, type SubStrategy, type SubCharacter, type PriceBand, type Subsidiary } from '../sim/types';
type LuxView = Q.LuxView;
import { Stage } from '../render/stage';
import { StreetScene, streetStats, type Quality } from '../render/street';
import { silhouetteSvg } from '../render/silhouette';
import { GRILLE, LAMP, describeLook } from '../render/variant';
import type { CarLook } from '../render/look';
import { createOffice, type Office, type OfficeEvent, type OfficeView } from './office/office';
import * as LP from './lookpick';
import { applyEra } from './era';
import { REVEAL_KEY, playReveal, revealWanted } from './reveal';
import { MOTION_KEY, applyMotionVars, createRoller, keyWatch, motionOff } from './motion';
import { CAR_VERSION } from '../version';
import * as S from '../io/saves';
import * as PN from '../io/pastnames';
import * as CL from '../io/cloud';
import { BUDGET, MARKETING, ROLE_NAME, ROLE_SKILL, STAT_NAME, TIER_SUB, esc, josa, longCls, money, moneyText, num, qty, score } from './fmt';
import { DEFAULT_LOGO, LOGO_BG, LOGO_FG, LOGO_MARKS, LOGO_SHAPES, PAINT, RIVAL_PAINT, WHEELS, cleanLogo, logo, logoSvg, lookOf, paintName, ring, type LogoSpec } from './art';
import { infoOf } from './glossary';
import { createSound, type Sfx } from './sound';
import { testCut } from '../sim/dev';
import * as I from './insight';
import * as V from './views';
import * as EQ from './equip';
import * as NM from './names';
import * as NT from './notes';
import { rmList, rmName, rmOfGen, rmStatus } from '../sim/roadmap';
import { bodyFit, carFit, fitTable, segWeights } from '../sim/fit';
import { loanButtons, type LoanBtn } from '../sim/finance';
import * as PT from '../sim/ptshare';
import type { RoadmapItem } from '../sim/types';

type Screen = 'pt' | 'street' | 'roadmap' | 'fit' | 'unveil' | 'museum' | 'today' | 'garage' | 'start' | 'plan' | 'lift' | 'derive' | 'dev' | 'launch' | 'research' | 'company' | 'fin' | 'records' | 'rivals' | 'motor' | 'special'; // special: 5.9.0 차 › 특별한 차 // motor: 5.6.0 시장 › 모터스포츠 // derive: 1.3.0 파생 모델 고르기, today·rivals: 5.0.0
/** 5.0.0 아래쪽 주 메뉴 7탭. 기존 화면(Screen)을 탭 아래로 묶는다(mainTab) */
type Main = 'today' | 'car' | 'research' | 'people' | 'group' | 'market' | 'fin';
type PlanTab = 'sum' | 'prev' | 'body' | 'look' | 'seg' | 'power' | 'opt' | 'dir' | 'budget';
/** 기획 초안. nameplateId 0 = 새 차종, 아니면 그 차종의 풀체인지 */
type Draft = ProjectSpec & { equip?: EQ.Equip; equipMode?: 'rec' | 'prev' | 'custom'; color: string; nameplateId: number; chassisSeed: number; faceSeed: number; team: number[]; year?: number; mode?: 'sum' | 'step'; subId?: number }; // subId(3.1.0): 자회사 신차 기획(가상 팀, 영역 안) // year: 초안을 만든(마지막으로 맞춘) 해, mode: 한 화면 요약(0.8.0 기본) / 단계별
/** 페이스리프트 기획 */
interface LiftSet { genId: number; faceSeed: number; options: string[]; tier: number; team: number[]; equip?: EQ.Equip } // 1.1.0 equip: 장비 구성(options는 sim에 넘기는 파생값)
type RecTab = 'cars' | 'hall' | 'awards' | 'combo' | 'news' | 'years' | 'stats' | 'past'; // awards: 3.5.0 시상식 // stats·past: 1.5.0 통계·지난 판의 차
type CoTab = 'chron' | 'sum' | 'staff' | 'hq' | 'factory' | 'exec' | 'sub' | 'world' | 'mob' | 'land'; // 6.4.0 'land': 그룹 › 랜드마크 // 6.3.0 'mob': 그룹 › 모빌리티 // 4.0.0 'world': 세계 시장 // 1.0.0 첫 화면 'sum'(요약 칸)
type GSort = 'name' | 'launch' | 'price' | 'sold' | 'unit' | 'profit' | 'life' | 'review' | 'net'; // net(7.7.0): 개발비 뺀 누적 이익 // 0.9.0 차고 요약 표 정렬
type View = { ov: string; panel: string; look?: CarLook | null; office?: OfficeView; keys?: string }; // keys: 0.9.0 무대 아래 핵심 수치 띠
interface LaunchSet { pid: number; price: number; marketing: number; color: string; wheels: 0 | 1 | 2; show?: number; venue?: string } // show·venue(7.0.0): 공개 행사 규모(0 = 조용히 출시)·장소
/** 1.3.0 파생 모델 고르기: 바탕 세대, 고른 종류, 이름(새 파생 차종일 때만), 팀, 전기차판 배터리 */
interface DeriveSet { genId: number; variant: string | null; name: string; team: number[]; battery?: Battery }

const WEEK_MS = 3000; // 보통(1배): 1주 = 3초. 0.4.2 사용자 불만(너무 빠름)으로 1.5초 → 3초. 빠름 2배 1.5초, 아주 빠름 4배 0.75초
const PAUSE_KEY = 'car-company-autopause'; // 자동 멈춤 설정(기기 저장소, 디버그 표시와 같은 방식)
const PAUSE_ITEMS = [['cands', '채용 후보가 왔을 때'], ['ready', '개발한 차가 출시 대기가 됐을 때'], ['choice', '결정할 사건이 생겼을 때(선택 창을 띄움)']] as const; // 7.6.0 연 보고서 자동 열기는 설정 › 알림으로(기본 끔)
// 0.8.0 자동 저장 설정(기기 저장소): 간격, 큰 결정 뒤 저장
const SAVE_SET_KEY = 'car-company-autosave';
const SAVE_EVERY = [['week', '매주'], ['month', '매달'], ['quarter', '석 달마다'], ['off', '끔']] as const;
type SaveEvery = typeof SAVE_EVERY[number][0];
/** 큰 결정(성공하면 자동 저장): 출시, 개발 시작, 증설·승급, 해고·채용, 임원 임명 */
const BIG_ACTS = new Set(['doLaunch', 'startDev', 'startLift', 'dvStart', 'expandFactory', 'upgradeHQ', 'fire', 'hire', 'execAppoint', 'execHire', 'subFoundDo', 'subSell']);
// 0.8.0 직원 표 정렬·필터(기기 저장소)
const STAFF_VIEW_KEY = 'car-company-staffview';
const STAFF_SORTS = ['name', 'role', 'abil', 'grow', 'pay', 'cond', 'do'] as const;
type StaffSort = typeof STAFF_SORTS[number];
const STAFF_FILTERS = [['', '전체'], ['designer', '디자이너'], ['engineer', '엔지니어'], ['tester', '테스터'], ['sales', '영업'], ['idle', '쉬는 중'], ['working', '개발 중'], ['trainable', '교육 가능'], ['tired', '지친 직원'], ['exec', '임원']] as const;
type StaffFilter = typeof STAFF_FILTERS[number][0];
type PauseKey = typeof PAUSE_ITEMS[number][0];
// 1.3.0 알림 유형(기기 저장소, 1.0.0과 같은 키): sim의 10종(경고는 끌 수 없음) + 화면 쪽 안내. [키, 설정 화면 이름, 'fixed'면 끌 수 없음, 알림·기록함에 쓰는 짧은 이름]
// 끈 유형은 화면에 뜨는 알림과 그 효과음만 빠지고 알림 기록에는 남는다. 시간 멈춤(자동 멈춤)은 시간 설정에서 따로 정한다
type NoteCat = NotifyTopic | 'pause' | 'act' | 'pauseStop' | 'choice' | 'year';
const NOTE_CATS: [NoteCat, string, '' | 'fixed', string][] = [...Q.NOTIFY_TOPICS.map((t): [NoteCat, string, '' | 'fixed', string] => [t.id, t.name, t.locked ? 'fixed' : '', t.name.replace(/\(.*\)$/, '')]),
  ['pause', '자동 멈춤을 꺼 둔 항목의 안내(채용 후보·출시 대기)', '', '자동 멈춤'], ['act', '조작 직후 [되돌리기] 안내', '', '조작'], ['year', '연 보고서·10년 회고가 나왔다는 안내', '', '연 보고서'],
  ['pauseStop', '자동 멈춤(시간을 멈춘 때)', 'fixed', '자동 멈춤'], ['choice', '결정 대기', 'fixed', '결정 대기']];
const TOPIC_N = Q.NOTIFY_TOPICS.length;
/** 같은 종류가 연달아 오면 한 알림으로 묶는 종류 */
const GROUPED = new Set<string>(['training', 'hiring', 'research', 'dev', 'launch', 'market', 'factory']);
/** 1.3.0 조작 직후 알림의 유형(그 유형을 끄면 알림과 조작 효과음이 나지 않는다) */
const ACT_TOPIC: Record<string, NoteCat> = { train: 'training', trainPicked: 'training', rest: 'training', restPicked: 'training', hire: 'hiring', fire: 'hiring', dismissCands: 'hiring' };
const OFFICE_GAP_MS = 1800; // 사무실 점수 연출 최소 간격(점수 글자가 떠 있는 시간)
const MAX_TICKS_PER_FRAME = 4;
const SKIP_SPEED = 8; // [다음 일까지] 진행 중 표시용 빠르기(빠르기 버튼 어느 것과도 같지 않게). 실제로는 프레임마다 tick 상한만큼
const SKIP_MAX_WEEKS = 2 * 48; // [다음 일까지] 최대 진행: 2년
type ExecReport = ReturnType<typeof Q.execReports>[number];
const PICKUP_YAW = 0.75; // 픽업 무대·썸네일 기본 각도: 뒤 3/4(짐칸이 보이게)
const DEBUG_KEY = 'car-company-debug';
const ALL_TABS: [PlanTab, string][] = [['prev', '전 세대'], ['body', '차체'], ['look', '모양'], ['seg', '고객층'], ['power', '동력'], ['opt', '장비'], ['dir', '개발 방향'], ['budget', '예산·기간']];
const planTabs = (d: Draft): [PlanTab, string][] => (d.nameplateId ? ALL_TABS : ALL_TABS.slice(1));
const PLANNED_KEY = 'car-company-planned'; // 한 번이라도 개발을 시작한 기기(첫 게임의 첫 차만 단계별 기획이 기본, 0.8.0)
const CRITIC_SUB: Record<string, string> = { performance: '성능과 디자인을 봅니다', household: '실용·연비·품질을 봅니다', design: '디자인과 품질을 봅니다', value: '가격 대비 가치를 봅니다' };
const MARK_WORD: Record<string, string> = { '◎': '잘 맞는 조합', '○': '무난한 조합', '△': '덜 맞는 조합', '×': '안 맞는 조합' };
/** 연구로 여는 차체·옵션·동력 → 그 기술(자료 조회, "연구 필요: ○○" 표시용) */
const UNLOCK_TECH = new Map<string, { id: string; name: string; year: number }>();
for (const t of TECHS) for (const e of t.effects) if (e.type === 'body' || e.type === 'option' || e.type === 'powertrain') UNLOCK_TECH.set(`${e.type}:${e.id}`, t);
const EV = config.events.charging.powertrain;

const $ = <T extends HTMLElement = HTMLElement>(s: string): T => document.querySelector<T>(s)!;
/** 용어 설명 버튼(ⓘ). 타일 같은 버튼 안에도 넣을 수 있게 span으로 만든다 */
const NEM_KEY: Record<string, string> = { D: '디자인', Q: '품질', P: '성능', E: '연비', V: '가격 대비' }; // 7.1.0 비교 기사 항목
const ib = (key: string, label = key.slice(key.indexOf(':') + 1)) => `<span class="ib" role="button" tabindex="0" data-info="${esc(key)}" aria-label="${esc(label)} 설명"></span>`;


// 3.1.0 운영 전환 화면의 강조색: 자회사 로고 색. 흰 글자·흰 바탕과의 대비가 모자라면 어둡게 한다
const hexRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lumOf = (c: number[]): number => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const toHex = (c: number[]): string => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** 흰색과의 대비가 min 이상이 될 때까지 어둡게 */
const deepen = (h: string, min: number): string => { let c = hexRgb(h); for (let i = 0; i < 40 && 1.05 / (lumOf(c) + 0.05) < min; i++) c = c.map((v) => v * 0.93); return toHex(c); };
const tint = (h: string, k: number): string => toHex(hexRgb(h).map((v) => v + (255 - v) * k));
let themed = '';
function subTheme(x: { kind: string; color: string } | null): void {
  const key = x ? `${x.kind}:${x.color}` : '';
  if (key === themed) return;
  themed = key;
  const r = document.documentElement.style, b = document.body.classList;
  b.remove('sub-premium', 'sub-value', 'sub-biz', 'sub-on');
  for (const k of ['--accent', '--accent2', '--accent-l', '--accent-bg']) r.removeProperty(k);
  if (!x || !/^#[0-9a-f]{6}$/i.test(x.color)) return;
  b.add('sub-on', x.kind === 'premium' ? 'sub-premium' : x.kind === 'value' || x.kind === 'acquired' ? 'sub-value' : 'sub-biz');
  r.setProperty('--accent', deepen(x.color, 3.2)); r.setProperty('--accent2', deepen(x.color, 4.8)); r.setProperty('--accent-l', tint(x.color, 0.45)); r.setProperty('--accent-bg', tint(x.color, 0.86));
}

export function startApp(): void {
  let game: Game | null = null;
  let ui: S.UiExtra = { photos: {}, colors: {}, logo: { ...DEFAULT_LOGO } };
  let logoDraft: LogoSpec = { ...DEFAULT_LOGO }; // 새 게임 화면에서 꾸미는 로고
  let diffSel: Difficulty = Q.difficultyInfo().find((d) => d.isDefault)?.id ?? 'easy'; // 새 게임 화면에서 고른 난이도
  const diffName = (id: Difficulty | undefined) => Q.difficultyInfo().find((d) => d.id === (id ?? 'normal'))?.name ?? '';
  /** 구제 금융: 난이도별 횟수, 받은 횟수, 못 받는 이유(sim의 거절 문구와 같게) */
  const bailInfo = () => {
    const s = game!.state, max = diffOf(s).bailouts, used = s.loan.bailouts ?? (s.loan.bailoutUsed ? 1 : 0);
    const why = max <= 0 ? '이 난이도에서는 구제 금융을 받을 수 없습니다.' : used >= max ? (max === 1 ? '구제 금융은 한 번만 받을 수 있습니다.' : `구제 금융은 ${max}번까지만 받을 수 있습니다.`) : '';
    return { max, used, left: Math.max(0, max - used), why, line: max <= 0 ? '이 난이도에는 구제 금융이 없습니다' : `구제 금융 ${used}/${max}번 받음` };
  };
  let draftNote = ''; // 낡은 초안을 고친 내용 한 줄(다음 조작까지 보인다)
  /** 저장용 화면 정보: 기획 초안·출시 준비 값까지(탭을 옮기거나 다시 불러와도 이어서 하도록) */
  const uiSnap = (): S.UiExtra => ({ ...ui, plan: draft || lift || launch ? JSON.parse(JSON.stringify({ draft, planTab, lift, launch })) as S.PlanSave : undefined });
  let screen: Screen = 'garage';
  let runSpeed = 1; // 7.1.1 마지막으로 고른 진행 빠르기(멈춤·[다음 일까지] 제외). 출시 대기 자동 멈춤으로 speed가 0이 된 뒤에도 '아주 빠름'을 알아보려고
  let speed = 1, acc = 0, garageId = -1, garageSum = true, planTab: PlanTab = 'body'; // garageId: 차고 상세에서 보는 세대, garageSum: 0.9.0 차고 첫 화면(전 차종 표)
  let draft: Draft | null = null, launch: LaunchSet | null = null, lift: LiftSet | null = null, derive: DeriveSet | null = null;
  let startSel: 'full' | 'lift' | null = null; // 기획 첫 화면에서 고른 갈래(목록의 해당 버튼을 강조)
  let execPick: ExecRole | null = null; // 임원 화면: 직원 임명 목록을 펼친 자리
  let coTab: CoTab = 'sum', staffSel: number | null = null, hireRole: Role = 'designer', allocWhy = ''; // 회사 탭 안쪽 탭, 고른 직원, 채용 직무, 배분 거부 이유
  let staffPick = new Set<number>(); // 일괄 교육·휴식용으로 체크한 직원
  let recTab: RecTab = 'cars'; // 기록 탭 안쪽 탭
  let statsRange: Q.StatsRange = 'all', pastSort: 'recent' | 'sold' = 'recent'; // 1.5.0 통계 기간, 지난 이름 정렬
  let nsStep: 'co' | 'scen' | 'trait' | 'more' = 'co', nsScen: ScenarioId = 'free', nsTrait: TraitId = 'none', nsSeed = ''; // 6.2.0 새 게임 화면 단계·시나리오·성향
  let nsYear: number = config.time.startYear, nsCond: StartCondition = 'normal', nsChal = new Set<Challenge>(), nsCrisis: 'off' | 'normal' | 'often' = 'normal', nsNem = true; // 6.1.0 위기 사건(기본 보통) // 1.5.0 새 게임 화면의 시작 연도·조건·도전 과제
  let devSel: number | null = null; // 개발 탭에서 고른 프로젝트(동시 개발)
  let officeSent = -Infinity; // 마지막으로 점수·결함 연출을 보낸 시각
  let office: Office | null = null, officeOn = false, officeLast: OfficeView | null = null, officeScores = 0; // officeLast·officeScores: 점검용
  const officeEvents: OfficeEvent[] = []; // 다음에 사무실을 그릴 때 보낼 연출(주간 점수·결함·말풍선)
  const thumbs = new Map<string, string>(); // 모양 후보 썸네일 캐시
  const garagePrice = new Map<number, number>(); // 차고 가격 슬라이더(적용 전 값)
  let bestNote: { key: string; price: number; text: string } | null = null; // [최고 이익 가격으로]를 누른 결과(슬라이더가 그 값일 때만 보인다)
  const devLog = new Map<number, string[]>(), devPrev = new Map<number, number>();
  let stage: Stage | null = null, lookKey = '';
  let debugOn = (() => { try { return localStorage.getItem(DEBUG_KEY) === '1'; } catch { return false; } })();
  const pauseOn = ((): Record<PauseKey, boolean> => { // 기본 모두 켬. 저장값이 깨졌으면 켬
    let o: Record<string, unknown> = {}; try { o = JSON.parse(localStorage.getItem(PAUSE_KEY) ?? '{}') ?? {}; } catch { /* 저장 불가 */ }
    return Object.fromEntries(PAUSE_ITEMS.map(([k]) => [k, o[k] !== false])) as Record<PauseKey, boolean>;
  })();
  const saveSet = ((): { every: SaveEvery; big: boolean } => { // 기본 매달·큰 결정 뒤 저장 켬. 깨진 값은 기본값
    let o: Record<string, unknown> = {}; try { o = JSON.parse(localStorage.getItem(SAVE_SET_KEY) ?? '{}') ?? {}; } catch { /* 저장 불가 */ }
    return { every: SAVE_EVERY.some(([k]) => k === o.every) ? o.every as SaveEvery : 'month', big: o.big !== false };
  })();
  const staffView = ((): { sort: StaffSort; desc: boolean; filter: StaffFilter } => {
    let o: Record<string, unknown> = {}; try { o = JSON.parse(localStorage.getItem(STAFF_VIEW_KEY) ?? '{}') ?? {}; } catch { /* 저장 불가 */ }
    return { sort: STAFF_SORTS.includes(o.sort as StaffSort) ? o.sort as StaffSort : 'role', desc: o.desc === true, filter: STAFF_FILTERS.some(([k]) => k === o.filter) ? o.filter as StaffFilter : '' };
  })();
  const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 */ } };
  const candSeen = new Set<number>(); // 알림을 띄운 채용 후보
  let pxHold: HTMLInputElement | null = null; // 손가락·−/+ 버튼으로 조절 중인 가격 슬라이더(그동안 패널을 다시 그리지 않고 숫자만 바꾼다)
  let titleMode: 'home' | 'new' = 'home', gameOverShown = false, reviewTimers: number[] = [];
  let lastPanel = '', lastOv = '', dragging = false;

  const panel = $('#panel'), ov = $('#ov'), sheet = $('#sheet'), sheetBody = $('#sheet-body'), title = $('#title');
  // 5.5.1 page=true: 창 대신 지금 탭의 내용 자리를 덮는 전체 구역(위쪽 줄·탭 줄은 그대로 쓰고, 닫거나 탭을 누르면 원래 화면). 되돌릴 수 없는 행동의 확인·결정은 창 그대로
  const mainEl = $('#main');
  const openSheet = (page = false): void => {
    sheet.classList.toggle('page', page); sheetBody.setAttribute('role', page ? 'region' : 'dialog'); sheetBody.setAttribute('aria-modal', String(!page));
    if (page) { if (sheet.parentElement !== mainEl) mainEl.append(sheet); } else if (sheet.parentElement !== document.body) document.body.insertBefore(sheet, $('#pick'));
    sheet.hidden = false; if (page) sheet.scrollTop = 0;
  };
  const myLogo = (z = 26) => logoSvg(ui.logo, z);
  // ---------- 7.2.1 화면 움직임: 화면(탭·구역)이 바뀐 때만 진입, 바뀐 숫자만 굴리기. 끄면 <html class="m-off">로 모든 전환이 바로 ----------
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  let motionPref = (() => { try { return localStorage.getItem(MOTION_KEY); } catch { return null; } })();
  const still = () => motionOff(motionPref, reduceMq.matches);
  const applyMotion = () => document.documentElement.classList.toggle('m-off', still());
  applyMotionVars(document.documentElement); applyMotion(); reduceMq.addEventListener('change', applyMotion);
  const roller = createRoller(() => performance.now()), watchScreen = keyWatch(), watchSel = keyWatch();
  const rollOn = () => !still() && !skip && speed < config.motion.rollMaxSpeed; // 아주 빠름·다음 일까지에서는 바로 값
  const replayT = new Map<string, number>();
  /** 움직임 클래스를 처음부터 다시(빠르게 연달아 바꿔도 마지막 것만 끝까지) */
  const replay = (el: HTMLElement, cls: string, ms: number) => { clearTimeout(replayT.get(cls)); el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); replayT.set(cls, window.setTimeout(() => el.classList.remove(cls), ms + 60)); };
  /** 오늘 목록 항목 자리(항목 키 → 화면 위치). 다시 그린 뒤 옛 자리에서 새 자리로 미끄러지게 */
  const tdEls = () => [...panel.querySelectorAll<HTMLElement>('.td-wrap'), ...panel.querySelectorAll<HTMLElement>('.td-l>:not(.td-list)')]; // 정할 일 + 그 아래 제목·참고·알아서 돌아가는 일
  const tdKey = (w: HTMLElement, i: number) => w.classList.contains('td-wrap') ? w.querySelector<HTMLElement>('.td-item')?.dataset.k ?? '' : `${w.tagName}.${w.className}#${i}`;
  const tdTops = () => new Map(tdEls().map((w, i) => [tdKey(w, i), w.getBoundingClientRect().top] as const));
  function flip(old: Map<string, number>): void {
    const { flip: duration, ease: easing } = config.motion;
    for (const [i, w] of tdEls().entries()) {
      const y = old.get(tdKey(w, i));
      if (y === undefined) { if (old.size) w.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing }); continue; }
      const d = y - w.getBoundingClientRect().top; if (Math.abs(d) > 1) w.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration, easing });
    }
  }
  let tabIndKey = '', plArrow = '';

  // ---------- 소리 ----------
  const sound = createSound();
  let skipping = false; // 1년 건너뛰기 동안은 효과음을 내지 않는다
  /** 효과음 한 곳. 아주 빠름에서는 매주·매달 반복음을 뺀다 */
  const sfx = (n: Sfx) => { if (!skipping && !(speed >= 4 && (n === 'weekTick' || n === 'monthClose'))) sound.play(n); }; // [다음 일까지]는 빠르기 SKIP_SPEED(8)라 아주 빠름 규칙을 따른다
  // 브라우저는 사용자 조작 안에서만 소리를 켤 수 있다(터치는 pointerup이 조작으로 인정되는 브라우저가 있어 둘 다)
  for (const ev of ['pointerdown', 'pointerup', 'keydown'] as const) document.addEventListener(ev, () => sound.unlock(), true);
  // 버튼 소리: 문서 전체 click 하나에서. 탭 전환·스위치·가격 −/+는 따로, 나머지 버튼은 tap
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('button, [role=button], summary, input[type=checkbox]');
    if (!b || b.matches(':disabled') || b.classList.contains('px-step')) return;
    sfx(b.closest('#tabs') || b.getAttribute('role') === 'tab' || b.dataset.act === 'ptab' || b.dataset.act === 'cotab' || b.dataset.act === 'rectab' ? 'tabSwitch'
      : b.matches('[data-act="autoPause"],[data-act="debug"],[data-act="snd"],#mutebtn,input[type=checkbox]') ? 'toggle' : 'tap');
  }, true);
  // 창 열기·닫기: 결과 창과 확인 창의 hidden이 바뀌는 한 곳에서
  for (const el of [sheet, $('#ask')]) new MutationObserver((ms) => { if ((ms[0].oldValue === null) === el.hidden) sfx(el.hidden ? 'close' : 'open'); }).observe(el, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });

  // ---------- 알림 ----------
  const keyed = new Map<string, HTMLElement>();
  const closers = new WeakMap<HTMLElement, () => void>();
  const TOAST_MAX = 2; // 한 번에 보이는 알림 수. 넘으면 오래된 보통 알림부터 닫는다(중요한 알림은 "+N"으로 접어 둔다)
  /** 키로 띄운 알림을 닫는다(그 알림이 가리키던 일을 이미 한 경우) */
  const dropToast = (key: string) => { const t = keyed.get(key); if (t?.isConnected) closers.get(t)?.(); };
  // ----- 1.0.0 알림 종류: 켜고 끄기(경고·결정 대기·시간을 멈춘 자동 멈춤은 늘 띄움), 기록함(최근 100건), 같은 종류 묶기 -----
  const noteCfg = ((): { cats: Record<string, boolean>; yearOpen: boolean } => { // 7.6.0 종류별 화면에 띄움/기록함만(기본값은 data/notify.json screen)·연 보고서 자동 열기
    const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
    return NT.readNoteSet(get(NT.NOTE_KEY), get(NT.NOTE_KEY_OLD), NOTE_CATS.map(([k]) => k));
  })(), noteSet = noteCfg.cats;
  const noteFixed = (c: NoteCat) => NOTE_CATS.find(([k]) => k === c)![2] === 'fixed';
  const noteOn = (c: NoteCat) => noteFixed(c) || noteSet[c] !== false;
  const catName = (c: NoteCat) => NOTE_CATS.find(([k]) => k === c)![3];
  interface NoteLog { id: number; week: number; cat: NoteCat; head: string; text: string; open?: { label: string; fn: () => void }; quiet?: boolean } // quiet(7.6.0): 화면에 띄우지 않고 기록함에만 둔 알림('새 소식'으로 센다)
  let noteLog: NoteLog[] = [], noteId = 0, noteSeen = 0; // noteSeen: 기록함을 마지막으로 연 때의 id
  const toastTimers = new WeakMap<HTMLElement, number>();
  // ----- 3.6.0 알림 묶기: 같은 주(빠른 배속이면 한 화면 갱신에 지나간 여러 주)에 같은 유형 알림이 2개 이상이면 "경쟁사 신차·동향 3건" 하나로.
  // 경고·결정 대기·자동 멈춤(끌 수 없는 유형)과 키 알림(월 결산 등)은 묶지 않는다. 기록함에는 하나씩 남고, 묶은 알림의 [펼쳐 보기]는 그 유형으로 거른 기록함을 연다. 화면 전용(sim 상태와 무관)
  type Queued = { text: string; kind: '' | 'alert' | 'bad'; head: string; ms: number; open?: { label: string; fn: () => void }; cat: NoteCat };
  let batchQ: Queued[] | null = null, relay = false;
  const grpItems = new Map<NoteCat, Queued[]>(); // 떠 있는 묶음 알림의 항목(묶음이 닫히면 새로 시작)
  const solo = new Map<NoteCat, { el: HTMLElement; item: Queued }>(); // 유형마다 마지막으로 하나만 띄운 알림(다음에 같은 유형이 오면 묶음으로 바꾼다)
  /** fn 동안의 알림을 모았다가 유형별로 띄운다(안쪽에서 다시 불리면 바깥 묶음에 합친다) */
  function batched<T>(fn: () => T): T {
    if (batchQ) return fn();
    batchQ = [];
    try { return fn(); } finally { const q = batchQ; batchQ = null; flushToasts(q); }
  }
  function flushToasts(q: Queued[]): void {
    const cats = [...new Set(q.map((x) => x.cat))];
    relay = true;
    try {
      for (const c of cats) {
        const items = q.filter((x) => x.cat === c), key = `grp-${c}`, live = keyed.get(key), on = !!live?.isConnected && !live.classList.contains('out');
        const one = solo.get(c), oneOn = !on && !!one?.el.isConnected && !one.el.classList.contains('out') && one.el.dataset.cat === c && !one.el.querySelector('[data-undo]');
        if (items.length === 1 && !on && !oneOn) { const x = items[0]; toast(x.text, x.kind, x.head, x.ms, '', x.open, x.cat); const el = $('#toasts').lastElementChild as HTMLElement | null; if (el?.dataset.cat === c) solo.set(c, { el, item: x }); continue; }
        if (oneOn) closers.get(one!.el)?.(); // 앞 화면 갱신에 하나로 띄운 같은 유형 알림도 묶음에 넣는다
        const all = [...(on ? grpItems.get(c) ?? [] : oneOn ? [one!.item] : []), ...items]; grpItems.set(c, all);
        const cut = (v: string) => (v.length > 46 ? `${v.slice(0, 45)}…` : v);
        const same = all.every((x) => x.head === all[0].head), text = all.slice(-3).reverse().map((x) => `· ${cut(x.head && !same ? `${x.head}: ${x.text}` : x.text)}`).join('\n') + (all.length > 3 ? `\n외 ${all.length - 3}건` : '');
        toast(text, all.some((x) => x.kind === 'alert') ? 'alert' : '', `${catName(c)} ${all.length}건`, Math.max(...all.map((x) => x.ms)), key, { label: '펼쳐 보기', fn: () => { noteTopic = c; showTodo('notes'); } }, c);
        const el = keyed.get(key); if (el) el.dataset.grp = '1';
      }
    } finally { relay = false; }
  }
  /** 작은 알림. key가 같은 알림은 새로 쌓지 않고 그 자리에서 내용만 바꾼다(월 결산처럼 자주 오는 것). 12초 이상 두는 알림(자동 멈춤·현금 경고·결정 대기·리콜·규제)은 중요한 알림.
   *  cat(1.0.0): 알림 종류. 주면 기록함에 남고, 꺼 둔 종류는 띄우지 않으며, 같은 종류가 떠 있는 동안 또 오면 "평판 변화 3건"으로 묶는다 */
  function toast(text: string, kind: '' | 'alert' | 'bad' = '', head = '', ms = kind ? 9000 : 4000, key = '', open?: { label: string; fn: () => void }, cat?: NoteCat): void {
    if (!cat && kind !== 'bad' && actHist >= 0) cat = ACT_TOPIC[curAct]; // 1.3.0 교육 보내기·채용 같은 조작 직후 알림도 유형을 따른다
    const shown = !cat || NT.noteShown(noteFixed(cat), actHist >= 0 && !ticking, noteOn(cat)); // 7.6.0 기록함만인 종류도 내가 방금 한 조작의 결과는 띄운다
    if (cat && game && cat !== 'act' && !relay) { noteLog.unshift({ id: ++noteId, week: game.state.week, cat, head: head || catName(cat), text, open, ...(shown ? {} : { quiet: true }) }); if (noteLog.length > 100) noteLog.length = 100; }
    if (!shown) return; // 기록함만: 위쪽 '새 소식' 숫자만 바뀐다(다음 화면 갱신)
    ms = NT.noteMs(cat, ms, config.notify.dailyMs);
    if (batchQ && cat && !relay && !key && kind !== 'bad' && !noteFixed(cat) && cat !== 'act' && cat !== 'pause') { batchQ.push({ text, kind, head, ms, open, cat }); return; } // 3.6.0 알림 묶기: 시간 진행 중의 알림은 모았다가 한 번에
    const box = $('#toasts');
    setVar(box, '--tt', `${Math.round(($('#alertbar').hidden ? $('#top') : $('#alertbar')).getBoundingClientRect().bottom + 8)}px`); // 폰: 상단바 바로 아래(7.7.0 경고 띠가 있으면 그 아래, 본문은 padToasts가 밀어 내린다)
    const undo = !open && undoFresh(); // 0.8.0: 되돌릴 수 있는 조작 직후의 알림에 [되돌리기]
    if (undo) { dropUndoBtns(); open = { label: '되돌리기', fn: doUndo }; ms = Math.max(ms, 8000); undoShown = true; } // 되돌릴 수 있는 것은 하나뿐: 이전 알림의 버튼은 없앤다
    const live = (x: HTMLElement | undefined) => !!x?.isConnected && !x.classList.contains('out');
    let n = 1, t = key ? keyed.get(key) : undefined;
    if (!live(t) && cat && !undo && GROUPED.has(cat) && !key.startsWith('grp-')) { // 같은 종류 묶기: 떠 있는 같은 종류 알림을 그 자리에서 바꾼다
      t = [...box.querySelectorAll<HTMLElement>('.toast')].find((x) => x.dataset.cat === cat && live(x) && !x.querySelector('[data-undo]'));
      if (t) { n = Number(t.dataset.n ?? 1) + 1; head = `${catName(cat)} ${n}건`; }
    }
    const fresh = !live(t);
    if (fresh) t = document.createElement('div'); else clearTimeout(toastTimers.get(t!));
    const el = t!;
    if (key) keyed.set(key, el);
    el.className = `toast ${kind}${fresh ? '' : ' seen'}`; // 바꿔 끼운 알림은 등장 움직임을 다시 하지 않는다
    if (cat) { el.dataset.cat = cat; el.dataset.n = String(n); }
    el.innerHTML = `<div>${head ? `<b>${esc(head)}</b>` : ''}${esc(text)}${open ? `<button class="open"${undo ? ' data-undo' : ''}>${esc(open.label)}</button>` : ''}</div><button class="x" aria-label="닫기">×</button>`;
    const close = () => { if (el.classList.contains('out')) return; el.classList.add('out'); foldToasts(); setTimeout(() => { el.remove(); foldToasts(); }, 300); };
    closers.set(el, close); if (ms >= 12000) el.dataset.imp = '1'; else delete el.dataset.imp;
    if (open) (el.querySelector('.open') as HTMLElement).onclick = () => { close(); open.fn(); };
    if (open && key === 'month') { el.classList.add('tap'); (el.firstElementChild as HTMLElement).onclick = (e) => { if (!(e.target as Element).closest('button')) { close(); open.fn(); } }; } // 월 결산 알림은 글을 눌러도 펼친다
    (el.querySelector('.x') as HTMLElement).onclick = close;
    if (fresh) { el.addEventListener('animationend', () => el.classList.add('seen'), { once: true }); box.appendChild(el); } // 등장 움직임은 한 번만(접었다 펼 때 다시 하지 않게)
    for (let lv = [...box.querySelectorAll<HTMLElement>('.toast:not(.out)')], c = lv.length; c > TOAST_MAX; c--) { const o = lv.find((x) => !x.dataset.imp && !x.classList.contains('out') && x !== el); if (!o) break; closers.get(o)!(); lv = lv.filter((x) => x !== o); }
    while (box.querySelectorAll('.toast').length > 6) box.querySelector('.toast')!.remove();
    foldToasts();
    toastTimers.set(el, window.setTimeout(close, ms));
  }
  /** 값이 바뀔 때만 CSS 변수를 쓴다(매 주 다시 쓰지 않게) */
  function setVar(el: HTMLElement, k: string, v: string): void { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); }
  /** 좁은 자리(폰·사무실 칸·무대 없는 화면 오른쪽 위)에서는 알림을 2개만 보이고 나머지는 "+N" 한 줄로 접는다 */
  function foldToasts(): void {
    const box = $('#toasts'), list = [...box.querySelectorAll<HTMLElement>('.toast:not(.out)')];
    const keep = box.classList.contains('open') ? 99 : TOAST_MAX, n = list.length - keep;
    // 1.0.0 접을 때는 버튼 없는 알림부터(오래된 순). 월 결산처럼 [펼쳐 보기]가 있는 알림이 새 알림 둘에 밀려 "+N" 속에 숨던 일(점검의 '안정 대기 30초 초과' 원인)을 줄인다
    const fold = new Set([...list.filter((t) => !t.querySelector('.open')), ...list.filter((t) => t.querySelector('.open'))].slice(0, Math.max(0, n)));
    list.forEach((t) => t.classList.toggle('folded', fold.has(t)));
    let more = box.querySelector<HTMLElement>('.more');
    if (n <= 0) { more?.remove(); if (list.length <= 2) box.classList.remove('open'); return; }
    if (!more) { more = document.createElement('button'); more.className = 'more'; more.onclick = () => { box.classList.add('open'); foldToasts(); }; box.prepend(more); }
    const mt = `+${n} 알림 더 보기`; if (more.textContent !== mt) more.textContent = mt;
  }
  const err = (reason: string) => { sfx('error'); toast(reason, 'bad', '할 수 없습니다'); };
  // ----- 0.8.0 되돌리기: 조작(act) 중에 되돌릴 수 있는 명령이 성공했으면 그 알림에 버튼, 알림이 없었으면 따로 한 줄 -----
  let actHist = -1, undoShown = false;
  const dropUndoBtns = () => { for (const b of document.querySelectorAll('#toasts [data-undo]')) b.remove(); };
  const undoFresh = () => !!game && actHist >= 0 && !undoShown && game.state.history.length > actHist && Q.undoInfo(game.state).available;
  function doUndo(): void {
    if (!game) return;
    const label = Q.undoInfo(game.state).label, r = game.undoLast();
    if (!r.ok) return err(r.reason);
    sheet.hidden = true; dirty = true; lastPanel = ''; staffPick.clear();
    dropUndoBtns();
    toast(`되돌렸습니다: ${label}`, '', '되돌리기', 5000, 'undo');
    if (saveSet.big) autoSave();
    render();
  }
  /** 넓은 사무실 배치(태블릿 가로)에서는 알림을 사무실 칸 오른쪽 위(띠 아래)에 작게, 최대 2개 띄워 사람들과 패널 버튼을 가리지 않는다 */
  function placeToasts(): void {
    const box = $('#toasts'), wide = $('#main').classList.contains('wide') && innerWidth >= 900, corner = $('#main').classList.contains('full') && innerWidth >= 900;
    box.classList.toggle('inofc', wide); box.classList.toggle('corner', corner); // 무대 없는 화면(회사·기록): 오른쪽 위(상단바 아래)
    if (corner) setVar(box, '--ct', `${Math.round($('#top').getBoundingClientRect().bottom + 8)}px`);
    foldToasts();
    const st = $('#stage').getBoundingClientRect();
    if (!wide) { setVar(box, '--tw', `${Math.round(Math.max(260, Math.min(400, st.width - (document.querySelector('#ov .ov.br') ? 200 : 24))))}px`); setVar(box, '--tb', `${Math.round(Math.max(16, innerHeight - st.bottom + 12))}px`); return; } // 0.9.0 무대 안 아래쪽(아래 핵심 수치 띠를 가리지 않게)
    const band = document.querySelector<HTMLElement>('#ov .ofc')?.getBoundingClientRect();
    setVar(box, '--ot', `${Math.round((band?.bottom ?? st.top) + 8)}px`);
    setVar(box, '--or', `${Math.round(innerWidth - st.right + 12)}px`);
  }

  /** 7.7.0 좁은 화면(폭 899px 이하): 위쪽에 뜬 알림이 본문 첫 줄을 덮지 않게, 알림 높이만큼 본문을 밀어 내린다(알림이 사라지면 되돌린다).
   *  알림 상자의 크기가 바뀔 때(뜨고 사라질 때)와 화면 크기가 바뀔 때 다시 잰다. 움직임 없이 바로 바뀐다 */
  function padToasts(): void {
    const m = $('#main'), box = $('#toasts');
    let pad = 0;
    if (innerWidth <= 899 && box.querySelector('.toast:not(.folded), .more')) { const b = box.getBoundingClientRect(), r = m.getBoundingClientRect(); if (b.height > 0 && b.top < r.top + r.height / 2) pad = Math.ceil(b.bottom + 6 - r.top); }
    const was = parseFloat(m.style.paddingTop) || 0, now = pad > 12 ? pad : 0;
    if (was === now) return;
    m.style.paddingTop = now ? `${now}px` : '';
    // 7.9.0 알림이 본문을 밀어 내리거나 다시 올릴 때 읽던 줄이 화면에서 같은 자리에 있게 안쪽 스크롤을 같은 만큼 옮긴다
    const sc = [panel, m].find((e) => e.scrollHeight > e.clientHeight + 1 && e.scrollTop > 0);
    if (sc) sc.scrollTop += now - was;
  }
  new ResizeObserver(padToasts).observe($('#toasts'));

  /** 화면 안 확인 창(alert/confirm 대신) */
  function ask(text: string, yes = '예', danger = false, no = '아니요'): Promise<boolean> {
    const box = $('#ask'), y = $('#ask-yes'), n = $('#ask-no');
    $('#ask-text').textContent = text; y.textContent = yes; y.className = `btn ${danger ? 'danger' : 'ink'}`; n.textContent = no;
    box.hidden = false; renderTop(); y.focus();
    return new Promise((res) => {
      const done = (v: boolean) => { box.hidden = true; y.onclick = n.onclick = null; renderTop(); res(v); };
      y.onclick = () => done(true); n.onclick = () => done(false);
    });
  }

  // ---------- 용어 설명(ⓘ 누르기 · 길게 누르기 · 마우스 올려 두기) ----------
  const tip = document.createElement('div');
  tip.id = 'tip'; tip.className = 'tip'; tip.hidden = true; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite');
  document.body.append(tip);
  let tipAnchor: HTMLElement | null = null, tipHover = false;
  /** 설명 글. 기술은 연구 화면과 같은 자료(설명 전체 + 효과) */
  /** 7.2.0 치트 표 설명(ⓘ) */
  const CHEAT_INFO: Record<string, { title: string; text: string }> = {
    'cheat:fit': { title: '손님 비중과 궁합', text: '손님 비중: 그 차급을 사는 손님 가운데 그 고객층의 몫(국내 자료 × 지금 시대 사건의 고객층 수요 배수. 해외 권역도 같은 비중을 씁니다). 궁합: 그 고객층이 느끼는 매력에 곱하는 값(1.0이 보통). 판매 계산이 쓰는 값 그대로입니다.' },
    'cheat:reg': { title: '권역별 가중치', text: '가중치는 그해 시대 사건을 반영했고, 해외 권역을 고르면 그 권역 취향을 곱해 다시 합 100%로 맞춘 값입니다. 권역은 가중치만 다르고 비중·궁합은 같습니다.' },
    'rm:tl': { title: '연표 읽는 법', text: `판매 중인 차는 위임이 교체하는 나이(${config.genAuto.fullChangeAt}개월)까지로 어림했습니다. 가로 연표의 세로 눈금은 출시 ${config.lifecycle.fullChange.afterMonths}개월(풀체인지 가능), 빗금 줄은 내년에 그 차급의 차가 없다는 뜻입니다.` },
    'cheat:plan': { title: '지금 설계의 매력', text: "매력 = 고객층 가중치 × 예상 등급(중간값) ÷ 5 × 궁합. 기획 화면의 '고객층 매력'은 궁합을 뺀 값(0~10)입니다." },
    'cheat:car': { title: '고객층 매력', text: '판매 계산이 쓰는 매력(올해 등급, 시대 사건을 반영한 가중치, 궁합)입니다. 가격·인지도·수명은 모든 고객층에 같게 걸려 순위를 바꾸지 않아 넣지 않았습니다.' },
  };
  function infoText(key: string): { title: string; text: string } | null {
    if (key.startsWith('tech:') && game) {
      const t = Q.researchInfo(game.state).fields.flatMap((f) => f.techs).find((x) => x.id === key.slice(5));
      const base = infoOf(key);
      if (t) return { title: t.name, text: base ? `${base.text} (${t.year}년 기술)` : `${t.desc} 효과: ${t.effects}. ${t.year}년 기술.` };
    }
    if (key === 'term:평판' && game) { // 1.0.0 평판 ⓘ: 지금 평판의 효과 목록과 다음 문턱(평판에는 위 상한이 없다)
      const base = infoOf(key), R = Q.reputationInfo(game.state);
      return { title: `평판 ${Math.round(R.value)}`, text: `${base ? `${base.text} ` : ''}지금 효과: ${R.effects.map((e) => `${e.label} ${e.text}`).join(' · ')}.${R.soft ? ` 100을 넘어 효과가 완만하게 늘어납니다(효과 ${Math.round(R.effect)}).` : ''}${R.next ? ` 다음 문턱: 평판 ${R.next.rep} — ${R.next.text}.` : ''}` };
    }
    if (key in CHEAT_INFO) return CHEAT_INFO[key];
    return infoOf(key);
  }
  function showTip(key: string, anchor: HTMLElement, hover = false): void {
    const inf = infoText(key);
    if (!inf) return;
    tip.innerHTML = `<b>${esc(inf.title)}</b><p>${esc(inf.text)}</p>${hover ? '' : '<button class="btn tip-x" data-tipclose>닫기</button>'}`;
    tip.classList.toggle('hover', hover); tip.dataset.key = key; tip.hidden = false; tipAnchor = anchor; tipHover = hover;
    if (innerWidth < 600) { tip.classList.add('sheetlike'); tip.style.left = tip.style.top = ''; return; } // 폰: 아래에서 올라오는 카드
    tip.classList.remove('sheetlike');
    const r = anchor.getBoundingClientRect(), w = Math.min(340, innerWidth - 24), h = tip.offsetHeight;
    tip.style.width = `${w}px`;
    tip.style.left = `${Math.round(Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)))}px`;
    tip.style.top = `${Math.round(r.bottom + 8 + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : r.bottom + 8)}px`;
  }
  const hideTip = () => { tip.hidden = true; tipAnchor = null; tipHover = false; };
  const tipKeyOf = (el: Element | null): [HTMLElement, string] | null => { const t = el?.closest<HTMLElement>('[data-info],[data-tip]'); return t ? [t, (t.dataset.info ?? t.dataset.tip)!] : null; };
  let press = 0, pressAt = [0, 0], swallowClick = false, hoverT = 0;
  // 클릭은 화면 조작보다 먼저(캡처) 본다: ⓘ면 설명만, 길게 누른 뒤의 클릭은 버린다, 설명 밖을 누르면 닫는다
  document.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); return; }
    if (t.closest('[data-tipclose]')) { hideTip(); e.stopPropagation(); return; }
    const i = t.closest<HTMLElement>('[data-info]');
    if (i) { e.preventDefault(); e.stopPropagation(); if (!tip.hidden && !tipHover && tipAnchor === i) hideTip(); else showTip(i.dataset.info!, i); return; }
    if (!tip.hidden && !tip.contains(t)) hideTip();
  }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if ((e.key === 'Enter' || e.key === ' ') && t.matches?.('[data-info]')) { e.preventDefault(); e.stopPropagation(); showTip(t.dataset.info!, t); }
    else if (e.key === 'Escape' && !tip.hidden) { hideTip(); e.stopImmediatePropagation(); }
  }, true);
  document.addEventListener('pointerdown', (e) => {
    clearTimeout(hoverT); clearTimeout(press); swallowClick = false;
    const k = e.button === 0 ? tipKeyOf(e.target as Element) : null;
    if (!k) return;
    pressAt = [e.clientX, e.clientY];
    press = window.setTimeout(() => { press = 0; showTip(k[1], k[0]); swallowClick = true; setTimeout(() => { swallowClick = false; }, 800); }, 500);
  }, true);
  document.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 10) { clearTimeout(press); press = 0; } }, true); // 끌기·스크롤이면 취소
  const endPress = () => { clearTimeout(press); press = 0; };
  document.addEventListener('pointerup', endPress, true); document.addEventListener('pointercancel', endPress, true);
  document.addEventListener('contextmenu', (e) => { if (tipKeyOf(e.target as Element)) e.preventDefault(); }); // 길게 누르기의 기본 메뉴 대신 설명
  // PC: 마우스를 0.6초 올려 두면 설명(누를 수 없는 작은 말풍선), 벗어나면 닫힘
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const k = tipKeyOf(e.target as Element), from = tipKeyOf(e.relatedTarget as Element | null);
    if (!k || from?.[0] === k[0]) return;
    clearTimeout(hoverT);
    hoverT = window.setTimeout(() => { if (tip.hidden || tipHover) showTip(k[1], k[0], true); }, 600);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const k = tipKeyOf(e.target as Element), to = e.relatedTarget as Element | null;
    if (!k || (to && k[0].contains(to))) return;
    clearTimeout(hoverT); if (tipHover && tipAnchor === k[0]) hideTip();
  });

  // ---------- 3D 무대 ----------
  function makeStage(): void {
    stage?.dispose(); stage = null; lookKey = '';
    const old = $<HTMLCanvasElement>('#cv'), cv = old.cloneNode() as HTMLCanvasElement;
    old.replaceWith(cv);
    if (Stage.supported()) { try { stage = new Stage(cv, $('#stage')); } catch { stage = null; } }
    cv.hidden = !stage;
    $('#fb').hidden = true;
  }
  /** 개발 탭의 사무실(13.1). null이면 사무실을 숨기고 3D 무대로 돌아간다 */
  function showOffice(v: OfficeView | null): void {
    officeOn = !!v;
    const host = $('#office');
    host.hidden = !v; $<HTMLCanvasElement>('#cv').hidden = !stage || !!v;
    if (v) {
      $('#fb').hidden = true; setOfficeInset();
      office ??= createOffice(host);
      office.update(v); officeLast = v; // update → emit 순서
      // 점수 글자는 약 1.8초 떠 있으므로 그보다 자주 보내지 않는다(아주 빠름이면 한 주가 0.75초라 겹친다). 못 보낸 것은 다음 주 기록이 바꿔 끼운다
      const now = performance.now(), due = now - officeSent >= OFFICE_GAP_MS, ev = officeEvents.filter((e) => due || e.kind === 'say');
      if (ev.length) {
        if (due) officeSent = now;
        const left = officeEvents.filter((e) => !ev.includes(e)); officeEvents.length = 0; officeEvents.push(...left);
        officeScores += ev.filter((e) => e.kind === 'score').length; office.emit(ev);
      }
    } else { const keep = officeEvents.filter((e) => e.kind === 'say').slice(-2); officeEvents.length = 0; officeEvents.push(...keep); } // 주간 점수는 버리고 말풍선만 남긴다
    stageOn();
  }
  /** 사무실 모듈이 위쪽 띠 아래 공간의 가운데에 맞추도록 띠의 실제 높이를 알려 준다 */
  function setOfficeInset(): void {
    const band = document.querySelector<HTMLElement>('#ov .ofc');
    $('#office').style.setProperty('--office-top-inset', `${band ? Math.round(band.getBoundingClientRect().height) : 0}px`);
  }
  addEventListener('resize', () => { if (officeOn) setOfficeInset(); placeToasts(); padToasts(); if (game && title.hidden && (screen === 'garage' || screen === 'launch')) { lastPanel = ''; render(); } }); // 사무실의 크기 감시(ResizeObserver)보다 먼저 돈다
  function officeView(p?: Project): OfficeView {
    const s = game!.state;
    return {
      level: Math.min(config.hq.levels.length, Math.max(1, s.hqLevel)) as OfficeView['level'], phase: p && !p.waiting ? p.phase : 'rest', budget: p?.budget ?? 'normal',
      // 출시 대기면 쉬는 모습. 교육·휴식 중이면 일하지 않는 자세. 영업 직원은 프로젝트 없이도 일하는 중
      staff: Q.staffInfo(s).map((x) => ({ id: String(x.id), name: x.name, role: x.role, condition: x.condition, working: x.status === 'working' || x.status === 'sales', ...(x.elite ? { elite: true } : {}) })), // 4.1.0 전담팀원은 금색 자리
      projectName: p ? `${p.name}${p.kind === 'facelift' ? ' 페이스리프트' : ''}` : undefined,
      carSvg: p ? silhouetteSvg(projLook(p, ui.colors[p.id] ?? PAINT[0][1]), { color: ui.colors[p.id] ?? PAINT[0][1] }) : undefined,
      progress: p ? (p.phase === 'design' ? p.weeksDone / p.designWeeks : 1) : undefined, defects: p?.defectEst, logo: myLogo(32),
      year: yearOf(s.week), execs: Q.execInfo(s).roles.flatMap((r) => r.holder ? [{ id: `x${r.holder.staffId}`, name: r.holder.name, title: r.title }] : []), execExtra: s.world?.regions.length ? 1 : 0, // 5.5.1 해외 담당 임원 책상 // M3 시대별 집기, 임원실
    };
  }
  /** 주간 개발 기록 → 사무실 연출: 직원마다 가장 큰 능력치 1개(정수, 0이면 생략), 결함 증감 */
  function officeFromWeek(e: DevWeekEvent): OfficeEvent[] {
    const out: OfficeEvent[] = [];
    for (const x of e.staff) {
      const [k, v] = STATS.map((k) => [k, Math.round(x.stats[k])] as [Stat, number]).sort((a, b) => b[1] - a[1])[0];
      if (v > 0) out.push({ kind: 'score', staffId: String(x.id), stat: STAT_NAME[k], amount: v });
    }
    if (e.defectsAdded >= 0.5) out.push({ kind: 'defectFound' });
    if (e.defectsRemoved >= 0.5) out.push({ kind: 'defectFixed' });
    return out;
  }
  /** 모양 후보 썸네일(한 번 만든 것은 캐시). WebGL이 없으면 옆모습 SVG */
  function thumb(look: CarLook, yaw = -0.65, w = 240, h = 150): string {
    if (yaw === -0.65 && look.bodyId === 'pickup') yaw = PICKUP_YAW; // 픽업은 기본 각도에서 짐칸이 안 보인다
    if (!stage) return silhouetteSvg(look, { color: look.color });
    const key = JSON.stringify([look, yaw, w, h]);
    let url = thumbs.get(key);
    if (!url) { try { url = stage.renderThumb(look, w, h, yaw); } catch { return silhouetteSvg(look, { color: look.color }); } thumbs.set(key, url); }
    return `<img src="${url}" alt="" width="${w}" height="${h}">`;
  }

  /** 무대에 차를 올린다. null이면 빈 원판 */
  function showLook(look: CarLook | null): void {
    const key = look ? JSON.stringify({ ...look, color: '' }) : '';
    if (!look) { stage?.clear(); $('#fb').hidden = true; lookKey = ''; return; }
    if (stage) {
      if (key !== lookKey) {
        if (look.bodyId === 'pickup' && !lookKey.includes('"bodyId":"pickup"')) stage.setYaw(PICKUP_YAW); // 픽업은 짐칸이 보이게 뒤 3/4에서 시작
        stage.setCar(look);
      } else stage.setColor(look.color);
      stage.aim(photo ? PH_YAW[photo.angle] : screen === 'lift' || (screen === 'plan' && planTab === 'look') ? LP.aimYaw() : null); // 1.0.0 외관을 고를 때는 고르는 부품이 보이는 각도로
    }
    else { const fb = $('#fb'); fb.hidden = false; fb.innerHTML = silhouetteSvg(look, { color: look.color }); }
    lookKey = key;
  }
  /** 출시 순간 무대 사진(작은 JPEG로 줄여 저장 데이터에 넣는다) */
  function snapPhoto(key: string | number): void {
    if (!stage) return;
    let url = '';
    try { url = stage.snapshot(); } catch { return; }
    const img = new Image();
    img.onload = () => {
      const W = 400, H = 250, c = document.createElement('canvas'); c.width = W; c.height = H;
      const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
      const g = c.getContext('2d')!;
      g.fillStyle = '#e4e8ed'; g.fillRect(0, 0, W, H);
      g.drawImage(img, (W - w) / 2, Math.min(0, Math.max(H - h, H * 0.55 - h * 0.55)), w, h);
      ui.photos[key] = c.toDataURL('image/jpeg', 0.82);
    };
    img.src = url;
  }

  // ---------- 시간 ----------
  const deciding = () => screen === 'start' || screen === 'plan' || screen === 'lift' || screen === 'derive' || screen === 'launch' || screen === 'unveil'; // unveil(7.0.0): 공개 무대 화면도 시간을 멈춘다
  const isHeld = (): boolean => !game || !title.hidden || !sheet.hidden || !$('#ask').hidden || deciding() || game.state.status !== 'playing';
  const decisionHeld = (): boolean => !!game && title.hidden && (!sheet.hidden || !$('#ask').hidden || deciding());

  const waitSeen = new Set<number>(); // 출시 대기 알림을 띄운 프로젝트
  let skipPause = false; // 개발자 메뉴 1년 건너뛰기: 자동 멈춤 무시
  let quietChoice = false; // 점검용 __car.tick: 사건 창을 띄우지 않는다(popups를 주면 띄움)
  let weekFresh = false; // 한 주에 여러 프로젝트의 주간 기록이 오면 모두 모은다
  let weekReports = 0; // 이번 주(월 결산)에 새로 온 임원 보고 수
  function tickOnce(): GameEvent[] { return batched(tickRaw); }
  let ticking = false; // 7.6.0 시간 진행 중(조작 안의 1년 건너뛰기 포함)의 알림은 조작 결과가 아니다
  function tickRaw(): GameEvent[] { ticking = true; try { return tickBody(); } finally { ticking = false; } }
  function tickBody(): GameEvent[] {
    if (!game) return [];
    const eds = new Set(allGens(game.state).flatMap((g) => g.editions.map((x) => x.id))); // 1.3.0 위임한 차의 자동 출시를 알아보려고
    const ev = game.tick();
    weekReports = ev.reduce((a, e) => a + (e.kind === 'execReport' ? e.count : 0), 0);
    logDev(); weekFresh = true; sfx('weekTick'); dirty = true;
    dropUndoBtns(); // 주가 바뀌면 되돌릴 수 없다
    for (const e of ev) onEvent(e);
    for (const g of allGens(game.state)) for (const x of g.editions) if (!eds.has(x.id)) autoLaunched(g, x);
    if (saveSet.every === 'week') autoSave();
    return ev;
  }
  /** 1.3.0 이 개발이 '출시까지 위임'인가(sim의 autoLaunch와 같은 차종 기준) */
  const autoLaunchOn = (p: Project): boolean => { const s = game!.state, id = p.kind === 'fullchange' ? p.targetId : p.kind === 'derivative' ? p.into : Q.nameplateOf(s, p.targetId ?? -1)?.id; return id !== undefined && id !== null && !!s.execs?.genAuto?.[id]?.launch && Q.genAutoInfo(s).available; };
  /** 1.3.0 세대교체 위임으로 자동 출시된 차: 게임을 끊지 않고 알림만. 누르면 그 차의 공개 장면·시승기(페이스리프트는 신문) */
  function autoLaunched(g: Generation, ed: Generation['editions'][number]): void {
    const lift = ed.kind === 'facelift', what = `「${nameOf(g)}」 ${g.number}세대${lift ? ' 페이스리프트' : ''}`;
    toast(`${what}${josa(what, '을/를')} 기획 임원이 출시했습니다(세대교체 위임).${lift ? '' : ` 평론 평균 ${score(g.reviewAvg)}.`}`, 'alert', '위임한 차 출시', 12000, '', { label: lift ? '신문 보기' : '공개 장면·시승기', fn: () => {
      if (!sellingGens(game!.state).includes(g)) { if (lift) showNews(ed.headline ?? '', '', monthOf(ed.launchWeek)); else showReview(g); return; }
      garageAt(g.id); const k = lift ? `e${ed.id}` : g.id; if (!ui.photos[k]) snapPhoto(k);
      launchScene(g, lift ? ed : undefined);
    } }, 'launch');
  }
  /** 출시 공개 장면(설정이 켜져 있고 3D 무대가 있으면) → 평론 창(새 세대) 또는 신문(페이스리프트). 무대에는 그 차가 올라가 있어야 한다 */
  function launchScene(g: Generation, ed?: Generation['editions'][number], rep?: number, news?: string): void {
    const after = () => { if (ed) showNews(ed.headline ?? news ?? '', `${nameOf(g)}${josa(nameOf(g), '이/가')} 새 얼굴로 돌아왔다. 판매가 되살아나고 인지도도 오를 것으로 보인다.`, undefined, undefined, true); else showReview(g, rep); };
    const vn = Q.variantById(g.variant)?.name;
    if (stage && revealWanted(stage)) { openSheet(); playReveal({ stage, sheet, body: sheetBody, kind: ed ? 'facelift' : 'new', name: nameOf(g), sub: `${g.number}세대${ed ? ' 페이스리프트' : ''}${vn ? ` · ${vn}` : ''} · ${bodyById(g.body).name} · ${segName(g.segment)}용`, sound: () => sfx('launch'), done: after }); }
    else after();
  }
  // ----- 7.0.0 공개 무대 화면(창이 아닌 한 화면): 어두운 무대 → 덮개를 벗기며 조명이 켜짐 → 이름·제원·표어. 약 4초, 건너뛰기, 설정 '공개 장면'이 꺼져 있거나 배속이 빠르면 띄우지 않는다 -----
  let unv: { id: number; rep: number; phase: 'cover' | 'lit' | 'done'; timers: number[] } | null = null;
  const UNV_T = { lift: 1.3, done: 3.9 }; // 덮개를 벗기는 때, 장면이 끝나는 때(초)
  function unveilScene(g: Generation, rep: number): void {
    if (!stage || !revealWanted(stage) || runSpeed >= 4) { showReview(g, rep); return; } // 7.1.1 지금 빠르기(출시 대기에서 자동으로 멈춰 0)가 아니라 고른 빠르기로 본다
    endUnveil();
    unv = { id: g.id, rep, phase: 'cover', timers: [] };
    stage.setBackdrop('dark'); $('#stage').classList.add('bg-dark'); stage.setRevealLight('dark'); stage.setYaw(-1.25); stage.setAutoRotate(true);
    go('unveil'); stage.setCover(true); // 무대에 차가 오른 뒤 덮개 크기를 맞춘다
    const at = (sec: number, fn: () => void) => unv!.timers.push(window.setTimeout(fn, sec * 1000));
    at(UNV_T.lift, () => { stage!.setCover(false); stage!.setRevealLight('lit'); sfx('launch'); unvPhase('lit'); });
    at(UNV_T.done, () => unvPhase('done'));
  }
  function unvPhase(p: 'lit' | 'done'): void { if (!unv) return; unv.phase = p; lastPanel = ''; lastOv = ''; render(); if (p === 'done') panel.querySelector<HTMLElement>('[data-act="unvClose"]')?.focus(); }
  /** 장면을 끝내고 무대를 평소로(덮개·조명·배경) */
  function endUnveil(): void {
    if (!unv) return;
    unv.timers.forEach(clearTimeout); unv = null;
    stage?.setCover(false, true); stage?.setRevealLight('off'); stage?.setBackdrop('hall'); $('#stage').classList.remove('bg-dark');
  }
  function unveilView(): View {
    const s = game!.state, U = unv!, g = Q.generationById(s, U.id)!, sh = g.show!, ed = g.editions[0], base = Q.genBasePrice(s, g);
    const where = Q.venueText(sh.venue, sh.region), size = Q.UNVEIL_SIZES[sh.lv].name;
    const ovh = ovTop(`신차 공개 · ${esc(size)} · ${esc(where)}`, esc(nameOf(g)), `${g.number}세대 · ${bodyById(g.body).name} · ${segName(g.segment)}용`);
    const lines = [specLine(g.body, g.powertrain, ed.tier, g.segment), `가격 ${num(ed.price)}만원 · 평론 평균 ${score(g.reviewAvg)}`, `사전 계약 ${num(sh.pre)}대${sh.tz ? ' · 콘셉트카로 예고된 차' : ''}`, `행사비 ${money(sh.cost)}`];
    const btns = U.phase === 'done' ? `<button class="btn" data-act="unvPhoto">사진 모드로</button><button class="go" data-act="unvClose">닫기 · 평론 보기</button>` : `<button class="btn ink" data-act="unvSkip">건너뛰기 <span aria-hidden="true">▸</span></button>`;
    const card = `<div class="card unv-card ph-${U.phase}" aria-live="polite"><p class="lbl">${esc(size)} · ${esc(where)}</p><h2 class="unv-name">${esc(nameOf(g))} <small>${g.number}세대</small></h2>
      <p class="unv-slogan">${esc(Q.unveilSlogan(g, base))}</p><ul class="unv-spec">${lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><div class="row unv-btns">${btns}</div></div>`;
    return { ov: ovh, panel: card, look: genLook(g) };
  }

  // ----- 0.8.0 자동 저장: 연속 요청은 묶어 한 번(프레임을 끊지 않게), 실패는 한 번만 알림 -----
  let saveTimer = 0, saveFailNoted = false, lastAuto: number | null = null; // lastAuto: 마지막 자동 저장의 게임 주
  function autoSave(now = false): void {
    if (!game || game.state.status !== 'playing') return;
    if (now) { clearTimeout(saveTimer); saveTimer = 0; void saveAuto(); return; }
    if (!saveTimer) saveTimer = window.setTimeout(() => { saveTimer = 0; void saveAuto(); }, 700);
  }
  const notePast = (g: Game) => { PN.recordPast(g.state, Q.startYearOf(g.state), yearOfMonth, Date.now()); PN.recordScen(g.state); }; // 1.5.0 지난 판의 차 이름(이 기기), 6.2.0 시나리오 달성 기록
  async function saveAuto(): Promise<void> {
    const g = game; if (!g) return;
    notePast(g);
    const week = g.state.week, ok = await S.put('auto', S.makeSave(g, uiSnap()));
    if (ok) { if (g === game) lastAuto = week; if (sync?.id) syncSoon(); return; }
    if (!saveFailNoted) { saveFailNoted = true; toast('자동 저장에 실패했습니다. 브라우저 저장 공간이 부족하거나 저장이 막혀 있습니다. 메뉴에서 파일로 내보내 두세요.', 'bad', '자동 저장', 12000, 'savefail', undefined, 'warning'); }
  }
  // ----- 1.6.0 기기 연동(GitHub 비밀 Gist): 자동 저장 뒤 60초에 한 번까지 올리고, 처음 화면에서 서버 rev가 다르면 불러올지 묻는다. 실패는 메뉴의 한 줄과 알림으로만 -----
  let sync = CL.loadCfg(), syncBusy = false, syncConflict: CL.CloudMeta | null = null, syncChecked = false, syncDev = '';
  const net = (u: string, i?: RequestInit) => fetch(u, i);
  const guessDevice = () => (matchMedia('(pointer: coarse)').matches ? '태블릿' : 'PC');
  const syncTime = (iso: string) => { const t = new Date(iso), p = (n: number) => String(n).padStart(2, '0'); return Number.isNaN(t.getTime()) ? '' : `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`; };
  const metaLine = (m: CL.CloudMeta) => `${m.company}, ${m.date}, ${syncTime(m.at)} 저장`;
  const syncLine = () => !sync ? '연동하지 않았습니다.'
    : syncConflict ? `서버에 다른 기기(${syncConflict.device})의 저장이 있어 올리기를 멈췄습니다(${metaLine(syncConflict)}). 아래에서 고르세요.`
    : syncBusy ? '서버와 주고받는 중입니다.'
    : sync.fail ? `실패: ${sync.fail}. 저장은 이 기기에 남아 있습니다.${sync.last ? ` 마지막으로 올린 시각 ${syncTime(sync.last)}.` : ''}`
    : sync.last ? `마지막으로 올린 시각 ${syncTime(sync.last)}` : '아직 올리지 않았습니다.';
  function syncShow(): void { const b = document.querySelector('.sync-box'); if (b) b.outerHTML = syncBox(); }
  function syncFail(e: unknown): void {
    const why = CL.failText(e);
    if (sync && sync.fail !== why) toast(`${why}. 게임은 그대로 진행되고 저장은 이 기기에 남습니다.`, 'bad', '기기 연동', 9000, 'sync', { label: '메뉴', fn: () => void showMenu() }, 'warning'); // 같은 실패는 한 번만 알린다
    if (sync) { sync.fail = why; CL.saveCfg(sync); }
  }
  /** 자동 저장 칸의 판을 올린다(force: 서버 rev가 달라도 덮어씀) */
  async function syncUp(force = false): Promise<void> {
    if (!sync?.id || syncBusy || (syncConflict && !force)) return;
    syncBusy = true; syncShow();
    try {
      const save = await S.get('auto'); if (!save?.game) return;
      const r = await CL.upload(net, sync, { save, past: PN.loadPast() }, { date: Q.dateLabel(save.game.week), gameVersion: CAR_VERSION }, new Date(), force);
      if (r.conflict) { syncConflict = r.meta; toast(`서버에 다른 기기(${r.meta.device})의 저장이 있어 올리지 않았습니다. 메뉴의 기기 연동에서 고르세요.`, 'alert', '기기 연동', 12000, 'sync', { label: '메뉴', fn: () => void showMenu() }, 'warning'); }
      else syncConflict = null;
      CL.saveCfg(sync);
    } catch (e) { syncFail(e); } finally { syncBusy = false; syncShow(); }
  }
  const syncSoon = CL.throttle(() => void syncUp());
  /** 서버 저장 확인 → 불러올지 묻기. manual: 메뉴의 [서버에서 불러오기](rev가 같아도 묻는다) */
  async function syncCheck(manual: boolean): Promise<void> {
    if (!sync?.id || syncBusy) return;
    let m: CL.CloudMeta;
    try { m = await CL.peek(net, sync); } catch (e) { syncFail(e); syncShow(); return; }
    if (m.rev === 0) { if (manual) toast('서버에 아직 올린 저장이 없습니다.', '', '기기 연동'); return; }
    if (!manual && m.rev === (sync.rev ?? 0)) return;
    if (m.saveVersion > SAVE_VERSION) { toast(CL.NEWER_TEXT, 'bad', '기기 연동', 15000, 'sync'); return; }
    const q = manual ? `서버의 저장(${m.device}: ${metaLine(m)})을 불러올까요?` : `다른 기기(${m.device})의 저장이 더 최신입니다(${metaLine(m)}). 불러올까요?`;
    if (!(await ask(`${q}\n이 기기의 자동 저장은 '연동 전 백업'으로 한 벌 남깁니다.${game && title.hidden && dirty ? ' 지금 판에서 저장하지 않은 진행은 사라집니다.' : ''}`, '불러오기'))) return;
    syncBusy = true; syncShow();
    try {
      const d = await CL.download(net, sync), r = S.parse(d.body.save);
      if (!r.ok) throw new CL.CloudError(r.error);
      const cur = await S.get('auto'); if (cur) await S.put('backup', cur);
      await S.put('auto', d.body.save); PN.mergePast(d.body.past);
      sync.rev = d.meta.rev; sync.fail = undefined; syncConflict = null; CL.saveCfg(sync);
      syncBusy = false; adopt(r.game, r.ui); toast(`${d.meta.device}의 저장을 불러왔습니다(${metaLine(d.meta)}).`, '', '기기 연동', 6000);
    } catch (e) { syncFail(e); }
    syncBusy = false; syncShow();
  }
  /** 메뉴의 기기 연동 칸 */
  function syncBox(): string {
    const dev = `<label class="lbl" for="sy-dev">이 기기 이름</label><input class="namein" id="sy-dev" type="text" maxlength="12" value="${esc(sync?.device ?? (syncDev || guessDevice()))}" autocomplete="off">`;
    return `<div class="sync-box"><p class="lbl sync-h">기기 연동 ${ib('term:기기 연동')}</p>${sync ? `${dev}<p class="hint sync-line">${esc(syncLine())}</p>
      ${syncConflict ? '<div class="row"><button class="btn danger" data-act="syncForce">이 기기 것으로 덮어쓰기</button><button class="btn ink" data-act="syncDown">서버 것 불러오기</button></div>' : ''}
      <div class="row"><button class="btn ink" data-act="syncUp" ${syncBusy ? 'disabled' : ''}>지금 올리기</button><button class="btn" data-act="syncDown" ${syncBusy ? 'disabled' : ''}>서버에서 불러오기</button><button class="btn" data-act="syncOff">연동 끄기</button></div>`
      : `<label class="lbl" for="sy-token">GitHub 토큰(gist 권한)</label><input class="namein" id="sy-token" type="password" autocomplete="off" spellcheck="false">${dev}<button class="btn ink" data-act="syncOn" ${syncBusy ? 'disabled' : ''}>연동 켜기</button><p class="hint sync-line">${esc(syncLine())}</p>`}</div>`;
  }
  const hideSave = () => { if (game && title.hidden && saveSet.every !== 'off') autoSave(true); }; // 탭을 숨기거나 닫을 때
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideSave(); });
  addEventListener('pagehide', hideSave);
  // ----- 0.8.0 연 보고서 -----
  function yearReportDue(y: number): void {
    if (skipping) return; // 개발자 메뉴 1년 건너뛰기 중에는 띄우지 않는다
    const dec = (y + 1) % 10 === 0 ? y - 9 : null; // 0.10.0 10년 회고: 1979·1989·… 12월 결산 뒤(신문을 먼저, 연 보고서는 알림으로)
    if (noteCfg.yearOpen && !quietChoice && sheet.hidden && $('#ask').hidden && title.hidden) { // 7.6.0 설정 › 알림에서 켠 때만 창을 연다(기본은 알림만, 시간도 멈추지 않는다)
      if (skip) endSkip('');
      if (dec !== null) { showDecade(dec); toast(`${y}년 연 보고서도 나왔습니다.`, 'alert', '연 보고서', 9000, 'year', { label: '보기', fn: () => showYearReport(y) }, 'year'); } else showYearReport(y);
      return;
    }
    queueMicrotask(() => { // 7.6.0 같은 주의 다른 알림(한 번에 2개)에 밀려 바로 사라지지 않게 그 주 알림 뒤에 띄운다
      if (dec !== null) toast(`${dec}년대 10년 회고 신문이 나왔습니다. 기록 탭에서도 볼 수 있습니다.`, 'alert', '10년 회고', 9000, 'decade', { label: '보기', fn: () => showDecade(dec) }, 'year');
      toast(`${y}년 연 보고서가 나왔습니다. 기록 탭에서도 볼 수 있습니다.`, 'alert', '연 보고서', 9000, 'year', { label: '보기', fn: () => showYearReport(y) }, 'year');
    });
  }
  const pctDiff = (a: number, b: number | null | undefined) => (b === null || b === undefined || !b ? '' : ` <small class="${a >= b ? 'pos' : 'neg'}">전년 대비 ${a >= b ? '+' : '−'}${Math.abs(Math.round(((a - b) / Math.abs(b)) * 100))}%</small>`);
  const amtDiff = (a: number, b: number | null | undefined) => (b === null || b === undefined ? '' : ` <small class="${a >= b ? 'pos' : 'neg'}">전년 대비 ${money(a - b, true)}</small>`);
  /** 0.10.0 10년 회고 신문 창 */
  function showDecade(d: number): void {
    if (!game) return;
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="yr">${I.decadePaper(game.state, d, myLogo(22))}</div>`;
    openSheet(true); renderTop();
  }
  /** 5.8.0 연 보고서의 미래 기술: 그해 투자와 끝낸 단계 */
  function yearFuture(y: number): string {
    const s = game!.state, spent = s.years?.[y]?.future ?? 0, done = Q.futureInfo(s).projects.flatMap((p) => p.stages.filter((x) => x.doneAt !== null && yearOfMonth(x.doneAt) === y).map((x) => `${p.name} ${x.i + 1}단계 「${x.name}」${x.first ? ' · 세계 최초' : ''}`));
    return spent || done.length ? `<p class="lbl">미래 기술</p><p class="hint yr-fut">투자 ${money(spent)}</p>${li0(done)}` : '';
  }
  /** 5.9.0 연 보고서의 특별한 차: 지출·수입, 그해 공개·완성한 차 */
  function yearSpecial(y: number): string {
    const s = game!.state, x = s.years?.[y]?.special, cars = (s.special?.cars ?? []).filter((c) => c.status !== 'build' && yearOfMonth(c.done) === y).map((c) => `${c.kind === 'concept' ? '콘셉트카' : '초고급차'} 「${c.name}」 ${c.kind === 'concept' ? '공개' : '완성'}`);
    return x || cars.length ? `<p class="lbl">특별한 차</p><p class="hint yr-sp">지출 ${money(x?.spent ?? 0)} · 수입 ${money(x?.rev ?? 0)}</p>${li0(cars)}` : '';
  }
  const li0 = (xs: string[]) => (xs.length ? `<ul class="yr-list">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  /** 4.0.0 연 보고서의 해외 비중(연 기록) */
  function yearWorld(y: number): string {
    const L = game!.state.years?.[y], w = L?.world; if (!L || !w) return '';
    const ids = Object.keys(w), ov = ids.reduce((a, k) => a + w[k].revenue, 0);
    return `<p class="lbl">해외 <small class="hint">매출의 ${L.revenue > 0 ? Math.round((ov / L.revenue) * 100) : 0}%</small></p><table class="tbl yr-world"><tr><th>권역</th><th class="r">판매</th><th class="r">매출</th><th class="r">이익</th></tr>${ids.map((k) => `<tr><td>${esc(WD.regionName(k))}</td><td class="r">${num(w[k].sold)}대</td><td class="r">${money(w[k].revenue)}</td><td class="r ${w[k].profit >= 0 ? 'pos' : 'neg'}">${money(w[k].profit, true)}</td></tr>`).join('')}</table>`;
  }
  function showYearReport(y: number): void {
    if (!game) return;
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    const r = Q.yearReport(game.state, y), m = r.money, li = (xs: string[], none: string) => (xs.length ? `<ul class="yr-list">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="hint">${none}</p>`);
    const kp = (label: string, v: string, extra: string, cls = '') => `<div class="kpi"><small>${label}</small><b class="${longCls(cls, v)}">${v}</b>${extra}</div>`;
    const money4 = m ? `<div class="kpis yr-kpis">${kp('연 매출', money(m.revenue), pctDiff(m.revenue, r.prev?.revenue))}${kp('연 이익', money(m.profit, true), amtDiff(m.profit, r.prev?.profit), m.profit >= 0 ? 'pos' : 'neg')}${kp('연말 현금', m.cash === null ? '—' : money(m.cash), m.cash === null ? '' : amtDiff(m.cash, r.prevCash))}${kp('판매', `${num(m.sold)}<span>대</span>`, pctDiff(m.sold, r.prev?.sold))}</div>` : '<p class="hint">이 해의 장부가 남아 있지 않습니다.</p>';
    const cars = r.cars.length ? `<table class="tbl yr-cars"><tr><th>차종</th><th class="r">판매</th><th class="r">이익</th></tr>${r.cars.map((c) => `<tr><td>${esc(c.name)}</td><td class="r">${num(c.sold)}대</td><td class="r ${c.profit === null ? '' : c.profit >= 0 ? 'pos' : 'neg'}">${c.profit === null ? '—' : money(c.profit, true)}</td></tr>`).join('')}</table>` : '<p class="hint">이 해에 판 차가 없습니다.</p>';
    const rep = `<p class="yr-rep">평판 <b class="${r.repChange >= 0 ? 'pos' : 'neg'}">${r.repChange >= 0 ? '+' : '−'}${Math.abs(r.repChange).toFixed(1)}</b></p>${r.repReasons.length ? `<table class="tbl"><tr><th>이유</th><th class="r">합계</th></tr>${r.repReasons.slice(0, 8).map((x) => `<tr><td>${esc(x.reason)}</td><td class="r ${x.delta >= 0 ? 'pos' : 'neg'}">${x.delta >= 0 ? '+' : '−'}${Math.abs(x.delta).toFixed(1)}</td></tr>`).join('')}</table>` : '<p class="hint">평판이 바뀐 일이 없습니다.</p>'}`;
    sheetBody.innerHTML = `<div class="yr"><div class="eyebrow"><i></i>${esc(game.state.companyName)} · 연 보고서</div><h2>${y}년 연 보고서</h2>${money4}
      <div class="yr-cols"><section><p class="lbl">차종별 판매와 이익</p>${cars}${r.best ? `<p class="hint">가장 잘 팔린 차: <b>${esc(r.best.name)}</b> ${num(r.best.sold)}대</p>` : ''}
        <p class="lbl">직원</p><p class="hint">직원 ${r.staff}명${r.execs.length ? ` · 임원 ${r.execs.map(esc).join(', ')}` : ' · 임원 없음'}</p>
        <p class="lbl">올해 출시</p>${li(r.launches, '없음')}<p class="lbl">올해 단종</p>${li(r.discontinued, '없음')}<p class="lbl">올해 끝낸 연구</p>${li(r.research, '없음')}${yearFuture(y)}${yearSpecial(y)}</section>
      <section>${yearWorld(y)}<p class="lbl">평판 변화와 이유</p>${rep}${r.nemesis ? `<p class="lbl">숙적 판매 대결${ib('term:판매 대결')}</p><p class="hint yr-nem">${esc(r.nemesis)}</p>` : ''}<p class="lbl">주요 사건</p>${li(r.events.map(newsLine), '없음')}${r.next.length ? `<p class="lbl">내년에 볼 것</p>${li(r.next, '')}` : ''}</section></div>
      <div class="row end" style="margin-top:12px"><button class="btn ink" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(true); renderTop();
  }
  // ----- 0.9.0 월 결산 창: 장부 한 달 그대로(차종별 판매·매출·원가·이익, 지출 내역, 전월 대비). i = 장부 위치(최근 24개월) -----
  function showMonth(i: number): void {
    if (!game) return;
    const s = game.state, led = s.ledger; if (!led.length) return;
    i = Math.max(0, Math.min(led.length - 1, Math.round(i)));
    const L = led[i], P = led[i - 1], ml = (e: typeof L) => `${e.year}년 ${e.monthOfYear}월`;
    const hqOf = (e: typeof L) => e.upkeepHq ?? Math.min(e.upkeep, Q.hqInfo(s).current.upkeep); // 0.5.1 전 장부는 지금 본사 유지비로 나눈다(재무 화면과 같게)
    // 지출 줄: [이름, 이번 달, 전월]. 임원·연구는 0.9.0부터 장부에 따로 있다(예전 달은 월급·일회성에 들어 있음)
    const costs = (e: typeof L): [string, number][] => [['차 원가', e.cogs], [e.execPay === undefined ? '직원·임원 월급' : '직원 월급', e.salaries - (e.execPay ?? 0)], ['임원 월급', e.execPay ?? 0], ['본사 유지비', hqOf(e)], [s.batteryPlant.level || s.batteryPlant.build ? '공장 유지비(배터리 공장 포함)' : '공장 유지비', e.upkeep - hqOf(e)],
      ['개발비', e.dev], ['광고비', e.marketing], ['연구 시작 비용', e.research ?? 0], ['대출 이자', e.interest], ['리콜', e.recall], ['자회사 투자(설립·추가 투자)', e.subInv ?? 0], ['관세', e.tariff ?? 0], ['운송비', e.ship ?? 0], ['판매 법인·현지 공장·연구소 유지비', e.worldUpkeep ?? 0], ['합작 상대 몫(해외 합작 법인 손익)', e.jv ?? 0], ['해외 진출·판매 법인·현지 공장·연구소·전략 모델 투자', e.worldInv ?? 0], ['모터스포츠', e.motor ?? 0], ['미래 기술 과제(투자·연구소 유지비)', e.future ?? 0], ['특별한 차(착수비·맞춤 제작 부서·초고급차 생산 원가)', e.special ?? 0], ['위기 대비 유지비', e.crisis ?? 0], ['모빌리티 사업(차 구입·운영비·사업장 유지비)', e.mob ?? 0], ['모빌리티 진출비', e.mobInv ?? 0], ['랜드마크(공사비·유지비)', e.land ?? 0], ['신차 공개 행사', e.unveil ?? 0], ['일회성 지출(채용 공고·교육·퇴직금·승급·건설 등)', (e.oneOff || 0) - (e.research ?? 0) - (e.subInv ?? 0) - (e.worldInv ?? 0) - (e.mobInv ?? 0) - (e.unveil ?? 0)]]; // 4.0.0 해외 항목
    const cur = costs(L), prev = P ? costs(P) : null;
    const dd = (a: number, b: number | undefined, cost = false) => b === undefined ? '<td class="r d">—</td>' : Math.round(a - b) === 0 ? '<td class="r d">±0</td>' : `<td class="r d ${(a > b) !== cost ? 'pos' : 'neg'}">${money(a - b, true)}</td>`;
    const kp = (label: string, v: string, a: number, b: number | undefined, cls = '') => `<div class="kpi"><small>${label}</small><b class="${longCls(cls, v)}">${v}</b>${b === undefined ? '' : `<small class="${a >= b ? 'pos' : 'neg'}">전월 대비 ${label === '판매' ? `${a - b >= 0 ? '+' : '−'}${num(Math.abs(a - b))}대` : money(a - b, true)}</small>`}</div>`;
    const wSold = (e: typeof L) => e.sold + Object.values(e.world ?? {}).reduce((a, x) => a + x.sold, 0); // 4.0.0 국내 + 수출
    const cars = L.cars?.length ? `<table class="tbl mon-cars"><tr><th>차종</th><th class="r">판매</th><th class="r">매출</th><th class="r">${L.world ? '원가(관세·운송 포함)' : '원가'}</th><th class="r">광고·리콜</th><th class="r">이익</th><th class="r">전월 대비</th></tr>${L.cars.map((c) => {
        const g = Q.generationById(s, c.id), pr = c.revenue - c.cogs - c.marketing - c.recall - (c.exp?.landed ?? 0), pc = P?.cars?.find((x) => x.id === c.id), pp = pc ? pc.revenue - pc.cogs - pc.marketing - pc.recall - (pc.exp?.landed ?? 0) : undefined;
        return `<tr><td>${g ? `${esc(nameOf(g))} <small class="hint">${g.number}세대</small>` : '단종한 차'}</td><td class="r">${num(c.sold + (c.exp?.sold ?? 0))}대${c.exp ? `<br><small class="hint">수출 ${num(c.exp.sold)}</small>` : ''}</td><td class="r">${money(c.revenue)}</td><td class="r">${money(c.cogs + (c.exp?.landed ?? 0))}</td><td class="r">${money(c.marketing + c.recall)}</td><td class="r ${pr >= 0 ? 'pos' : 'neg'}">${money(pr, true)}</td>${dd(pr, pp)}</tr>`; }).join('')}</table>`
      : `<p class="hint">${L.cars ? '이 달에는 판 차가 없습니다.' : '이 달은 0.9.0 전 장부라 차종별 내역이 없습니다.'}</p>`;
    const rows = cur.filter(([, v], k) => v || (prev?.[k][1] ?? 0)).map(([n, v]) => { const k = cur.findIndex((x) => x[0] === n); return `<tr><td>${n}</td><td class="r">${money(v)}</td>${dd(v, prev?.[k][1], true)}</tr>`; }).join('');
    const nav = `<div class="row mon-nav"><button class="btn" data-act="monthOpen" data-v="${i - 1}" ${i > 0 ? '' : 'disabled'}>‹ 이전 달</button><button class="btn" data-act="monthOpen" data-v="${i + 1}" ${i < led.length - 1 ? '' : 'disabled'}>다음 달 ›</button><button class="btn ink" data-act="closeSheet">닫기</button></div>`;
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="mon"><div class="eyebrow"><i></i>${esc(s.companyName)} · 월 결산</div><h2>${ml(L)} 결산${P ? ` <small class="hint">전월(${ml(P)})과 비교</small>` : ''}</h2>
      <div class="kpis mon-kpis">${kp('판매', `${num(wSold(L))}<span>대</span>`, wSold(L), P ? wSold(P) : undefined)}${kp('매출', money(L.revenue), L.revenue, P?.revenue)}${kp('이익', money(L.profit, true), L.profit, P?.profit, L.profit >= 0 ? 'pos' : 'neg')}${kp('월말 현금', money(L.cash), L.cash, P?.cash, L.cash < 0 ? 'neg' : '')}</div>
      <div class="mon-cols"><section><p class="lbl">차종별 판매와 이익</p>${cars}<p class="note">차종 이익 = 매출 − 원가 − 광고 − 리콜${L.world ? ' − 관세·운송비' : ''}(직원 월급·유지비·개발비 전).</p>${L.world ? monWorld(L, P) : ''}</section>
      <section><p class="lbl">지출 내역</p><table class="tbl mon-costs"><tr><th>항목</th><th class="r">금액</th><th class="r">전월 대비</th></tr><tr><td>판매 수입</td><td class="r pos">${money(L.revenue)}</td>${dd(L.revenue, P?.revenue)}</tr>${L.mobUnits ? `<tr class="mon-mobunits"><td><small>판매 수입 중 모빌리티 사업부가 산 내 차 ${num(L.mobUnits)}대</small></td><td class="r"></td><td></td></tr>` : ''}${(() => { const pre = Math.round((L.cars ?? []).reduce((x, c) => x + (c.pre ?? 0), 0)); return pre ? `<tr class="mon-pre"><td><small>판매 수입 중 사전 계약 인도 ${num(pre)}대${ib('term:사전 계약')}</small></td><td class="r"></td><td></td></tr>` : ''; })()}${L.subDiv !== undefined ? `<tr class="mon-subdiv"><td>자회사 배당</td><td class="r pos">${money(L.subDiv ?? 0)}</td>${dd(L.subDiv ?? 0, P ? P.subDiv ?? 0 : undefined)}</tr>` : ''}${L.motorRev ? `<tr class="mon-motorrev"><td>우승 기념 한정판 판매</td><td class="r pos">${money(L.motorRev)}</td>${dd(L.motorRev, P ? P.motorRev ?? 0 : undefined)}</tr>` : ''}${L.mobRev ? `<tr class="mon-mobrev"><td>모빌리티 이용료·중고차 매각</td><td class="r pos">${money(L.mobRev)}</td>${dd(L.mobRev, P ? P.mobRev ?? 0 : undefined)}</tr>` : ''}${L.coop ? `<tr class="mon-coop"><td>경쟁사 협력(엔진 공급 대금·기술 사용료·공동 연구 환급)</td><td class="r pos">${money(L.coop)}</td>${dd(L.coop, P ? P.coop ?? 0 : undefined)}</tr>` : ''}${L.specialRev ? `<tr class="mon-sprev"><td>특별한 차(초고급차 판매·맞춤 제작 웃돈·특별 주문)</td><td class="r pos">${money(L.specialRev)}</td>${dd(L.specialRev, P ? P.specialRev ?? 0 : undefined)}</tr>` : ''}${rows}<tr class="sum"><td>이익</td><td class="r ${L.profit >= 0 ? 'pos' : 'neg'}">${money(L.profit, true)}</td>${dd(L.profit, P?.profit)}</tr></table></section></div>${nav}</div>`;
    openSheet(true); renderTop();
  }
  /** 4.0.0 월 결산의 해외 권역 표 */
  function monWorld(L: Game['state']['ledger'][number], P?: Game['state']['ledger'][number]): string {
    const w = L.world!, ids = Object.keys(w);
    return `<p class="lbl" style="margin-top:10px">해외 권역 <small class="hint">해외 매출 ${money(ids.reduce((a, k) => a + w[k].revenue, 0))} · 전체의 ${Math.round(WD.overseasShare(L.revenue, w) * 100)}%</small></p><div class="tblwrap"><table class="tbl mon-world"><tr><th>권역</th><th class="r">판매</th><th class="r">매출</th><th class="r">관세·운송</th><th class="r">법인·공장 유지비</th><th class="r">이익</th><th class="r">전월 대비</th></tr>${ids.map((k) => { const x = w[k], p = P?.world?.[k]; return `<tr><td>${esc(WD.regionName(k))}</td><td class="r">${num(x.sold)}대</td><td class="r">${money(x.revenue)}</td><td class="r">${money(x.tariff + x.ship)}</td><td class="r">${money(x.upkeep)}</td><td class="r ${x.profit >= 0 ? 'pos' : 'neg'}">${money(x.profit, true)}</td><td class="r d">${p ? money(x.profit - p.profit, true) : '—'}</td></tr>`; }).join('')}</table></div><p class="note">권역 이익 = 매출 − 원가 − 관세 − 운송비 − 판매 법인·현지 공장 유지비.</p>`;
  }
  function onEvent(e: GameEvent): void {
    const s = game!.state, reg = e.kind === 'news' && (e.category === 'regulation' || (e.category === 'preview' && e.text.includes('규제')));
    const tp: NoteCat = reg ? 'warning' : Q.eventTopic(e), fx = (n: Sfx) => { if (noteOn(tp)) sfx(n); }; // 1.3.0 끈 유형은 효과음도 내지 않는다
    switch (e.kind) {
      case 'execReport': break; // 보고는 튀어나오지 않는다: 월 결산 알림 한 줄과 '할 일' 배지로만
      case 'replacement': toast(e.text, '', '임원', 7000, '', undefined, tp); break;
      case 'monthEnd': {
        const L = s.ledger[s.ledger.length - 1];
        if (L) { const m = L.month; toast(`판매 ${num(L.sold)}대 · 이익 ${money(L.profit, true)} · 현금 ${money(L.cash)}${weekReports ? ` · 임원 보고 ${weekReports}건` : ''}`, '', `${L.year}년 ${L.monthOfYear}월 결산`, 6000, 'month', { label: '펼쳐 보기', fn: () => showMonth(s.ledger.findIndex((x) => x.month === m)) }, tp); } // 0.9.0 누르면 월 결산 창(기록함에서 눌러도 그달)
        // 큰 흑자 = 10억 이상이면서 최근 24개월 최고 이익인 달(늘 버는 후반에 매달 울리지 않게)
        fx(L && L.profit >= 100000 && s.ledger.every((x) => x.profit <= L.profit) ? 'cashIn' : 'monthClose');
        if (L && (saveSet.every === 'month' || (saveSet.every === 'quarter' && L.monthOfYear % 3 === 0))) autoSave(); // 매주는 tickOnce에서
        if (L?.monthOfYear === 12) yearReportDue(L.year);
        break;
      }
      case 'designDone': fx('designDone'); toast(e.text, 'alert', '설계 끝', 9000, '', { label: '개발 화면', fn: () => go('dev') }, tp); officeEvents.push({ kind: 'say', text: '설계 끝났어요. 이제 시험입니다', mood: 'test' }); break;
      case 'devWeek': { // 알림으로 띄우지 않고 사무실 연출로. 여러 주가 한 번에 지나면 마지막 주 점수·결함만(글자가 겹치지 않게)
        if (weekFresh) { const keep = officeEvents.filter((x) => x.kind === 'say'); officeEvents.length = 0; officeEvents.push(...keep); weekFresh = false; }
        officeEvents.push(...officeFromWeek(e));
        break;
      }
      case 'company': if (e.text.startsWith('시나리오')) { PN.recordScen(s); toast(e.text, 'alert', '시나리오', 9000, '', { label: '목표 보기', fn: () => goCo('hq') }, tp); break; } // 6.2.0 목표 달성·기한(정할 일이 아닌 알림)
        if (e.text.startsWith('공장')) fx('factoryBuilt'); toast(moneyText(e.text), 'alert', '회사', 7000, '', { label: '회사 화면', fn: () => goCo('sum') }, tp); break;
      case 'news': { // 규제 예고·시행은 중요한 알림(오래 둔다)
        const k = e.category ?? 'other', pid = e.id;
        if (reg || k === 'start' || k === 'end' || k === 'preview') fx(reg ? 'regulation' : 'event');
        if (tp === 'dev') { toast(e.text, 'alert', '직원 성과', 9000, '', pid !== undefined && Q.projectById(s, pid) ? { label: '개발 화면', fn: () => { devSel = pid; go('dev'); } } : undefined, tp); break; } // 1.3.0 개발 중 직원 성과
        { const wk = s.week; toast(newsLine(e.text).replace(/^자동 승인: /, ''), 'alert', tp === 'auto' ? '자동 승인' : NEWS_KIND[k], reg ? 15000 : 9000, '', { label: '신문 보기', fn: () => showNewsItem(e.text, wk, k) }, tp); } break;
      }
      case 'choice': // 화면 안 창이 떠 있는 동안 시간이 멈춘다. 자동 멈춤을 끄면 창 대신 알림만
        if (quietChoice) break;
        fx('event');
        // 5.0.0 창을 띄우지 않는다: 자동 멈춤이 켜져 있으면 시간을 멈추고, 오늘 탭이면 그 결정을 연다. 다른 탭에서는 위쪽 [정할 일 n건]과 알림으로
        if (pauseOn.choice && speed > 0 && !skipPause) setSpeed(0);
        if (screen === 'today' && pauseOn.choice) { const c = Q.pendingChoices(s)[0]; if (c) todaySel = `choice:${c.id}`; lastPanel = ''; }
        toast(newsLine(e.text), 'alert', '결정 대기', 12000, 'choice', { label: '결정하기', fn: () => showChoice() }, 'choice');
        if (screen !== 'today') alertBar(`결정 대기 · ${newsLine(e.text)}${speed === 0 && pauseOn.choice ? ' · 시간을 멈췄습니다' : ''}`); // 5.1.0 다른 탭: 위쪽 줄 아래 한 줄 띠 + [정할 일] 강조
        break;
      case 'advice': { // 출시 대기가 된 주의 안내는 눈에 띄게, 누르면 출시 준비 화면
        const w = s.projects.find((p) => p.waiting && !waitSeen.has(p.id));
        if (w?.auto && autoLaunchOn(w)) { waitSeen.add(w.id); break; } // 1.3.0 출시까지 위임한 개발: 다음 주에 기획 임원이 출시하므로 멈추지 않는다
        if (w) { waitSeen.add(w.id); sfx('readyToLaunch'); autoPause('ready', e.text, `「${w.name}」 출시 대기`, { label: '출시 준비', fn: () => openLaunch(w.id) }); }
        else toast(e.text, 'alert', '조언', 9000, '', undefined, tp);
        break;
      }
      case 'recall': fx('recall'); toast(moneyText(e.text), 'bad', '리콜', 12000, '', { label: '차고', fn: () => garageAt() }, tp); break;
      case 'unlock': fx('researchDone'); toast(e.text, 'alert', '연구 완료', 9000, '', { label: '연구 화면', fn: () => go('research') }, tp); break;
      case 'cashWarning': fx('warning'); toast(`${e.text}${s.loan.bailoutUsed ? '' : ' 재무 화면에서 대출이나 구제 금융을 받을 수 있습니다.'}`, 'bad', '현금 경고', 12000, '', { label: '재무 화면', fn: () => go('fin') }, tp); break;
      case 'discontinued': toast(e.text, '', '단종', 4000, '', undefined, tp); break;
      case 'reputation': toast(`${e.reason}: ${repWord(e.delta)}`, '', '평판', 5000, '', undefined, tp); break; // 이유를 앞에: "「아리아」 리콜: 평판 −1.5"
      case 'gameOver': sfx('bankrupt'); break; // render()에서 파산 화면을 띄운다
    }
  }
  function logDev(): void {
    const s = game!.state;
    for (const p of s.projects) {
      const pv = devGrades(p);
      if (!pv) continue;
      // 페이스리프트는 판매 중인 판의 등급이 출시 전까지 그대로라, 대신 이번 리프트에 쌓인 디자인 점수를 보인다
      const fl = p.kind === 'facelift', val = fl ? p.points.D : pv.avg, prev = devPrev.get(p.id) ?? 0, d = val - prev, list = devLog.get(p.id) ?? [];
      const phase = p.phase === 'design' ? `설계 ${p.weeksDone}/${p.designWeeks}주` : `시험 ${p.testWeeks}주째`;
      const what = fl ? `디자인 점수 ${num(val)}${p.phase === 'design' ? ` (+${num(d)})` : ''}` : `등급 ${score(pv.avg)}${p.phase === 'design' ? ` (${d >= 0 ? '+' : '−'}${score(Math.abs(d))})` : ''}`;
      list.unshift(`${Q.dateLabel(s.week)} · ${phase} · ${what} · 결함 약 ${p.defectEst}개`);
      devLog.set(p.id, list.slice(0, 14)); devPrev.set(p.id, val);
    }
  }
  function setSpeed(v: number): void { if (v !== SKIP_SPEED) skip = null; if (v > 0 && v !== SKIP_SPEED) runSpeed = v; speed = v; acc = 0; sound.setTempo(v >= 4 ? 3 : v >= 2 ? 2 : v >= 1 ? 1 : 0); renderTop(); }
  /** 자동 멈춤(설정에서 항목별로 끔): 알림은 늘 띄우고, 켜져 있으면 시간을 멈춘다 */
  function autoPause(k: PauseKey, text: string, head: string, open?: { label: string; fn: () => void }): void {
    const stop = pauseOn[k] && speed > 0 && !skipPause;
    if (stop) setSpeed(0);
    toast(`${text}${stop ? ' 시간을 멈췄습니다.' : ''}`, 'alert', head, 20000, `pause-${k}`, open, stop ? 'pauseStop' : 'pause');
  }
  /** 새 채용 후보가 오면 알림(+자동 멈춤). 기한 안에 채용하지 않으면 후보가 떠난다 */
  function watchCands(): void {
    const s = game!.state, fresh = s.candidates.filter((c) => !candSeen.has(c.id));
    if (!fresh.length) return;
    for (const c of fresh) candSeen.add(c.id);
    const wk = Math.max(1, Math.min(...fresh.map((c) => c.expiresWeek)) - s.week);
    autoPause('cands', `${ROLE_NAME[fresh[0].role]} 후보 ${fresh.length}명이 왔습니다. ${wk}주 안에 채용하지 않으면 다른 회사로 갑니다.`, '채용 후보', screen === 'company' && coTab === 'staff' ? undefined : { label: '채용 화면', fn: () => goCo('staff') }); // 이미 채용 화면이면 바로 가기 버튼 없이
  }

  // ---------- 0.7.0 할 일 목록 · 다음 일까지 ----------
  let todoMemo: { g: Game; k: string; list: Q.TodoItem[] } | null = null;
  /** 할 일 목록(한 주·명령마다 한 번 계산) */
  const todos = (): Q.TodoItem[] => {
    const s = game!.state, k = `${s.week}:${s.history.length}:${s.cash}:${s.candidates.length}:${s.projects.length}:${s.events.pending.length}:${s.staff.length}:${execUnread(s)}`;
    if (todoMemo?.g !== game || todoMemo.k !== k) todoMemo = { g: game!, k, list: Q.todoItems(s) };
    return todoMemo.list;
  };
  /** 다음 일까지: seen = 시작할 때와 진행 중에 이미 본 할 일 키(새 키가 생기면 멈춤) */
  let skip: { seen: Set<string>; from: number } | null = null;
  function startSkip(): void {
    if (!game || game.state.status !== 'playing') return;
    if (skip) { setSpeed(0); toast('진행을 멈췄습니다.', '', '다음 일까지', 3000, 'skip'); return; } // 진행 중 다시 누르면 중단
    if (isHeld()) return;
    skip = { seen: new Set(todos().map((t) => t.key)), from: game.state.week }; closeDrawer(); // 진행 중에는 서랍을 닫는다
    setSpeed(SKIP_SPEED);
  }
  function endSkip(text: string, open?: { label: string; fn: () => void }): void { setSpeed(0); if (text) toast(text, 'alert', '다음 일까지 · 멈춤', 9000, 'skip', open); }
  /** 자동 멈춤을 꺼 둔 항목(채용 후보·출시 대기·결정할 사건)은 새로 생겨도 멈추지 않는다 */
  const skipStops = (k: Q.TodoKind) => k !== 'roadmap' && !todoMute.has(k) && // 7.2.0 로드맵 알림은 조용히(멈추지 않는다)
    (!(k === 'cands' || k === 'ready' || k === 'choice') || pauseOn[k]); // 1.0.0 '다시 알리지 않기'한 종류에서는 멈추지 않는다
  /** 한 주 진행 뒤 멈춤 조건. 자동 멈춤(출시 대기·채용 후보)과 사건 창은 이미 시간을 멈춰 skip이 풀린 상태로 온다 */
  function skipCheck(ev: GameEvent[]): void {
    const s = game!.state, sk = skip!;
    if (s.status !== 'playing') { setSpeed(0); return; }
    if (ev.some((e) => e.kind === 'cashWarning')) { endSkip(''); return; } // 현금 경고 알림이 이미 떴다
    if (weekReports) { endSkip(`임원 보고 ${weekReports}건이 왔습니다.`, { label: '보고 보기', fn: () => showTodo('reports') }); return; }
    const list = todos(), fresh = list.find((t) => !sk.seen.has(t.key) && skipStops(t.kind));
    for (const t of list) sk.seen.add(t.key);
    if (fresh) { endSkip(`${fresh.title}.`, { label: '할 일 보기', fn: () => showTodo('todo') }); return; }
    if (s.week - sk.from >= SKIP_MAX_WEEKS) endSkip('2년 동안 새로 할 일이 없어 멈췄습니다.');
  }

  // ----- 할 일·보고 창 -----
  const execReports = Q.execReports, execUnread = Q.execUnread;
  const hasExec = (s: Game['state']): boolean => Q.execInfo(s).used > 0;
  const EXEC_ROLE = (r: ExecReport['role']) => Q.EXEC_TITLE[r].replace(/ 임원$/, ''); // 필터 칩: "인사", "연구소장"
  const execTitle = (r: ExecReport['role']) => Q.EXEC_TITLE[r];
  let todoTab: 'todo' | 'reports' | 'notes' = 'todo', repRole: ExecReport['role'] | '' = '', repFresh = new Set<number>(); // repFresh: 이번에 열기 전까지 읽지 않았던 보고(읽음 처리 뒤에도 표시)
  const REP_STATUS: Record<NonNullable<ExecReport['replacement']>['status'], string> = { proposed: '승인을 기다립니다', approved: '승인함 · 곧 진행합니다', waiting: '예약됨 · 기다리는 중', done: '진행했습니다', cancelled: '취소했습니다', failed: '진행하지 못했습니다' };
  function reportCard(r: ExecReport): string {
    const rp = r.replacement, when = Q.monthLabel(monthOf(r.week));
    const on = rp && (rp.status === 'approved' || rp.status === 'waiting'), wf = rp?.waitingFor ?? ''; // waitingFor: "「아리아」 개발이 끝나면", "현금이 늘면", "4주 뒤 다시 공고"
    const st = rp ? `<p class="rep-st">${on && wf ? esc(wf.endsWith('면') ? `${wf} 진행합니다` : `예약됨 · ${wf}`) : REP_STATUS[rp.status]}${on ? ` · 능력 ${rp.minAbility} 이상 후보면 다시 묻지 않고 뽑습니다` : ''}</p>` : '';
    const btns = [r.goto ? `<button class="btn" data-act="repGo" data-id="${r.id}">해당 화면으로</button>` : '',
      rp?.status === 'proposed' ? `<button class="btn ink" data-act="repOk" data-id="${rp.id}">승인</button><button class="btn" data-act="repNo" data-id="${rp.id}">거절</button>` : '',
      rp && (rp.status === 'approved' || rp.status === 'waiting') ? `<button class="btn danger" data-act="repCancel" data-id="${rp.id}">예약 취소</button>` : '',
      `<button class="btn" data-act="repClose" data-id="${r.id}">이 보고 닫기</button>`].join('');
    return `<div class="rep-card${r.auto ? ' auto' : ''}${repFresh.has(r.id) ? ' unread' : ''}" data-id="${r.id}"><div class="rep-h"><b>${esc(execTitle(r.role))} ${esc(r.execName)}</b><small>${esc(when)}${r.auto ? ' · 위임한 일 기록' : ''}${repFresh.has(r.id) ? ' · 새 보고' : ''}</small></div>
      <h3>${esc(r.title)}</h3><p>${esc(r.text)}</p>${r.facts.length ? `<ul class="rep-facts">${r.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}${st}<div class="row">${btns}</div></div>`;
  }
  // ----- 1.0.0 할 일 서랍: 급한 일 / 지금 할 수 있는 일 / 참고(접힘), '나중에'(다음 달까지 숨김), '다시 알리지 않기'(종류별, 설정 → 알림에서 되돌림) -----
  const TODO_MUTE_KEY = 'car-company-todomute';
  const todoMute = new Set<string>((() => { try { const a = JSON.parse(localStorage.getItem(TODO_MUTE_KEY) ?? '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } })());
  const todoSnooze = new Map<string, number>(); // 항목 키 → 이 달(포함)까지 숨김. 화면 메모리에만(불러오면 다시 보인다)
  const REF_KINDS = new Set<string>(['exec', 'team', 'research', 'hire', 'motorRace', 'roadmap']); // 7.2.0 로드맵 목표 연도도 참고(정할 일 건수에 넣지 않는다) // 늘 떠 있는 참고 항목(5.6.0 모터스포츠 경기 결과)
  const NO_MUTE = new Set<string>(['choice', 'cash', 'ready', 'regulation']); // 끌 수 없는 종류
  const TODO_TAG: Record<Q.TodoKind, string> = { roadmap: '계획', special: '특별', specialHalo: '특별', choice: '결정', ready: '출시', cands: '채용', cash: '현금', regulation: '규제', reports: '보고', exec: '임원', retrofit: '장비', capacity: '생산', equip: '장비', facelift: '얼굴', fullchange: '세대', team: '개발', research: '연구', tired: '휴식', hire: '정원', motor: '경주', motorResult: '경주', motorRace: '경주', future: '미래', futureDone: '미래', mob: '모빌', mobCar: '모빌' };
  const TODO_KIND_NAME: Record<Q.TodoKind, string> = { roadmap: '로드맵 목표 연도', special: '특별한 차', specialHalo: '초고급차 제안', choice: '결정할 사건', ready: '출시 대기', cands: '채용 후보', cash: '현금 마이너스', regulation: '규제', reports: '임원 보고', exec: '빈 임원 자리', retrofit: '의무 장비', capacity: '생산 한도', equip: '장비 기대 미달', facelift: '페이스리프트 적기', fullchange: '풀체인지', team: '빈 개발팀', research: '빈 연구 칸', tired: '지친 직원', hire: '정원 여유', motor: '모터스포츠 계획', motorResult: '모터스포츠 시즌 결과', motorRace: '모터스포츠 경기', future: '미래 기술 과제', futureDone: '미래 기술 단계 완료', mob: '모빌리티 사업', mobCar: '모빌리티 투입 차' };
  /** 서랍·배지에 보이는 할 일(숨긴 것 빼고) */
  const shownTodos = () => { const m = monthOf(game!.state.week); return todos().filter((t) => !todoMute.has(t.kind) && !((todoSnooze.get(t.key) ?? -1) >= m)); };
  /** 배지 숫자: 급한 일 + 지금 할 수 있는 일(참고 제외) */
  const todoCount = () => shownTodos().filter((t) => t.urgent || !REF_KINDS.has(t.kind));
  let refOpen = false, autoOpen = false;
  function todoBody(): string {
    const all = todos(), list = shownTodos(), hid = all.length - list.length;
    const row = (t: Q.TodoItem) => `<div class="todo-row${t.urgent ? ' urgent' : ''}"><button class="todo-it${t.urgent ? ' urgent' : ''}" data-act="todoGo" data-k="${esc(t.key)}" data-kind="${t.kind}"><span class="ti t-${t.kind}" aria-hidden="true">${TODO_TAG[t.kind]}</span><span class="tt"><b>${esc(t.title)}</b><small>${esc(t.detail)}</small></span><span class="tg" aria-hidden="true">→</span></button>
      <div class="todo-acts">${t.kind === 'choice' ? '' : `<button class="tl" data-act="todoLater" data-k="${esc(t.key)}">나중에</button>`}${NO_MUTE.has(t.kind) ? '' : `<button class="tl" data-act="todoMute" data-v="${t.kind}">다시 알리지 않기</button>`}</div></div>`;
    const urgent = list.filter((t) => t.urgent), now = list.filter((t) => !t.urgent && !REF_KINDS.has(t.kind)), ref = list.filter((t) => !t.urgent && REF_KINDS.has(t.kind));
    const grp = (title: string, xs: Q.TodoItem[]) => (xs.length ? `<p class="lbl todo-g">${title} ${xs.length}</p><div class="todo-list">${xs.map(row).join('')}</div>` : '');
    const refs = ref.length ? `<details class="todo-ref"${refOpen ? ' open' : ''}><summary><span class="lbl">참고 ${ref.length}</span><small>늘 있는 여유(빈 자리·칸·정원)</small></summary><div class="todo-list">${ref.map(row).join('')}</div></details>` : '';
    const more = hid ? `<p class="hint todo-hid">숨긴 항목 ${hid}개${todoSnooze.size ? ' · <button class="lnk" data-act="todoUnsnooze">나중에로 숨긴 것 다시 보기</button>' : ''}${todoMute.size ? ' · 다시 알리지 않는 종류는 메뉴 → 설정 → 알림에서 되돌립니다' : ''}</p>` : '';
    const al = autoLogHtml(), autos = al ? `<details class="todo-ref todo-auto"${autoOpen ? ' open' : ''}><summary><span class="lbl">최근 자동 승인</span><small>결정 창 없이 처리한 결정</small></summary>${al}<button class="lnk" data-act="autoSettings">설정 › 결정</button></details>` : ''; // 3.7.0
    if (!urgent.length && !now.length && !ref.length) return `<p class="todo-empty">지금 할 일이 없습니다. 시간을 진행하세요.</p>${autos}${more}`;
    return grp('급한 일', urgent) + grp('지금 할 수 있는 일', now) + (urgent.length || now.length ? '' : '<p class="todo-empty small">급한 일과 지금 할 일은 없습니다.</p>') + refs + autos + more;
  }
  function reportsBody(): string {
    const s = game!.state, all = execReports(s);
    if (!hasExec(s) && !all.length) return '<div class="todo-empty rep-none"><p>임원을 두면 제안을 받을 수 있습니다.</p><button class="btn ink" data-act="todoGoCo" data-v="exec">임원 화면</button></div>';
    const roles = [...new Set(all.map((r) => r.role))], list = all.filter((r) => !repRole || r.role === repRole);
    const chips = roles.length > 1 ? `<div class="seg rep-roles" role="tablist" aria-label="임원별">${[['', '전체'] as const, ...roles.map((r) => [r, EXEC_ROLE(r)] as const)].map(([k, n]) => `<button role="tab" data-act="repRole" data-v="${k}" aria-selected="${repRole === k}">${n}</button>`).join('')}</div>` : '';
    return chips + (list.length ? `<div class="rep-list">${list.map(reportCard).join('')}</div>` : '<p class="todo-empty">아직 받은 보고가 없습니다. 임원은 월 결산 때 보고합니다.</p>');
  }
  /** 할 일·보고 창. 보고 탭을 열면 읽음 처리(이번에 새로 온 것은 창을 닫을 때까지 '새 보고'로 표시) */
  /** 1.0.0 지난 알림 기록함(최근 100건): 날짜·종류, 누르면 그 알림의 화면으로 */
  let noteTopic: NoteCat | '' = ''; // 1.3.0 알림 기록을 유형으로 거르기
  function notesBody(): string {
    const setBtn = '<button class="btn" data-act="noteSettings">알림 설정</button>';
    if (!noteLog.length) return `<p class="todo-empty">아직 지난 알림이 없습니다. 월 결산·평판 변화·사건 같은 알림이 여기 쌓입니다.</p><div class="row end">${setBtn}</div>`;
    const cats = NOTE_CATS.map(([k]) => k).filter((k) => noteLog.some((x) => x.cat === k));
    if (noteTopic && !cats.includes(noteTopic)) noteTopic = '';
    const chips = `<div class="note-bar"><div class="s-chips note-cats" role="group" aria-label="알림 유형으로 거르기">${[['', '전체'] as [NoteCat | '', string], ...cats.map((k): [NoteCat | '', string] => [k, catName(k)])].map(([k, n]) => `<button class="s-chip" data-act="noteTopic" data-v="${k}" aria-pressed="${noteTopic === k}">${esc(n)}${k && !noteOn(k) ? `<small>기록함 ${noteLog.filter((x) => x.cat === k).length}</small>` : `<small>${noteLog.filter((x) => !k || x.cat === k).length}</small>`}</button>`).join('')}</div>${setBtn}</div>`;
    const row = (x: NoteLog) => { const go = !!x.open, tag = `<span class="chip n-${x.cat}">${esc(catName(x.cat))}</span>`, body = `<span class="nt-t"><b>${esc(x.head)}</b><small>${esc(x.text)}</small></span>`;
      return go ? `<button class="note-it${x.id > noteSeen ? ' new' : ''}" data-act="noteGo" data-v="${x.id}"><small class="nd">${esc(Q.dateLabel(x.week))}</small>${tag}${body}<span class="ng">${esc(x.open!.label)} →</span></button>`
        : `<div class="note-it${x.id > noteSeen ? ' new' : ''}"><small class="nd">${esc(Q.dateLabel(x.week))}</small>${tag}${body}<span class="ng"></span></div>`; };
    return `${chips}<div class="note-list">${noteLog.filter((x) => !noteTopic || x.cat === noteTopic).map(row).join('')}</div><p class="note">최근 ${noteLog.length}건(최대 100건)입니다. '기록함만'인 종류의 알림은 여기에만 쌓입니다. 종류마다 화면에 띄울지는 [알림 설정](메뉴 → 설정 → 알림)에서 정합니다. 게임을 불러오면 비워집니다.</p>`;
  }
  function showTodo(t: 'todo' | 'reports' | 'notes' = todoTab): void {
    if (!game) return;
    const s = game.state;
    if (t === 'reports' && todoTab !== 'reports') repFresh = new Set(execReports(s).filter((r) => r.unread).map((r) => r.id));
    todoTab = t;
    if (t === 'reports' && execUnread(s) > 0) game.command({ type: 'markReportsRead' });
    const n = todoCount().length, un = execUnread(s), nn = noteLog.filter((x) => x.id > noteSeen).length;
    const y = t === todoTab && !drawer.hidden ? drawer.querySelector('.drawer-body')?.scrollTop ?? 0 : 0;
    drawer.innerHTML = `<div class="todo-sheet"><div class="drawer-h"><div class="eyebrow"><i></i>${esc(game.dateLabel)}</div><button class="btn drawer-x" data-act="drawerClose" aria-label="할 일 닫기">닫기</button></div><div class="seg todo-tabs" role="tablist" aria-label="할 일·보고·알림"><button role="tab" data-act="todoTab" data-v="todo" aria-selected="${t === 'todo'}">할 일 ${n}</button><button role="tab" data-act="todoTab" data-v="reports" aria-selected="${t === 'reports'}">보고${un ? ` ${un}` : ''}</button><button role="tab" data-act="todoTab" data-v="notes" aria-selected="${t === 'notes'}">알림${nn && t !== 'notes' ? ` ${nn}` : ''}</button></div>
      <div class="drawer-body">${t === 'todo' ? todoBody() : t === 'reports' ? reportsBody() : notesBody()}</div></div>`;
    if (t === 'notes') noteSeen = noteId; // 열었으면 읽음(이번 창에서는 '새' 표시 유지)
    drawer.hidden = false; drawerHtml = t === 'todo' ? todoBody() : ''; const bd = drawer.querySelector<HTMLElement>('.drawer-body'); if (bd) bd.scrollTop = y;
    renderTop();
  }
  /** 1.0.0 오른쪽 서랍(할 일·보고·알림): 시간은 멈추지 않는다. 바깥을 누르거나 항목으로 이동하면 닫힌다 */
  const drawer = document.createElement('aside');
  drawer.id = 'drawer'; drawer.className = 'drawer'; drawer.hidden = true; drawer.setAttribute('aria-label', '할 일·보고·알림');
  document.body.append(drawer);
  let drawerHtml = ''; // 할 일 탭 내용(바뀔 때만 다시 그린다)
  const closeDrawer = () => { if (drawer.hidden) return; drawer.hidden = true; todoTab = 'todo'; renderTop(); };
  /** 주가 지나 할 일이 바뀌면 열린 서랍의 할 일 목록만 고친다 */
  function refreshDrawer(): void {
    if (drawer.hidden || todoTab !== 'todo' || !game) return;
    const h = todoBody(); if (h === drawerHtml) return;
    showTodo('todo');
  }
  document.addEventListener('pointerdown', (e) => { const t = e.target as Element; if (!drawer.hidden && !drawer.contains(t) && !t.closest('#todobtn, #ask, #sheet, #tip')) closeDrawer(); }, true);
  drawer.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (d.matches('details.todo-auto')) autoOpen = d.open; else if (d.matches('details.todo-ref')) refOpen = d.open; }, true);
  /** 할 일·보고의 바로 가기 */
  function goTarget(t: { tab: string; sub?: string; id?: number }): void {
    if (!game) return;
    const s = game.state; sheet.hidden = true; closeDrawer(); todoTab = 'todo';
    switch (t.tab) {
      case 'garage': garageAt(t.id); return;
      case 'dev': devFrom = 'car';
        if (t.sub === 'launch' && t.id !== undefined && Q.projectById(s, t.id)) { openLaunch(t.id); return; }
        if (t.sub === 'plan') { void act('plan', document.createElement('i')); return; }
        if (t.id !== undefined && Q.projectById(s, t.id)) devSel = t.id;
        go(devScreen()); return;
      case 'company': goCo(t.sub, t.id); return;
      case 'records': go('records'); return;
      case 'motor': mkLast = 'motor'; go('motor'); return; // 5.6.0
      case 'special': go('special'); return; // 5.9.0
      case 'museum': go('museum'); return; // 6.0.0
      case 'roadmap': devFrom = 'car'; go('roadmap'); return; // 7.2.0
      case 'today': todaySel = null; go('today'); return; // 6.1.0 위기 자동 대응 보고
      case 'choice': showChoice(); return;
      case 'reports': showTodo('reports'); return;
      default: go(screen);
    }
  }

  /** 회사 안쪽 화면으로 이동하는 한 곳. 0.9.0: 연구·재무는 큰 메뉴로 나갔으므로 예전 이동({company, research|fin})은 그 화면으로. 직원 대상이면 그 직원을 고른(자세히 열린) 상태로 */
  function goCo(sub = 'staff', id?: number): void {
    if (sub === 'research' || sub === 'fin') { go(sub); return; }
    if (sub === 'staff') pSec = id === undefined && game?.state.candidates.length ? 'hire' : game?.state.staff.find((x) => x.id === id)?.elite ? 'elite' : 'staff'; // 5.1.0 후보가 왔으면 채용 구역
    coTab = CO_TABS.some(([k]) => k === sub) ? sub as CoTab : 'staff';
    if (coTab === 'staff' && id !== undefined && game?.state.staff.some((x) => x.id === id)) staffSel = id;
    go('company');
    if (coTab === 'staff' && id !== undefined && staffSel === id) document.getElementById('staff-card')?.scrollIntoView({ block: 'nearest' });
  }

  let last = performance.now(), frames = 0, fps = 0, fpsT = last;
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.min(250, now - last); last = now;
    frames++; if (now - fpsT >= 500) { fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now; renderDebug(); }
    if (isHeld() || speed === 0) { acc = 0; if (skip) setSpeed(0); return; } // 창이 뜨면(선택 사건 등) [다음 일까지]도 끝
    acc = skip ? WEEK_MS * MAX_TICKS_PER_FRAME : acc + dt * speed; // 다음 일까지: 프레임마다 tick 상한만큼(화면 갱신은 유지)
    let n = 0;
    batched(() => { while (acc >= WEEK_MS && n < MAX_TICKS_PER_FRAME) { acc -= WEEK_MS; const ev = tickOnce(); n++; if (skip) skipCheck(ev); if (isHeld() || !speed) { acc = 0; break; } } }); // 3.6.0 한 화면 갱신에 지나간 주들의 알림을 묶는다
    if (n) render();
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden && speed) setSpeed(0); stageOn(); });
  /** 무대가 보일 때만 3D를 그린다(회사·기록 탭, 처음 화면, 숨은 문서에서는 멈춤) */
  const stageOn = () => {
    const vis = !document.hidden && title.hidden && !$('#main').classList.contains('full');
    stage?.setActive(vis && !officeOn); office?.setActive(vis && officeOn);
  };

  // ---------- 상단바·탭 ----------
  let musicPaused: boolean | null = null;
  /** 상단바 스피커 버튼(음소거 켬/끔) */
  function renderMute(): void {
    const m = sound.settings().muted, b = $('#mutebtn');
    if (b.dataset.m === String(m)) return;
    b.dataset.m = String(m); b.setAttribute('aria-pressed', String(m)); b.setAttribute('aria-label', m ? '소리 켜기(지금 꺼짐)' : '소리 끄기');
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${m ? '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`;
  }
  function renderTop(): void {
    stageOn();
    const mp = !game || !title.hidden || speed === 0 || game.state.status !== 'playing'; // 배경 음악: 멈춤·처음 화면·파산 화면에서 쉰다
    if (mp !== musicPaused) { musicPaused = mp; sound.setPaused(mp); }
    renderMute();
    if (!sheet.hidden) requestAnimationFrame(() => markMore(sheetBody)); // 창 내용을 바꾼 뒤 renderTop()을 부른다
    if (!game) return;
    const s = game.state;
    sound.setEra(yearOf(s.week)); applyEra(yearOf(s.week), stage); // M3 시대별 화면 분위기
    // 바뀐 값만 고친다(매 주 상단바를 통째로 다시 쓰면 누르는 순간 버튼이 다시 만들어져 터치가 씹힐 수 있다)
    const put = (el: HTMLElement, v: string, html = false) => { if (el.dataset.v !== v) { el.dataset.v = v; if (html) el.innerHTML = v; else el.textContent = v; } };
    const sx = curSub(); subTheme(sx); // 3.1.0 운영 전환: 머리글에 자회사 로고·이름, 강조색은 자회사 색
    put($('#co'), sx ? sx.name : s.companyName); $('#co').title = sx ? `${sx.name} · ${s.companyName}의 자회사` : s.companyName;
    put($('#mylogo'), sx ? subMark(sx.name, sx.color, 26) : myLogo(26), true);
    $('#hqback').hidden = !sx;
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) b.hidden = !!sx && !(b.dataset.tab === 'group' || b.dataset.tab === 'fin' || (isBrandK(sx.kind) && b.dataset.tab === 'car')); // 3.1.0 운영 전환: 자회사에 맞는 탭만
    put($('#date'), game.dateLabel);
    // 1.0.0 좁은 상단 바(1240px 이하)에서는 1조 이상을 "3.4조"로 줄인다(전체 금액은 title·aria)
    const topMoney = (v: number) => (innerWidth <= 1240 && Math.abs(v) >= 1e8 ? `${v < 0 ? '−' : ''}${(Math.abs(v) / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}조` : money(v));
    const c = $('#cash'), hc = $('#hqcash'); put($('#cash-l'), sx ? '자본' : '현금');
    if (sx) { put(c, topMoney(sx.capital)); c.classList.remove('neg'); c.title = `${sx.name} 자본 ${money(sx.capital)} · 본사 현금 ${money(s.cash)}`; $('#hqback').title = `본사 화면으로 돌아가기 · 본사 현금 ${money(s.cash)}`; put(hc, `본사 ${topMoney(s.cash)}`); hc.classList.toggle('neg', s.cash < 0); hc.hidden = false; }
    else { put(c, topMoney(s.cash)); c.classList.toggle('neg', s.cash < 0); c.title = money(s.cash); hc.hidden = true; }
    roller.see(`top:cash:${sx?.id ?? ''}`, c, rollOn()); // 7.2.1
    put($('#rep'), String(Math.round(s.reputation)));
    { const L = s.ledger.at(-1), pc = $('#plchip'), pb = $('#pl'); pc.hidden = !L || !!sx; // 3.1.0 운영 전환 중에는 본사 손익 칩을 숨긴다(머리글 자리) // 0.9.0 지난달 손익: ▲3.4억 / ▼1.1억(누르면 재무)
      if (L) { put(pb, `${L.profit >= 0 ? '▲' : '▼'}${topMoney(Math.abs(L.profit))}`); roller.see('top:pl', pb, rollOn());
        { const a = L.profit >= 0 ? '▲' : '▼'; if (plArrow && plArrow !== a && !still()) pc.animate([{ backgroundColor: '#ffc94a99' }, { backgroundColor: '#ffc94a00' }], { duration: config.motion.flash, easing: 'ease-out' }); plArrow = a; } /* 7.2.1 ▲/▼가 바뀌면 짧게 강조 */ pb.className = L.profit >= 0 ? 'pos' : 'neg'; pc.setAttribute('aria-label', `${L.year}년 ${L.monthOfYear}월 손익 ${money(L.profit, true)}. 눌러서 재무 화면 보기`); pc.title = `${L.year}년 ${L.monthOfYear}월 손익(영업 이익 아님, 일회성 지출 포함)`; } }
    for (const b of document.querySelectorAll<HTMLElement>('#speeds button')) b.classList.toggle('on', Number(b.dataset.speed) === speed);
    const held = decisionHeld(); $('#held').hidden = !held; $('#speeds').classList.toggle('held', held); // 좁은 화면에서는 글자 대신 빠르기 버튼 테두리로
    const AE = Q.activeEvents(s), ae = AE.events, up = Q.upcomingEvents(s), pc = Q.pendingChoices(s).length, chip = $('#evchip');
    const lead = ae.find((x) => x.monthsLeft !== null) ?? ae[0];
    chip.hidden = !lead && !up.length;
    const reg = lead && AE.regulations.find((x) => x.name === lead.name), regAt = reg ? `${Q.monthLabel(Math.floor(reg.enforceWeek / config.time.weeksPerMonth))} 시행` : ''; // 규제는 "계속" 대신 시행 시점
    const full = lead ? `${lead.name} · ${lead.monthsLeft === null ? regAt || '계속' : `앞으로 ${lead.monthsLeft}개월`}${ae.length > 1 ? ` 외 ${ae.length - 1}` : ''}` : `사건 예고 ${up.length}`;
    put(chip, lead ? `<span class="ev-n">${esc(lead.name)}</span><span class="ev-m">${lead.monthsLeft === null ? (regAt ? ` · ${regAt}` : '') : ` · ${lead.monthsLeft}개월`}${ae.length > 1 ? ` +${ae.length - 1}` : ''}</span>` : `<span class="ev-n">사건 예고 ${up.length}</span>`, true);
    chip.title = full; chip.setAttribute('aria-label', `시대 사건: ${full}. 눌러서 효과 보기`);
    const pd = $('#pend'); pd.hidden = !pc; put(pd, `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10v4M12 17v.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><b>${pc}</b><span class="pd-t">결정 대기</span>`, true);
    pd.setAttribute('aria-label', `결정 대기 ${pc}건 보기`);
    { const T = todoCount(), tb = $('#todobtn'); put($('#todo-n'), String(T.length)); tb.setAttribute('aria-expanded', String(!drawer.hidden)); tb.classList.toggle('urgent', T.some((x) => x.urgent)); tb.classList.toggle('none', !T.length);
      const un = execUnread(s); tb.classList.toggle('has-rep', un > 0); tb.setAttribute('aria-label', `할 일 ${T.length}건${un ? `, 읽지 않은 임원 보고 ${un}건` : ''} 보기`); }
    $('#cheattag').hidden = !cheatOn; // 7.2.0
    { const sb = $('#skipbtn'); sb.classList.toggle('on', !!skip); sb.setAttribute('aria-pressed', String(!!skip)); put(sb, skip ? '<span class="sk-l">진행 중 · </span>멈추기' : '<span class="sk-l">다음 일까지</span><span class="sk-s" aria-hidden="true">다음 일</span>', true); sb.setAttribute('aria-label', skip ? '진행 중, 멈추기' : '다음 일까지'); } // 0.9.0 좁은 상단 바에서는 짧게
    const tab = mainTab();
    for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) { const on = b.dataset.tab === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    { // 7.2.1 탭 선택 표시(노란 칸)는 한 칸이 옮겨 간다. 자리는 탭·보이는 탭·화면 크기가 바뀐 때만 잰다
      const tb = $('#tabs'), b = tb.querySelector<HTMLElement>(`button[data-tab="${tab}"]`), k = `${tab}|${[...tb.children].map((x) => ((x as HTMLElement).hidden ? 0 : 1)).join('')}|${innerWidth}x${innerHeight}|${title.hidden}`;
      if (k !== tabIndKey) { tabIndKey = b && b.offsetWidth ? k : '';
        if (b && b.offsetWidth) { setVar(tb, '--ti-x', `${b.offsetLeft}px`); setVar(tb, '--ti-y', `${b.offsetTop}px`); setVar(tb, '--ti-w', `${b.offsetWidth}px`); setVar(tb, '--ti-h', `${b.offsetHeight}px`); if (!tb.classList.contains('ind')) { tb.classList.add('ind'); requestAnimationFrame(() => tb.classList.add('ind-go')); } }
        else tb.classList.remove('ind', 'ind-go'); } }
    if (tab === 'today' || !Q.pendingChoices(s).length) $('#alertbar').hidden = true;
    { const cb = document.querySelector<HTMLElement>('#tabs button[data-tab="car"]')!, on = !!(draft || lift); cb.classList.toggle('has-draft', on); if (on) cb.title = '기획 중인 차가 있습니다'; else cb.removeAttribute('title'); }
    { const nb = $('#newsbtn'), nn = noteLog.filter((x) => x.quiet && x.id > noteSeen).length; nb.hidden = !nn || !drawer.hidden; put($('#news-n'), String(nn)); nb.setAttribute('aria-label', `기록함에 쌓인 새 소식 ${nn}건 보기`); } // 7.6.0 기록함만인 알림 수
    { const db = $('#decbtn'), L = todayList(); db.hidden = tab === 'today' || !L.length || !!sx; put($('#dec-n'), String(L.length)); db.classList.toggle('urgent', L.some((x) => x.urgent)); db.setAttribute('aria-label', `정할 일 ${L.length}건 보기(오늘 탭)`); } // 5.0.0 오늘 탭이 아닐 때 정할 일
    { // 0.9.0 큰 메뉴 점 하나: 연구(빈 연구 칸·규제 필수 미연구), 재무(현금 마이너스). 할 일 목록과 같은 판단
      const T = todos(), dot = (t: string, on: boolean, why: string) => { const el = document.querySelector<HTMLElement>(`#tabs button[data-tab="${t}"]`)!; el.classList.toggle('has-dot', on); if (on) el.title = why; else el.removeAttribute('title'); };
      const reg = T.some((x) => x.kind === 'regulation'), slot = T.some((x) => x.kind === 'research');
      dot('research', reg || slot, reg ? '규제에 필요한 연구가 있습니다' : '비어 있는 연구 칸이 있습니다');
      dot('fin', T.some((x) => x.kind === 'cash'), '현금이 마이너스입니다'); }
  }
  function renderDebug(): void {
    const d = $('#debug');
    d.hidden = !debugOn || !game;
    if (!d.hidden) d.textContent = `초당 화면 ${fps.toFixed(0)} · ${game!.state.week}주차 · 시드 ${game!.state.seed} · 빠르기 ${speed}배${isHeld() ? '(멈춤)' : ''}`;
  }

  // ---------- 화면 그리기 ----------
  /** 7.9.0 다시 그리기 전후로 스크롤 자리 지키기: 창·본문(#main·#panel)·왼쪽 차 목록(통째로 바꿔 끼워 맨 위로 가던 것)·무대 아래 띠.
   *  탭·하위 화면을 바꾼 때(go·진입)만 맨 위로 간다. 패널 안쪽 칸은 아래 INNER_SCROLL이 맡는다 */
  const HOLD = ['#main', '#panel', '#side .cl', '#keys'];
  function holdScroll(): () => void {
    const at = HOLD.map((q) => { const e = document.querySelector<HTMLElement>(q); return e ? [e.scrollTop, e.scrollLeft] : null; }), wx = scrollX, wy = scrollY;
    return () => { HOLD.forEach((q, i) => { const e = document.querySelector<HTMLElement>(q), v = at[i]; if (e && v) { if (e.scrollTop !== v[0]) e.scrollTop = v[0]; if (e.scrollLeft !== v[1]) e.scrollLeft = v[1]; } }); if (scrollX !== wx || scrollY !== wy) scrollTo(wx, wy); };
  }
  function render(): void {
    if (!game) return;
    const restore = holdScroll();
    watchCands();
    renderTop();
    const s = game.state;
    if (s.status === 'gameOver') { if (!gameOverShown) showGameOver(); return; }
    if (screen === 'launch' && (!launch || !Q.projectById(s, launch.pid))) screen = 'dev';
    if (screen === 'unveil' && (!unv || !Q.generationById(s, unv.id)?.show)) screen = 'garage';
    if (unv && screen !== 'unveil') endUnveil(); // 7.0.0 다른 화면으로 가면 무대를 평소로
    if (screen === 'plan' && !draft) screen = 'dev';
    if (screen === 'lift' && (!lift || !Q.generationById(s, lift.genId))) screen = 'garage';
    if (screen === 'derive' && (!derive || Q.generationById(s, derive.genId)?.status !== 'onSale')) { derive = null; screen = 'garage'; }
    if (screen === 'launch') dropToast('pause-ready'); // 알림이 가리키던 화면에 왔으면 그 알림은 닫는다
    if (screen === 'company' && coTab === 'staff') dropToast('pause-cands');
    if (draft?.subId !== undefined && !s.subs?.some((x) => x.id === draft!.subId)) { draft = null; if (screen === 'plan') screen = 'dev'; }
    const sx = curSub();
    if (sx) { // 3.1.0 운영 전환: 자회사에 맞는 탭만(차고·개발·회사·기록)
      if (screen === 'plan' && draft?.subId !== sx.id) screen = 'dev';
      if (!['garage', 'dev', 'plan', 'company', 'records'].includes(screen) || (!isBrandK(sx.kind) && (screen === 'garage' || screen === 'dev' || screen === 'plan'))) screen = 'company';
    }
    isShow = false;
    const v: View = sx && screen !== 'plan' ? (screen === 'garage' ? subGarageView(sx.id) : screen === 'dev' ? subDevView(sx.id) : screen === 'records' ? subRecordsView(sx.id) : { ov: '', panel: subBar(sx) + subDetailView(sx.id), look: undefined })
      : screen === 'today' ? todayView() : screen === 'rivals' ? { ov: '', panel: rivalsView(), look: undefined } : screen === 'motor' ? { ov: '', panel: motorView(), look: undefined } : screen === 'special' ? specialView() : screen === 'museum' ? museumView() : screen === 'street' ? streetViewUI() : screen === 'pt' ? { ov: '', panel: ptView(), look: undefined } : screen === 'roadmap' ? roadmapView() : screen === 'fit' ? { ov: '', panel: fitView(), look: undefined }
      : screen === 'garage' ? (garageSub && s.subs?.some((x) => x.id === garageSub!.id) ? subGarageView(garageSub.id, true) : garageView()) : screen === 'start' ? startView() : screen === 'plan' ? planView() : screen === 'lift' ? liftView() : screen === 'derive' ? deriveView()
      : screen === 'dev' ? devView() : screen === 'launch' ? launchView() : screen === 'unveil' ? unveilView()
      : { ov: '', panel: screen === 'company' ? companyView() : screen === 'research' ? researchTab() : screen === 'fin' ? finTab() : recordsView(), look: undefined };
    if (!sx) { const sb = secBar(); if (sb) v.panel = sb + v.panel; } // 5.0.0 탭 안 구역 전환 줄
    // 5.5.1 운영 전환의 차고·개발 전환은 왼쪽 목록이 맡는다(구역 줄 없음)
    { const mt = mainTab(), flow = mt === 'car' && !sx && deciding(), carMode = mt === 'car' && !flow && (!sx || screen !== 'plan'), side = $('#side'), m = $('#main'); side.hidden = !carMode; m.classList.toggle('flow', flow); // 기획·출시 흐름은 왼쪽 목록 없이 무대 + 넓은 패널(기존 배치)
      if (carMode) { const h = sx ? subSideList(sx) : sideList(); if (side.dataset.v !== h) { side.dataset.v = h; side.innerHTML = h; } }
      m.classList.toggle('car', carMode); m.classList.toggle('show', carMode && isShow); m.classList.toggle('street', screen === 'street' && !sx); m.classList.toggle('today', screen === 'today' && !sx);
      for (const t of ['today', 'car', 'research', 'people', 'group', 'market', 'fin']) m.classList.toggle(`t-${t}`, mt === t);
      setVar(m, '--mainh', `${m.clientHeight}px`); setVar(document.body, '--toph', `${Math.round($('#top').getBoundingClientRect().bottom)}px`); }
    $('#main').classList.toggle('full', v.look === undefined && !v.office);
    $('#main').classList.toggle('wide', !!v.office); // 개발 탭 사무실: 위에 넓게, 아래에 패널 세 칸
    if (v.ov !== lastOv) { ov.innerHTML = v.ov; lastOv = v.ov; } // 띠 높이를 사무실보다 먼저 정한다(--office-top-inset)
    { const kb = $('#keys'), kh = v.look !== undefined && !v.office ? v.keys ?? '' : ''; if (kb.dataset.v !== kh) { kb.dataset.v = kh; kb.innerHTML = kh; } kb.hidden = !kh; $('#main').classList.toggle('haskeys', !!kh); } // 0.9.0 무대 아래 핵심 수치 띠
    placeToasts();
    showOffice(v.office ?? null);
    streetOn(screen === 'street' && !sx); // 7.4.0 거리: 무대 대신 거리 장면, 떠나면 자원 해제
    stage?.setZoom(photo ? 1.1 : $('#main').classList.contains('show') ? 1.32 : 1);
    if (v.look !== undefined && !v.office) showLook(v.look);
    const sk = `${mainTab()}|${screen}|${screen === 'company' ? coTab + pSec : screen === 'records' ? recTab : ''}|${sx?.id ?? ''}`, entered = watchScreen(sk); // 7.2.1 화면 키: 탭·구역이 바뀐 때만 진입 움직임
    if (entered) roller.forget('p:');
    const tops = !entered && screen === 'today' && v.panel !== lastPanel && !still() ? tdTops() : null;
    const ae = document.activeElement as HTMLElement | null;
    const busy = (!!ae && panel.contains(ae) && (ae.matches('input[type=text]') || (dragging && ae.matches('input[type=range]')))) || !!pxHold?.isConnected;
    if (v.panel !== lastPanel) {
      if (!busy) { // 5.6.1 패널 안의 스크롤 칸(오늘 탭 두 칸·좌우 칸·표)도 자리를 지킨다(전에는 시간이 흐르며 화면이 바뀔 때마다 맨 위로 튀었다)
        const y = panel.scrollTop, inner = [...panel.querySelectorAll<HTMLElement>(INNER_SCROLL)].map((e) => [e.scrollTop, e.scrollLeft]);
        panel.innerHTML = v.panel; panel.scrollTop = y; lastPanel = v.panel;
        const now = panel.querySelectorAll<HTMLElement>(INNER_SCROLL); if (now.length === inner.length) now.forEach((e, i) => { e.scrollTop = inner[i][0]; e.scrollLeft = inner[i][1]; });
      }
      else patchLive(v.panel);
    }
    if (tipHover && tipAnchor && !tipAnchor.isConnected) hideTip();
    { const M = config.motion; // 7.2.1 진입(화면이 바뀐 때만), 오늘 목록 미끄러짐·고른 일 펼침, KPI 숫자 굴리기
      if (entered && !still()) replay($('#main'), 'm-in', Math.max(M.enter, M.grow));
      const sel = screen === 'today' ? panel.querySelector<HTMLElement>('.td-wrap.on .td-item')?.dataset.k ?? '' : '', selNew = watchSel(`${sk}#${sel}`) && !entered;
      if (tops && !(selNew && panel.querySelector('.today.narrow'))) flip(tops); // 세로 화면에서 고른 일이 바뀌면 칸 높이가 바뀌어 미끄러짐이 겹쳐 보이므로 펼침만
      if (selNew && sel && !still()) replay(panel, 'm-sel', M.enter);
      const ro = rollOn(); for (const [q, p] of [['#panel .kpi', 'p:'], ['#keys .kpi', 'p:k']] as const) document.querySelectorAll(q).forEach((k, i) => roller.see(`${p}${i}:${k.querySelector('small')?.textContent ?? ''}`, k.querySelector('b'), ro)); }
    if (!entered) restore();
    markMore(panel); refreshDrawer();
  }
  const INNER_SCROLL = '.td-l,.td-r,.split>.sp-l,.split>.sp-r,.tblwrap,.note-list,.sub-reports,.past-scroll';
  /** 아래로 더 볼 내용이 있으면 .more(아래쪽 흐림 표시) */
  function markMore(el: HTMLElement): void { el.classList.toggle('more', el.scrollHeight - el.scrollTop - el.clientHeight > 8); }
  panel.addEventListener('scroll', () => markMore(panel), { passive: true });
  sheetBody.addEventListener('scroll', () => markMore(sheetBody), { passive: true });
  title.addEventListener('scroll', () => markMore(title), { passive: true });
  addEventListener('resize', () => { markMore(panel); if (!sheet.hidden) markMore(sheetBody); });
  /** 조절 중에는 data-live 칸(id로 짝)만 새 내용으로 바꿔 끼운다(슬라이더 자신은 그대로 두어 손가락이 놓치지 않게) */
  function patchLive(html: string): void {
    const t = document.createElement('template'); t.innerHTML = html;
    for (const n of [...t.content.querySelectorAll<HTMLElement>('[data-live]')]) { const o = document.getElementById(n.id); if (o && o.outerHTML !== n.outerHTML) o.replaceWith(n); }
  }
  const go = (sc: Screen) => { screen = sc; lastPanel = ''; panel.scrollTop = 0; $('#main').scrollTop = 0; render(); };
  /** 5.1.0 자동 멈춤 알림 띠(창 아님): 위쪽 줄 아래 한 줄 + [지금 보기], [정할 일 n건]을 잠깐 강조 */
  function alertBar(text: string): void {
    const b = $('#alertbar');
    b.innerHTML = `<span>${esc(text)}</span><button class="btn ink" data-act="alertGo">지금 보기</button><button class="ab-x" data-act="alertClose" aria-label="띠 닫기">×</button>`;
    b.hidden = false; const d = $('#decbtn'); d.classList.remove('flash'); void d.offsetWidth; d.classList.add('flash');
  }
  // ---------- 5.0.0 주 메뉴 7탭 ----------
  let pSec: 'staff' | 'hire' | 'elite' = 'staff'; // 5.1.0 사람 탭 구역
  let devFrom: 'car' | 'people' = 'car', mkLast: 'rivals' | 'world' | 'awards' | 'motor' | 'street' | 'pt' = 'rivals', isShow = false;
  /** 지금 화면이 속한 주 메뉴 탭 */
  function mainTab(): Main {
    const sx = curSub();
    if (sx) return screen === 'garage' || screen === 'dev' || screen === 'plan' ? 'car' : screen === 'records' ? 'fin' : 'group';
    switch (screen) {
      case 'today': return 'today';
      case 'dev': return devFrom;
      case 'research': return 'research';
      case 'company': return coTab === 'staff' || coTab === 'exec' ? 'people' : coTab === 'world' ? 'market' : 'group';
      case 'rivals': case 'motor': case 'fit': case 'street': case 'pt': return 'market'; // pt: 7.8.0 동력별 점유 // fit: 7.2.0 치트 궁합 표, street: 7.4.0 거리
      case 'records': return recTab === 'awards' ? 'market' : 'fin';
      case 'fin': return 'fin';
      default: return 'car';
    }
  }
  /** 주 메뉴 탭 누르기(키보드 Enter·Space도 button이라 같다) */
  function goTab(t: string): void {
    if (!game) return;
    if (!sheet.hidden && sheet.classList.contains('page')) sheet.hidden = true; // 5.5.1 탭 안 전체 구역은 탭을 누르면 닫힌다
    const sx = curSub();
    if (sx) { go(t === 'car' ? 'garage' : t === 'fin' ? 'records' : 'company'); return; }
    switch (t) {
      case 'today': go('today'); return;
      case 'car': garageSum = false; devFrom = 'car'; go('garage'); return; // 차 탭은 고른 차의 무대부터(전 차종 표는 왼쪽 목록 맨 위)
      case 'research': go('research'); return;
      case 'people': if (coTab !== 'staff' && coTab !== 'exec') coTab = 'staff'; go('company'); return;
      case 'group': if (!['sum', 'hq', 'factory', 'sub', 'mob', 'land', 'chron'].includes(coTab)) coTab = 'sum'; go('company'); return;
      case 'market': if (mkLast === 'world') { coTab = 'world'; go('company'); } else if (mkLast === 'awards') { recTab = 'awards'; go('records'); } else go(mkLast === 'motor' ? 'motor' : mkLast === 'street' ? 'street' : mkLast === 'pt' ? 'pt' : 'rivals'); return;
      case 'fin': go('fin'); return;
    }
  }
  /** 탭 안에 화면이 여럿이면 위쪽 구역 전환 줄. [act, v, 이름] */
  const SECS: Partial<Record<Main, [string, string, string][]>> = {
    people: [['psec', 'staff', '직원'], ['psec', 'hire', '채용'], ['psec', 'elite', '직속 전담팀'], ['cotab', 'exec', '임원'], ['sec', 'office', '사무실']],
    group: [['cotab', 'sum', '그룹 종합'], ['cotab', 'hq', '본사'], ['cotab', 'factory', '공장'], ['cotab', 'sub', '자회사'], ['cotab', 'mob', '모빌리티'], ['cotab', 'land', '랜드마크'], ['cotab', 'chron', '연대기']], // 6.0.0 연대기, 6.3.0 모빌리티, 6.4.0 랜드마크
    market: [['sec', 'rivals', '경쟁사'], ['cotab', 'world', '세계'], ['sec', 'pt', '동력별 점유'], ['sec', 'motor', '모터스포츠'], ['rectab', 'awards', '시상식'], ['sec', 'street', '거리']], // 7.4.0 거리 // 5.6.0 모터스포츠
    fin: [['sec', 'fin', '재무'], ['sec', 'records', '기록']],
  };
  /** 5.1.0 탭 머리: 지금 상태 한 줄 + 핵심 숫자 3~4개(사람·그룹·시장·재무) */
  function tabHead(t: Main): string {
    const s = game!.state, row = (line: string, ks: string, extra = '') => `<div class="card tab-head"><p class="th-line">${line}</p><div class="kpis">${ks}</div>${extra}</div>`;
    if (t === 'people') { const r = Q.staffInfo(s), h = Q.hiringInfo(s), w = r.filter((x) => x.status === 'working').length, tired = r.filter((x) => x.condition < config.staff.condition.low && x.status !== 'resting').length;
      return row(`직원 ${h.staffCount}명(정원 ${h.capacity}) · 개발 중 ${w}명${h.candidates.length ? ` · <b>채용 후보 ${h.candidates.length}명이 기다립니다</b>` : ''}`, `${kpi('직원', `${h.staffCount}<span>/ ${h.capacity}명</span>`)}${kpi('개발 중', `${w}<span>명</span>`)}${kpi('지친 직원', `${tired}<span>명</span>`, tired ? 'neg' : '')}${kpi('월급 합계', money(r.reduce((a, x) => a + x.salary, 0)))}`); }
    if (t === 'group') { const H = Q.hqInfo(s), n = H.next, F = Q.factoryInfo(s), bar = (label: string, v: number, need: number, txt: string) => `<div class="th-bar"><span>${label}</span><div class="life" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.min(1, v / Math.max(1, need)) * 100)}" aria-label="${label}"><u style="width:${(Math.min(1, v / Math.max(1, need)) * 100).toFixed(1)}%"></u></div><b>${txt}</b></div>`;
      return row(`본사 ${s.hqLevel}등급 「${esc(H.current.name)}」${n ? ` · 다음 ${n.level}등급까지 ${H.canUpgrade ? '<b>지금 올릴 수 있습니다</b>' : esc(H.reason ?? '')}` : ' · 가장 높은 등급'}`, `${kpi('본사 등급', `${s.hqLevel}<span>등급</span>`)}${kpi('공장', `${s.factory.level}<span>등급 · 월 ${num(F.current.capacity)}대</span>`)}${kpi('자회사', `${s.subs?.length ?? 0}<span>곳</span>`)}${kpi('평판', String(Math.round(s.reputation)))}`,
        n ? `<div class="th-bars">${bar('현금', Math.max(0, s.cash), n.cost, `${money(s.cash)} / ${money(n.cost)}`)}${bar('평판', s.reputation, n.rep, `${Math.round(s.reputation)} / ${n.rep}`)}</div>` : ''); }
    if (t === 'market' && screen === 'motor') return motorHead(); // 5.6.0
    if (t === 'market') { const mine = sellingGens(s).reduce((a, g) => a + WD.madeLast(g), 0), open = WD.regionViews(s).filter((v) => v.open).length, aw = s.rivals.length - (s.rivalry?.out?.length ?? 0);
      return row(`경쟁사 ${aw}곳 · 해외 권역 ${open}곳 진출 · 지난달 내 판매 ${num(mine)}대`, `${kpi('지난달 판매', `${num(mine)}<span>대</span>`)}${kpi('경쟁사', `${aw}<span>곳</span>`)}${kpi('진출 권역', `${open}<span>/ ${WD.regionViews(s).length}</span>`)}${kpi('수상', `${allGens(s).reduce((a, g) => a + (g.awards?.length ?? 0), 0)}<span>회</span>`)}`); }
    if (t === 'fin') { const L = s.ledger.at(-1), led = s.ledger.slice(-12), y = yearOf(s.week), ytd = s.ledger.filter((e) => e.year === y).reduce((a, e) => a + e.profit, 0);
      return row(`현금 ${money(s.cash)}${L ? ` · 지난달(${L.monthOfYear}월) ${L.profit >= 0 ? '이익' : '손실'} ${money(Math.abs(L.profit))}` : ''}${s.loan.balance ? ` · 대출 ${money(s.loan.balance)}` : ''}`, `${kpi('현금', money(s.cash), s.cash < 0 ? 'neg' : '')}${L ? kpi('지난달 손익', money(L.profit, true), L.profit >= 0 ? 'pos' : 'neg') + kpi('지난달 매출', money(L.revenue)) : ''}${kpi('올해 손익', money(ytd, true), ytd >= 0 ? 'pos' : 'neg')}`,
        led.length >= 2 ? `<div class="th-chart">${V.lineChart(led.map((e) => ({ label: `${e.year}년 ${e.monthOfYear}월`, short: `${e.monthOfYear}월`, v: e.cash })), (r) => r.v, '월말 현금')}</div>` : ''); }
    return '';
  }
  const REC_LIST: [RecTab, string][] = [['cars', '차종 계보'], ['hall', '명예의 전당'], ['stats', '통계·도전 과제'], ['years', '연 보고서'], ['combo', '조합 노트'], ['news', '뉴스'], ['past', '지난 판의 차']];
  function secBar(): string {
    const t = mainTab(), list0 = SECS[t]; if (!list0) return '';
    const list = t === 'market' && cheatOn ? [...list0, ['sec', 'fit', '궁합 표'] as [string, string, string]] : list0; // 7.2.0 치트
    const on = (a: string, v: string) => a === 'psec' ? screen === 'company' && coTab === 'staff' && pSec === v : a === 'cotab' ? screen === 'company' && coTab === v : a === 'rectab' ? screen === 'records' && recTab === v : v === 'office' ? screen === 'dev' : screen === v;
    const names: Record<string, string> = { people: '사람', group: '그룹', market: '시장', fin: '재무' };
    const bar = `<div class="seg cotabs secbar" role="tablist" aria-label="${names[t]} 구역">${list.map(([a, v, l]) => `<button role="tab" data-act="${a}" data-v="${v}" aria-selected="${v === 'records' ? screen === 'records' : on(a, v)}">${l}</button>`).join('')}</div>`;
    const rec = t === 'fin' && screen === 'records' ? `<div class="seg cotabs secbar sec2" role="tablist" aria-label="기록">${REC_LIST.map(([v, l]) => `<button role="tab" data-act="rectab" data-v="${v}" aria-selected="${recTab === v}">${l}</button>`).join('')}</div>` : '';
    return (t === 'people' || t === 'group' || t === 'market' ? tabHead(t) : '') + bar + rec; // 재무는 본문 맨 위가 현금 추이·지난달 손익(재무 화면 그대로)
  }
  /** 차 탭 왼쪽 목록: 내 차(이름·차급·평론), 개발 중, 새 차 기획 */
  /** 5.5.1 운영 전환 중 차 탭 왼쪽 목록: 자회사 모델, 개발 중, 개발 화면 */
  function subSideList(x: Subsidiary): string {
    const d = Q.subDetail(game!.state, x.id)!, cur = screen === 'garage' ? (d.models.find((m) => m.body === subCar) ?? d.models[0])?.body : '';
    const car = (m: Q.SubModelView) => `<button class="cl-it${cur === m.body ? ' on' : ''}" data-act="subCarSel" data-id="${x.id}" data-k="${m.body}" aria-current="${cur === m.body}"><b>${esc(m.name)}</b><small>${m.bodyName} · ${score(m.critic)}</small></button>`;
    const ord = (o: Q.SubDetail['orders'][number]) => `<button class="cl-it dev" data-act="devTab"><b>${esc(o.name || `${o.bodyName} 신차`)}</b><small>${o.monthsLeft ? `${o.monthsLeft}개월 남음` : '이번 달 말 출시'}</small></button>`;
    return `<div class="cl" role="list">${d.models.map(car).join('')}${d.models.length ? '' : '<p class="cl-none">판매 중인 모델이 없습니다</p>'}
      <p class="cl-h">개발 중</p><button class="cl-it dev${screen === 'dev' ? ' on' : ''}" data-act="devTab"><b>개발 현황</b><small>${d.orders.length ? `${d.orders.length}대 개발 중` : '신차 기획·제작 지시'}</small></button>${d.orders.map(ord).join('')}</div>`;
  }
  /** 5.9.0 왼쪽 목록의 특별한 차 칸(본사 3등급부터 또는 만든 차가 있으면) */
  const spSide = (): string => { const s = game!.state; if (!config.special.on || (s.hqLevel < config.special.concept.hq && !s.special?.cars.length)) return ''; const n = s.special?.cars.length ?? 0, b = s.special?.cars.filter((c) => c.status === 'build').length ?? 0;
    return `<p class="cl-h">특별한 차</p><button class="cl-it sp${screen === 'special' ? ' on' : ''}" data-act="spOpen" aria-current="${screen === 'special'}"><b>콘셉트카·초고급차</b><small>${n ? `${n}대${b ? ` · ${b}대 만드는 중` : ''}` : '새로 만들기'}</small></button>`; };
  function sideList(): string {
    const s = game!.state, GL = garageList(), cur = screen === 'garage' && !garageSum ? garageId : -1;
    const car = (g: Generation) => `<button class="cl-it${cur === g.id ? ' on' : ''}" data-act="carOpen" data-id="${g.id}" aria-current="${cur === g.id}"><b>${esc(nameOf(g))}</b><small>${esc(bodyById(g.body).name)} · ${score(g.reviewAvg)}${g.status === 'ending' ? ' · 단종 예정' : ''}</small></button>`;
    const left = (p: Project) => p.waiting ? '출시 대기' : p.phase === 'design' ? `${Math.max(0, p.designWeeks - p.weeksDone)}주 남음` : `시험 ${p.testWeeks}주째`;
    const dev = (p: Project) => `<button class="cl-it dev${screen === 'dev' && devSel === p.id ? ' on' : ''}" data-act="carDev" data-id="${p.id}"><b>${esc(p.name)}</b><small>${p.auto ? '위임 · ' : ''}${left(p)}</small></button>`;
    const plan = draft || lift ? `<button class="cl-it dev${deciding() ? ' on' : ''}" data-act="devTab"><b>${esc(draftName())}</b><small>기획 중 · 이어서 하기</small></button>` : `<button class="cl-it dev${screen === 'dev' && devSel === null ? ' on' : ''}" data-act="devTab"><b>개발 현황</b><small>사무실 · 개발팀</small></button>`;
    return `<div class="cl" role="list">${GL.length >= 2 ? `<button class="cl-it all${screen === 'garage' && garageSum ? ' on' : ''}" data-act="gsum"><b>전 차종 비교</b><small>판매 중 ${GL.length}대</small></button>` : ''}${GL.map(car).join('')}${GL.length ? '' : '<p class="cl-none">판매 중인 차가 없습니다</p>'}
      <p class="cl-h">개발 중</p>${plan}${s.projects.map(dev).join('')}<p class="cl-h">계획</p><button class="cl-it rm${screen === 'roadmap' ? ' on' : ''}" data-act="rmOpen" aria-current="${screen === 'roadmap'}"><b>라인업 로드맵</b><small>${rmSideLine()}</small></button>${spSide()}${allGens(s).length || s.special?.cars.length ? `<p class="cl-h">기록</p><button class="cl-it mus${screen === 'museum' ? ' on' : ''}" data-act="musOpen" aria-current="${screen === 'museum'}"><b>차 박물관</b><small>만든 차 전부 · 사진 모드</small></button>` : ''}</div><button class="cl-new" data-act="plan">새 차 기획</button>`;
  }
  // ---------- 5.0.0 오늘 탭: 내가 정할 일(할 일 목록과 같은 계산) · 알아서 돌아가는 일 · 상세(창 없이) ----------
  let todaySel: string | null = null; // 고른 일(키). null = 맨 위, '' = 아무것도 펼치지 않음(세로 화면)
  // 5.1.0 오늘 탭 줄: 같은 종류는 한 줄로 묶고, 기한 있는 결정·멈춰 있는 일만 '정할 일'(나머지는 '참고'), 기한이 가까운 순
  type TdRow = Q.TodoItem & { items: Q.TodoItem[]; ref: boolean; due: number };
  const DECIDE = new Set<string>(['choice', 'ready', 'cands', 'cash', 'regulation', 'research', 'team', 'fullchange', 'facelift', 'motor', 'motorResult', 'future', 'futureDone', 'special', 'specialHalo', 'mob', 'mobCar']); // 6.3.0 모빌리티 // 5.9.0 특별한 차, 5.8.0 미래 기술 과제, 5.6.0 모터스포츠 경기 결과(motorRace)는 참고
  const GROUP_TITLE: Partial<Record<Q.TodoKind, (n: number) => string>> = { capacity: (n) => `주문이 생산을 넘는 차 ${n}종`, equip: (n) => `기대 장비가 빠진 차 ${n}종`, retrofit: (n) => `의무 장비를 넣을 차 ${n}종`, facelift: (n) => `페이스리프트 적기인 차 ${n}종`, fullchange: (n) => `풀체인지할 수 있는 차 ${n}종`, regulation: (n) => `규제 대응 ${n}건`, ready: (n) => `출시 준비가 끝난 차 ${n}대` };
  function todayRows(): TdRow[] {
    if (!game) return [];
    const s = game.state, W = config.time.weeksPerMonth, all = shownTodos();
    const due = (t: Q.TodoItem): number => t.kind === 'choice' ? Q.pendingChoices(s).find((c) => `choice:${c.id}` === t.key)?.weeksLeft ?? 99 : t.kind === 'cands' ? Math.max(0, Math.min(...s.candidates.map((c) => c.expiresWeek)) - s.week) : t.kind === 'cash' ? 0 : t.kind === 'regulation' ? (t.urgent ? 2 * W : 12 * W) : t.kind === 'ready' ? 1 : 999;
    const out: TdRow[] = [];
    for (const t of all) {
      const ref = !DECIDE.has(t.kind), g = t.kind !== 'choice' && GROUP_TITLE[t.kind] ? out.find((r) => r.kind === t.kind) : undefined;
      if (g) { g.items.push(t); g.due = Math.min(g.due, due(t)); g.urgent ||= t.urgent; continue; }
      out.push({ ...t, items: [t], ref, due: due(t) });
    }
    for (const r of out) if (r.items.length > 1) { r.key = `grp:${r.kind}`; r.title = GROUP_TITLE[r.kind]!(r.items.length); r.detail = r.items.map((x) => (x.title.match(/「[^」]*」/) ?? [x.title])[0]).join(' · '); }
    return out.sort((a, b) => Number(a.ref) - Number(b.ref) || a.due - b.due || Number(b.urgent) - Number(a.urgent));
  }
  /** '정할 일'(참고 제외). [정할 일 n건]·[나중에]·키 확인이 쓴다 */
  const todayList = (): TdRow[] => todayRows().filter((r) => !r.ref);
  const todayWide = () => innerWidth >= 900;
  const KIND_WORD: Record<string, string> = { new: '신차', fullchange: '세대교체', facelift: '페이스리프트', fix: '긴급 개선', derivative: '파생 모델' };
  function autoRows(): { rows: string[]; foot: string } {
    const s = game!.state, rows: string[] = [];
    const row = (act: string, attr: string, l: string, r: string) => `<button class="td-a" data-act="${act}"${attr}><span>${l}</span><b>${r}</b></button>`;
    for (const p of s.projects) rows.push(row('carDev', ` data-id="${p.id}"`, `「${esc(p.name)}」 ${KIND_WORD[p.kind] ?? ''} 개발${p.auto ? ' (위임)' : ''}`, p.waiting ? '출시 대기' : p.phase === 'design' ? `${Math.max(0, p.designWeeks - p.weeksDone)}주` : `시험 ${p.testWeeks}주째`));
    for (const a of Q.researchInfo(s).active) rows.push(row('tab', ' data-v="research"', `연구 · ${esc(a.name)}`, a.weeksLeft === null ? '—' : `${a.weeksLeft}주`));
    for (const x of s.subs ?? []) { const d = Q.subDetail(s, x.id); if (d && d.mode === 'delegate') rows.push(row('cotab', ' data-v="sub"', `자회사 「${esc(d.name)}」 (전반 위임)`, `이익 ${money(d.lastMonth?.profit ?? 0, true)}`)); }
    for (const r of WD.regionViews(s)) if (r.open && r.auto) rows.push(row('cotab', ' data-v="world"', `자동 수출 · ${esc(r.name)}`, `${num(r.sold)}대`));
    { const F = Q.futureInfo(s); for (const p of F.projects) if (p.started && !p.fin && p.open) rows.push(row('futGo', ` data-v="${p.id}"`, `미래 기술 · ${esc(p.name)} ${p.stage}/${p.of}단계${F.delegated ? ' (위임)' : ''}`, p.lv === null ? '멈춤' : p.eta.year ? `${p.eta.year}년 완료` : '—')); } // 5.8.0
    { const I = Q.mobInfo(s), live = I.biz.flatMap((b) => b.rows.map((r) => ({ b, r }))); if (live.length) rows.push(row('cotab', ' data-v="mob"', `모빌리티 · 사업 ${live.length}곳${I.delegated ? ' (위임)' : ''}`, `${num(live.reduce((a, x) => a + x.r.n, 0))}대`)); } // 6.3.0
    { const I = Q.motorInfo(s, false), on = I.series.filter((x) => x.season); if (I.delegated || on.length) rows.push(row('msGo', '', `모터스포츠${I.delegated ? ' (위임)' : ''}${on.length ? ` · ${on.map((x) => `${esc(x.short)} 종합 ${x.season!.rank}위`).join(' · ')}` : ''}`, on.length ? `${on[0].season!.races}/${on[0].season!.of}전` : `${I.planYear} 시즌 준비`)); } // 5.6.0
    for (const r of WD.regionViews(s)) if (r.plant?.level || r.plant?.build) rows.push(row('cotab', ' data-v="world"', `현지 공장 · ${esc(r.name)}${r.plant.build ? ` ${r.plant.build.level}등급 공사` : ''}`, r.plant.build ? `${r.plant.build.monthsLeft}개월` : `${num(r.plant.made)}대`)); // 5.5.0
    const n = Q.autoLog(s, 99).filter((x) => x.week > s.week - config.time.weeksPerMonth).length;
    return { rows, foot: n ? `<p class="td-foot">자동 승인으로 최근 한 달 동안 ${n}건을 처리했습니다</p>` : '' };
  }
  const tdHead = (tag: string, h: string, p: string) => `<div class="td-dh"><span class="td-tag">${esc(tag)}</span><h1>${esc(h)}</h1>${p ? `<p>${esc(p)}</p>` : ''}</div>`;
  const autoChk = new Set<number>(); // 오늘 탭 결정의 '자동 승인' 체크(패널을 다시 그려도 남게)
  function choiceBlock(c: ReturnType<typeof Q.pendingChoices>[number]): string {
    const def = c.choices[c.defaultChoice]?.label ?? '', npc = game!.state.events.pending.find((p) => p.id === c.id), nerr = (i: number) => (npc?.nm ? Q.nemChoiceError(game!.state, npc, i) : null); // 7.1.0 정원·현금이 안 되면 그 단계는 막고 이유를 보인다
    return `<div class="choice-sheet td-choice" data-id="${c.id}">${tdHead(`결정 · ${c.weeksLeft}주 남음`, c.name, c.text)}
      <div class="evchoices">${c.choices.map((x, i) => `<button class="evc" data-act="resolveEv" data-id="${c.id}" data-v="${i}"${nerr(i) ? ' disabled' : ''}>${nerr(i) ? `<span class="ev-cost neg">${esc(nerr(i)!)}</span>` : ''}<b>${esc(x.label)}${i === c.defaultChoice ? ' <small>(고르지 않으면 이것)</small>' : ''}</b><small>${esc(x.result)}</small>${x.costText ? `<span class="ev-cost ${x.cost > 0 ? 'neg' : 'pos'}">${esc(x.costText)}</span>` : ''}</button>`).join('')}</div>
      <p class="hint">${c.weeksLeft}주 안에 고르지 않으면 「${esc(def)}」${josa(def, '으로/로')} 정해집니다.</p>${npc?.nm ? `<p class="note">이기면 얻고, 지거나 건너뛰어도 내 현금·직원·판매·평판은 줄지 않습니다. 돈은 이겼을 때만 냅니다. 결과는 고르는 순간 정해집니다 ${ib(npc.nm.k === 'talent' ? 'term:인재 영입 경쟁' : 'term:인수 다툼')} · 기획 임원에게 '숙적 영입·입찰 자동 결정'을 위임할 수 있습니다 ${ib('term:숙적 영입·입찰 자동 결정')}</p>` : ''}${c.eventId.startsWith('crisis') ? `<p class="note">효과는 적힌 기간이 지나면 원래대로 돌아옵니다. 일어날 조건과 확률·대비 수단 ${ib('term:위기 사건')} · 재무 임원에게 '위기 자동 대응'을 위임할 수 있습니다 ${ib('term:위기 자동 대응')}</p>` : ''}
      ${Q.autoOn(game!.state, c.eventId) ? `<p class="hint auto-held">${esc(heldWhy(c.id))}</p>` : `<label class="chk auto-chk"><input type="checkbox" data-ad="${esc(c.eventId)}"${autoChk.has(c.id) ? ' checked' : ''}> 이 종류(${esc(c.name)})는 앞으로 지금 고르는 답으로 자동 승인 ${ib('term:결정 자동 승인')}</label>`}
      <div class="row td-btns"><button class="btn" data-act="later">나중에</button></div></div>`;
  }
  /** 묶음 줄의 상세: 차·건마다 한 칸(바로 가기·나중에) */
  function groupDetail(r: TdRow): string {
    const s = game!.state, acts = (t: Q.TodoItem) => {
      const g = t.goto.id !== undefined ? Q.generationById(s, t.goto.id) : undefined, np = g ? Q.nameplateOf(s, g.id) : undefined;
      return t.kind === 'fullchange' && np ? `<button class="btn ink" data-act="goFull" data-id="${np.id}">세대교체 기획</button>` : t.kind === 'facelift' && g ? `<button class="btn ink" data-act="goLift" data-id="${g.id}">페이스리프트 기획</button>` : `<button class="btn ink" data-act="todoGo" data-k="${esc(t.key)}">해당 화면으로</button>`; };
    return tdHead(TODO_KIND_NAME[r.kind], r.title, '') + `<div class="td-grp">${r.items.map((t) => `<div class="td-card"><b>${esc(t.title)}</b><p class="hint">${esc(t.detail)}</p><div class="row td-btns">${acts(t)}<button class="tl" data-act="todoLater" data-k="${esc(t.key)}">나중에</button></div></div>`).join('')}</div>`
      + `<div class="td-later">${NO_MUTE.has(r.kind) ? '' : `<button class="tl" data-act="todoMute" data-v="${r.kind}">이 종류 다시 알리지 않기</button>`}</div>`;
  }
  function todayDetail(t: Q.TodoItem): string {
    const s = game!.state;
    if ((t as TdRow).items?.length > 1) return groupDetail(t as TdRow);
    const later = `<div class="td-later">${t.kind === 'choice' ? '' : `<button class="tl" data-act="todoLater" data-k="${esc(t.key)}">나중에</button>`}${NO_MUTE.has(t.kind) ? '' : `<button class="tl" data-act="todoMute" data-v="${t.kind}">다시 알리지 않기</button>`}</div>`;
    const go1 = (label: string) => `<button class="btn ink" data-act="todoGo" data-k="${esc(t.key)}">${label}</button>`;
    let body = '';
    switch (t.kind) {
      case 'choice': { const c = Q.pendingChoices(s).find((x) => `choice:${x.id}` === t.key); if (c) return choiceBlock(c); break; }
      case 'research': {
        const R = Q.researchInfo(s), rec = Q.recommendTech(s) ?? R.fields.flatMap((f) => f.techs).filter((t) => t.status === 'available' && t.reason === null).sort((a, b) => a.cost.money - b.cost.money || (a.id < b.id ? -1 : 1))[0]; // 임원 추천 기준(등장 연도 지난 기술)에 맞는 것이 없으면 지금 시작할 수 있는 가장 싼 기술
        body = tdHead('연구', t.title, `연구 칸 ${R.slots}개 중 ${R.used}개를 쓰고 있습니다. 주간 연구 점수 ${num(Math.round(R.pointsPerWeek))}.`)
          + (rec ? `<div class="td-card"><p class="lbl">추천 연구</p><h2>${esc(rec.name)}</h2><p class="hint">${esc(rec.effects || rec.desc)}</p><div class="kpis">${kpi('연구비', money(rec.cost.money))}${kpi('걸리는 기간', rec.weeksLeft === null ? '—' : `${rec.weeksLeft}<span>주</span>`)}${rec.requiredBy ? kpi('규제', esc(rec.requiredBy.eventName)) : ''}</div>
            <div class="row td-btns"><button class="btn ink" data-act="startResearch" data-v="${rec.id}">바로 시작 · ${money(rec.cost.money)}</button><button class="btn" data-act="tab" data-v="research">연구 화면에서 고르기</button></div></div>`
            : `<div class="row td-btns"><button class="btn ink" data-act="tab" data-v="research">연구 화면</button></div>`);
        break;
      }
      case 'fullchange': case 'facelift': {
        const g = t.goto.id !== undefined ? Q.generationById(s, t.goto.id) : undefined, np = g ? Q.nameplateOf(s, g.id) : undefined;
        body = tdHead(t.kind === 'fullchange' ? '세대교체' : '페이스리프트', t.title, t.detail)
          + (g && np ? `<div class="td-card"><p class="hint">${esc(bodyById(g.body).name)} · ${g.number}세대 · ${genYear(g)}년 출시 · 평론 ${score(g.reviewAvg)} · 지난달 ${num(g.sales.at(-1) ?? 0)}대</p><div class="row td-btns">${t.kind === 'fullchange' ? `<button class="btn ink" data-act="goFull" data-id="${np.id}">세대교체 기획</button>` : `<button class="btn ink" data-act="goLift" data-id="${g.id}">페이스리프트 기획</button>`}<button class="btn" data-act="carOpen" data-id="${g.id}">「${esc(np.name)}」 보기</button></div></div>` : '');
        break;
      }
      case 'team': body = tdHead('개발', t.title, t.detail) + `<div class="row td-btns"><button class="btn ink" data-act="plan">새 차 기획</button><button class="btn" data-act="devTab">개발 현황</button></div>`; break;
      case 'motor': case 'motorResult': case 'motorRace': body = motorTodo(t); break; // 5.6.0
      case 'future': case 'futureDone': body = futureTodo(t); break; // 5.8.0
      case 'special': case 'specialHalo': body = specialTodo(t); break; // 5.9.0
      case 'mob': case 'mobCar': body = tdHead(TODO_KIND_NAME[t.kind], t.title, t.detail) + `<div class="row td-btns">${go1('모빌리티 화면으로')}${t.kind === 'mob' ? '<button class="btn" data-act="mobAck">확인</button>' : ''}</div>`; break; // 6.3.0
      case 'ready': body = tdHead('출시', t.title, t.detail) + `<div class="row td-btns">${go1('출시 준비')}</div>`; break;
      case 'reports': body = tdHead('보고', t.title, t.detail) + `<div class="row td-btns"><button class="btn ink" data-act="tdReports">보고 보기</button></div>`; break;
      default: body = tdHead(TODO_KIND_NAME[t.kind], t.title, t.detail) + `<div class="row td-btns">${go1('해당 화면으로')}</div>`;
    }
    return body + later;
  }
  /** 5.8.0 오늘 탭의 미래 기술: 과제가 열림(투자 단계 고르기), 단계 완료(이득과 다음 단계, [확인]) */
  function futureTodo(t: Q.TodoItem): string {
    const s = game!.state, id = t.key.split(':')[1], I = Q.futureInfo(s), p = I.projects.find((x) => x.id === id);
    if (!p) return tdHead('미래 기술', t.title, t.detail);
    const go = `<button class="btn" data-act="futGo" data-v="${p.id}">연구 화면에서 보기</button>`;
    if (t.kind === 'future') return tdHead('미래 기술', t.title, `${p.targetName}의 수요와 새로 내는 차의 평론이 단계마다 오릅니다. 실패하지 않고, 투자가 적으면 기간만 늘어납니다. 지금 현금 ${money(s.cash)}.`)
      + `<div class="td-card"><p class="lbl">연 투자 단계${ib('term:투자 단계')}</p>${futSteps(p)}<p class="note">연구소장에게 '미래 기술 투자 자동 조정'을 위임하면 현금의 ${Math.round(I.autoShare * 100)}% 안에서 알아서 정합니다${ib('term:미래 기술 위임')}.</p><div class="row td-btns">${go}</div></div>`;
    const x = p.stages[p.stage - 1];
    return tdHead('미래 기술', t.title, t.detail)
      + `<div class="td-card">${futStageTable(p)}<div class="row td-btns"><button class="btn ink" data-act="futAck" data-v="${p.id}">확인</button>${go}</div>${x?.first ? `<p class="hint">경쟁사보다 먼저 끝내 ${x.rivalYear}년까지 수요가 더 늘어납니다${ib('term:먼저 끝낸 가산')}.</p>` : ''}</div>`;
  }
  /** 5.6.0 오늘 탭의 모터스포츠: 올해 계획(급마다 예산·예상 순위, [이대로 확정]), 지난 시즌 결과([확인]), 지난 경기(참고) */
  function motorTodo(t: Q.TodoItem): string {
    const s = game!.state, I = Q.motorInfo(s, t.kind === 'motor'), go = (l: string) => `<button class="btn${t.kind === 'motorRace' ? ' ink' : ''}" data-act="msGo">${l}</button>`;
    if (t.kind === 'motor') {
      const rows = I.series.filter((x) => x.eligible).map((x) => `<tr><td>${esc(x.name)}</td><td>${x.plan ? `${esc(I.stepNames[x.plan.step])} · ${money(x.steps[x.plan.step].budget)}` : '불참'}</td><td>${x.fc ? `${x.fc.best === x.fc.worst ? x.fc.best : `${x.fc.best}~${x.fc.worst}`}위 <small class="hint">/ ${x.fc.of}</small>` : '—'}</td></tr>`).join('');
      return tdHead('모터스포츠', t.title, `${I.year} 시즌은 2월 결산에 확정되고 3월부터 10경기를 치릅니다. 연 예산 합 ${money(I.total)}, 지금 현금 ${money(s.cash)}.`)
        + `<div class="td-card"><table class="tbl ms-tt"><tr><th>대회</th><th>예산</th><th>예상 순위</th></tr>${rows}</table>${I.warn ? `<p class="note why">${esc(I.warn)}</p>` : ''}<p class="note">시장 조사 임원에게 '모터스포츠 예산 자동 조정'을 위임하면 해마다 알아서 정합니다${ib('term:모터스포츠 위임')}.</p>
          <div class="row td-btns"><button class="btn ink" data-act="msGo">모터스포츠에서 정하기</button><button class="btn" data-act="msConfirm">이대로 확정</button></div></div>`;
    }
    if (t.kind === 'motorResult') {
      const y = I.lastYear!, rows = I.series.flatMap((x) => x.history.filter((h) => h.year === y).map((h) => `<tr class="${h.rank === 1 ? 'win' : ''}"><td>${esc(x.name)}</td><td>${h.rank}위 <small class="hint">/ ${h.of}</small></td><td class="r">${h.pts}점</td><td class="r">${money(h.paid)}</td></tr>`)).join('');
      return tdHead('모터스포츠', t.title, '12월 결산의 최종 순위입니다. 순위에 따른 보상(평판·판매·인지도·연구)은 이미 들어갔습니다. 성적이 나빠도 잃는 것은 쓴 예산뿐입니다.')
        + `<div class="td-card"><table class="tbl ms-tt"><tr><th>대회</th><th>최종 순위</th><th class="r">점수</th><th class="r">낸 예산</th></tr>${rows}</table><div class="row td-btns"><button class="btn ink" data-act="msAck">확인</button>${go('모터스포츠 보기')}</div></div>`;
    }
    return tdHead('모터스포츠 · 참고', t.title, t.detail) + `<div class="row td-btns">${go('순위표 보기')}</div>`;
  }
  /** 6.1.0 옛 저장(형식 19 이하)을 처음 열었을 때 오늘 탭 맨 위 안내 한 줄([확인]까지) */
  const competeNotice = (): string => game!.state.compete?.notice ? `<div class="cr-note cp-note"><span>경쟁이 세졌습니다(경쟁 세기 ${Q.COMPETE_NAME[Q.competeLevel(game!.state)]}). 메뉴 › 설정에서 바꿀 수 있습니다.</span><button class="btn" data-act="cpAck">확인</button></div>` : ''; // 7.13.0 옛 저장 안내
  const crisisNotice = (): string => Q.crisisInfo(game!.state).notice ? `<div class="cr-note"><span>위기 사건이 켜졌습니다. 메뉴 › 설정에서 끌 수 있습니다.</span><button class="btn" data-act="crAck">확인</button></div>` : '';
  /** 6.2.0 오늘 탭 맨 위: 시나리오 목표 달성도 한 줄, 옛 판의 성향 고르기 안내 한 줄([확인]까지) */
  function scenLine(): string {
    const S = Q.scenInfo(game!.state);
    if (!S) return '';
    return `<div class="sc-line"><b>시나리오 「${esc(S.name)}」</b><small>${S.tier ? `'${esc(S.tierName)}' 달성 · ` : ''}${S.next ? `다음 목표 ${esc(S.next)} · 지금 ${esc(S.now)}` : `모든 목표 달성 · 지금 ${esc(S.now)}`}</small>${S.next && !S.over ? `<div class="prog" role="progressbar" aria-label="다음 목표까지" aria-valuenow="${Math.round(S.pct * 100)}" aria-valuemin="0" aria-valuemax="100"><u style="width:${(S.pct * 100).toFixed(1)}%"></u></div>` : ''}<small>${S.over ? `기한(${S.deadline}년 말)이 지났습니다. 판은 이어집니다.` : `기한 ${S.deadline}년 말 · ${S.yearsLeft}년 남음`}</small><button class="btn" data-act="scGo">목표 보기</button></div>`;
  }
  const traitNotice = (): string => Q.traitInfo(game!.state).notice ? `<div class="cr-note tr-note"><span>이 판은 회사 성향이 없습니다. 그룹 › 본사에서 한 번 고를 수 있습니다(고른 뒤에는 바꿀 수 없음).</span><button class="btn" data-act="scGo">고르러 가기</button><button class="btn" data-act="trAck">확인</button></div>` : '';
  /** 6.2.0 그룹 › 본사: 회사 성향(가산·이정표). 옛 판은 여기서 한 번 고른다 */
  function traitCard(): string {
    const T = Q.traitInfo(game!.state);
    if (T.canPick) return `<div class="card tr-card"><p class="lbl">회사 성향 ${ib('term:회사 성향')}</p><h2>성향을 한 번 고를 수 있습니다</h2><p class="hint">이 판은 성향 없이 시작했습니다. 고르면 그때부터 적용되고 바꿀 수 없습니다. 모두 장점만 있는 선택입니다.</p>
      <div class="opts tr-pick">${(['none', ...Q.TRAITS] as TraitId[]).map((id) => { const d = id === 'none' ? null : Q.traitDef(id); return `<button class="opt" data-act="trPick" data-v="${id}"><b>${d ? esc(d.name) : '성향 없음으로 두기'}</b><small>${d ? esc(d.desc) : '지금처럼 가산 없이 계속합니다. 다시 고를 수 없습니다.'}</small>${d ? Q.traitLines(id as Exclude<TraitId, 'none'>).map((l) => `<small class="ns-r"><b>${esc(l.text)}</b> ${esc(l.label)}</small>`).join('') : ''}</button>`; }).join('')}</div></div>`;
    if (T.id === 'none') return '';
    return `<div class="card tr-card"><p class="lbl">회사 성향 ${ib('term:회사 성향')}</p><h2>${esc(T.name)}</h2><p class="hint">${esc(T.desc)}</p>
      <table class="tbl" style="margin-top:8px">${T.lines.map((l) => `<tr><td>${esc(l.label)}</td><td class="r"><b>${esc(l.text)}</b></td></tr>`).join('')}</table>
      <p class="lbl" style="margin-top:10px">칭호(이루면 평판 +${config.trait.milestoneRep})</p><ul class="sc-goals">${T.miles.map((m) => `<li class="${m.got ? 'got' : ''}"><b>「${esc(m.title)}」</b><small>${esc(m.need)} · ${m.got ? '얻음' : `지금 ${num(Math.max(0, Math.round(m.now)))}`}</small></li>`).join('')}</ul></div>`;
  }
  /** 6.2.0 그룹 › 본사: 시나리오 조건·목표·기한 */
  function scenCard(): string {
    const S = Q.scenInfo(game!.state);
    if (!S) return '';
    return `<div class="card sc-card" id="sc-card"><p class="lbl">시나리오 ${ib('term:시나리오')}</p><h2>${esc(S.name)}</h2><p class="hint">${esc(S.desc)}</p>
      <p class="lbl" style="margin-top:10px">판 조건</p><p>${S.rules.length ? esc(S.rules.join(' · ')) : '없음'}</p>
      <p class="lbl" style="margin-top:10px">목표 · 기한 ${S.deadline}년 말${S.over ? '(지남)' : ` · ${S.yearsLeft}년 남음`}</p><ul class="sc-goals">${S.goals.map((g) => `<li class="${g.got ? 'got' : ''}"><b>${esc(g.name)}</b><small>${esc(g.text)}${g.got ? ` · ${g.year}년 달성` : ''}</small></li>`).join('')}</ul>
      <p class="hint" style="margin-top:8px">지금 ${esc(S.now)}. 기한이 지나도 판은 그대로 이어지고, 달성 기록은 이 기기에 남습니다.</p></div>`;
  }
  /** 6.1.0 오늘 탭: 진행 중인 위기(남은 기간·효과), 진행 중인 경쟁사 사건 */
  function crisisToday(): string {
    const C = Q.crisisInfo(game!.state), c = C.cur;
    if (C.mode === 'off') return '';
    const cur = c && c.pick ? `<div class="cr-card"><b>${esc(c.name)}${c.what ? ` · ${esc(c.what)}` : ''}</b><small>${esc(c.pick)} · ${esc(c.effects)}</small><small>${c.monthsLeft}개월 남음(${esc(c.until)}까지)${c.hit ? ` · 평판 −${c.hit}(끝나면 돌려받음)` : ''}${c.bonus ? ` · 끝나면 평판 +${c.bonus}` : ''}</small></div>` : '';
    const rv = C.rivals.map((x) => `<div class="cr-card rv"><b>${esc(x.name)} · ${esc(x.who)}</b><small>${esc(x.effect)} · ${x.monthsLeft}개월 남음</small></div>`).join('');
    return (cur || rv ? `<h2 class="td-h">진행 중인 위기 ${ib('term:위기 사건')}</h2>${cur}${rv}` : '');
  }
  function todayView(): View {
    const rows = todayRows(), list = rows.filter((r) => !r.ref), refs = rows.filter((r) => r.ref), wide = todayWide();
    if (todaySel && !rows.some((x) => x.key === todaySel)) todaySel = null;
    const sel = todaySel === null ? list[0]?.key ?? '' : todaySel, cur = rows.find((x) => x.key === sel);
    const item = (t: TdRow) => { const on = t.key === sel; return `<div class="td-wrap${on ? ' on' : ''}${t.urgent ? ' urgent' : ''}" role="listitem"><button class="td-item" data-act="tdSel" data-k="${esc(t.key)}" ${wide ? `aria-pressed="${on}"` : `aria-expanded="${on}"`}><b>${esc(t.title)}</b><small>${esc(t.detail)}</small>${wide ? '' : `<span class="td-open" aria-hidden="true">${on ? '접기' : '열기'}</span>`}</button>${!wide && on ? `<div class="td-in">${todayDetail(t)}</div>` : ''}</div>`; };
    const A = autoRows(), empty = `<div class="td-empty"><h1>지금 정할 일이 없습니다</h1><p>개발·연구·위임한 일은 알아서 진행됩니다. 시간을 진행하면 새 일이 생기면 멈춥니다.</p><button class="btn ink" data-act="skipGo">다음 일까지</button></div>`;
    const left = `<section class="td-l" aria-label="오늘 할 일">${scenLine()}${traitNotice()}${competeNotice()}${crisisNotice()}<h2 class="td-h">내가 정할 일${list.length ? ` ${list.length}건` : ''}</h2>${list.length ? `<div class="td-list" role="list">${list.map(item).join('')}</div>` : wide ? '<p class="hint">정할 일이 없습니다.</p>' : empty}
      ${refs.length ? `<details class="td-ref"${cur?.ref ? ' open' : ''}><summary><span class="td-h">참고 ${refs.length}</span><small>급하지 않은 일(보고·빈 자리·생산·장비)</small></summary><div class="td-list" role="list">${refs.map(item).join('')}</div></details>` : ''}
      ${crisisToday()}<h2 class="td-h">알아서 돌아가는 일</h2>${A.rows.length ? `<div class="td-auto">${A.rows.join('')}</div>` : '<p class="hint">진행 중인 개발·연구·위임한 일이 없습니다.</p>'}${A.foot}</section>`;
    const right = wide ? `<section class="td-r" aria-label="상세">${cur ? todayDetail(cur) : empty}</section>` : '';
    return { ov: '', panel: `<div class="today${wide ? ' wide' : ' narrow'}">${left}${right}</div>`, look: undefined };
  }

  const tierName = (pt: string, tier: number) => powertrainById(pt).tiers[tier - 1]?.name ?? '';
  const segName = (id: string) => SEGMENTS.find((x) => x.id === id)?.name ?? id;
  const specLine = (body: string, pt: string, tier: number, seg: string) => `${bodyById(body).name} · ${powertrainById(pt).name} ${tierName(pt, tier)} · ${segName(seg)}용`;
  const statBars = (g: Stats) => STATS.map((k) => `<div class="stat"><span>${STAT_NAME[k]}${ib(`stat:${k}`, STAT_NAME[k])}</span><div class="track"><u style="width:${Math.min(100, g[k] * 10).toFixed(1)}%"></u></div><b>${score(g[k])}</b></div>`).join('');
  const kpi = (label: string, value: string, cls = '', box = '') => `<div class="kpi${box ? ` ${box}` : ''}"><small>${label}</small><b class="${longCls(cls, value)}">${value.replace(/(만원|억)$/, '<span>$1</span>')}</b></div>`; // 단위는 작게
  /** 판매 가격 조절(출시·차고 공용): 가격·기준가 대비, −/+ 버튼과 슬라이더, 대당 이익·예상 월 판매·예상 월 이익을 한 덩어리로(태블릿 가로에서 스크롤 없이) */
  // body: 차체 기준가(가격 허용 범위, sim 검사와 같게), 기준가 표시·눈금·대비 %는 시장 기준가(차체 + 의무 장비 원가, 판매·평론 계산 기준)
  const priceBlock = (id: string, o: { price: number; body: string; up: number; sales: string; profit: string; pcls: string; gen?: number; ref?: number }) => { // ref: 출시 화면의 차별 기준가(옵션 포함)
    const b = bodyById(o.body).basePrice, og = o.gen === undefined ? undefined : Q.generationById(game!.state, o.gen), ref = o.ref ?? (og ? Q.genBasePrice(game!.state, og) : Q.basePriceOf(game!.state, o.body)), min = Math.ceil(b * config.price.min), max = Math.floor(b * config.price.max), d = Math.round((o.price / ref - 1) * 100);
    return `<div class="pricerow" id="${id}-row" data-live><b id="${id}-out">${num(o.price)}<span>만원</span></b><span class="vsbase">기준가${ib('term:기준가')} ${num(Math.round(ref))}만원 대비 ${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}%</span></div>
      <div class="px-ctl"><button class="px-step" data-step="-1" aria-label="가격 10만원 내리기">−</button><div class="px-track" style="--base:${Math.max(0, Math.min(1, (ref - min) / Math.max(1, max - min))).toFixed(3)}"><input type="range" class="px-r" id="${id}"${o.gen === undefined ? '' : ` data-gen="${o.gen}"`} min="${min}" max="${max}" step="10" value="${o.price}" aria-label="판매 가격(만원)"><i class="px-base" aria-hidden="true"></i></div><button class="px-step" data-step="1" aria-label="가격 10만원 올리기">+</button></div>
      <div class="kpis px-kpis" id="${id}-kpis" data-live>${kpi(`대당 이익${ib('term:대당 이익')}`, money(o.up, true), o.up >= 0 ? 'pos' : 'neg')}${kpi(`예상 월 판매${ib('term:예상 월 판매')}`, o.sales, '', 'px-sales')}${kpi('예상 월 이익', o.profit, o.pcls, 'px-profit')}</div>`;
  };
  /** [최고 이익 가격으로] 줄(출시·차고 공용). key: g+세대 ID / l+프로젝트 ID */
  const bestRow = (id: string, key: string, price: number, attr: string) => `<div class="row best-row" id="${id}-best" data-live style="margin-top:8px"><button class="btn" data-act="bestPx"${attr}>최고 이익 가격으로</button>${ib('term:최고 이익 가격')}${bestNote?.key === key && bestNote.price === price ? `<span class="hint best-note">${bestNote.text}</span>` : ''}</div>`;
  const policyName = (x: PricePolicy) => (x.kind === 'best' ? '최고 이익 가격 유지' : `기준가 ${x.pct}% 유지`);
  const policyText = (x: PricePolicy) => (x.kind === 'best' ? '매달 결산 직전에 그달 월 이익이 가장 큰 값으로 바꿉니다.' : `매달 결산 직전에 시장 기준가의 ${x.pct}%로 값을 맞춥니다.`);
  /** 자동 가격 고르기(차고): 수동 / 기준가 ○% 유지 / 최고 이익 가격 유지 */
  const policyBox = (g: Generation) => {
    const x = g.pricePolicy ?? null, pcts = [...new Set([...config.pricePolicy.pctChoices, ...(x?.kind === 'base' ? [x.pct] : [])])].sort((a, b) => a - b);
    const b = (v: string, label: string, sub: string, on: boolean) => `<button data-act="pxPolicy" data-id="${g.id}" data-v="${v}" aria-pressed="${on}">${label}<small>${sub}</small></button>`;
    return `<p class="lbl" style="margin-top:12px">자동 가격${ib('term:자동 가격')}</p><div class="seg px-policy" style="margin-bottom:6px">${b('manual', '수동', '직접', !x)}${pcts.map((p) => b(`base:${p}`, `기준가 ${p}%`, '유지', x?.kind === 'base' && x.pct === p)).join('')}${b('best', '최고 이익', '매달', x?.kind === 'best')}</div>
      <p class="hint policy-now">${x ? `지금: ${policyName(x)}. ${policyText(x)}` : '지금: 수동. 가격은 직접 바꿀 때만 바뀝니다.'}</p>`;
  };
  /** 예상 월 이익 = 판매 × 대당 이익 − 광고비(직원 월급·본사 유지비는 빼고) */
  const monthProfit = (n: number, up: number, mk: number) => n * up - config.awareness.marketingCost[mk];
  const ovTop = (eyebrow: string, model: string, spec: string, when = '') => `<div class="ov tl"><div class="eyebrow"><i></i>${eyebrow}</div><div class="model">${model}</div><div class="spec">${esc(spec)}</div>${when ? `<div class="spec when">${esc(when)}</div>` : ''}</div>`;
  const ovScore = (label: string, v: number | null) => v === null ? '' : `<div class="ov br">${ring(v)}<div><small>${label}</small><b>${score(v)}</b></div></div>`;
  const ovHint = '<div class="ov bl">끌어서 돌려 보기</div>';
  /** 0.9.0 넓어진 패널의 두 칸(좁으면 한 칸으로 쌓인다) */
  const pcols = (a: string, b: string) => `<div class="pcols"><div class="pcol">${a}</div><div class="pcol">${b}</div></div>`;
  /** 접어 두는 카드(차고 상세의 판매 요인·손익). 펼친 것은 다시 그려도 펼친 채(foldOpen) */
  const foldOpen = new Set<string>();
  const fold = (k: string, label: string, sum: string, body: string) => body ? `<details class="fold" data-fold="${k}"${foldOpen.has(k) ? ' open' : ''}><summary><p class="lbl">${label}</p><span>${sum}</span></summary>${body}</details>` : '';
  document.addEventListener('toggle', (e) => { const d = e.target as HTMLElement; if (d.matches?.('details.fold')) { if ((d as HTMLDetailsElement).open) foldOpen.add(d.dataset.fold!); else foldOpen.delete(d.dataset.fold!); lastPanel = ''; } }, true);
  /** 무대 아래에 카드 하나를 더 둘 만큼 키 큰 가로 화면인가(아이패드 1366×1024) */
  const tallStage = () => innerWidth >= 900 && innerHeight >= 900;
  const unitSmall = (v: string) => v.replace(/(만원|억)$/, '<span>$1</span>');
  const paints = (act: string, cur: string) => `<div class="paints">${PAINT.map(([n, c]) => `<button class="paint" data-act="${act}" data-k="color" data-v="${c}" aria-pressed="${cur === c}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>`;
  const nameOf = (g: Generation) => Q.nameplateOf(game!.state, g.id)?.name ?? '';
  const genYear = (g: Generation) => Math.floor(g.launchMonth / 12) + config.time.startYear;
  /** 세대의 모습: 세대의 차대 시드 + 판(edId를 주면 그 판, 아니면 현재 판)의 얼굴 시드. 시대는 세대 출시 연도 */
  const genLook = (g: Generation, edId?: number): CarLook => {
    const e = g.editions.find((x) => x.id === edId) ?? currentEdition(g);
    return lookOf({ body: g.body, powertrain: g.powertrain, tier: e.tier, color: e.color, wheels: e.wheels, year: genYear(g), chassisSeed: g.chassisSeed, faceSeed: e.faceSeed, variant: g.variant });
  };
  /** 페이스리프트 얼굴 후보: 지금 얼굴·서로와 앞모습이 겹치지 않게 고른 시드 3개 */
  /** 1.0.0 페이스리프트 얼굴 후보의 기준: 지금 모습, sim 후보 첫 시드에서 이어지는 시드 줄, 지금 얼굴은 피함 */
  const liftCtx = (g: Generation): LP.LookCtx => { const cur = genLook(g), np = Q.nameplateOf(game!.state, g.id)!; return { base: cur, s0: Q.lookCandidates(game!.state, np.id, 'face', 'facelift')[0], avoid: [cur] }; };
  /** 1.0.0 기획 외관 후보의 기준(풀체인지면 전작 차대·얼굴은 피함) */
  const planCtx = (d: Draft, kind: 'face' | 'chassis', base: CarLook): LP.LookCtx => {
    const s = game!.state, prev = d.nameplateId ? s.nameplates.find((x) => x.id === d.nameplateId)?.generations.at(-1) : undefined;
    const avoid = prev ? [kind === 'face' ? { ...base, faceSeed: currentEdition(prev).faceSeed } : { ...base, chassisSeed: prev.chassisSeed }] : [];
    return { base, s0: kind === 'face' ? Q.lookCandidates(s, d.nameplateId, 'face', 'nextGen')[0] : Q.lookCandidates(s, d.nameplateId, 'chassis')[0], avoid };
  };
  /** 개발 중인 차의 모습. 페이스리프트는 그 세대의 시대를 따른다 */
  const projLook = (p: Project, color: string, wheels: 0 | 1 | 2 = 1): CarLook => {
    const g = p.kind === 'facelift' ? Q.generationById(game!.state, p.targetId ?? -1) : undefined;
    return lookOf({ body: p.body, powertrain: p.powertrain, tier: p.tier, color, wheels, year: g ? genYear(g) : yearOf(p.startWeek), chassisSeed: p.chassisSeed, faceSeed: p.faceSeed, variant: p.variant });
  };
  /** 출시 연월 한 줄: "1972년 3월 출시 · 2년 4개월째 · 1975년 6월 페이스리프트" */
  const launchWhen = (g: Generation): string => {
    const m = monthOf(game!.state.week) - g.launchMonth, y = Math.floor(m / 12), mo = m % 12, lift = g.editions.find((e) => e.kind === 'facelift');
    const age = m <= 0 ? '이번 달 출시' : `${[y ? `${y}년` : '', mo ? `${mo}개월` : ''].filter(Boolean).join(' ')} 지남`; // "3년째"는 36개월을 넷째 해로 읽게 해서 "3년 지남"으로
    return `${Q.monthLabel(g.launchMonth)} 출시 · ${age}${lift ? ` · ${Q.monthLabel(monthOf(lift.launchWeek))} 페이스리프트` : ''}`;
  };
  const editionName = (g: Generation) => `${g.number}세대${currentEdition(g).kind === 'facelift' ? ' · 페이스리프트' : ''}`;
  const busyReason = (): string | null => {
    const s = game!.state, n = Q.devTeams(s); if (Q.teamsUsed(s) < n || eliteFree()) return null; // 4.1.0 일반 팀이 모두 바빠도 전담팀이 쉬면 기획할 수 있다
    const w = s.projects.filter((p) => p.waiting).map((p) => `「${p.name}」`).join(', ');
    return `개발팀 ${n}개가 모두 바쁩니다. 진행 중인 개발이 끝나야 합니다.${w ? ` 출시 대기 중인 ${w}${josa(w.slice(-2, -1), '을/를')} 출시하거나 취소하면 자리가 납니다.` : ''}${s.hqLevel < config.hq.levels.length ? ' 본사를 키우면 개발팀이 늘어납니다.' : ''}`;
  };
  /** 4.1.0 전담팀이 쉬고(개발 없음) 쉬는 팀원이 있다 */
  const eliteFree = (): boolean => { const s = game!.state, E = Q.eliteInfo(s); return E.open && !E.busy && !Q.motorEliteBusy(s) && !Q.futureEliteBusy(s) && s.staff.some((x) => x.elite && x.projectId === null); }; // 5.6.1 모터스포츠에 배치된 시즌은 쉬는 전담팀이 아니다
  /** 새 개발을 시작할 자리가 있다(일반 개발팀 또는 전담팀) */
  const canPlan = (): boolean => Q.teamsUsed(game!.state) < Q.devTeams(game!.state) || eliteFree();
  /** 조건 버튼: 안 되면 흐리게 + 이유 */
  const elig = (e: Q.Eligibility) => { const b = busyReason(); return b && e.ok ? { ok: false, reason: b } : { ok: e.ok, reason: e.reason }; };

  /** 차고 카드의 주문 상황 한 줄(지난달 생산 한도 때문에 못 판 차가 있을 때) */
  const orderLine = (g: Generation): string => g.lostSales < 1 ? ''
    : `<div class="warnbox order-line" style="margin-top:10px">지난달 주문 ${num(g.lastDemand)}대 중 ${num(Math.max(0, g.lastDemand - g.lostSales))}대만 만들었습니다. ${game!.state.factory.build ? '공장 증설 공사가 진행 중입니다.' : '공장 증설을 고려하세요.'}<button class="btn" data-act="goCo" data-v="factory" style="width:100%;margin-top:8px">공장 보기</button></div>`;

  /** 조언 한 줄. 주문 상황 줄(orderLine)이 같은 말(주문이 생산을 넘음)을 하면 생략 */
  const adviceLine = (g: Generation): string => { const a = Q.advice(g, game!.state); return g.lostSales >= 1 && a.startsWith('주문이') ? '' : `<div class="advice">${esc(a)}</div>`; };

  // ----- 차고 -----
  // 0.9.0: 판매 중인 차가 2대 이상이면 첫 화면은 전 차종 한 줄 요약 표(정렬·비교). 줄을 누르면 상세(무대 + 패널), 상세에서 [← 전 차종]
  const gSort: { k: GSort; desc: boolean } = { k: 'launch', desc: false };
  const cmpSel = new Set<number>(); // 비교 보기에 고른 세대(2~4대)
  const gMore = new Set<number>(); // 7.9.0 전 차종 표에서 상태를 모두 펼친 행
  let discAsk = -1; // 7.9.0 파생이 있는 바탕 차의 단종 선택을 펼친 세대
  /** 지난달 이 차의 장부 한 줄(0.9.0 전 장부면 없음) */
  const lastCarRow = (g: Generation) => game!.state.ledger.at(-1)?.cars?.find((c) => c.id === g.id);
  /** 지난달 이 차의 월 이익: 장부 값(매출 − 원가 − 광고 − 리콜). 예전 장부면 지난달 판매 × 대당 이익 − 광고비 */
  const carMonthProfit = (g: Generation): number => { const r = lastCarRow(g); return r ? r.revenue - r.cogs - r.marketing - r.recall : (g.sales.at(-1) ?? 0) * Q.generationUnitProfit(g, game!.state) - config.awareness.marketingCost[g.marketing]; };
  const gVal = (g: Generation, k: GSort): number | string => k === 'net' ? Q.modelPnL(game!.state, g.id)?.net ?? 0 : k === 'name' ? nameOf(g) : k === 'launch' ? g.launchWeek : k === 'price' ? currentEdition(g).price : k === 'sold' ? g.sales.at(-1) ?? 0
    : k === 'unit' ? Q.generationUnitProfit(g, game!.state) : k === 'profit' ? carMonthProfit(g) : k === 'life' ? Q.lifeBar(game!.state, g) : g.reviewAvg;
  /** 차고에서 넘겨 보는 순서 = 요약 표의 정렬 순서(같으면 ID 순) */
  const garageList = (): Generation[] => {
    const s = game!.state, k = gSort.k, d = gSort.desc ? -1 : 1, npOf = (g: Generation) => Q.nameplateOf(s, g.id)!;
    const L = [...sellingGens(s)].sort((a, b) => { const x = gVal(a, k), y = gVal(b, k); return d * (typeof x === 'string' ? x.localeCompare(y as string, 'ko') : x - (y as number)) || a.id - b.id; });
    // 1.3.0 파생 차는 판매 중인 바탕 차 바로 아래(계보가 보이게)
    const out: Generation[] = [], seen = new Set<number>(), shown = new Set(L.map((g) => npOf(g).id));
    for (const g of L) { const n = npOf(g); if (n.baseOf !== undefined && shown.has(n.baseOf)) continue; out.push(g); if (n.baseOf === undefined && !seen.has(n.id)) { seen.add(n.id); out.push(...L.filter((x) => npOf(x).baseOf === n.id)); } }
    return out;
  };
  /** 1.3.0 파생 차 한 줄 설명: "왜건 · 「아리아」 2세대 바탕" */
  const derivLine = (g: Generation): string => { const s = game!.state, n = Q.nameplateOf(s, g.id), b = n?.baseOf !== undefined ? s.nameplates.find((x) => x.id === n.baseOf) : undefined, fg = g.fromGen !== undefined ? Q.generationById(s, g.fromGen) : undefined;
    return b ? `${Q.variantById(g.variant)?.name ?? '파생'} · 「${b.name}」${fg ? ` ${fg.number}세대` : ''} 바탕` : ''; };
  /** 7.9.0 판매 중인 파생이 있는 바탕 차의 단종 선택(단추 아래에 펼침): 파생도 함께(기본) / 파생은 계속 판매 */
  const discBox = (g: Generation): string => {
    const s = game!.state, kids = discAsk === g.id && g.status === 'onSale' ? Q.sellingDerivs(s, g.id) : [];
    if (!kids.length) return '';
    const names = kids.map((x) => `「${nameOf(x)}」`).join('·');
    return `<div class="disc-ask"><p class="hint">이 차를 바탕으로 한 파생 모델 ${names}${josa(names, '이/가')} 판매 중입니다. 이번 달 말까지만 팔고(마지막 달은 재고 처분이라 판매가 절반), 잘 팔리는 차를 단종하면 평판이 ${-config.discontinue.rep} 떨어집니다(바탕 차 기준 한 번).${ib('term:바탕 차 단종')}</p>
      <div class="row"><button class="btn danger" data-act="discontinue" data-id="${g.id}" data-v="1">파생도 함께 단종</button><button class="btn" data-act="discontinue" data-id="${g.id}" data-v="0">파생은 계속 판매</button><button class="btn ink" data-act="discCancel">그만두기</button></div></div>`;
  };
  /** 7.9.0 지금 판매 화면의 파생 차 짧은 부제: 바탕 차가 단종됐으면 "전기차판 · 바탕 차 단종"(들여쓰기 없이 독립 행) */
  const derivNow = (g: Generation): { text: string; gone: boolean } => { const s = game!.state, n = Q.nameplateOf(s, g.id); if (!n || n.baseOf === undefined) return { text: '', gone: false }; const gone = Q.baseGone(s, n); const vn = Q.variantById(g.variant)?.name ?? '파생', b = s.nameplates.find((x) => x.id === n.baseOf); return { text: gone ? `${vn} · 바탕 차 단종` : `${vn} · 「${b?.name ?? ''}」 바탕`, gone }; };
  // ----- 1.3.0 세대교체 위임(기획 임원): 한 주·명령마다 한 번 계산 -----
  let gaMemo: { g: Game; k: string; v: ReturnType<typeof Q.genAutoInfo> } | null = null;
  const gaInfo = () => { const s = game!.state, k = `${s.week}:${s.history.length}:${s.projects.length}:${s.cash}:${JSON.stringify(s.execs?.genAuto ?? {})}:${JSON.stringify(s.execs?.seats.product ?? null)}`; if (gaMemo?.g !== game || gaMemo.k !== k) gaMemo = { g: game!, k, v: Q.genAutoInfo(s) }; return gaMemo.v; };
  const gaCar = (npId: number) => gaInfo().cars.find((c) => c.nameplateId === npId);
  /** 위임 상태 한 줄: 다음 예정·기다림 */
  const gaLine = (c: ReturnType<typeof gaCar>): string => { if (!c) return ''; const w = c.waitingSince !== null ? Math.floor((game!.state.week - c.waitingSince) / config.time.weeksPerMonth) : 0;
    return !c.on ? (c.next ? `지금 할 때: ${c.next}` : '꺼짐') : !c.active ? '멈춤 · 기획 임원에게 위임할 수 없습니다' : c.next ? `다음: ${c.next}${w >= 1 ? ` · ${w}개월째 기다림${c.why ? ` · ${c.why}` : '(이유는 임원 보고)'}` : c.why ? ` · ${c.why}` : c.waitingSince !== null ? ' · 조건을 기다림' : ''}` : `지금은 할 일 없음${c.launch ? ' · 출시까지 위임' : ' · 출시는 직접'}`; };
  /** 위임 켜기/끄기 버튼(차고 요약 표·상세·임원 화면 공용) */
  const gaBtn = (npId: number, small = false) => { const c = gaCar(npId), A = gaInfo(); if (!c) return ''; return `<button class="${small ? 'g-auto' : 'btn'}" data-act="genAuto" data-np="${npId}" data-v="${c.on ? 0 : 1}" aria-pressed="${c.on}" ${A.available || c.on ? '' : 'disabled'} aria-label="${esc(c.name)} 세대교체 위임 ${c.on ? '끄기' : '켜기'}"${small ? ` title="${esc(gaLine(c))}"` : ''}>${small ? (c.on ? '위임 중' : '위임') : c.on ? '켜짐' : '꺼짐'}</button>`; };
  const gaLaunchBtn = (npId: number) => { const c = gaCar(npId); return c?.on ? `<button class="btn ga-launch" data-act="genAutoLaunch" data-np="${npId}" data-v="${c.launch ? 0 : 1}" aria-pressed="${c.launch}">${c.launch ? '출시까지 위임' : '출시는 직접'}</button>` : ''; };
  /** 그 차의 상세로(없는 ID면 전 차종 표) */
  const garageAt = (id?: number) => { const ok = id !== undefined && sellingGens(game!.state).some((g) => g.id === id); garageId = ok ? id! : -1; garageSum = !ok; go('garage'); };
  const ageText = (g: Generation) => { const m = monthOf(game!.state.week) - g.launchMonth, y = Math.floor(m / 12), mo = m % 12; return m <= 0 ? '이번 달 출시' : `${[y ? `${y}년` : '', mo ? `${mo}개월` : ''].filter(Boolean).join(' ')} 지남`; };
  const policyShort = (g: Generation) => (g.pricePolicy ? `자동 · ${g.pricePolicy.kind === 'best' ? '최고 이익' : `기준가 ${g.pricePolicy.pct}%`}` : '수동');
  /** 상태 배지(할 일 목록과 같은 판단 + 개발 중·단종 예정) */
  function genBadges(g: Generation): [string, string][] {
    const s = game!.state, T = new Map(todos().map((t) => [t.key, t])), np = Q.nameplateOf(s, g.id), b: [string, string][] = [];
    if (g.status === 'ending') b.push(['이번 달 단종', 'bad']);
    if (Q.competeLine(s, g).losing) b.push(['몫 뺏기는 중', 'bad']); // 7.13.0
    if (s.projects.some((p) => (p.targetId === (p.kind === 'fullchange' ? np?.id : g.id) && (p.kind === 'facelift' || p.kind === 'fullchange')) || (p.kind === 'derivative' && p.into === np?.id))) b.push(['개발 중', 'dev']);
    if (g.elite && !g.opus) b.push(['전담팀', '']); // 4.1.0 전담팀 차(수작은 평론 칸에 표시)
    if (s.projects.some((p) => p.kind === 'fix' && p.targetId === g.id)) b.push(['개선 중', 'dev']);
    if (g.clearance) b.push(['가격 인하 판매 중', 'warn']);
    else { const R = Q.rescueOptions(s, g.id); if (R && R.target === null && (R.fix.ok || R.clearance.ok)) b.push(['수습 가능', 'bad']); } // 0.10.0 혹평·부진 차의 긴급 개선·가격 인하 판매
    if (T.has(`retrofit:${g.id}`)) b.push(['의무 장비 필요', 'bad']);
    if (g.status === 'onSale') { const ei = genEquipInfo(g); if (ei.legacy) b.push(['옛 구성', '']); else if (ei.totals.missingExpected.length) b.push(['장비 기대 미달', 'warn']); } // 1.1.0 옛 구성(legacy) 차는 감점이 없어 배지도 없다
    if (T.has(`capacity:${g.id}`)) b.push(['생산 한도', 'warn']);
    if (T.has(`facelift:${g.id}`)) b.push(['페이스리프트 적기', 'on']);
    if (np && T.get(`full:${np.id}`)?.title.includes('권장')) b.push(['풀체인지 권장', 'on']);
    const rank = ([t, c]: [string, string]) => (t === '수습 가능' ? 3 : c === 'bad' || c === 'warn' ? 0 : c === 'on' ? 1 : c === 'dev' ? 2 : 4); // 7.9.0 문제 > 권고 > 진행 > 수습 가능 > 그 밖
    return b.map((x, i) => [x, i] as const).sort((a, z) => rank(a[0]) - rank(z[0]) || a[1] - z[1]).map(([x]) => x); // 위임은 오른쪽 위임 단추가 보여 준다
  }
  const badgeHtml = (b: [string, string][]) => b.map(([t, c]) => `<span class="gb ${c}">${t}</span>`).join('');
  /** 7.9.0 전 차종 표의 짧은 달 "28.12" */
  const shortMonth = (m: number) => `${String(Q.yearOfMonth(m) % 100).padStart(2, '0')}.${(m % 12) + 1}`;
  /** 1.2.0 전기차 한 줄: 주행 거리(기대)·배터리·충전·전용 플랫폼 */
  const evLine = (g: Generation): string => { const e = Q.genEvInfo(game!.state, g.id); return e ? `<p class="hint ev-line" style="margin:-6px 0 10px">주행 거리 <b class="${e.short ? 'neg' : ''}">${num(e.rangeKm)}km</b>(이 차급 기대 ${num(e.expectedKm)}km)${ib('term:주행 거리')} · ${e.batteryName} 배터리 · 10→80% 충전 ${e.chargeMinutes}분 · 전용 플랫폼 ${e.platform ? '적용' : '미적용'}</p>` : ''; };
  const lifeMini = (v: number, cls = '') => `<span class="g-life g-opt${cls ? ` ${cls}` : ''}"><i class="life"><u style="width:${(v * 100).toFixed(1)}%"></u></i><small>${Math.round(v * 100)}%</small></span>`;
  /** 전 차종 한 줄 요약 표 + 개발 중·단종 구역 + 비교 줄 */
  /** 7.13.0 이 차급 경쟁 한 줄: 경쟁 n대, 가장 센 상대, 내 몫(지난해 대비), 뺏기는 중이면 대응 방법 */
  function competeText(g: Generation): string {
    const L = Q.competeLine(game!.state, g), pct = (x: number) => (Math.round(x * 1000) / 10).toFixed(1);
    return `이 차급 경쟁 ${L.n}대${L.top ? ` · 가장 센 상대 「${esc(L.top.name)}」(${esc(L.top.company)}) 평론 ${score(L.top.critic)}` : ''} · 내 몫 ${pct(L.share)}%${L.delta !== null ? `(지난해 대비 ${L.delta >= 0 ? '+' : '−'}${pct(Math.abs(L.delta))}%p)` : ''}`;
  }
  function competeCard(g: Generation): string {
    if (g.status === 'discontinued') return '';
    const L = Q.competeLine(game!.state, g);
    return `<div class="card cmp-line${L.losing ? ' losing' : ''}"><p class="lbl">몫 다툼${ib('term:몫 다툼')}</p><p class="cl-txt">${competeText(g)}</p>${L.losing ? `<p class="warnbox">몫을 뺏기고 있습니다. 대응: ${L.advice.map(esc).join(' · ')}</p>` : ''}</div>`;
  }
  /** 7.7.0 전 차종 비교의 '누적 이익·본전' 칸: 개발비 뺀 누적 이익과 본전 달(아직이면 예상 달) */
  const netCell = (g: Generation): string => { const H = Q.pnlHistory(game!.state, g.id); if (!H) return '<span class="g-num g-opt"></span>'; return `<span class="g-num g-opt ${H.net >= 0 ? 'pos' : 'neg'}">${money(H.net, true)}<small title="${H.breakeven !== null ? `본전 ${esc(Q.monthLabel(H.breakeven))}` : H.eta !== null ? `본전 예상 ${esc(Q.monthLabel(H.eta))}` : '아직 본전 전'}">${H.breakeven !== null ? `본전 ${shortMonth(H.breakeven)}` : H.eta !== null ? `예상 ${shortMonth(H.eta)}` : '본전 전'}</small></span>`; };
  function garageTable(): View {
    const s = game!.state, L = garageList(), all = allGens(s), gaCol = gaInfo().available || gaInfo().cars.some((c) => c.on); // 1.3.0 위임 칸(위임할 수 있거나 위임한 차가 있을 때)
    for (const id of cmpSel) if (!L.some((g) => g.id === id)) cmpSel.delete(id);
    const H = (k: GSort | '', label: string, cls = '') => k ? `<button class="sh${cls ? ` ${cls}` : ''}" data-act="gSort" data-v="${k}" aria-pressed="${gSort.k === k}">${label}${gSort.k === k ? `<i aria-hidden="true">${gSort.desc ? '▼' : '▲'}</i>` : ''}</button>` : `<span class="${cls}">${label}</span>`;
    const head = `<div class="gtr-w head"><span class="s-pick"></span><div class="gtr head"><span class="g-th"></span>${H('name', '차종')}${H('launch', '출시', 'g-opt')}${H('price', '가격', 'r g-opt')}${H('sold', '지난달 판매', 'r')}${H('unit', '대당 이익', 'r g-opt g-unit')}${H('profit', '월 이익', 'r')}${H('net', '누적 이익·본전', 'r g-opt')}${H('life', '수명', 'g-opt g-lf')}${H('review', '평론', 'r g-opt')}${H('', '상태', 'g-opt')}</div><span class="g-more hd" aria-hidden="true"></span>${gaCol ? `<span class="g-auto hd">위임${ib('term:세대교체 위임')}</span>` : ''}</div>`;
    const row = (g: Generation) => {
      const e = currentEdition(g), up = Q.generationUnitProfit(g, s), mp = carMonthProfit(g), name = nameOf(g);
      const dn = derivNow(g), dl = dn.text, np = Q.nameplateOf(s, g.id)!, B = genBadges(g), gaRow = gaCol && g.status === 'onSale', open = gMore.has(g.id);
      const sub = dl ? esc(dl) : `${g.number}세대 · ${bodyById(g.body).name}`;
      return `<div class="gtr-w${dl && !dn.gone ? ' deriv' : ''}"><button class="s-pick" data-act="cmpPick" data-id="${g.id}" aria-pressed="${cmpSel.has(g.id)}" aria-label="${esc(name)} 비교에 넣기"></button><button class="gtr" data-act="gopen" data-id="${g.id}">
        <span class="g-th">${thumb(genLook(g), -0.65, 160, 100)}</span><span class="g-name" title="${esc(EQ.equipLine(edEquip(e)))}"><b>${dl && !dn.gone ? '<i class="d-mark" aria-hidden="true">↳</i>' : ''}${esc(name)}</b><small title="${esc(`${g.number}세대 · ${derivLine(g) || bodyById(g.body).name}`)}">${sub}</small></span>
        <span class="g-when g-opt">${Q.yearOfMonth(g.launchMonth)}.${String((g.launchMonth % 12) + 1).padStart(2, '0')}<small title="${esc(ageText(g))}">${esc(ageText(g).replace(' 지남', ''))}</small></span><span class="g-num g-opt">${num(e.price)}<small title="가격 ${esc(policyShort(g))}">${g.pricePolicy ? `자동${g.pricePolicy.kind === 'best' ? '(최고)' : ` ${g.pricePolicy.pct}%`}` : '수동'}</small></span>
        <span class="g-num">${qty(g.sales.at(-1) ?? 0)}대</span><span class="g-num g-opt g-unit ${up >= 0 ? 'pos' : 'neg'}">${money(up, true)}</span><span class="g-num ${mp >= 0 ? 'pos' : 'neg'}">${money(mp, true)}</span>${netCell(g)}
        ${lifeMini(Q.lifeBar(s, g), 'g-lf')}<span class="g-num g-opt g-rev"${g.awards?.length ? ` title="수상 ${g.awards.length}회"` : ''}><b>${score(g.reviewAvg)}${g.awards?.length ? `<i class="aw-dot" aria-label="수상 ${g.awards.length}회">★</i>` : ''}</b><small>${g.opus ? '수작' : g.masterpiece ? '명차' : ''}</small></span><span class="g-st">${badgeHtml(B.slice(0, 1))}</span></button><button class="g-more" data-act="gMore" data-id="${g.id}" aria-expanded="${open}" aria-label="${esc(name)} 상태·경쟁 ${open ? '접기' : '모두 보기'}">${B.length > 1 ? `+${B.length - 1}` : '⋯'}</button>${gaCol ? (g.status === 'onSale' ? gaBtn(np.id, true) : '<span class="g-auto" aria-hidden="true"></span>') : ''}${open ? `<div class="g-st g-st-all"><span class="g-cl">${competeText(g)}</span>${badgeHtml(B)}${gaRow ? `<span class="g-ga-in">세대교체 위임 ${gaBtn(np.id, true)}</span>` : ''}</div>` : ''}</div>`; // 7.13.0 세로 화면은 위임 칸 대신 펼침(⋯/+n) 안에
    };
    // 1.0.0 같은 네모로 비교(2~4대)와 여러 대 한 번에 바꾸기(자동 가격·광고)
    const n = cmpSel.size, every = n === L.length, bar = `<div class="cmp-bar"><span>고른 차 <small>표 왼쪽 네모로 고릅니다 · 비교는 2~4대, 1대면 경쟁 차와</small></span><b>${n}대 고름</b>
      <button class="btn" data-act="${every ? 'cmpClear' : 'cmpAll'}">${every ? '고르기 해제' : `모두 고르기(${L.length}대)`}</button>${n && !every ? '<button class="btn" data-act="cmpClear">해제</button>' : ''}
      <button class="btn" data-act="cmpOpen" ${n >= 1 && n <= 4 ? '' : 'disabled'}>${n === 1 ? '경쟁 차와 비교' : '비교 보기'}</button><button class="btn ink" data-act="bulkOpen" ${n ? '' : 'disabled'}>한 번에 바꾸기</button></div>`;
    const tot = L.reduce((a, g) => a + (g.sales.at(-1) ?? 0), 0), totP = L.reduce((a, g) => a + carMonthProfit(g), 0), lines = Q.linesOf(s);
    const main = `<div class="card gtable${gaCol ? ' ga' : ''}"><h3>판매 중인 차 ${L.length}대 <small class="hint">지난달 ${num(tot)}대 · 차종 이익 합 ${money(totP, true)} · 생산 라인 ${L.length}/${lines}</small></h3>${bar}${head}${L.map(row).join('')}
      <p class="note">줄을 누르면 그 차의 무대와 가격·다음 단계 화면으로 갑니다. 머리글을 누르면 정렬, 다시 누르면 반대로 정렬합니다. 월 이익은 지난달 장부의 그 차 몫(매출 − 원가 − 광고 − 리콜)이고 직원 월급·유지비는 넣지 않았습니다.</p></div>`;
    const dev = s.projects.length ? `<div class="card gsec"><h3>개발 중 ${s.projects.length}대</h3>${s.projects.map((p) => `<button class="gsr" data-act="devSel" data-id="${p.id}"><span class="g-th">${thumb(projLook(p, ui.colors[p.id] ?? PAINT[0][1]), -0.65, 160, 100)}</span><span class="g-name"><b>${esc(p.name)}</b><small>${kindLabel(p)}</small></span><span>${p.waiting ? '<span class="gb on">출시 대기</span>' : phaseText(p)}</span><span>결함 약 ${num(p.defectEst)}개</span><span aria-hidden="true">→</span></button>`).join('')}</div>` : '';
    const gone = all.filter((g) => g.status === 'discontinued').sort((a, b) => b.launchMonth - a.launchMonth || b.id - a.id);
    const old = gone.length ? `<details class="card gsec gone"><summary><h3>단종된 차 ${gone.length}대</h3></summary>${gone.map((g) => `<div class="gsr"><span class="g-th">${thumb(genLook(g), -0.65, 160, 100)}</span><span class="g-name"><b>${esc(nameOf(g))}</b><small>${g.number}세대 · ${bodyById(g.body).name}</small></span><span>${Q.monthLabel(g.launchMonth)} 출시${g.endMonth !== null && g.endMonth !== undefined ? ` · ${Q.monthLabel(g.endMonth)} 단종` : ''}</span><span>누적 ${num(g.totalSold)}대 · 평론 ${score(g.reviewAvg)}</span><span></span></div>`).join('')}</details>` : '';
    const plan = canPlan() ? `<div class="row g-plan"><button class="btn ink" data-act="plan">+ 신차 기획</button></div>` : '';
    return { ov: '', panel: main + subCarsCard() + dev + old + plan, look: undefined };
  }
  /** 내 차 비교(2~4대): 능력치 5개·가격·판매·이익·수명·평론, 경쟁사는 차급별 세기 한 줄 */
  function showCompare(): void {
    const s = game!.state, G = garageList().filter((g) => cmpSel.has(g.id));
    if (G.length < 2) return err('비교할 차를 2대 이상 고르세요.');
    const grades = G.map((g) => Q.generationGrades(s, g)), ev = G.map((g) => Q.genEvInfo(s, g.id));
    const line = (label: string, vals: number[], fmt: (v: number) => string, hi = true) => { const best = hi ? Math.max(...vals) : Math.min(...vals); return `<tr><th>${label}</th>${vals.map((v) => `<td class="r${v === best && vals.some((x) => x !== v) ? ' best' : ''}">${fmt(v)}</td>`).join('')}</tr>`; };
    const rival = (body: string) => { const R = Q.rivalModelsIn(s, body).sort((a, b) => b.share - a.share)[0]; return R ? `${esc(R.company)} ${esc(R.name)} ${R.number}세대<br><small>추정 평론 ${score(R.critic)} · 점유 약 ${Math.round(R.share * 100)}%</small>` : '—'; }; // 2.0.0 모델 단위
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="cmp"><div class="eyebrow"><i></i>내 차 비교 · ${esc(game!.dateLabel)}</div><h2>${G.length}대 나란히 보기</h2><div class="tblwrap"><table class="tbl cmp-t">
      <tr><th></th>${G.map((g) => `<th class="r"><span class="g-th">${thumb(genLook(g), -0.65, 160, 100)}</span><b>${esc(nameOf(g))}</b><small>${g.number}세대 · ${bodyById(g.body).name}</small></th>`).join('')}</tr>
      ${STATS.map((k) => line(STAT_NAME[k], grades.map((x) => x[k]), score)).join('')}
      ${line('가격', G.map((g) => currentEdition(g).price), (v) => `${num(v)}만원`, false)}${line('지난달 판매', G.map((g) => g.sales.at(-1) ?? 0), (v) => `${num(v)}대`)}
      ${line('대당 이익', G.map((g) => Q.generationUnitProfit(g, s)), (v) => money(v, true))}${line('월 이익', G.map(carMonthProfit), (v) => money(v, true))}
      ${line('수명', G.map((g) => Q.lifeBar(s, g)), (v) => `${Math.round(v * 100)}%`)}${line('평론 평균', G.map((g) => g.reviewAvg), score)}
      ${ev.some((e) => e) ? `<tr><th>주행 거리</th>${ev.map((e) => `<td class="r">${e ? `${num(e.rangeKm)}km<br><small>${e.batteryName} 배터리 · 충전 ${e.chargeMinutes}분${e.platform ? ' · 전용 플랫폼' : ''}</small>` : '—'}</td>`).join('')}</tr>` : ''}
      <tr class="rival"><th>가장 많이 팔리는 경쟁 차</th>${G.map((g) => `<td class="r">${rival(g.body)}</td>`).join('')}</tr>${G.some((g) => Q.subModelsIn(s, g.body).length) ? `<tr class="rival"><th>같은 차급의 내 자회사 모델</th>${G.map((g) => `<td class="r">${Q.subModelsIn(s, g.body).map((v) => `<i class="sub-own">내 자회사</i> ${esc(v.company)} ${esc(v.name)} ${v.number}세대<br><small>추정 평론 ${score(v.critic)} · 점유 약 ${Math.round(v.share * 100)}%</small>`).join('<br>') || '—'}</td>`).join('')}</tr>` : ''}</table></div>
      <p class="note">능력치는 그해 다른 차와 비교한 등급(0~10, 5가 보통)입니다. 굵은 칸이 그 줄에서 가장 좋은 값입니다(가격은 낮은 쪽). 한 대만 고르면 같은 차급의 경쟁 차와 나란히 봅니다.</p>
      <div class="row end" style="margin-top:12px"><button class="btn ink" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(true); renderTop();
  }
  /** 2.0.0 경쟁 모델의 썸네일: 차체·출시 연도·모델 시드로 그리고, 색은 회사 경향에서 */
  const rivalLook = (v: Q.RivalModelView): CarLook => { const c = RIVAL_PAINT[v.rivalId] ?? [PAINT[4][1]]; return lookOf({ body: v.body, powertrain: 'gasoline', tier: 2, color: c[v.seed % c.length], wheels: 1, year: v.year, chassisSeed: v.seed, faceSeed: v.seed >>> 3 }); };
  /** 4.0.0 차 상세의 권역별 판매(진출한 권역이 있을 때) */
  function genWorldCard(g: Generation): string {
    const s = game!.state, rows = WD.genWorldRows(s, g);
    if (!rows.length) return '';
    return `<p class="lbl" style="margin-top:12px">권역별 판매 <small class="hint">지난달 · 국내 ${num(g.sales.at(-1) ?? 0)}대</small></p><div class="tblwrap"><table class="tbl w-regs"><tr><th>권역</th><th class="r">권역 가격</th><th class="r">지난달</th><th class="r">누적 이익</th>${config.world.p2.on ? `<th>전략형${ib('term:현지 전략 모델')}</th>` : ''}</tr>${rows.map((r) => `<tr><td>${esc(r.name)}<small class="hint w-sub">${r.on ? '수출 중' : '수출 안 함'}</small></td><td class="r">${money(r.price)}</td><td class="r">${num(r.sold)}대</td><td class="r ${r.profit >= 0 ? 'pos' : 'neg'}">${money(r.profit, true)}<small class="hint w-sub">누적 ${num(r.total)}대</small></td>${config.world.p2.on ? `<td>${lmCell(g.id, r.rid)}</td>` : ''}</tr>`).join('')}</table></div>
      <button class="lnk" data-act="goWorld" data-v="${rows[0].rid}">세계 화면에서 수출·권역 가격 바꾸기</button>`;
  }
  /** 7.11.0 현지 전략 모델 칸: 나옴 · n개월 남음 · [전략형 · 개발비] 단추(막혔으면 이유) */
  function lmCell(id: number, rid: string): string {
    const c = WD.regionCars(game!.state, rid).find((x) => x.id === id), L = c?.lm; if (!L) return '';
    if (L.on) return '<span class="gb on">전략형</span>';
    if (L.left) return `<small class="hint">개발 중 ${L.left}개월 남음</small>`;
    return `<button class="btn sm w-lmb" data-act="wLM" data-id="${id}" data-k="${rid}" ${L.error ? 'disabled' : ''} title="${esc(L.error ?? `${L.months}개월, 그 권역 수요 +${Math.round(config.world.p2.lm.sales * 100)}%`)}">개발<small>${money(L.cost)}</small></button>${L.error ? `<details class="w-gain"><summary>안 되는 이유</summary><small>${esc(L.error)}</small></details>` : L.gain > 0 ? `<details class="w-gain"><summary>이익 어림</summary><small>월 이익 +${money(L.gain)} 어림 · ${L.months}개월 개발</small></details>` : ''}`; // 7.12.0 작은 단추, 어림은 눌러서 펼친다
  }
  /** 2.0.0 내 차 한 대와 같은 차급의 경쟁 모델(모델 단위 비교): 이름·세대·출시 연도·평론(경쟁 차는 추정)·가격·점유·능력치 막대 */
  function showRivalCompare(id: number): void { // 4.0.0 경쟁사 6곳: 경쟁 모델은 그 차급 점유 상위 3종
    const s = game!.state, g = Q.generationById(s, id);
    if (!g) return;
    const R = [...Q.rivalModelsIn(s, g.body)].sort((a, b) => b.share - a.share || (a.rivalId < b.rivalId ? -1 : 1)).slice(0, 3), M = Q.subModelsIn(s, g.body), cols = [{ gr: Q.generationGrades(s, g), price: currentEdition(g).price, rev: g.reviewAvg, share: Q.myCellShare(s, g.body) }, ...M.map((v) => ({ gr: v.grades, price: v.price, rev: v.critic, share: v.share })), ...R.map((v) => ({ gr: v.grades, price: v.price, rev: v.critic, share: v.share }))]; // 3.0.0 내 자회사 모델은 내 차 바로 옆
    const bar = (v: number) => `<span class="abil"><u style="width:${Math.min(100, v * 10).toFixed(1)}%"></u></span>${score(v)}`;
    const line = (label: string, vals: number[], fmt: (v: number) => string, hi = true) => { const best = hi ? Math.max(...vals) : Math.min(...vals); return `<tr><th>${label}</th>${vals.map((v) => `<td class="r${v === best && vals.some((x) => x !== v) ? ' best' : ''}">${fmt(v)}</td>`).join('')}</tr>`; };
    const top = (k: Stat) => Math.max(...R.map((v) => v.grades[k])), mine = cols[0].gr;
    const ahead = STATS.filter((k) => mine[k] >= top(k)), behind = STATS.filter((k) => mine[k] < top(k) - 0.5), nm = (ks: Stat[]) => ks.map((k) => STAT_NAME[k]).join('·') || '없음';
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="cmp"><div class="eyebrow"><i></i>경쟁 차와 비교 · ${esc(game!.dateLabel)}</div><h2>${esc(nameOf(g))}${josa(nameOf(g), '과/와')} 같은 ${bodyById(g.body).name}</h2><div class="tblwrap"><table class="tbl cmp-t rv-cmp">
      <tr><th></th><th class="r"><span class="g-th">${thumb(genLook(g), -0.65, 160, 100)}</span><b>${esc(nameOf(g))}</b><small>내 차 · ${g.number}세대 · ${genYear(g)}년</small></th>${M.map((v) => `<th class="r own-sub"><span class="g-th">${thumb(subLook(v), -0.65, 160, 100)}</span><b>${esc(v.name)}</b><small><i class="sub-own">내 자회사</i> ${esc(v.company)} · ${v.number}세대 · ${v.year}년</small></th>`).join('')}${R.map((v) => `<th class="r"><span class="g-th">${thumb(rivalLook(v), -0.65, 160, 100)}</span><b>${esc(v.name)}</b><small>${esc(v.company)} · ${v.number}세대 · ${v.year}년${v.hit ? '<i class="rv-hit">히트작</i>' : ''}</small></th>`).join('')}</tr>
      ${STATS.map((k) => line(STAT_NAME[k], cols.map((c) => c.gr[k]), bar)).join('')}
      ${line(`평론${ib('term:추정 평론')}`, cols.map((c) => c.rev), score)}${line('가격', cols.map((c) => c.price), (v) => `${num(v)}만원`, false)}${line('차급 점유(대략)', cols.map((c) => c.share), (v) => `${Math.round(v * 100)}%`)}</table></div>
      <p class="hint rv-sum">가장 센 경쟁 차와 견주면 앞서는 능력치: <b class="pos">${nm(ahead)}</b> · 뒤지는 능력치: <b class="neg">${nm(behind)}</b></p>
      <p class="note">경쟁 차${M.length ? '와 내 자회사 모델' : ''}의 평론·능력치·가격·점유는 시장에서 보이는 세기로 어림한 추정값입니다. 능력치는 그해 기준 등급(0~10, 5가 보통)이고, 굵은 칸이 그 줄에서 가장 좋은 값입니다(가격은 낮은 쪽). 내 차의 평론은 출시 때 받은 평균입니다.</p>
      <div class="row end" style="margin-top:12px"><button class="btn ink" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(true); renderTop();
  }
  /** 2.0.0 경쟁사 라인업: 모델마다 차체·세대·출시 연도·추정 평론·히트작, 누르면 지난 세대 */
  /** 5.1.0 경쟁사 상세는 창 대신 시장 › 경쟁사 오른쪽 칸(세로는 카드 아래) */
  function showRivalLineup(id: string): void { rivalSel = id; sheet.hidden = true; mkLast = 'rivals'; if (screen !== 'rivals') go('rivals'); else { lastPanel = ''; render(); } }
  function rivalHtml(id: string): string {
    const s = game!.state, L = Q.rivalLineup(s, id);
    if (!L) return '';
    const ri = s.rivals.findIndex((r) => r.id === id);
    const row = (v: Q.RivalModelView) => `<details class="rv-model"><summary><span class="g-th">${thumb(rivalLook(v), -0.65, 160, 100)}</span><span class="rv-n"><b>${esc(v.name)}</b><small>${bodyById(v.body).name} · ${v.number}세대 · ${v.year}년 출시</small></span><span class="rv-c">추정 평론 <b>${score(v.critic)}</b>${v.hit ? '<i class="rv-hit">히트작</i>' : ''}</span></summary>
      <table class="tbl rv-hist"><tr><th>세대</th><th class="r">출시</th><th class="r">추정 평론</th></tr>${[...Q.rivalHistory(s, ri, v.body)].reverse().map((h) => `<tr><td>${h.number}세대${h.n === v.n ? ' <small>지금</small>' : ''}</td><td class="r">${h.year}년</td><td class="r">${score(h.critic)}${(h.n === v.n ? v.hit : h.hit) ? ' <i class="rv-hit">히트작</i>' : ''}</td></tr>`).join('')}</table></details>`;
    return `<div class="rv-sheet"><div class="eyebrow"><i></i>경쟁사 · ${esc(game!.dateLabel)}</div><div class="rv-head">${logo(id, 36)}<div><h2>${esc(L.name)} <small class="hint">${esc(L.trait)}</small></h2><p class="hint">${esc(L.desc)}</p></div></div>
      ${rvFacts(id)}${rivalActions(id)}
      <p class="lbl" style="margin-top:12px">라인업</p><div class="rv-list">${L.models.map(row).join('')}</div>
      <p class="note">모델을 누르면 지난 세대가 펼쳐집니다. 추정 평론${ib('term:추정 평론')}은 시장에서 보이는 세기로 어림한 값입니다. 첫 세대의 추정 평론은 회사의 차급별 강약만으로 어림합니다.</p>
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="rivalClose">닫기</button></div></div>`;
    openSheet(); renderTop();
  }
  /** 7.12.0 회사 카드: 본거지·진출·강약·동력·권역·세대교체 주기·대표 모델·세력 추이(5년마다 어림) */
  function rvFacts(id: string): string {
    const c = Q.companyCards(game!.state).find((x) => x.id === id); if (!c) return '';
    const yr = (m: number) => (m / 12).toFixed(m % 12 ? 1 : 0), T = c.trend.filter((x) => x.year >= c.since - 4), mx = Math.max(...T.map((x) => x.share), 1e-9);
    const f: [string, string][] = [['본거지', `${esc(c.homeName)} · ${c.since}년부터`], ['국내 진출', c.entry && c.entry > config.time.startYear ? `${c.entry}년` : '처음부터'], ['강한 차급', esc(c.strong.join('·') || '고르게')], ...(c.weak.length ? [['약한 차급', esc(c.weak.join('·'))] as [string, string]] : []),
      ['강한 동력', esc(c.pts.join('·') || '가솔린')], ['강한 권역', esc(c.regions.join('·') || '고르게')], ['세대교체', c.cycle ? `${yr(c.cycle[0])}~${yr(c.cycle[1])}년마다` : '-'], ['대표 모델', c.models.map((m) => `「${esc(m.name)}」`).join(' ')]];
    const tr = T.length > 1 ? `<div class="rv-trend" aria-label="세력 추이">${T.map((x) => `<span><i style="height:${Math.max(2, Math.round((x.share / mx) * 36))}px;background:${c.color}"></i><small>${String(x.year).slice(2)}</small><b>${Math.round(x.share * 100)}</b></span>`).join('')}</div>` : '';
    return `<div class="rv-facts">${f.map(([k, v]) => `<div><small>${k}</small><span>${v}</span></div>`).join('')}</div>${tr ? `<p class="lbl" style="margin-top:10px">세력 추이 <small class="hint">경쟁사끼리 나눈 국내 몫 어림(%)</small>${ib('term:세력 추이')}</p>${tr}` : ''}`;
  }
  /** 7.1.0 시장 › 경쟁사 맨 위 '숙적' 칸: 숙적 요약·전적·올해 판매 대결·진행 중인 다툼·최근 비교 기사·지난 숙적 */
  function nemCard(): string {
    const s = game!.state, N = Q.nemesisInfo(s);
    if (!N) return '';
    const pc = (v: number) => `${Math.round(v * 100)}%`, ym = (m: number) => `${config.time.startYear + Math.floor(m / config.time.monthsPerYear)}년 ${(m % config.time.monthsPerYear) + 1}월`;
    const rec = (r: [number, number, number]) => `${r[0]}승 ${r[1]}패${r[2] ? ` ${r[2]}무` : ''}`;
    if (!N.id) return `<div class="card nem-card"><h3>숙적 ${ib('term:숙적 구도')}</h3><p class="hint">아직 숙적이 없습니다. 창립 1년이 지난 연말에 국내에서 판매가 가장 가깝게 붙은 회사가 숙적이 됩니다. 경쟁사를 눌러 직접 지목할 수도 있습니다.</p>${N.close.length ? `<p class="lbl" style="margin-top:10px">지금 가장 가깝게 붙은 회사</p><ul class="rv-ev">${N.close.map((x) => `<li><b>${esc(x.name)}</b><small>겹치는 국내 판매 월 약 ${num(x.v)}대 · ${esc(x.bodies.join('·'))}</small></li>`).join('')}</ul>` : '<p class="hint" style="margin-top:6px">국내에서 차를 팔기 시작하면 맞붙는 회사가 보입니다.</p>'}${N.past.length ? nemPast(N, rec) : ''}</div>`;
    const R = N.rec, rows: [string, string, [number, number, number]][] = [['비교 기사', 'term:비교 기사', R.art], ['판매 대결', 'term:판매 대결', R.year], ['인재 영입 경쟁', 'term:인재 영입 경쟁', R.talent], ['인수 다툼', 'term:인수 다툼', R.bid]];
    const cur = N.cur ? `<p class="nem-cur">올해 판매 대결 ${N.cur.n}개월: 나 <b>${num(N.cur.me)}대</b> · ${esc(N.name!)} 약 <b>${num(Math.round(N.cur.them / 100) * 100)}대</b>${N.cur.me > N.cur.them ? ' · 앞섬' : N.cur.me < N.cur.them ? ' · 뒤짐' : ''}</p>` : '<p class="nem-cur">올해 판매 대결은 내년 1월부터 셉니다.</p>';
    const bonus = N.bonus ? `<p class="hint">판매 대결 승리 효과: 국내 광고 효과 +${(N.bonus.aw * 100).toFixed(1).replace(/\.0$/, '')}%p · ${ym(N.bonus.until)} 전까지</p>` : '';
    const pend = N.pending.length ? `<ul class="rv-ev nem-pend">${N.pending.map((p) => `<li><b>${p.kind === 'talent' ? '인재 영입 경쟁' : '인수 다툼'} · 결정 대기 ${p.weeksLeft}주 남음</b><small>${esc(p.text)} 오늘 탭에서 고릅니다.${N.delegated ? ' 기획 임원에게 위임되어 있습니다.' : ''}</small></li>`).join('')}</ul>` : '';
    const a = N.arts[0], art = a ? `<p class="lbl" style="margin-top:12px">최근 비교 기사 · ${ym(a.m)} · ${esc(a.out)}</p><div class="tblwrap"><table class="tbl nem-art"><tr><th>항목</th><th class="r">「${esc(a.car)}」</th><th class="r">「${esc(a.rcar)}」</th></tr>${a.rows.map((x) => `<tr><td>${esc(NEM_KEY[x.k] ?? x.k)}</td><td class="r${x.w > 0 ? ' nem-w' : ''}">${x.a.toFixed(1)}</td><td class="r${x.w < 0 ? ' nem-w' : ''}">${x.b.toFixed(1)}</td></tr>`).join('')}<tr class="acq-sum"><th>종합</th><td class="r" colspan="2"><b>${a.win > 0 ? '내 차 우세' : a.win < 0 ? '숙적 차 우세' : '비슷함'}</b></td></tr></table></div><p class="hint">${esc(a.text)}</p>` : `<p class="hint" style="margin-top:10px">${N.nextArt ? `출시 ${config.nemesis.art.after}개월 뒤 비교 기사를 기다리는 내 차 ${N.nextArt}대.` : '숙적과 같은 차급에 새 차를 내면 출시 몇 달 뒤 비교 기사가 나옵니다.'}</p>`;
    const yr = N.yrs.length ? `<details class="nem-more"><summary>지난 판매 대결 ${N.yrs.length}번</summary><ul class="rv-ev">${N.yrs.slice(0, 12).map((y) => `<li><b>${y.y}년 · ${y.win > 0 ? '승' : y.win < 0 ? '패' : '무'}${y.streak >= 2 ? `(${y.streak}연승)` : ''}</b><small>나 ${num(y.me)}대 · ${esc(s.rivals.find((r) => r.id === y.id)?.name ?? '')} 약 ${num(Math.round(y.them / 100) * 100)}대${y.win > 0 ? ` · 평판 +${y.rep}, 광고 효과 +${(y.aw * 100).toFixed(1).replace(/\.0$/, '')}%p` : ''}</small></li>`).join('')}</ul></details>` : '';
    const taken = N.taken.length ? `<p class="hint">숙적이 가져간 회사: ${N.taken.map((x) => `${esc(x.name)}(${ym(x.m)})`).join(', ')}</p>` : '';
    return `<div class="card nem-card"><h3>숙적 ${ib('term:숙적 구도')}</h3><div class="nem-head">${logo(N.id, 32)}<div><b class="nem-name">${esc(N.name!)}</b><small>${ym(N.since!)}부터 · ${N.by === 'user' ? '직접 지목' : '판매가 가장 가깝게 붙은 회사'} · 국내 월 판매 약 ${num(Math.round(N.monthly / 100) * 100)}대${N.grow ? ` · 놓친 인재·매물로 차 경쟁력 +${pc(N.grow)}` : ''}</small></div><button class="btn" data-act="rivalOpen" data-v="${N.id}">경쟁사 창 ›</button></div>
      <div class="tblwrap"><table class="tbl nem-rec"><tr><th>맞대결</th><th class="r">승</th><th class="r">패</th><th class="r">무</th></tr>${rows.map(([n, k, r]) => `<tr><td>${n}${ib(k)}</td><td class="r">${r[0]}</td><td class="r">${r[1]}</td><td class="r">${r[2]}</td></tr>`).join('')}<tr class="acq-sum"><th>합계</th><td class="r"><b>${N.total[0]}</b></td><td class="r"><b>${N.total[1]}</b></td><td class="r"><b>${N.total[2]}</b></td></tr></table></div>
      ${cur}${N.streak >= 2 ? `<p class="hint">판매 대결 ${N.streak}연승 중</p>` : ''}${bonus}${pend}${art}${yr}${taken}${N.past.length ? nemPast(N, rec) : ''}
      <p class="note">이기면 얻고, 져도 내 현금·직원·판매·평판은 줄지 않습니다. 놓친 인재·매물은 숙적에게 갑니다.</p></div>`;
  }
  function nemPast(N: NonNullable<ReturnType<typeof Q.nemesisInfo>>, rec: (r: [number, number, number]) => string): string {
    const ym = (m: number) => `${config.time.startYear + Math.floor(m / config.time.monthsPerYear)}년`;
    return `<details class="nem-more"><summary>지난 숙적 ${N.past.length}곳</summary><ul class="rv-ev">${N.past.map((p) => `<li><b>${esc(p.name)} · ${ym(p.from)}~${ym(p.to)}</b><small>${rec(p.total)}${p.why ? ` · ${esc(p.why)}` : ''}</small></li>`).join('')}</ul></details>`;
  }
  /** 3.5.0 경쟁사와의 관계 표시(제휴 중·가격 전쟁 중·대응 신차 준비 중) */
  function relTags(x: Q.RivalRelation): string {
    const t = [Q.nemesisInfo(game!.state)?.id === x.id ? '<i class="rv-tag nem">숙적</i>' : '', x.alliance ? '<i class="rv-tag ally">제휴 중</i>' : '', x.war ? '<i class="rv-tag war">가격 전쟁 중</i>' : '', x.counters.length ? '<i class="rv-tag ctr">대응 신차 준비 중</i>' : ''].join('');
    return t ? `<span class="rv-tags">${t}</span>` : '';
  }
  /** 3.5.0 경쟁사 창의 관계·행동: 지금 관계, 기술 제휴(기술 사 오기), 경쟁사 인재 영입, 인수 */
  function rivalActions(id: string): string {
    const s = game!.state, x = Q.rivalRelations(s).find((r) => r.id === id)!, pc = (v: number) => `${Math.round(v * 100)}%`;
    const now = [
      x.war ? `<li><b>가격 전쟁</b> ${esc(x.war.bodyName)} 가격 ${pc(x.war.cut)} 인하 중 · ${x.war.monthsLeft}개월 남음 · ${x.war.follow === null ? '답을 기다리는 중' : x.war.follow ? '나도 따라 내림' : '나는 가격 유지'}</li>` : '',
      ...Q.crisisInfo(s).rivals.filter((e) => e.who.split('·').includes(x.name)).map((e) => `<li><b>${esc(e.name)}</b> ${esc(e.effect)} · ${e.monthsLeft}개월 남음</li>`), // 6.1.0
      ...x.counters.map((c) => `<li><b>대응 신차 준비 중</b> ${esc(c.bodyName)} 차급, 「${esc(c.target)}」 겨냥 · 약 ${c.monthsLeft}개월 뒤</li>`),
      x.alliance ? `<li><b>기술 제휴 중</b> ${x.alliance.monthsLeft}개월 남음 · 연구 속도 +${pc(config.rivalry.alliance.speed)}</li>` : '',
      x.weak ? `<li><b>인재 유출</b> 내가 영입한 인재만큼 이 회사의 차가 ${pc(x.weak)} 약해졌습니다.</li>` : '',
    ].filter(Boolean).join('');
    const techs = x.alliance ? (x.buyable.length ? `<div class="rv-techs">${x.buyable.map((t) => `<div class="rv-tech"><span><b>${esc(t.name)}</b><small>${t.year}년 · ${esc(t.desc)}</small></span><button class="btn" data-act="buyTech" data-v="${id}" data-t="${t.id}" ${s.cash < t.cost ? 'disabled' : ''}>사 오기 · ${money(t.cost)}</button></div>`).join('')}</div>` : `<p class="hint">이 회사가 앞선 ${esc(x.field)} 분야에서 지금 사 올 수 있는 기술이 없습니다(이미 연구했거나 선행 기술이 필요합니다).</p>`) : '';
    const ally = `<div class="card rv-card"><h3>기술 제휴${ib('term:기술 제휴')}</h3><p class="hint">앞선 분야: <b>${esc(x.field)}</b> · 계약 ${config.rivalry.alliance.months}개월 · 계약금 ${money(x.allianceFee)} · 연구 속도 +${pc(config.rivalry.alliance.speed)}</p>
      ${x.alliance ? `${techs}<button class="btn" data-act="endAlly" data-v="${id}" style="margin-top:8px">제휴 끝내기</button>` : `<button class="btn ink" data-act="allyRival" data-v="${id}" ${x.allianceError ? 'disabled' : ''} style="margin-top:6px">기술 제휴 맺기 · ${money(x.allianceFee)}</button>${x.allianceError ? `<p class="hint neg">${esc(x.allianceError)}</p>` : ''}`}</div>`;
    const tal = `<div class="card rv-card"><h3>경쟁사 인재${ib('term:경쟁사 인재')}</h3>${x.talent.length ? `<div class="rv-tals">${x.talent.map((t) => `<div class="rv-tal"><span><b>${esc(t.name)}</b><small>${esc(t.roleName)} · 능력 ${t.ability}(성장 한계 ${t.potential}) · ${t.monthsLeft}개월 뒤 사라짐</small><small>월급 ${money(t.salary)}(웃돈 ${money(t.pay)} 포함) · 영입비 ${money(t.fee)}</small></span><button class="btn ink" data-act="talentHire" data-id="${t.id}" ${t.reason ? 'disabled' : ''}>영입</button>${t.reason ? `<small class="neg">${esc(t.reason)}</small>` : ''}</div>`).join('')}</div>` : `<p class="hint">지금 이 회사에서 영입할 수 있는 인재가 없습니다. 본사 ${config.rivalry.talent.hqMin}등급부터 ${config.rivalry.talent.refreshMonths}개월마다 후보가 바뀝니다.</p>`}
      <p class="note">영입하면 이 회사의 차가 조금 약해집니다(한 명에 ${pc(config.rivalry.talent.weaken)}, 최대 ${pc(config.rivalry.talent.weakMax)}).</p></div>`;
    const acq = `<div class="card rv-card"><h3>인수${ib('term:경쟁사 인수')}</h3><p class="hint">지금 값 <b>${money(x.acquire.price)}</b>${x.acquire.reason ? ` · <span class="neg">${esc(x.acquire.reason)}</span>` : ''}</p><button class="btn" data-act="acqOpen" data-v="${id}" style="margin-top:6px">인수 검토</button></div>`;
    const NI = Q.nemesisInfo(s), ne = NI ? Q.nemPickError(s, id) : null, isNem = NI?.id === id;
    const nem = NI ? `<div class="card rv-card"><h3>숙적${ib('term:숙적 구도')}</h3>${isNem ? `<p class="hint">지금 숙적입니다. 전적 ${NI.total[0]}승 ${NI.total[1]}패${NI.total[2] ? ` ${NI.total[2]}무` : ''}.</p>` : `${ne ? '' : `<p class="hint">직접 지목은 ${config.nemesis.pickYears}년에 한 번입니다. 직접 고른 숙적은 자동으로 바뀌지 않습니다.${NI.name ? ` 지금 숙적 ${esc(NI.name)}${josa(NI.name, '은/는')} 지난 숙적 기록으로 넘어갑니다.` : ''}</p>`}<button class="btn ink" data-act="nemPick" data-v="${id}" ${ne ? 'disabled' : ''} style="margin-top:6px">숙적으로 지목</button>${ne ? `<p class="hint neg">${esc(ne)}</p>` : ''}`}</div>` : '';
    return `${now ? `<ul class="rv-now">${now}</ul>` : '<p class="hint rv-now0">지금 이 회사와 걸린 일은 없습니다.</p>'}<div class="rv-acts">${nem}${coopCard(id)}${ally}${tal}${acq}</div>`;
  }
  /** 7.12.0 경쟁사와의 협력: 엔진 공급(팔기·사 오기), 차 공동 개발, 제휴 중이면 공동 연구·기술 빌려주기. 맺기·끝내기 모두 이 자리에서(확인 창 없음) */
  function coopCard(id: string): string {
    if (!config.coop.on || !Q.rivalRelations(game!.state).some((r) => r.id === id && !r.out)) return '';
    const s = game!.state, v = Q.coopView(s, id), C = config.coop, pc = (x: number) => `${Math.round(x * 100)}%`, dis = v.err ? 'disabled' : '';
    const row = (main: string, sub: string, btn: string) => `<div class="co-row"><span><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</span>${btn}</div>`;
    const b = (act: string, label: string, data: string, ink = false, off = dis) => `<button class="btn${ink ? ' ink' : ''}" data-act="${act}" data-v="${id}" ${data} ${off}>${label}</button>`;
    const more = (label: string, rows: string[]) => (rows.length ? `<details class="co-more"><summary>${label} ${rows.length}건 가능 ›</summary>${rows.join('')}</details>` : ''); // 7.13.0 맺을 수 있는 것은 종류별로 접는다
    const sellR = v.sell.map((d) => row(`${esc(d.name)} 엔진 팔기`, `월 ${money(d.fee)} · ${C.engine.sellMonths}개월`, b('coopEng', '맺기', `data-t="${d.pt}" data-b="0"`, true)));
    const buyR = v.buy.map((d) => row(`${esc(d.name)} 엔진 사 오기`, `연구 없이 이 동력으로 개발 · 대당 원가 +${pc(C.engine.buyCost)}`, b('coopEng', '맺기', `data-t="${d.pt}" data-b="1"`, true)));
    const eng = v.eng.map((d) => row(`${esc(d.name)} 엔진 ${d.buy ? '사 오는 중' : '공급 중'}`, d.buy ? `대당 원가 +${pc(C.engine.buyCost)} · 직접 연구를 마치면 저절로 끝` : `월 ${money(d.fee)} · ${d.monthsLeft}개월 남음`, b('coopEnd', '끝내기', `data-k="eng" data-t="${d.pt}"`, false, ''))).join('')
      + more('엔진 공급', [...sellR, ...buyR]) || '<p class="hint">지금 팔거나 사 올 엔진이 없습니다.</p>';
    const devR = v.devOpen.map((d) => row(`「${esc(d.name)}」`, `${esc(d.body)} · 남은 개발비 −${pc(C.dev.share)}`, b('coopDev', '공동 개발', `data-p="${d.id}"`, true)));
    const dev = [
      ...v.dev.map((d) => row(`「${esc(d.name)}」 공동 개발 중`, `${esc(d.body)} · 개발비 ${pc(C.dev.share)}를 상대가 냄`, b('coopEnd', '끝내기', `data-k="dev" data-p="${d.id}"`, false, ''))),
      ...v.sis.map((x) => row(`${esc(x.body)} 자매 모델`, `이 회사 그 차급 +${pc(C.dev.boost)} · ${x.monthsLeft}개월 남음`, '')),
    ].join('') + more('차 공동 개발', devR) || `<p class="hint">개발 중인 새 차종·풀체인지가 없습니다${v.devFull ? `(동시에 ${C.dev.max}건까지)` : ''}.</p>`;
    const techR = [...v.joint.map((x) => row(`「${esc(x.name)}」 공동 연구`, `남은 연구량 −${pc(C.joint.cut)} · 연구비 ${pc(C.joint.cut)} 환급`, b('coopJoint', '맺기', `data-t="${x.techId}"`, true))),
      ...v.licOpen.map((x) => row(`「${esc(x.name)}」 빌려주기`, `월 ${money(x.fee)} · ${C.lic.months}개월`, b('coopLic', '맺기', `data-t="${x.techId}"`, true)))];
    const tech = v.allied ? [
      v.jointUsed ? row(`「${esc(v.jointUsed)}」 공동 연구함`, '이 제휴에서 한 번', '') : '',
      ...v.lic.map((d) => row(`「${esc(d.name)}」 빌려주는 중`, `월 ${money(d.fee)} · ${d.monthsLeft}개월 남음`, b('coopEnd', '끝내기', 'data-k="lic"', false, ''))),
    ].join('') + more('공동 연구·기술 빌려주기', techR) || '<p class="hint">지금 공동 연구할 연구나 빌려줄 기술이 없습니다.</p>' : '<p class="hint">기술 제휴를 맺으면 공동 연구와 기술 빌려주기를 쓸 수 있습니다.</p>';
    // 7.13.0 가장 이득인 것 하나를 위에 추천(받는 돈 합이 가장 큰 엔진 팔기·기술 빌려주기)
    const recs = [...v.sell.map((d) => ({ v: d.fee * C.engine.sellMonths, h: row(`추천 · ${esc(d.name)} 엔진 팔기`, `${C.engine.sellMonths}개월 동안 약 ${money(d.fee * C.engine.sellMonths)}`, b('coopEng', '맺기', `data-t="${d.pt}" data-b="0"`, true)) })),
      ...(v.allied ? v.licOpen.map((x) => ({ v: x.fee * C.lic.months, h: row(`추천 · 「${esc(x.name)}」 빌려주기`, `${C.lic.months}개월 동안 약 ${money(x.fee * C.lic.months)}`, b('coopLic', '맺기', `data-t="${x.techId}"`, true)) })) : []),
      // 받는 돈이 없는 것(공동 연구·공동 개발·엔진 사 오기)은 그다음 순서로
      ...(v.allied ? v.joint.map((x) => ({ v: -1, h: row(`추천 · 「${esc(x.name)}」 공동 연구`, `남은 연구량 −${pc(C.joint.cut)}`, b('coopJoint', '맺기', `data-t="${x.techId}"`, true)) })) : []),
      ...v.devOpen.map((d) => ({ v: -2, h: row(`추천 · 「${esc(d.name)}」 공동 개발`, `남은 개발비 −${pc(C.dev.share)}`, b('coopDev', '공동 개발', `data-p="${d.id}"`, true)) })),
      ...v.buy.map((d) => ({ v: -3, h: row(`추천 · ${esc(d.name)} 엔진 사 오기`, '연구 없이 이 동력으로 개발', b('coopEng', '맺기', `data-t="${d.pt}" data-b="1"`, true)) }))].sort((x, y) => y.v - x.v);
    const rec = !v.err && recs.length ? `<div class="co-rec">${recs[0].h}</div>` : '';
    const sum = v.sum && (v.sum.eng + v.sum.lic + v.sum.dev + v.sum.joint) > 0 ? `<p class="note">지금까지(모든 회사): 엔진 대금 ${money(v.sum.eng)} · 기술 사용료 ${money(v.sum.lic)} · 공동 개발로 아낀 개발비 ${money(Math.round(v.sum.dev))} · 공동 연구 환급 ${money(v.sum.joint)}</p>` : '';
    return `<div class="card rv-card co-card"><h3>협력${ib('term:경쟁사 협력')}</h3>${v.err ? `<p class="hint neg">${esc(v.err)}</p>` : ''}${rec}
      <p class="lbl">엔진 공급${ib('term:엔진 공급')}</p>${eng}<p class="lbl">차 공동 개발${ib('term:차 공동 개발')}</p>${dev}<p class="lbl">공동 연구·기술 빌려주기${ib('term:기술 빌려주기')}</p>${tech}${sum}</div>`;
  }
  /** 3.5.0 인수 창: 평가액·웃돈·값, 인수 뒤 예상 실적 */
  function showAcquire(id: string): void {
    const s = game!.state, a = Q.acquireInfo(s, id);
    if (!a) return;
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="rv-sheet acq-sheet"><div class="eyebrow"><i></i>경쟁사 인수 · ${esc(game!.dateLabel)}</div><div class="rv-head">${logo(id, 36)}<div><h2>${esc(a.name)} 인수${ib('term:경쟁사 인수')}</h2><p class="hint">인수하면 경쟁사 목록에서 빠지고 인수 브랜드${ib('term:인수 브랜드')} 「${esc(a.newName)}」(모델 ${a.models}종)가 됩니다.</p></div></div>
      <div class="tblwrap"><table class="tbl acq-t"><tr><th>연 매출 어림</th><td class="r">${money(a.revenue)}</td></tr><tr><th>평가액(연 매출 × ${config.rivalry.acquire.salesMult})</th><td class="r">${money(a.value)}</td></tr><tr><th>웃돈(${Math.round(config.rivalry.acquire.premium * 100)}%)</th><td class="r">${money(a.premium)}</td></tr><tr class="acq-sum"><th>인수 값</th><td class="r"><b>${money(a.price)}</b></td></tr></table></div>
      <p class="lbl" style="margin-top:12px">인수 뒤 예상 실적(지금 시장 기준 어림)</p>
      <div class="kpis">${kpi('월 판매', `${num(a.monthly)}<span>대</span>`)}${kpi('연 매출', money(a.yearRevenue))}${kpi('연 이익', money(a.yearProfit, true), a.yearProfit >= 0 ? 'pos' : 'neg')}${kpi('연 배당(본사)', money(a.yearDividend))}</div>
      <p class="lbl" style="margin-top:12px">본사 판매 변화 예상</p>
      <div class="kpis">${kpi('본사 월 판매', `${num(a.hqMonthly)} → ${num(a.hqMonthlyAfter)}<span>대</span>`)}${kpi('변화', `${Math.round(a.hqMonthlyAfter - a.hqMonthly) > 0 ? '+' : Math.round(a.hqMonthlyAfter - a.hqMonthly) < 0 ? '−' : ''}${num(Math.abs(a.hqMonthlyAfter - a.hqMonthly))}<span>대/월</span>`, Math.round(a.hqMonthlyAfter - a.hqMonthly) > 0 ? 'pos' : Math.round(a.hqMonthlyAfter - a.hqMonthly) < 0 ? 'neg' : '')}${kpi('본사 연 이익 변화', money(a.hqYearProfit, true), Math.round(a.hqYearProfit) > 0 ? 'pos' : Math.round(a.hqYearProfit) < 0 ? 'neg' : '')}</div>
      <p class="note">인수 브랜드 자체의 이익은 얇을 수 있지만, 경쟁사 하나가 빠지면 그 손님 일부가 본사 차로 옮겨 와 본사 판매가 늘어납니다(공장 생산 한도 안, 지금 시장 기준 어림).</p>
      <p class="note">지금 이 회사는 한 달 약 ${num(a.rivalMonthly)}대를 팝니다. 인수하면 손님 일부가 남은 경쟁사로 옮겨 가 브랜드 판매는 그보다 적게 잡았습니다. 자본 ${money(a.capital)}으로 시작하고(인수 값의 ${Math.round(config.rivalry.acquire.capital * 100)}%), 브랜드 평판 ${Math.round(a.rep)}, 전략은 성장 중심, 배당 비율 ${config.subs.defaultSub.dividend}%입니다. 자회사 수에 들어갑니다.</p>
      ${a.reason ? `<div class="badbox" style="margin-top:10px">${esc(a.reason)}</div>` : ''}
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="rivalOpen" data-v="${id}">← ${esc(a.name)}</button><button class="btn ink" data-act="acqDo" data-v="${id}" ${a.reason ? 'disabled' : ''}>인수하기 · ${money(a.price)}</button></div></div>`;
    openSheet(); renderTop();
  }
  /** 1.0.0 고른 차 여러 대에 자동 가격 또는 광고를 한 번에(한 번에 한 종류: 되돌리기가 한 번에 되도록) */
  let bulk: { kind: 'policy' | 'mk'; v: string } | null = null;
  const bulkPolicy = (v: string): PricePolicy | null => (v === 'best' ? { kind: 'best' } : v.startsWith('base:') ? { kind: 'base', pct: Number(v.slice(5)) } : null);
  /** 고른 차마다: 바꿀 수 있는지, 이유, 지금 값 → 바꿀 값 */
  function bulkPlan(): { g: Generation; name: string; from: string; to: string; why: string | null; same: boolean }[] {
    const G = garageList().filter((g) => cmpSel.has(g.id));
    return G.map((g) => {
      const name = `「${nameOf(g)}」 ${g.number}세대`, pol = g.pricePolicy ?? null;
      if (!bulk) return { g, name, from: '', to: '', why: null, same: true };
      if (bulk.kind === 'mk') { const m = Number(bulk.v); return { g, name, from: `광고 ${MARKETING[g.marketing]}`, to: `광고 ${MARKETING[m]}`, why: g.status !== 'onSale' ? '이번 달 말 단종 예정이라 바꿀 수 없습니다' : null, same: g.marketing === m }; }
      const p = bulkPolicy(bulk.v), pn = (x: PricePolicy | null) => (x ? policyName(x) : '수동 가격');
      return { g, name, from: pn(pol), to: pn(p), why: g.status !== 'onSale' ? '이번 달 말 단종 예정이라 바꿀 수 없습니다' : g.clearance ? '가격 인하 판매 중이라 가격을 바꿀 수 없습니다' : null, same: JSON.stringify(pol) === JSON.stringify(p) };
    });
  }
  function showBulk(): void {
    if (!game) return;
    const G = garageList().filter((g) => cmpSel.has(g.id));
    if (!G.length) return err('바꿀 차를 표 왼쪽 네모로 고르세요.');
    const plan = bulkPlan(), ok = plan.filter((x) => !x.why && !x.same), pcts = config.pricePolicy.pctChoices;
    const b = (k: 'policy' | 'mk', v: string, label: string, sub: string) => `<button data-act="bulkPick" data-k="${k}" data-v="${v}" aria-pressed="${bulk?.kind === k && bulk.v === v}">${label}<small>${sub}</small></button>`;
    const rows = G.map((g) => { const x = plan.find((y) => y.g === g)!; return `<tr><td>${esc(nameOf(g))} <small class="hint">${g.number}세대</small></td><td>${policyShort(g)}</td><td>${MARKETING[g.marketing]}</td><td class="${x.why ? 'neg' : ''}">${!bulk ? '' : x.why ? `바꿀 수 없음 · ${esc(x.why)}` : x.same ? '이미 같음' : `→ ${esc(x.to)}`}</td></tr>`; }).join('');
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="bulk-sheet"><div class="eyebrow"><i></i>차고 · 여러 대 한 번에</div><h2>고른 ${G.length}대 한 번에 바꾸기</h2>
      <p class="hint">자동 가격과 광고 중 하나를 고르세요. 한 번에 한 가지를 바꾸며, 바꾼 뒤 같은 주 안에는 메뉴나 알림의 [되돌리기]로 한 번에 되돌릴 수 있습니다.</p>
      <p class="lbl" style="margin-top:12px">자동 가격${ib('term:자동 가격')}</p><div class="seg px-policy">${b('policy', 'manual', '수동', '직접')}${pcts.map((p) => b('policy', `base:${p}`, `기준가 ${p}%`, '유지')).join('')}${b('policy', 'best', '최고 이익', '매달')}</div>
      <p class="lbl">광고${ib('term:광고')} · 한 대에 매달</p><div class="seg">${MARKETING.map((m, i) => b('mk', String(i), m, i ? money(config.awareness.marketingCost[i]) : '0원')).join('')}</div>
      <div class="tblwrap"><table class="tbl bulk-t"><tr><th>차종</th><th>지금 가격</th><th>지금 광고</th><th>바뀌는 것</th></tr>${rows}</table></div>
      ${bulk?.kind === 'policy' && bulk.v === 'manual' ? '<p class="note">수동으로 바꾸면 지금 가격을 그대로 두고, 앞으로는 직접 바꿀 때만 바뀝니다.</p>' : ''}
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">닫기</button><button class="btn ink" data-act="bulkApply" ${ok.length ? '' : 'disabled'}>${ok.length ? `${ok.length}대에 적용` : '바꿀 차가 없습니다'}</button></div></div>`;
    openSheet(); renderTop();
  }
  async function applyBulk(): Promise<void> {
    if (!game || !bulk) return;
    const plan = bulkPlan(), ok = plan.filter((x) => !x.why && !x.same), no = plan.filter((x) => x.why), same = plan.filter((x) => !x.why && x.same), k = bulk;
    if (!ok.length) return err('바꿀 수 있는 차가 없습니다.');
    const what = k.kind === 'mk' ? `광고를 '${MARKETING[Number(k.v)]}'(한 대에 매달 ${Number(k.v) ? money(config.awareness.marketingCost[Number(k.v)]) : '0원'})${josa(MARKETING[Number(k.v)].slice(-1), '으로/로')}` : `자동 가격을 '${ok[0].to}'${josa(ok[0].to.slice(-1), '으로/로')}`;
    const text = `${ok.length}대의 ${what} 바꿀까요?\n\n대상\n${ok.map((x) => `${x.name}: ${x.from} → ${x.to}`).join('\n')}${no.length ? `\n\n바꿀 수 없는 ${no.length}대(그대로 둠)\n${no.map((x) => `${x.name}: ${x.why}`).join('\n')}` : ''}${same.length ? `\n\n이미 같은 ${same.length}대: ${same.map((x) => x.name).join(', ')}` : ''}`;
    if (!(await ask(text, `${ok.length}대에 적용`))) return;
    let n = 0;
    for (const x of ok) { // 같은 종류 명령을 이어서(chain) 보내 한 번에 되돌린다
      const r = k.kind === 'mk' ? game.command({ type: 'setMarketing', generationId: x.g.id, marketing: Number(k.v) }, n > 0) : game.command({ type: 'setPricePolicy', generationId: x.g.id, policy: bulkPolicy(k.v) }, n > 0);
      if (run(r)) { n++; if (k.kind === 'policy') garagePrice.delete(x.g.id); }
    }
    sheet.hidden = true; bulk = null;
    if (n) toast(`${n}대의 ${k.kind === 'mk' ? '광고' : '자동 가격'}를 바꿨습니다.${no.length ? ` 바꿀 수 없는 ${no.length}대는 그대로 뒀습니다.` : ''}`);
    render();
  }
  /** 5.6.0 차 탭 무대의 출전 차 표시(올해 시즌에 나간 차) */
  const msTag = (g: Generation): string => { const ss = game!.state.motor?.season, on = ss && ss.year === yearOf(game!.state.week) ? ss.entries.filter((e) => e.car === g.id) : []; return on.length ? ` <span class="ms-tag">모터스포츠 출전 · ${esc(on.map((e) => Q.MOTOR_SERIES.find((x) => x.id === e.series)!.short).join('·'))}</span>` : ''; };
  /** 7.0.0 차 화면: 공개 행사·사전 계약(인도·남은 몫)·첫 시승 기사 */
  function unvLine(g: Generation): string {
    const sh = g.show, pl = Q.preLine(g); if (!sh || !pl) return '';
    const art = sh.art ? `<p class="hint" style="margin-top:6px"><b>첫 시승 기사</b> · ${esc(sh.out ?? '')} · <span class="stars" aria-label="별점 ${sh.star!.toFixed(1)}">${Q.starText(sh.star!)}</span> ${esc(sh.art)}</p>` : '<p class="hint" style="margin-top:6px">첫 시승 기사는 출시 다음 달 결산에 나옵니다.</p>';
    return `<div class="unv-line" style="margin-top:8px"><p class="lbl">공개 행사${ib('term:공개 행사')} · ${esc(Q.UNVEIL_SIZES[sh.lv].name)} · ${esc(Q.venueText(sh.venue, sh.region))}</p><div class="kpis">${kpi(`사전 계약${ib('term:사전 계약')}`, `${num(pl.pre)}<span>대</span>`)}${kpi('인도', `${num(pl.got)}<span>대</span>`)}${kpi('남은 몫', `${num(pl.left)}<span>대</span>`)}</div>${art}</div>`;
  }
  function garageView(): View {
    const s = game!.state, gens = sellingGens(s), p = s.projects[0];
    const devCard = s.projects.map((p) => `<div class="card"><p class="lbl">개발 중</p><h2>${esc(p.name)}</h2><p class="hint">${p.phase === 'design' ? `설계 ${p.weeksDone}/${p.designWeeks}주` : `시험 ${p.testWeeks}주째`} · 남은 결함 약 ${p.defectEst}개</p><div class="row" style="margin-top:10px"><button class="btn" data-act="devSel" data-id="${p.id}">개발 화면 보기</button></div></div>`).join('');
    if (!gens.length) {
      const any = allGens(s).length > 0;
      const ovh = `<div class="ov empty"><div><h3>${p ? '개발 중인 차가 있습니다' : any ? '판매 중인 차가 없습니다' : '첫 차를 기획할 차례입니다'}</h3><p>${p ? `「${esc(p.name)}」${josa(p.name, '을/를')} 개발하고 있습니다. 시험이 끝나면 출시할 수 있습니다.` : '차체와 고객층을 정하면 직원들이 1년 가까이 설계와 시험을 합니다.'}</p>${p ? '<button class="go dark" data-act="devHome">개발 보기</button>' : '<button class="go" data-act="plan">신차 기획</button>'}</div></div>`;
      const intro = `<div class="card"><p class="lbl">${esc(s.companyName)}</p><h2>${p ? '개발이 끝나면 출시할 수 있습니다' : '차고가 비어 있습니다'}</h2><p class="hint" style="margin-top:8px">회사의 한 바퀴: <b>기획</b> → <b>설계</b>(${config.dev.designWeeks[0]}~${config.dev.designWeeks[config.dev.designWeeks.length - 1]}주) → <b>시험</b>(결함 줄이기) → <b>출시</b>(가격·색) → 매달 <b>판매</b>. 현금이 ${diffOf(s).bankruptcyMonths}개월 넘게 마이너스면 파산합니다.</p>${p ? '<p class="hint" style="margin-top:6px">개발을 기다리는 동안 회사 화면에서 직원을 뽑거나 연구 화면에서 연구를 시작할 수 있습니다.</p>' : '<button class="go" data-act="plan">신차 기획 시작</button>'}</div>`;
      return { ov: ovh, panel: intro + devCard + subCarsCard(), look: null };
    }
    if (garageSum && gens.length >= 2) return garageTable();
    const GL = garageList(), g = GL.find((x) => x.id === garageId) ?? GL[0], e = currentEdition(g), name = nameOf(g), gi = GL.indexOf(g);
    garageId = g.id;
    const price = garagePrice.get(g.id) ?? e.price, up = Q.unitProfit(g.body, g.powertrain, e.tier, e.options, price, Q.genCostMult(s, g), Q.ptCostAdd(s, g.powertrain, e.battery, g.evPlatform)), lines = Q.linesOf(s);
    const lastSale = g.sales.length ? g.sales[g.sales.length - 1] : null, lb = Q.lifeBar(s, g), ending = g.status === 'ending';
    // 5.0.0 어두운 무대: 왼쪽 위 이름·차급·세대·출시 연도·상태, 오른쪽 위 수치 카드, 아래 행동 단추 4개(가격·광고·판매 분석은 무대 아래 칸으로 내려간다)
    isShow = true; void gi;
    const np0 = Q.nameplateOf(s, g.id)!, fc0 = elig(Q.fullChangeEligibility(s, np0.id)), isDeriv = np0.baseOf !== undefined, shr = Q.myCellShare(s, g.body);
    const stLine = ending ? '이번 달 말에 단종됩니다' : `나온 지 ${ageText(g).replace(/ 지남$/, '')}${fc0.ok && !isDeriv ? ' · 세대교체할 수 있습니다' : g.lostSales >= 1 ? ' · 주문이 생산을 넘습니다' : ''}`;
    const ovh = `<div class="ov tl show-h"><div class="eyebrow"><i></i>${esc(bodyById(g.body).name)} · ${g.number}세대 · ${genYear(g)}년 출시 · ${ending ? '이번 달 말 단종' : '판매 중'}${lines >= 2 ? ` · 생산 라인 <span class="lines">${gens.length}/${lines}</span>` : ''}</div>
      <div class="model">${esc(name)}<small>${editionName(g)}</small><button class="btn rn-btn" data-act="renameOpen" data-id="${np0.id}">이름 변경</button><button class="btn rn-btn" data-act="phOpen">사진 모드</button></div>
      <div class="show-st">${esc(stLine)}${msTag(g)}</div><div class="spec">${derivNow(g).text ? `${esc(derivNow(g).text)}${derivNow(g).gone ? ib('term:바탕 차 단종') : ''} · ` : ''}${esc(specLine(g.body, g.powertrain, e.tier, g.segment))} · ${esc(paintName(e.color))}</div><div class="spec when">${esc(launchWhen(g))}</div></div>
      <aside class="ov show-k" aria-label="이 차의 수치"><div class="sk-rv"><b>${score(g.reviewAvg)}</b><small>평론</small></div><div class="sk-g"><div><small>지난달</small><b>${lastSale === null ? '—' : `${qty(lastSale)}대`}</b></div><div><small>대당 이익</small><b>${esc(money(Q.generationUnitProfit(g, s), true))}</b></div><div><small>차급 점유</small><b>${Math.round(shr * 100)}%</b></div><div><small>가격</small><b>${num(e.price)}만원</b></div></div></aside>
      <div class="ov show-a" role="group" aria-label="이 차로 할 일">${isDeriv ? `<button class="sa-main" data-act="carJump" data-v="next">다음 세대(파생)</button>` : `<button class="sa-main" data-act="showFull" data-id="${np0.id}" ${fc0.ok ? '' : `aria-disabled="true" title="${esc(fc0.reason ?? '')}"`}>세대교체 기획</button>`}<button data-act="carJump" data-v="price">가격·광고</button><button data-act="showCmp" data-id="${g.id}">경쟁 차와 비교</button><button data-act="carJump" data-v="fac">판매 분석</button></div>`;
    const sales = g.sales.slice(-12), mx = Math.max(1, ...sales);
    const chart = sales.length ? `<svg class="mini" viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="최근 월별 판매">${sales.map((v, i) => { const w = 300 / 12, h = (v / mx) * 56; return `<rect x="${(i * w + 2).toFixed(1)}" y="${(60 - h).toFixed(1)}" width="${(w - 4).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" class="${i === sales.length - 1 ? 'b-now' : 'b-ink'}"/>`; }).join('')}</svg>` : '';
    // 0.9.0 핵심 수치 4개(지난달 판매·대당 이익·수명·평론)는 무대 아래 띠에, 패널의 성적 카드는 누적·월 이익·판매 그래프·조언
    const gup = Q.generationUnitProfit(g, s), gmp = carMonthProfit(g);
    const keys = `<div class="key"><small>지난달 판매</small><b>${lastSale === null ? '—' : `${qty(lastSale)}<span>대</span>`}</b></div><div class="key"><small>대당 이익${ib('term:대당 이익')}</small><b class="${gup >= 0 ? 'pos' : 'neg'}">${unitSmall(money(gup, true))}</b></div>
      <div class="key key-life"><small>수명${ib('term:수명')}</small><div class="life" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(lb * 100)}" aria-label="수명"><u style="width:${(lb * 100).toFixed(1)}%"></u></div><b>${Math.round(lb * 100)}<span>%</span></b></div>
      <div class="key key-rv">${ring(g.reviewAvg)}<div><small>평론 평균${ib('term:평론 평균')}</small><b>${score(g.reviewAvg)}${g.masterpiece ? '<span>명차</span>' : ''}${g.opus ? `<span class="opus-chip">수작</span>` : ''}${g.awards?.length ? `<span class="aw-chip">수상 ${g.awards.length}</span>` : ''}</b></div></div>`;
    const card1 = `<div class="card perf-card"><p class="lbl">이 차의 성적</p><p class="hint launch-when" style="margin:-4px 0 4px">${launchWhen(g)}${rmGenLine(g)}</p><p class="hint eq-line" style="margin:0 0 10px">${esc(EQ.equipLine(edEquip(e)))}${(() => { const ei = genEquipInfo(g); return ei.legacy ? `<br><span class="eq-legacy">${esc(ei.legacyText)}</span>` : ei.totals.missingExpected.length ? `<br><span class="why">장비 기대 미달: ${esc(ei.totals.missingExpected.join('·'))}</span>` : ''; })()}</p>${evLine(g)}<div class="kpis">${kpi('누적 판매', `${qty(g.totalSold)}<span>대</span>`)}${kpi('지난달 월 이익', money(gmp, true), gmp >= 0 ? 'pos' : 'neg')}</div>
      ${chart ? `<p class="lbl" style="margin-top:12px">최근 판매(달마다)</p>${chart}` : ''}
      <p class="hint">수명은 출시 뒤 시간이 지날수록 줄고, 줄수록 판매가 줄어듭니다.</p>${genWorldCard(g)}
      <button class="btn rv-cmp-btn" data-act="rivalCmp" data-id="${g.id}" style="width:100%;margin-top:8px">같은 차급의 경쟁 차와 비교</button>
      ${g.awards?.length ? `<p class="hint aw-line" style="margin-top:8px"><b>수상${ib('term:시상식')}</b> ${g.awards.map(esc).join(' · ')}${(g.awardUntil ?? -1) > monthOf(s.week) ? ` <small>(판매 +${Math.round(config.rivalry.awards.salesBoost * 100)}%, ${(g.awardUntil ?? 0) - monthOf(s.week)}개월 남음)</small>` : ''}</p>` : ''}
      ${(() => { const w = Q.activeWar(s); if (!w || w.body !== g.body) return ''; const rn = s.rivals.find((r) => r.id === w.rivalId)?.name ?? ''; return `<div class="warnbox ev-line" style="margin-top:8px">가격 전쟁${ib('term:가격 전쟁')}: ${esc(rn)}${josa(rn, '이/가')} 이 차급 가격을 ${Math.round(w.cut * 100)}% 내렸습니다(${w.until - monthOf(s.week)}개월 남음). ${w.follow ? `나도 따라 내려 이 차는 ${num(Math.round(e.price * (1 - w.cut)))}만원에 팔리고, 끝나면 ${num(e.price)}만원으로 돌아갑니다.` : w.follow === false ? '가격을 지키고 있습니다. 그동안 판매가 조금 줄어듭니다.' : '답을 기다리고 있습니다.'}</div>`; })()}
      ${unvLine(g)}${adviceLine(g)}${orderLine(g)}${Q.eventImpactOn(s, g.id).map((t) => `<div class="warnbox ev-line" style="margin-top:8px">${esc(t)}</div>`).join('')}</div>`;
    const gn = Q.priceForecast(s, g.id, price) ?? 0, gpr = monthProfit(gn, up, g.marketing);
    const card2 = ending ? '' : `<div class="card price-card"><p class="lbl">판매 가격</p>${priceBlock('gprice', { price, body: g.body, up, sales: `약 ${num(gn)}<span>대</span>`, profit: money(gpr, true), pcls: gpr >= 0 ? 'pos' : 'neg', gen: g.id })}
      <p class="hint px-note">이번 달 어림입니다(공장 한도 ${num(Q.capacityOf(s))}대). 월 이익은 광고비를 빼고 직원 월급·유지비는 넣지 않은 값입니다.</p>
      <div class="row" id="gprice-apply" data-live style="margin-top:8px"><button class="btn ink" data-act="setPrice" data-id="${g.id}" ${price === e.price ? 'disabled' : ''}>가격 바꾸기</button><span class="hint">지금 가격 ${num(e.price)}만원 · 다음 결산부터 반영</span></div>${bestRow('gprice', `g${g.id}`, price, ` data-id="${g.id}"`)}${policyBox(g)}
      <hr><p class="lbl">광고${ib('term:광고')} · 매달 광고비가 듭니다</p><div class="seg">${MARKETING.map((m, i) => `<button data-act="setMk" data-id="${g.id}" data-v="${i}" aria-pressed="${g.marketing === i}">${m}<small>${i ? money(config.awareness.marketingCost[i]) : '0원'}</small></button>`).join('')}</div></div>`;
    const np = Q.nameplateOf(s, g.id)!, fl = elig(Q.faceliftEligibility(s, g.id)), fc = elig(Q.fullChangeEligibility(s, np.id)), rf = Q.retrofitInfo(s, g.id);
    // 1.3.0 파생 차종: 풀체인지 자리는 "다음 세대(파생)"(바탕 차의 지금 세대로 다시 만든다). 바탕 차에는 [파생 모델]
    const bnp = np.baseOf !== undefined ? s.nameplates.find((x) => x.id === np.baseOf) : undefined, bg = bnp?.generations.at(-1), busy = busyReason();
    const dn = (() => { if (!bnp) return null; if (!bg || bg.status !== 'onSale') return { ok: false, reason: `바탕 차 「${bnp.name}」${josa(bnp.name, '이/가')} 판매 중이 아닙니다. 파생의 다음 세대는 바탕 차의 판매 중 세대로만 만듭니다(바탕 차가 풀체인지로 새 세대를 내면 다시 됩니다). 페이스리프트·가격·광고는 그대로 됩니다.` }; const o = Q.derivativeOptions(s, bg.id).find((x) => x.id === np.variant); return busy && o?.ok ? { ok: false, reason: busy } : { ok: !!o?.ok, reason: o?.reason ?? null }; })();
    const blk = Q.planEntries(s).blockedBy, why = (k: string, e: { ok: boolean; reason: string | null }) => e.ok || e.reason === blk ? '' : `<p class="note why" data-for="${k === '페이스리프트' ? 'lift' : 'full'}">${k}: ${esc(e.reason ?? '')}</p>`; // 규제로 막힌 이유는 아래 한 번만
    const rfNames = rf.options.map((o) => esc(optionById(o).name)).join('·');
    const card3 = `<div class="card next-step"><p class="lbl">이 차의 다음 단계 <span class="lblterms">페이스리프트${ib('term:페이스리프트')} 풀체인지${ib('term:풀체인지')}</span></p><div class="row"><button class="btn" data-act="goLift" data-id="${g.id}" ${fl.ok ? '' : 'disabled'}>페이스리프트</button>${dn ? `<button class="btn" data-act="goDerive" data-id="${bg?.id ?? -1}" data-v="${np.variant}" ${dn.ok ? '' : 'disabled'}>다음 세대(파생)</button>` : `<button class="btn" data-act="goFull" data-id="${np.id}" ${fc.ok ? '' : 'disabled'}>풀체인지</button><button class="btn" data-act="goDerive" data-id="${g.id}" ${g.status === 'onSale' && !busy ? '' : 'disabled'}>파생 모델</button>`}${ib('term:파생 모델')}</div>
      ${why('페이스리프트', fl)}${dn ? why('다음 세대(파생)', dn) : why('풀체인지', fc)}${blk ? `<div class="warnbox reg-block" style="margin-top:10px">${esc(blk)}<button class="btn" data-act="goCo" data-v="research" style="width:100%;margin-top:8px">연구 화면</button></div>` : ''}
      ${rf.needed ? `<hr><div class="retrofit"><p class="lbl">의무 장비${ib('term:유예 기간')}</p><p class="hint">규제로 의무가 된 <b>${rfNames}</b>${josa(rfNames, '을/를')} 판매 중인 이 차에 넣습니다. 한 번에 ${money(rf.cost)}, 대당 원가 +${num(rf.unitCostAdd)}만원.</p><button class="btn ink" data-act="retrofit" data-id="${g.id}" ${rf.ok ? '' : 'disabled'} style="width:100%;margin-top:8px">의무 장비 넣기</button>${rf.ok || rf.reason === blk ? '' : `<p class="note why">${esc(rf.reason ?? '')}</p>`}</div>` : ''}
      <hr><div class="toggle ga-one"><span>세대교체 위임${ib('term:세대교체 위임')}<small>${esc(gaLine(gaCar(np.id)))}</small></span><span class="ga-btns">${gaLaunchBtn(np.id)}${gaBtn(np.id)}</span></div>${!gaInfo().available && !gaCar(np.id)?.on ? `<p class="note why">${esc(gaInfo().whyNot ?? '')}</p>` : ''}
      ${I.rescueBlock(s, g.id)}
      <hr><button class="btn danger" data-act="discontinue" data-id="${g.id}" ${ending ? 'disabled' : ''} aria-expanded="${discAsk === g.id}" style="width:100%">${ending ? '이번 달 말에 단종됩니다' : '단종하기'}</button>${discBox(g)}</div>`;
    const planCard = canPlan() ? `<div class="card"><p class="lbl">다음 차</p><p class="hint">판매하는 동안 다음 차를 미리 개발할 수 있습니다. ${Q.hasFreeLine(s) ? `생산 라인이 ${lines - gens.length}개 비어 있어 새 차를 함께 팔 수 있습니다.` : `생산 라인 ${lines}개가 모두 차 있어, 새 차를 내려면 지금 차를 단종하거나 공장을 증설해야 합니다.`}</p><button class="go dark" data-act="plan">신차 기획</button></div>` : '';
    // 0.9.0 넓어진 패널은 두 칸: 왼쪽 가격 카드 + 판매 요인(접힘), 오른쪽 성적 + 이 차의 손익(접힘)·다음 단계(태블릿 가로에서 가격과 성적이 스크롤 없이 함께 보이게)
    const F = Q.salesFactors(s, g.id), P = Q.modelPnL(s, g.id);
    const fac = competeCard(g) + (F ? fold('fac', '판매 요인', esc(F.summary ?? '판매를 크게 깎거나 올리는 요인이 없습니다'), I.factorsCard(s, g.id)) : '');
    const H = Q.pnlHistory(s, g.id), B = Q.genBuyers(g), pc = (x: number) => Math.round(x * 100);
    const buy = fold('buy', `구매층${ib('term:구매층')}`, B && B.last.length ? esc(B.last.slice(0, 3).map((x) => `${segName(x.seg)} ${pc(x.share)}%`).join(' · ')) : '7.7.0부터 기록',
      B && (B.last.length || B.tot.length) ? `<div class="card buyers-card">${B.last.length ? `<p class="lbl buy-h">지난달 <small class="hint">국내 ${num(g.sales.at(-1) ?? 0)}대</small></p>${buyBar(B.last)}` : ''}${B.tot.length ? `<p class="lbl" style="margin-top:10px">누적 <small class="hint">${esc(Q.monthLabel(B.since))}부터 국내 ${num(B.totalUnits)}대</small></p>${buyBar(B.tot)}` : ''}<p class="note">차는 모든 고객층에 팔립니다. 겨냥 고객층 ${esc(segName(g.segment))}${g.segment2 ? `, 보조 겨냥 ${esc(segName(g.segment2))}` : ''}에서는 더 잘 알려집니다.</p></div>`
        : `<div class="card buyers-card"><p class="hint">이 차의 고객층별 판매는 7.7.0부터 기록합니다. 다음 결산부터 보입니다.</p></div>`); // 7.7.0
    const pnl = buy + (P ? fold('pnl', '이 차의 손익', `개발비 뺀 이익 <b class="${P.net >= 0 ? 'pos' : 'neg'}">${money(P.net, true)}</b>${P.recovered ? ' · 회수함' : ''}${H && H.breakeven !== null ? ` · 본전 ${esc(Q.monthLabel(H.breakeven))}` : H?.eta ? ` · 본전 예상 ${esc(Q.monthLabel(H.eta))}` : ''}`, (I.historyCard(s, g.id, I.pnlDetail(s, g.id)) || I.pnlCard(s, g.id))) : '')
      + fold('crit', '평론가 시승기', `평론 평균 ${score(g.reviewAvg)}`, critiqueList(g.id)) + (g.wins?.length ? fold('wins', '직원 성과', `개발 중 ${g.wins.length}건`, winsList(g.wins)) : ''); // 1.3.0
    // 키 큰 화면(1366×1024 등): 성적 카드(판매 그래프·조언)를 무대 아래로 옮겨 무대를 차에 맞는 비율로 줄이고 오른쪽 칸 스크롤을 줄인다
    const t = false && tallStage(), c1 = t ? '' : card1; // 5.0.0 무대가 화면 높이를 다 쓰고 아래 칸은 스크롤이라 성적 카드는 패널에
    const c1x = c1 + cheatCar(g); // 7.2.0 치트
    return { ov: ovh, panel: card2 ? pcols(card2 + fac, c1x + pnl + card3 + devCard + planCard + subCarsCard()) : c1x + fac + pnl + card3 + devCard + planCard + subCarsCard(), look: genLook(g), keys: keys + (t ? `<div class="key-more">${card1}</div>` : '') };
  }

  // ----- 7.2.0 라인업 로드맵(차 탭 구역): 계획 항목·연표·개발 시작 연결. 상태는 sim(roadmap 명령), 입력 중인 값만 화면에 -----
  type RmForm = { id: number | null; kind: RoadmapItem['kind']; name: string; np: string; body: string; year: string; memo: string; sub: string; mute: boolean };
  const rmBlank = (): RmForm => ({ id: null, kind: 'new', name: '', np: '', body: '', year: '', memo: '', sub: '', mute: false });
  let rmForm: RmForm = rmBlank();
  const RM_KIND: Record<RoadmapItem['kind'], string> = { new: '새 차종', next: '다음 세대', deriv: '파생 모델' };
  const RM_ST = { plan: '계획', dev: '개발 중', done: '출시', gone: '대상 없음' } as const;
  const brandSubs = () => (game!.state.subs ?? []).filter((x) => isBrandK(x.kind));
  const rmSideLine = (): string => { const s = game!.state, L = rmList(s), p = L.filter((x) => rmStatus(s, x) === 'plan').length, d = L.filter((x) => rmStatus(s, x) === 'dev').length; return L.length ? `계획 ${p}건${d ? ` · 개발 중 ${d}건` : ''}` : '앞으로 낼 차 계획'; };
  const rmBrand = (it: RoadmapItem): string => it.sub === undefined ? '' : game!.state.subs?.find((x) => x.id === it.sub)?.name ?? '매각한 브랜드';
  /** 그 항목의 차급(정한 것, 다음 세대는 지금 세대의 차급) */
  const rmBody = (it: RoadmapItem): string => it.body ?? (it.kind === 'next' ? game!.state.nameplates.find((n) => n.id === it.np)?.generations.at(-1)?.body ?? '' : '');
  const bodyOpen = (b: string) => Q.bodiesAt(game!.state).some((x) => x.id === b);
  /** 개발 시작 화면의 '로드맵에서 고르기': 그 브랜드(없으면 본사)의 아직 시작하지 않은 새 차종(파생 화면은 파생) 계획 */
  function rmPicker(sub: number | undefined, act: string, cur: string, kind: 'new' | 'deriv' = 'new'): string {
    const s = game!.state, L = rmList(s).filter((x) => x.sub === sub && (sub !== undefined || (kind === 'deriv' ? x.kind === 'deriv' : x.kind !== 'next')) && rmStatus(s, x) === 'plan');
    if (!L.length) return '';
    return `<div class="rm-pick"><p class="lbl">로드맵에서 고르기</p><div class="rm-chips">${L.map((x) => `<button class="btn" data-act="${act}" data-id="${x.id}" aria-pressed="${cur === x.name}">${esc(x.name)}<small>${x.year ? `${x.year}년` : '연도 미정'}${x.body ? ` · ${esc(bodyById(x.body).name)}` : ''}</small></button>`).join('')}</div></div>`;
  }
  // ----- 7.6.0 차 이름 묶음: 주제를 고르면 이름 단추, 누르면 이름 칸에(펼치는 구역, 창 아님). 판매·평론과 무관 -----
  let npOpen = false, npTheme = '', npLetter = NM.LETTERS.set[0];
  const fitText = (fit: string[]) => (fit.length ? fit.map((b) => bodyById(b).name).join('·') : '어느 차에나');
  function namePick(target: 'rm' | 'plan' | 'deriv', cur: string, body: string, self = ''): string {
    if (!npOpen) return `<button class="btn np-open" data-act="npOpen" aria-expanded="false">이름 묶음에서 고르기</button>`;
    const s = game!.state, themes: [string, string][] = [...NM.NAME_THEMES.map((t): [string, string] => [t.id, t.name]), [NM.LETTER_THEME, '문자+숫자']];
    const chips = `<div class="s-chips np-themes" role="group" aria-label="이름 주제">${themes.map(([k, n]) => `<button class="s-chip" data-act="npTheme" data-v="${k}" aria-pressed="${npTheme === k}">${esc(n)}</button>`).join('')}</div>`;
    const nb = (n: string, sub: string, good: boolean) => `<button class="btn np-nm${good ? ' good' : ''}" data-act="npName" data-t="${target}" data-v="${esc(n)}" aria-pressed="${cur === n}"><b>${esc(n)}</b><small>${esc(sub)}</small></button>`;
    let list = '';
    if (npTheme === NM.LETTER_THEME) {
      const ns = NM.letterNames(s, npLetter, body, self);
      list = `<div class="s-chips np-letters" role="group" aria-label="글자">${NM.LETTERS.set.map((L) => `<button class="s-chip" data-act="npLetter" data-v="${L}" aria-pressed="${npLetter === L}">${L}</button>`).join('')}</div>
        <div class="np-names">${ns.map((n) => nb(n, body ? bodyById(body).name : fitText(NM.nameOrigin(n)!.fit), !!body)).join('') || '<p class="hint">쓸 수 있는 이름이 없습니다.</p>'}</div>
        <p class="note">${body ? `${esc(bodyById(body).name)}에 맞는 숫자부터 보입니다.` : '차급을 정하면 그 차급 숫자부터 보입니다.'} 숫자가 클수록 큰 차(경차 1 … 대형 9). 실제 차 이름과 같은 조합은 뺐습니다.</p>`;
    } else if (npTheme) {
      const ns = NM.themeNames(s, npTheme, body, self);
      list = `<div class="np-names">${ns.map((x) => nb(x.n, fitText(x.fit), x.good)).join('') || '<p class="hint">쓸 수 있는 이름이 없습니다.</p>'}</div>${body ? `<p class="note">${esc(bodyById(body).name)}에 어울리는 이름이 먼저 보입니다(노란 테두리).</p>` : ''}`;
    }
    const o = cur ? NM.nameOrigin(cur) : null;
    const from = o ? `<p class="np-from"><b>${esc(cur)}</b> · ${esc(o.from)} · 어울리는 차: ${esc(fitText(o.fit))}</p>` : '';
    return `<div class="npk"><div class="np-h"><p class="lbl">이름 묶음</p><button class="btn" data-act="npOpen" aria-expanded="true">접기</button></div>${chips}${list}${from}<p class="note">누르면 이름 칸에 들어갑니다(고쳐 쓸 수 있습니다). 이미 쓰는 이름(내 차·개발 중·계획·자회사·경쟁사)은 보이지 않습니다. 이름은 판매·평론에 영향을 주지 않습니다.</p></div>`;
  }
  /** 풀체인지 기획 화면: 이어질 다음 세대 계획 한 줄 */
  const rmNextLine = (npId: number): string => { const s = game!.state, it = rmList(s).find((x) => x.kind === 'next' && x.np === npId && x.sub === undefined && rmStatus(s, x) === 'plan'); return it ? `<p class="hint rm-link">로드맵의 다음 세대 계획(${it.year ? `${it.year}년` : '연도 미정'}${it.memo ? ` · ${esc(it.memo)}` : ''})과 연결됩니다.</p>` : ''; };
  const rmGenLine = (g: Generation): string => { const it = rmOfGen(game!.state, g.id); return it ? ` · 로드맵에서 계획(${it.made}년)` : ''; };
  /** 연표 한 칸(막대) */
  interface RmBar { row: string; a: number; b: number; label: string; cls: 'sell' | 'dev' | 'plan'; mark?: number; tip: string }
  function rmBars(): { bars: RmBar[]; undated: RoadmapItem[] } {
    const s = game!.state, life = config.genAuto.fullChangeAt / 12, now = s.week / config.time.weeksPerMonth / 12 + config.time.startYear, bars: RmBar[] = [], undated: RoadmapItem[] = [];
    for (const g of sellingGens(s)) {
      const a = g.launchMonth / 12 + config.time.startYear, b = g.status === 'ending' ? now : Math.max(now, a + life), nm = nameOf(g);
      bars.push({ row: g.body, a, b, label: `${nm} ${g.number}세대`, cls: 'sell', mark: a + config.lifecycle.fullChange.afterMonths / 12, tip: `「${nm}」 ${g.number}세대 · ${genYear(g)}년 출시 · 풀체인지 가능 ${Math.floor(a + config.lifecycle.fullChange.afterMonths / 12)}년 · 교체 예상 ${Math.floor(a + life)}년(위임 기준)` });
    }
    for (const p of s.projects) if (p.kind === 'new' || p.kind === 'fullchange' || p.kind === 'derivative') {
      const left = p.waiting ? 0 : Math.max(0, p.designWeeks - p.weeksDone) + Math.max(0, config.dev.minTestWeeks - p.testWeeks), a = now + left / 48;
      bars.push({ row: p.body, a, b: a + life, label: `${p.name} 개발 중`, cls: 'dev', tip: `「${p.name}」 ${KIND_WORD[p.kind]} 개발 중 · 빠르면 ${Math.floor(a)}년 출시` });
    }
    for (const it of rmList(s)) {
      if (rmStatus(s, it) !== 'plan') continue;
      if (it.year === undefined) { undated.push(it); continue; }
      const nm = rmName(s, it), br = rmBrand(it);
      bars.push({ row: rmBody(it), a: it.year, b: it.year + life, label: `${nm}${it.kind === 'next' ? ' 다음 세대' : ''}`, cls: 'plan', tip: `계획 · 「${nm}」 ${RM_KIND[it.kind]}${br ? ` · ${br}` : ''} · ${it.year}년 목표${it.memo ? ` · ${it.memo}` : ''}` });
    }
    return { bars, undated };
  }
  function rmTimeline(): string {
    const s = game!.state, R = config.roadmap, y = yearOf(s.week), y0 = y - R.past, y1 = y0 + R.span, { bars, undated } = rmBars();
    const pos = (v: number) => ((Math.min(y1, Math.max(y0, v)) - y0) / R.span) * 100;
    const rows = [...new Set(bars.map((b) => b.row))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : BODIES.findIndex((x) => x.id === a) - BODIES.findIndex((x) => x.id === b)));
    const ticks = Array.from({ length: R.span + 1 }, (_, i) => y0 + i);
    const head = `<div class="rm-row rm-head"><span class="rm-lab"></span><div class="rm-track">${ticks.map((t) => `<span class="rm-tick${t === y ? ' now' : ''}" style="left:${pos(t)}%">${t % 5 === 0 || t === y ? t : ''}</span>`).join('')}</div></div>`;
    const body = rows.map((r) => {
      const xs = bars.filter((b) => b.row === r && b.b > y0 && b.a < y1).sort((a, b) => a.a - b.a), lanes: number[] = [];
      const placed = xs.map((b) => { let l = lanes.findIndex((end) => end <= b.a + 1e-9); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = b.b; return { b, l }; });
      const gap = r !== '' && !xs.some((b) => b.a <= y + 1 && b.b >= y + 1) ? ' gap' : ''; // 내년에 이 차급의 차가 없다
      return `<div class="rm-row${gap}" style="--lanes:${Math.max(1, lanes.length)}"><span class="rm-lab">${r ? esc(bodyById(r).name) : '차급 미정'}${r && !bodyOpen(r) ? '<small>아직 열리지 않음</small>' : ''}</span><div class="rm-track">${ticks.map((t) => `<i class="rm-grid${t === y ? ' now' : ''}" style="left:${pos(t)}%"></i>`).join('')}
        ${placed.map(({ b, l }) => `<span class="rm-bar ${b.cls}" style="left:${pos(b.a)}%;width:${Math.max(1.2, pos(b.b) - pos(b.a))}%;top:${l * 30 + 4}px" title="${esc(b.tip)}">${esc(b.label)}${b.mark !== undefined && b.mark > y0 && b.mark < y1 ? `<em class="rm-mark" style="left:${((b.mark - Math.max(y0, b.a)) / Math.max(0.01, Math.min(y1, b.b) - Math.max(y0, b.a))) * 100}%" aria-hidden="true"></em>` : ''}</span>`).join('')}</div></div>`;
    }).join('');
    // 세로 화면: 연도별 묶음
    const ev = new Map<number, string[]>(), add = (yr: number, t: string) => { if (yr >= y && yr <= y1) { const k = Math.floor(yr); ev.set(k, [...(ev.get(k) ?? []), t]); } };
    for (const b of bars) {
      if (b.cls === 'sell') { if (b.mark !== undefined) add(b.mark, `<b>${esc(b.label)}</b> 풀체인지 가능`); add(b.b, `<b>${esc(b.label)}</b> 교체 예상`); }
      else add(b.a, `<b>${esc(b.label.replace(/ 개발 중$/, ''))}</b> ${b.cls === 'dev' ? '출시 예정(개발 중)' : '계획'}${b.row ? ` · ${esc(bodyById(b.row).name)}` : ''}`);
    }
    const ylist = [...ev.keys()].sort((a, b) => a - b).map((k) => `<div class="rm-yr"><p class="lbl">${k}년${k === y ? ' · 올해' : ''}</p><ul>${ev.get(k)!.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('');
    const und = undated.length ? `<p class="hint rm-und">연도 미정: ${undated.map((x) => `「${esc(rmName(s, x))}」${x.kind === 'next' ? ' 다음 세대' : ''}`).join(' · ')}</p>` : '';
    const empty = !bars.length ? '<p class="hint">판매 중인 차와 계획이 없습니다. 아래에서 계획을 적으면 연표에 나옵니다.</p>' : '';
    return `<div class="card rm-tlc"><p class="lbl">연표 · ${y0}~${y1}년</p>${empty}${bars.length ? `<div class="rm-tl" role="img" aria-label="차급별 연표">${head}${body}</div><div class="rm-yl">${ylist || '<p class="hint">올해부터 표시할 일이 없습니다.</p>'}</div>` : ''}
      <p class="hint rm-legend"><span class="rm-bar sell">판매 중</span><span class="rm-bar dev">개발 중</span><span class="rm-bar plan">계획</span> ${ib('rm:tl', '연표 읽는 법')}</p>${und}${cheatWeak()}</div>`;
  }
  function rmItemRow(it: RoadmapItem): string {
    const s = game!.state, st = rmStatus(s, it), nm = rmName(s, it), b = rmBody(it), br = rmBrand(it), g = it.gen !== undefined ? Q.generationById(s, it.gen) : undefined;
    const ga = it.kind === 'next' && it.np !== undefined && gaCar(it.np)?.on;
    const info = [RM_KIND[it.kind], br, b ? `${bodyById(b).name}${bodyOpen(b) ? '' : '(아직 열리지 않음)'}` : '차급 미정', it.year ? `${it.year}년 목표` : '연도 미정', it.kind === 'deriv' && it.np !== undefined ? `바탕 「${s.nameplates.find((n) => n.id === it.np)?.name ?? ''}」` : '', it.mute ? '알림 끔' : ''].filter(Boolean).join(' · ');
    const stTxt = st === 'done' && g ? `출시 ${genYear(g)}년` : RM_ST[st];
    const late = st === 'plan' && it.year !== undefined && it.year <= yearOf(s.week);
    const go = st === 'plan' ? `<button class="btn ink" data-act="rmGo" data-id="${it.id}">${it.sub !== undefined ? '브랜드 개발 화면으로' : '이 차 개발 시작'}</button>` : '';
    return `<div class="rm-it${rmForm.id === it.id ? ' on' : ''}" data-id="${it.id}"><div class="rm-it-h"><b>${esc(nm)}${it.kind === 'next' ? ' <small>다음 세대</small>' : ''}</b><span class="rm-st st-${st}${late ? ' late' : ''}">${stTxt}${late ? ' · 목표 연도 지남' : ''}</span></div>
      <p class="hint">${esc(info)}</p>${it.memo ? `<p class="rm-memo">${esc(it.memo)}</p>` : ''}${ga && st === 'plan' ? '<p class="note">위임 중인 차종은 위임이 정한 시기에 교체됩니다. 교체가 시작되면 이 계획에 연결됩니다.</p>' : ''}
      <div class="row rm-acts">${go}<button class="btn" data-act="rmEdit" data-id="${it.id}">고치기</button><button class="btn" data-act="rmMove" data-id="${it.id}" data-v="-1" aria-label="위로">▲</button><button class="btn" data-act="rmMove" data-id="${it.id}" data-v="1" aria-label="아래로">▼</button><button class="btn danger" data-act="rmDel" data-id="${it.id}">지우기</button></div></div>`;
  }
  function rmFormCard(): string {
    const s = game!.state, f = rmForm, y = yearOf(s.week), R = config.roadmap, it = f.id !== null ? s.roadmap?.items.find((x) => x.id === f.id) : undefined, locked = !!it && rmStatus(s, it) !== 'plan';
    const nps = s.nameplates.filter((n) => n.generations.length), subs = brandSubs();
    const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
    const kinds = (Object.keys(RM_KIND) as RoadmapItem['kind'][]).map((k) => `<button data-act="rmKind" data-v="${k}" aria-pressed="${f.kind === k}" ${locked || (k !== 'new' && f.sub) ? 'disabled' : ''}>${RM_KIND[k]}</button>`).join('');
    const brand = f.kind === 'new' && subs.length ? `<p class="lbl">브랜드</p><div class="seg rm-brand" role="group" aria-label="브랜드"><button data-act="rmSub" data-v="" aria-pressed="${!f.sub}" ${locked ? 'disabled' : ''}>본사</button>${subs.map((x) => `<button data-act="rmSub" data-v="${x.id}" aria-pressed="${f.sub === String(x.id)}" ${locked ? 'disabled' : ''}>${esc(x.name)}</button>`).join('')}</div>` : '';
    const np = f.kind === 'next' ? `<label class="lbl" for="rm-np">차종</label><select id="rm-np" data-rm="np" ${locked ? 'disabled' : ''}>${opt('', '고르세요', f.np)}${nps.map((n) => opt(String(n.id), `${n.name} (${n.generations.at(-1)!.number}세대${n.generations.at(-1)!.status === 'discontinued' ? ', 단종' : ''})`, f.np)).join('')}</select><p class="note">세대교체 때 이름은 차종 이름을 그대로 잇습니다(이름은 출시 뒤 차 화면에서 바꿉니다).</p>`
      : f.kind === 'deriv' ? `<label class="lbl" for="rm-np">바탕 차종(선택)</label><select id="rm-np" data-rm="np">${opt('', '정하지 않음', f.np)}${nps.filter((n) => n.baseOf === undefined).map((n) => opt(String(n.id), n.name, f.np)).join('')}</select>` : '';
    const name = f.kind === 'next' ? '' : `<label class="lbl" for="rm-name">이름</label><input class="namein" id="rm-name" type="text" maxlength="${config.nameMax}" value="${esc(f.name)}" autocomplete="off" ${locked ? 'disabled' : ''}>${locked ? '' : namePick('rm', f.name.trim(), f.body, it?.name ?? '')}`;
    const body = `<label class="lbl" for="rm-body">차급(선택)</label><select id="rm-body" data-rm="body">${opt('', '정하지 않음', f.body)}${BODIES.map((b) => opt(b.id, `${b.name}${bodyOpen(b.id) ? '' : ' (아직 열리지 않음)'}`, f.body)).join('')}</select>`;
    const years = Array.from({ length: R.yearsAhead + 1 }, (_, i) => y + i), cy = f.year && !years.includes(Number(f.year)) ? [Number(f.year)] : [];
    const year = `<label class="lbl" for="rm-year">목표 출시 연도(선택)</label><select id="rm-year" data-rm="year">${opt('', '정하지 않음', f.year)}${[...cy, ...years].map((v) => opt(String(v), `${v}년`, f.year)).join('')}</select>`;
    const memo = `<label class="lbl" for="rm-memo">메모(선택)</label><input class="namein" id="rm-memo" type="text" maxlength="${R.memoMax}" value="${esc(f.memo)}" autocomplete="off">`;
    const full = (s.roadmap?.items.length ?? 0) >= R.max && f.id === null;
    return `<div class="card rm-form"><p class="lbl">${f.id === null ? '계획 추가' : '계획 고치기'}</p><div class="seg rm-kind" role="group" aria-label="종류">${kinds}</div>${brand}<div class="rm-fields">${np}${name}${body}${year}${memo}</div>
      <label class="chk rm-mute"><input type="checkbox" data-rm="mute" ${f.mute ? 'checked' : ''}> 목표 연도 알림 끄기</label>${locked ? '<p class="note">개발을 시작한 항목은 차급·목표 연도·메모만 고칠 수 있습니다.</p>' : ''}
      <div class="row" style="margin-top:10px">${f.id !== null ? '<button class="btn" data-act="rmCancel">그만두기</button>' : ''}<button class="btn ink" data-act="rmSave" ${full ? 'disabled' : ''}>${f.id === null ? '로드맵에 넣기' : '고친 내용 저장'}</button></div>
      ${full ? `<p class="note">항목은 ${R.max}개까지 적을 수 있습니다.</p>` : `<p class="note">항목 ${s.roadmap?.items.length ?? 0}/${R.max}개. 계획은 돈·판매·평판에 영향을 주지 않습니다.</p>`}</div>`;
  }
  function roadmapView(): View {
    const s = game!.state, L = rmList(s);
    const list = `<div class="card rm-list"><p class="lbl">계획 ${L.length}건${s.roadmap?.manual ? ' · 직접 정한 순서' : ' · 목표 연도순'}</p>${L.length ? L.map(rmItemRow).join('') : '<p class="hint">아직 계획이 없습니다.</p>'}${s.roadmap?.manual ? '<button class="btn" data-act="rmSort" style="width:100%;margin-top:8px">목표 연도순으로 정렬</button>' : ''}</div>`;
    return { ov: '', panel: `<div class="rm-wrap">${rmTimeline()}${pcols(list, rmFormCard())}</div>`, look: undefined };
  }
  /** 고치기·추가 칸의 값 → 명령 필드 */
  const rmFields = () => { const f = rmForm; return { kind: f.kind, name: f.name, ...(f.np ? { np: Number(f.np) } : {}), ...(f.body ? { body: f.body } : {}), ...(f.year ? { year: Number(f.year) } : {}), ...(f.memo.trim() ? { memo: f.memo } : {}), ...(f.sub ? { sub: Number(f.sub) } : {}), ...(f.mute ? { mute: true as const } : {}) }; };

  // ----- 7.2.0 치트 '잘 맞는 차종·고객층 보기'(이 기기 설정, 보기 전용) -----
  const CHEAT_KEY = 'car-company-cheat-fit';
  let cheatOn = (() => { try { return localStorage.getItem(CHEAT_KEY) === '1'; } catch { return false; } })();
  let fitRegion = 'domestic';
  const pctT = (v: number) => `${Math.round(v * 100)}%`;
  const wTop = (w: Record<string, number>) => (Object.entries(w) as [keyof typeof STAT_NAME, number][]).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0).map(([k, v]) => `${STAT_NAME[k]} ${pctT(v)}`).join(' · ');
  function fitView(): string {
    const s = game!.state, T = fitTable(s), y = yearOf(s.week), regions: [string, string][] = [['domestic', '국내'], ...WD.regionViews(s).map((r): [string, string] => [r.id, r.name])];
    if (!regions.some(([k]) => k === fitRegion)) fitRegion = 'domestic';
    const chip = (seg: string, share: number, compat: number) => `<span class="fit-c"><b>${esc(segName(seg))}</b> ${pctT(share)} · 궁합 ${compat.toFixed(1)}</span>`;
    const t1 = `<div class="tblwrap"><table class="tbl fit-t"><tr><th>차급</th><th>잘 맞는 고객층(손님 비중 순)</th></tr>${T.bodies.map((b) => `<tr><td>${esc(bodyById(b.body).name)}${b.open ? '' : '<br><small class="hint">아직 열리지 않음</small>'}</td><td>${b.segs.filter((x) => x.share > 0).map((x) => chip(x.seg, x.share, x.compat)).join('')}</td></tr>`).join('')}</table></div>`;
    const t2 = `<div class="tblwrap"><table class="tbl fit-t"><tr><th>고객층</th><th>중요하게 보는 것(가중치)</th><th>잘 맞는 차급(손님 비중 순)</th></tr>${T.segs.map((g) => `<tr><td>${esc(segName(g.seg))}</td><td>${wTop(segWeights(s, g.seg, fitRegion))}</td><td>${g.bodies.slice(0, 6).map((x) => `<span class="fit-c"><b>${esc(bodyById(x.body).name)}</b>${x.open ? '' : '<small>(닫힘)</small>'} ${pctT(x.share)} · 궁합 ${x.compat.toFixed(1)}</span>`).join('')}</td></tr>`).join('')}</table></div>`;
    return `<div class="card fit-card"><p class="lbl">치트 · 차급과 고객층 궁합 <small class="hint">${y}년 기준</small> ${ib('cheat:fit', '손님 비중과 궁합')}</p>${t1}</div>
      <div class="card fit-card"><p class="lbl">고객층별 <small class="hint">${y}년 기준 가중치</small> ${ib('cheat:reg', '권역별 가중치')}</p><div class="seg fit-reg" role="group" aria-label="가중치 권역">${regions.map(([k, n]) => `<button data-act="fitRegion" data-v="${k}" aria-pressed="${fitRegion === k}">${esc(n)}</button>`).join('')}</div>${t2}</div>`;
  }
  /** 개발 화면: 고른 차급에 잘 맞는 고객층 상위 4개, 가중치, 지금 설계의 매력(궁합 포함) */
  function cheatPlan(body: string, grades: Record<string, number>): string {
    if (!cheatOn) return '';
    const s = game!.state, F = carFit(s, grades as never, body), top = bodyFit(s, body).filter((x) => x.share > 0).slice(0, 4);
    return `<div class="card fit-card cheat-plan"><p class="lbl">치트 · ${esc(bodyById(body).name)}에 잘 맞는 고객층 ${ib('cheat:plan', '지금 설계의 매력')}</p><div class="tblwrap"><table class="tbl"><tr><th>고객층</th><th class="r">손님 비중</th><th class="r">궁합</th><th>중요하게 보는 것</th><th class="r">지금 설계의 매력</th></tr>
      ${top.map((x) => `<tr><td>${esc(segName(x.seg))}</td><td class="r">${pctT(x.share)}</td><td class="r">${x.compat.toFixed(1)}</td><td>${wTop(segWeights(s, x.seg))}</td><td class="r">${F.find((f) => f.seg === x.seg)!.attract.toFixed(2)}</td></tr>`).join('')}</table></div></div>`;
  }
  /** 차 화면: 이 차가 실제로 가장 잘 맞는 고객층 순위(지금 판의 능력치, 올해 등급) */
  function cheatCar(g: Generation): string {
    if (!cheatOn) return '';
    const s = game!.state, F = carFit(s, Q.grades(currentEdition(g).stats, yearOf(s.week)), g.body);
    return `<div class="card fit-card cheat-car"><p class="lbl">치트 · 이 차가 잘 맞는 고객층 ${ib('cheat:car', '고객층 매력')}</p><div class="tblwrap"><table class="tbl"><tr><th>순위</th><th>고객층</th><th class="r">매력</th><th class="r">손님 비중</th><th class="r">궁합</th></tr>
      ${F.map((x, i) => `<tr${x.seg === g.segment ? ' class="on"' : ''}><td>${i + 1}</td><td>${esc(segName(x.seg))}${x.seg === g.segment ? ' <small class="hint">겨냥 고객층</small>' : ''}</td><td class="r">${x.attract.toFixed(2)}</td><td class="r">${pctT(x.share)}</td><td class="r">${x.compat.toFixed(1)}</td></tr>`).join('')}</table></div></div>`;
  }
  /** 로드맵: 맞는 내 차가 없는 고객층(판매 중인 내 차의 주 고객층도, 매력 1위 고객층도 아닌 곳) */
  function cheatWeak(): string {
    if (!cheatOn) return '';
    const s = game!.state, y = yearOf(s.week), cov = new Set<string>();
    for (const g of sellingGens(s)) { cov.add(g.segment); cov.add(carFit(s, Q.grades(currentEdition(g).stats, y), g.body)[0].seg); }
    const weak = SEGMENTS.filter((x) => !cov.has(x.id));
    return `<p class="hint cheat-weak"><b>치트</b> 지금 내 라인업이 약한 고객층: ${weak.length ? weak.map((x) => esc(x.name)).join(' · ') : '없음'}</p>`;
  }
  // ----- 7.2.0 대출 단추: 남은 한도·잔액에 비례(sim/finance loanButtons) -----
  function loanBtns(): string {
    const s = game!.state, B = loanButtons(s), r = (x: LoanBtn) => `${(x.rate * 100).toFixed(1)}%`;
    const bb = (x: LoanBtn) => `<button class="btn loan-b" data-act="borrow" data-v="${x.amount}" ${x.ok ? '' : 'disabled'}>${x.all ? '한도까지' : `${money(x.amount)} 빌리기`}<small>${x.all ? `${money(x.amount)} · ` : ''}잔액 ${money(x.after)} · 월 이자 약 ${money(x.after * x.rate)}${x.up ? ` · <em>이자 ${r(x)}로 오름</em>` : ''}</small></button>`;
    const rb = (x: LoanBtn) => `<button class="btn loan-b" data-act="repay" data-v="${x.all === 'all' ? 'all' : x.amount}" ${x.ok ? '' : 'disabled'}>${x.all === 'all' ? '모두 갚기' : x.all === 'cash' ? '갚을 수 있는 만큼' : `${money(x.amount)} 갚기`}<small>${x.all === 'cash' ? `${money(x.amount)} · ` : ''}잔액 ${money(x.after)}</small></button>`;
    return `<div class="loan-btns">${B.borrow.map(bb).join('')}</div><div class="loan-btns">${B.repay.map(rb).join('')}</div>`;
  }

  // ----- 6.0.0 차 박물관(차 탭 구역)·사진 모드 -----
  let musSel: string | null = null, musGroup: 'all' | Q.MuseumGroup = 'all', musBody = 'all', musDec: number | null = null;
  const MUS_GROUP: ['all' | Q.MuseumGroup, string][] = [['all', '전체'], ['hq', '본사'], ['brand', '브랜드'], ['special', '특별한 차']];
  /** 전시 차의 그 시대 모습(세대는 마지막 판, 자회사는 지금 세대, 특별한 차는 전시 비례) */
  function musLook(x: Q.Exhibit): CarLook | null {
    const s = game!.state;
    if (x.genId !== undefined) { const g = Q.generationById(s, x.genId); return g ? genLook(g) : null; }
    if (x.baseGenId !== undefined) { const g = Q.generationById(s, x.baseGenId), e = g && currentEdition(g); return g && e ? lookOf({ body: g.body, powertrain: g.powertrain, tier: e.tier, color: e.color, wheels: 2, year: x.from, chassisSeed: g.chassisSeed, faceSeed: e.faceSeed, variant: 'gt' }) : null; } // 6.0.1 우승 기념 한정판: 바탕 세대의 고성능판
    if (x.look) { const k = x.look; return lookOf({ body: x.body, powertrain: k.pt, tier: k.tier, color: k.c, wheels: 1, year: x.from, chassisSeed: k.cs, faceSeed: k.fs, face: k.f ? { lamp: k.f[0], grille: k.f[1] } : null }); } // 6.0.1 기록으로 남은 차
    if (x.subId !== undefined) { const sub = s.subs?.find((y) => y.id === x.subId), md = sub?.models.find((m) => m.body === x.body); return sub && md ? subLook(Q.subModelView(s, sub, md)) : null; }
    const c = s.special?.cars.find((y) => y.id === x.specialId); return c ? spLook({ ...c, year: yearOfMonth(c.start) }) : null;
  }
  const musYears = (x: Q.Exhibit) => x.kind === 'concept' ? `${x.from}년 공개` : x.to === null ? `${x.from}년~ · ${x.status}` : x.to === x.from ? `${x.from}년 · ${x.status}` : `${x.from}~${x.to}년`;
  /** 같은 이름의 짝(첫 세대 ↔ 지금 고른 세대, 첫 세대를 고르면 마지막 세대) */
  function musPair(x: Q.Exhibit): { a: Generation; b: Generation } | null {
    if (x.genId === undefined) return null;
    const np = game!.state.nameplates.find((n) => n.id === x.nameplateId), G = np?.generations.filter((g) => g.editions.length) ?? [];
    if (G.length < 2) return null;
    const cur = G.find((g) => g.id === x.genId)!;
    return cur === G[0] ? { a: G[0], b: G.at(-1)! } : { a: G[0], b: cur };
  }
  function museumView(): View {
    const s = game!.state, all = Q.museumItems(s), recs = Q.museumRecords(s, all);
    const items = all.filter((x) => (musGroup === 'all' || x.group === musGroup) && (musBody === 'all' || x.body === musBody));
    let sel = all.find((x) => x.key === musSel) ?? null;
    if (!sel) { sel = items.at(-1) ?? all.at(-1) ?? null; musSel = sel?.key ?? null; }
    isShow = true;
    if (!sel) return { ov: `<div class="ov empty"><div><h3>아직 전시할 차가 없습니다</h3><p>첫 차를 출시하면 박물관에 들어옵니다.</p></div></div>`, panel: '', look: null };
    const decs = [...new Set(items.map((x) => Math.floor(x.from / 10) * 10))];
    if (musDec !== null && !decs.includes(musDec)) musDec = null;
    const dec = musDec ?? decs.at(-1) ?? null;
    const ov = `<div class="ov tl"><div class="eyebrow"><i></i>차 박물관 · ${Math.floor(sel.from / 10) * 10}년대 · ${esc(sel.bodyName)}</div><div class="model">${esc(sel.name)}<small>${esc(sel.label)}</small><button class="btn rn-btn" data-act="phOpen">사진 모드</button></div><div class="spec">${esc(sel.maker)} · ${esc(musYears(sel))}${sel.sold ? ` · ${sel.kind === 'limited' ? '' : '누적 '}${num(sel.sold)}대` : ''}</div></div>${ovHint}`;
    const recCard = recs.length ? `<div class="card mus-rec"><p class="lbl">기록 보유 차${ib('term:기록 보유 차')}</p><div class="sp-items" role="list">${recs.map((r) => { const x = all.find((y) => y.key === r.exhibit)!; return `<button class="sp-it${x.key === sel!.key ? ' on' : ''}" role="listitem" data-act="musSel" data-v="${x.key}"><span><small>${esc(r.label)}</small><b>${esc(x.name)} <small>${esc(x.label)}</small></b></span><span class="mus-v">${esc(r.value)}</span></button>`; }).join('')}</div></div>` : '';
    const row = (k: string, v: string) => `<tr><td>${k}</td><td class="r">${v}</td></tr>`;
    const det = `<div class="card mus-det"><p class="lbl">${sel.group === 'hq' ? '본사 차' : sel.group === 'brand' ? `브랜드 차 · ${esc(sel.maker)}` : '특별한 차'} · ${esc(sel.bodyName)}</p><h2>${esc(sel.name)} <small class="hint">${esc(sel.label)}</small></h2>
      <table class="tbl">${row(sel.kind === 'concept' ? '공개' : sel.kind === 'halo' ? '완성' : '출시', `${sel.from}년`)}${sel.kind === 'concept' || sel.kind === 'limited' ? '' : row(sel.kind === 'halo' ? '인도' : '단종', sel.to === null ? esc(sel.status) : `${sel.to}년`)}
      ${sel.kind === 'concept' ? '' : row(sel.kind === 'limited' ? '대수' : sel.kind === 'halo' ? '인도한 대수' : '누적 판매', sel.sold === null ? (sel.kind === 'sub' ? '<span class="hint">기록 없음(6.0.1 이전)</span>' : '—') : `${num(sel.sold)}대`)}${sel.best ? row('한 달 최고 판매', `${num(sel.best.v)}대 <small class="hint">${Q.monthLabel(sel.best.m)}</small>`) : ''}
      ${sel.review === null && (sel.kind === 'concept' || sel.kind === 'limited') ? '' : row('평론', sel.review === null ? '—' : score(sel.review))}${sel.kind === 'concept' || sel.kind === 'limited' ? '' : row('받은 상', sel.awards.length ? `${sel.awards.length}회` : '없음')}</table>
      ${sel.awards.length ? `<p class="hint aw-line"><b>수상</b> ${sel.awards.map(esc).join(' · ')}</p>` : ''}${sel.tags.length ? `<p class="hint">${sel.tags.map((t) => `<span class="mus-tag">${esc(t)}</span>`).join('')}</p>` : ''}
      ${sel.quote ? `<blockquote class="mus-q">${esc(sel.quote)}</blockquote>` : ''}${sel.unveil ? `<div class="mus-unv"><p class="lbl">공개 행사${ib('term:공개 행사')}</p><p class="hint">${esc(sel.unveil.size)} · ${esc(sel.unveil.where)} · 사전 계약 ${num(sel.unveil.pre)}대</p>${sel.unveil.art ? `<p class="lbl" style="margin-top:8px">첫 시승 기사 · ${esc(sel.unveil.out ?? '')} · <span class="stars" aria-label="별점 ${sel.unveil.star!.toFixed(1)}">${Q.starText(sel.unveil.star!)}</span></p><blockquote class="mus-q">${esc(sel.unveil.art)}</blockquote>` : ''}</div>` : ''}<button class="btn ink" data-act="phOpen" style="width:100%;margin-top:10px">사진 모드</button></div>`;
    const pr = musPair(sel), pair = pr ? `<div class="card sp-cmp"><p class="lbl">같은 이름의 ${pr.a.number}세대와 ${pr.b.number}세대</p><div class="sp-pair"><figure>${thumb(genLook(pr.a), -0.65, 240, 150)}<figcaption>${pr.a.number}세대 · ${genYear(pr.a)}년</figcaption></figure><figure>${thumb(genLook(pr.b), -0.65, 240, 150)}<figcaption>${pr.b.number}세대 · ${genYear(pr.b)}년</figcaption></figure></div></div>` : '';
    const bodies = [...new Set(all.map((x) => x.body))].map((b) => ({ id: b, name: bodyById(b).name }));
    const filt = `<div class="card mus-f"><p class="lbl">차 박물관${ib('term:차 박물관')} · ${all.length}대</p><div class="seg mus-g" role="group" aria-label="갈래">${MUS_GROUP.map(([v, l]) => `<button data-act="musGroup" data-v="${v}" aria-pressed="${musGroup === v}">${l}<small>${all.filter((x) => v === 'all' || x.group === v).length}대</small></button>`).join('')}</div>
      <label class="mus-b"><span>차급</span><select data-mus="body" aria-label="차급으로 거르기"><option value="all">모든 차급</option>${bodies.map((b) => `<option value="${b.id}"${musBody === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      ${decs.length ? `<div class="seg mus-d" role="group" aria-label="시대">${decs.map((d) => `<button data-act="musDec" data-v="${d}" aria-pressed="${dec === d}">${d}년대<small>${items.filter((x) => Math.floor(x.from / 10) * 10 === d).length}대</small></button>`).join('')}</div>` : ''}${Q.archiveFrom(s) !== null ? `<p class="hint">이 판은 6.0.1 이전 기록(자회사 모델의 지난 세대·누적 판매, 한정판·특별판)이 남아 있지 않습니다.</p>` : ''}</div>`;
    const shown = items.filter((x) => Math.floor(x.from / 10) * 10 === dec);
    const list = `<div class="card sp-list mus-list"><p class="lbl">${dec ?? ''}년대 · ${shown.length}대</p>${shown.length ? `<div class="sp-items" role="list">${shown.map((x) => `<button class="sp-it${x.key === sel!.key ? ' on' : ''}" role="listitem" data-act="musSel" data-v="${x.key}" aria-pressed="${x.key === sel!.key}"><span><b>${esc(x.name)} <small>${esc(x.label)}</small></b><small>${x.group === 'brand' ? `${esc(x.maker)} · ` : ''}${esc(x.bodyName)} · ${esc(musYears(x))}${x.sold ? ` · ${num(x.sold)}대` : ''}${x.awards.length ? ` · 수상 ${x.awards.length}` : ''}</small></span></button>`).join('')}</div>` : '<p class="hint">이 조건에 맞는 차가 없습니다.</p>'}</div>`;
    return { ov, panel: pcols(det + pair + recCard, filt + list), look: musLook(sel) };
  }

  /** 사진 모드: 화면의 단추·글자를 감추고 무대만. 각도·배경·글자·두 대 나란히, PNG 저장 */
  type PhAngle = 'front' | 'side' | 'rear' | 'top';
  let photo: { angle: PhAngle; bg: 'hall' | 'white' | 'dark'; cap: boolean; pair: boolean; bar: boolean } | null = null;
  const PH_YAW: Record<PhAngle, number> = { front: -0.65, side: 0, rear: 0.75, top: -0.65 };
  const PH_ANGLE: [PhAngle, string][] = [['front', '앞 3/4'], ['side', '옆'], ['rear', '뒤 3/4'], ['top', '위']];
  const PH_BG: ['hall' | 'white' | 'dark', string][] = [['hall', '전시장'], ['white', '흰 배경'], ['dark', '어두운 무대']];
  /** 찍을 차: 박물관의 고른 차 또는 차 화면의 차. pair: 두 대 나란히(같은 이름의 두 세대) */
  function phSubject(): { look: CarLook; name: string; sub: string; pair: { look: CarLook; sub: string }[] | null } | null {
    const s = game!.state;
    if (screen === 'museum') {
      const x = Q.museumItems(s).find((y) => y.key === musSel), look = x && musLook(x); if (!x || !look) return null;
      const pr = musPair(x);
      return { look, name: x.name, sub: `${x.label} · ${musYears(x)}`, pair: pr ? [pr.a, pr.b].map((g) => ({ look: genLook(g), sub: `${g.number}세대 · ${genYear(g)}년` })) : null };
    }
    const g = Q.generationById(s, garageId); if (!g || screen !== 'garage') return null;
    return { look: genLook(g), name: nameOf(g), sub: `${g.number}세대 · ${genYear(g)}년`, pair: null };
  }
  function photoUI(): void {
    const host = $('#photo'), on = !!photo, x = on ? phSubject() : null;
    document.body.classList.toggle('photo', on && !!x);
    for (const [b] of PH_BG) $('#stage').classList.toggle(`bg-${b}`, on && photo!.bg === b);
    stage?.setAutoRotate(!on); stage?.setTop(on && photo!.angle === 'top'); stage?.setBackdrop(on ? photo!.bg : 'hall'); stage?.setRevealLight(on && photo!.bg === 'dark' ? 'lit' : 'off');
    if (!on || !x) { photo = null; host.hidden = true; host.innerHTML = ''; $('#stage').classList.remove('pairing'); return; }
    const P = photo!, yaw = PH_YAW[P.angle];
    stage?.setYaw(yaw); stage?.aim(yaw);
    const pairOk = !!x.pair && !!stage, pairOn = P.pair && pairOk;
    const seg = (act: string, list: [string, string][], cur: string, label: string) => `<div class="seg ph-seg" role="group" aria-label="${label}">${list.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
    const pic = pairOn ? `<div class="ph-pair">${x.pair!.map((p) => `<figure><img src="${stage!.renderThumb(p.look, 640, 420, yaw, undefined, P.angle === 'top')}" alt=""><figcaption>${esc(p.sub)}</figcaption></figure>`).join('')}</div>` : '';
    host.innerHTML = `${pic}${P.cap ? `<div class="ph-cap"><b>${esc(x.name)}</b><span>${esc(pairOn ? '같은 이름의 두 세대' : x.sub)}</span></div>` : ''}
      ${P.bar ? `<div class="ph-bar" role="group" aria-label="사진 모드">${seg('phAngle', PH_ANGLE, P.angle, '각도')}${seg('phBg', PH_BG, P.bg, '배경')}
        <div class="ph-row"><button class="btn" data-act="phCap" aria-pressed="${P.cap}">이름·연도 ${P.cap ? '켜짐' : '꺼짐'}</button>${pairOk ? `<button class="btn" data-act="phPair" aria-pressed="${P.pair}">두 대 나란히 ${P.pair ? '켜짐' : '꺼짐'}</button>` : ''}<button class="btn" data-act="phHide">단추 감추기</button><button class="btn ink" data-act="phSave">사진 저장</button><button class="btn" data-act="phClose">닫기</button></div></div>` : '<button class="ph-show" data-act="phShow" aria-label="사진 모드 단추 보이기"></button>'}`;
    host.hidden = false;
    $('#stage').classList.toggle('pairing', pairOn);
  }
  const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  /** 사진 저장: 배경 + 무대 사진(1~2대) + 이름·연도 글자를 1600×1000 PNG로 */
  async function savePhoto(): Promise<string | null> {
    const x = photo && phSubject(); if (!x || !stage || !photo) return null;
    const P = photo, W = 1600, H = 1000, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!, light = P.bg === 'white';
    const gr = light ? g.createLinearGradient(0, 0, 0, H) : g.createRadialGradient(W / 2, H * .6, 40, W / 2, H * .6, W * .7);
    if (light) { gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#F5F7FA'); } else if (P.bg === 'dark') { gr.addColorStop(0, '#141a22'); gr.addColorStop(1, '#030405'); } else { gr.addColorStop(0, '#2a3340'); gr.addColorStop(1, '#0f141b'); }
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const top = P.angle === 'top', yaw = PH_YAW[P.angle], cars = P.pair && x.pair ? x.pair : [{ look: x.look, sub: x.sub }], cw = W / cars.length;
    for (const [i, car] of cars.entries()) { const img = await loadImg(stage.renderThumb(car.look, Math.round(cw), H, yaw, cars.length > 1 ? 5.4 : undefined, top)); g.drawImage(img, i * cw, 0, cw, H); }
    if (P.cap) {
      g.fillStyle = light ? '#0B1F3A' : '#FFFFFF'; g.textBaseline = 'alphabetic'; g.font = '700 56px system-ui, sans-serif'; g.fillText(x.name, 64, 132);
      g.font = '500 30px system-ui, sans-serif'; g.fillStyle = light ? '#4a5568' : '#c9d0da'; g.fillText(cars.length > 1 ? cars.map((y) => y.sub).join('  ·  ') : x.sub, 64, 180);
      g.fillStyle = '#FFC94A'; g.fillRect(64, 60, 56, 6);
    }
    return downloadPng(c, `car-photo-${x.look.era ?? ''}-${P.angle}${cars.length > 1 ? '-pair' : ''}.png`);
  }
  /** PNG 내려받기. 큰 data URL은 파일 이름이 빠지는 브라우저가 있어 Blob 주소로. 파일 이름은 영문(한글 이름을 버리는 브라우저가 있다) */
  async function downloadPng(c: HTMLCanvasElement, name: string): Promise<string | null> {
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png')); if (!blob) return null;
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  }

  // ----- 7.4.0 거리 풍경(시장 탭 구역): 무대의 렌더러로 거리 장면을 그린다. 보기 전용(sim을 바꾸지 않는다) -----
  const ST_Q_KEY = 'car-company-street-q', ST_STAGE = ['1970년대 거리', '1980~90년대 거리', '2000~2010년대 거리', '2020년대 이후 거리'];
  let street: StreetScene | null = null, stView: Q.StreetView | null = null, stKey = '', stRegion = 'domestic', stPick: string | null = null;
  let stQ: Quality = (() => { try { const q = localStorage.getItem(ST_Q_KEY); return q === 'low' || q === 'high' ? q : 'mid'; } catch { return 'mid'; } })();
  /** 거리 화면에 들어오면 장면을 만들어 무대에 걸고, 떠나면 무대로 되돌리고 버린다 */
  function streetOn(on: boolean): void {
    if (on && stage && !street) { street = new StreetScene(stQ); street.onPick = (k) => { stPick = k; lastOv = ''; render(); }; stKey = ''; }
    if (!on && street) { stage?.setExt(null); street.dispose(); street = null; stKey = ''; stPick = null; return; }
    if (!street || !stView || !game) return;
    street.still = still(); // 7.2.1 움직임 줄이기: 차가 멈춘 정지 화면
    const s = game.state, key = `${stView.month}|${stView.region}|${stQ}|${stView.count}`;
    if (key !== stKey) { // 달이 바뀌면 구성만 새로(다니는 차는 길 끝을 지날 때 천천히 바뀐다)
      stKey = key;
      street.setSpec({ stage: stView.stage, region: stView.region, quality: stQ, chargers: Math.round(stView.charge * config.street.chargers), landmarks: stView.landmarks, myColor: '#FFC94A', parked: config.street.parked, seed: s.seed * 7 + stView.stage * 131 + stView.region.length * 17,
        cars: stView.cars.map((c) => ({ key: c.key, look: stLook(c), n: c.n, ...(c.taxi ? { taxi: true } : {}), ...(c.mob ? { mob: c.mob } : {}) })) });
      stage!.setExt(street); if (stage!.renderer.getPixelRatio() !== street.pixelRatio) stage!.refit(); // 화질이 바뀐 때만(캔버스 크기를 다시 정하면 한 번 지워져 깜빡인다)
    }
  }
  /** 거리 차의 모습: 내 차는 그 세대의 실제 모습·색, 자회사는 모델 모습, 경쟁사는 시장 탭 그림과 같은 모습(회사 색), 현지 업체는 차급·시대로 */
  function stLook(c: Q.StreetCar): CarLook {
    const s = game!.state, g = c.genId !== undefined ? Q.generationById(s, c.genId) : undefined;
    if (g) return genLook(g);
    const sub = c.subId !== undefined ? s.subs?.find((x) => x.id === c.subId) : undefined, md = sub?.models.find((m) => m.body === c.body);
    if (sub && md) return subLook(Q.subModelView(s, sub, md));
    const seed = c.seed ?? 0, pal = c.kind === 'rival' ? RIVAL_PAINT[c.owner] ?? [PAINT[4][1]] : c.color ? [c.color] : ['#e9ecef', '#9aa3ad', '#5f6670', '#d8cfc0'];
    return lookOf({ body: c.body, powertrain: c.ev ? 'ev' : 'gasoline', tier: 2, color: pal[seed % pal.length], wheels: 1, year: c.year, chassisSeed: seed, faceSeed: seed >>> 3 });
  }
  function streetViewUI(): View {
    const s = game!.state, regs = Q.streetRegions(s);
    if (!regs.find((r) => r.id === stRegion)?.open) stRegion = 'domestic';
    const cap = config.street.cap[stQ];
    if (!stView || stView.month !== monthOf(s.week) || stView.region !== stRegion || stView.cap !== cap) { stView = Q.streetView(s, stRegion, cap); if (stPick && !stView?.cars.some((c) => c.key === stPick)) stPick = null; }
    const V0 = stView!, pct = (v: number) => `${(v * 100).toFixed(v < .1 ? 1 : 0)}%`;
    const pk = stPick ? V0.cars.find((c) => c.key === stPick) : undefined, po = pk && V0.owners.find((o) => o.id === pk.owner);
    const band = pk && po ? `<div class="ov st-band" role="status"><span><b>${esc(pk.name)}</b><small>${esc(pk.company)}${po.nem ? ' · 숙적' : ''} · ${pk.year}년 출시 · ${pk.onSale ? '판매 중' : '단종'}${pk.taxi ? ' · 택시' : ''}${pk.mob ? ' · 모빌리티 사업 차 포함' : ''}</small><small>이 거리에서 ${esc(pk.company)} 차 ${pct(po.share)} · 이 차 ${pct(pk.stock / Math.max(1, V0.total))}</small></span><button class="ab-x" data-act="stClose" aria-label="고른 차 닫기">×</button></div>` : '';
    const ov = `<div class="ov tl st-ov"><div class="eyebrow"><i></i>${esc(V0.regionName)} · ${V0.year}년 · ${ST_STAGE[V0.stage]}</div></div><div class="ov bl">끌어서 좌우로 돌려 보기 · 차를 누르면 이름</div>${band}`;
    const sum = V0.total <= 0 ? '이 거리에는 아직 다니는 차가 없습니다.' : V0.mine100 > 0 ? `이 거리의 차 100대 가운데 <b>내 차 ${V0.mine100}대</b>${V0.sub100 ? ` · 내 브랜드 차 ${V0.sub100}대` : ''}` : `아직 이 거리에 내 차가 거의 없습니다${V0.sub100 ? ` · 내 브랜드 차 ${V0.sub100}대` : ''}`;
    const top = V0.myTop.length ? `<p class="hint st-top">가장 많이 보이는 내 차: ${V0.myTop.map((x) => `<b>${esc(x.name)}</b> ${Math.max(1, x.n) === x.n ? `${x.n}대` : '1대 미만'}`).join(' · ')}</p>` : '';
    const legend = `<div class="st-leg" role="list">${V0.owners.filter((o) => o.share >= .005).map((o) => `<button class="st-lg${pk?.owner === o.id ? ' on' : ''}" role="listitem" data-act="stLegend" data-v="${esc(o.id)}"><i style="background:${o.color}"></i><span><b>${esc(o.kind === 'mine' ? `${o.name}(내 회사)` : o.name)}</b>${o.nem ? '<em class="nem-tag">숙적</em>' : ''}<small>${o.kind === 'sub' ? '내 브랜드 · ' : o.kind === 'maker' ? '현지 경쟁사 · ' : ''}${pct(o.share)} · 지금 ${o.n}대</small></span></button>`).join('')}</div>`;
    const reg = `<div class="seg st-reg" role="group" aria-label="권역">${regs.map((r) => `<button data-act="stRegion" data-v="${r.id}" aria-pressed="${stRegion === r.id}"${r.open ? '' : ' disabled title="진출하지 않은 권역"'}>${esc(r.name)}${r.open ? '' : '<small>진출 전</small>'}</button>`).join('')}</div>`;
    const qs = `<div class="seg st-q" role="group" aria-label="화질">${([['low', '낮음'], ['mid', '보통'], ['high', '높음']] as const).map(([q, l]) => `<button data-act="stQ" data-v="${q}" aria-pressed="${stQ === q}">${l}<small>${config.street.cap[q]}대</small></button>`).join('')}</div>`;
    const card = `<div class="card st-card"><p class="lbl">거리 풍경${ib('term:거리 풍경')} · ${esc(V0.regionName)}</p>${reg}<p class="st-sum">${sum}</p>${top}
      <p class="hint">${V0.year}년 · ${ST_STAGE[V0.stage]} · 지금 이 거리에 ${V0.count}대${V0.stage >= 2 ? ` · 충전 인프라 ${Math.round(V0.charge * 100)}%` : ''}</p>
      <p class="lbl" style="margin-top:10px">이 거리의 회사(남아 다니는 차 기준)</p>${legend}
      <p class="lbl" style="margin-top:10px">화질</p>${qs}<button class="btn ink" data-act="stSave" style="width:100%;margin-top:10px">사진 저장</button></div>`;
    return { ov, panel: card, look: null };
  }
  /** 거리 사진: 지금 장면을 1600×1000 PNG로(가운데를 잘라 맞춤) + 권역·연도 글자 */
  async function saveStreet(): Promise<string | null> {
    if (!stage || !street || !stView) return null;
    const img = await loadImg(stage.snapshot()), W = 1600, H = 1000, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!, k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
    g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    g.fillStyle = 'rgba(11,31,58,.72)'; g.fillRect(0, H - 110, W, 110); g.fillStyle = '#FFC94A'; g.fillRect(64, H - 84, 56, 6);
    g.fillStyle = '#FFFFFF'; g.font = '700 40px system-ui, sans-serif'; g.fillText(`${stView.regionName} 거리 · ${stView.year}년`, 140, H - 64);
    g.font = '500 26px system-ui, sans-serif'; g.fillStyle = '#F5F7FA'; g.fillText(stView.mine100 > 0 ? `이 거리의 차 100대 가운데 내 차 ${stView.mine100}대` : ST_STAGE[stView.stage], 140, H - 28);
    return downloadPng(c, `street-${stView.year}-${stView.region}.png`);
  }

  // ----- 5.9.0 특별한 차(차 탭 구역): 콘셉트카·초고급차 목록과 새로 만들기, 전시 무대 -----
  let spSel: number | null = null;
  const spMake = { kind: 'concept' as 'concept' | 'halo', body: '', theme: 'future' as 'future' | 'tech' | 'brand', step: 1, brand: null as number | null, elite: false, name: '' };
  panel.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.matches('.sp-name input')) spMake.name = t.value; });
  type SpI = ReturnType<typeof Q.specialInfo>; type SpCar = SpI['cars'][number];
  /** 특별한 차의 3D 모습: 낮고 넓은 전시 비례·큰 바퀴(show). 콘셉트카는 2010년부터 전기 동력 모습, 얼굴은 10년 뒤 시대 */
  const spLook = (c: { kind: 'concept' | 'halo'; body: string; color: string; year: number; chassisSeed?: number; faceSeed?: number }): CarLook =>
    ({ ...lookOf({ body: c.body, powertrain: c.kind === 'concept' && c.year >= 2010 ? 'ev' : 'gasoline', tier: 3, color: c.color, wheels: 2, year: c.kind === 'concept' ? Math.min(2030, c.year + 10) : c.year, chassisSeed: c.chassisSeed, faceSeed: c.faceSeed }), wheel: 2, sporty: c.kind === 'halo' && (c.body === 'sports' || c.body === 'coupe'), show: c.kind }); // 콘셉트카는 한 시대 앞의 얼굴
  /** 같은 차급의 일반 차(비교용): 같은 시드·시대, 보통 바퀴, 회색 */
  const spPlain = (c: { body: string; year: number; chassisSeed?: number; faceSeed?: number }): CarLook => lookOf({ body: c.body, powertrain: 'gasoline', tier: 2, color: '#7d8794', wheels: 1, year: c.year, chassisSeed: c.chassisSeed, faceSeed: c.faceSeed });
  const spStatus = (c: SpCar) => c.status === 'build' ? `${c.kind === 'concept' ? '제작' : '개발'} 중 · ${c.monthsLeft}개월 남음` : c.kind === 'concept' ? `${c.doneYear}년 모터쇼 공개` : c.status === 'onSale' ? `인도 중 ${c.sold ?? 0}/${(c.sold ?? 0) + (c.left ?? 0)}대` : `${c.doneYear}년 완성 · ${c.sold ?? 0}대 인도`;
  const spKindName = (c: { kind: string }) => (c.kind === 'concept' ? '콘셉트카' : '초고급차');
  function specialView(): View {
    const s = game!.state, I = Q.specialInfo(s), y = yearOf(s.week);
    if (spSel !== null && !I.cars.some((c) => c.id === spSel)) spSel = null;
    const sel = spSel === null ? null : I.cars.find((c) => c.id === spSel)!;
    // 새로 만들기 값 맞추기
    const bodies = spMake.kind === 'concept' ? I.concept.bodies : I.halo.bodies;
    if (!bodies.some((b) => b.id === spMake.body)) spMake.body = bodies[0]?.id ?? 'sedanS';
    if (spMake.brand !== null && !I.brands.some((b) => b.id === spMake.brand)) spMake.brand = null;
    if (spMake.kind === 'halo' && spMake.elite && I.halo.eliteWhy) spMake.elite = false;
    const brandColor = I.brands.find((b) => b.id === spMake.brand) ? s.subs!.find((x) => x.id === spMake.brand)!.color : null;
    const pvColor = spMake.kind === 'halo' ? brandColor ?? '#20304f' : spMake.theme === 'brand' && brandColor ? brandColor : spMake.theme === 'tech' ? '#9fb8cc' : spMake.theme === 'brand' ? '#c9a24a' : '#e9edf2';
    const look = sel ? spLook({ ...sel, year: sel.year }) : spLook({ kind: spMake.kind, body: spMake.body, color: pvColor, year: y, chassisSeed: 1 + s.nextId, faceSeed: 2 + s.nextId });
    isShow = true;
    const ov = sel ? ovTop(`특별한 차 · ${spKindName(sel)}${sel.themeName ? ` · ${esc(sel.themeName)}` : ''}`, esc(sel.name), `${sel.bodyName} · ${sel.stepName} · ${sel.brandName}`, spStatus(sel)) + ovHint
      : ovTop('특별한 차 · 미리 보기', spMake.kind === 'concept' ? '새 콘셉트카' : '새 초고급차', `${bodies.find((b) => b.id === spMake.body)?.name ?? ''} · 전시 비례(낮고 넓게·큰 바퀴)`, '시작하면 이 모습으로 만듭니다') + ovHint;
    const sum = `<div class="card sp-sum"><p class="lbl">특별한 차${ib('term:콘셉트카')}</p><p class="hint">팔지 않는 콘셉트카와 소량만 만드는 초고급차입니다. 실패하지 않고, 예산이 적으면 효과가 작을 뿐입니다.${I.delegated ? ' 기획 임원에게 콘셉트카·특별 주문을 위임했습니다.' : ''}${ib('term:특별한 차 위임')}</p>
      <div class="kpis">${kpi('누적 지출', money(I.spent))}${kpi('누적 수입', money(I.earned))}${kpi('본사 차 수요', I.demand > 0 ? `+${Math.round(I.demand * 1000) / 10}%` : '—')}${kpi('맞춤 제작 부서', I.shop.lv ? `${I.shop.lv}<span>등급</span>` : I.shop.build ? '공사 중' : '없음')}</div></div>`;
    const list = I.cars.length ? `<div class="card sp-list"><p class="lbl">만든 차 ${I.cars.length}대</p><div class="sp-items" role="list">${I.cars.map((c) => `<button class="sp-it${c.id === spSel ? ' on' : ''}" role="listitem" data-act="spSel" data-id="${c.id}" aria-pressed="${c.id === spSel}"><span><b>${esc(c.name)}</b><small>${spKindName(c)} · ${c.bodyName} · ${esc(spStatus(c))}</small></span>${c.status === 'build' ? `<span class="prog"><u style="width:${(c.prog * 100).toFixed(1)}%"></u></span>` : ''}</button>`).join('')}</div>
      ${sel ? '<button class="btn" data-act="spSel" data-id="" style="width:100%;margin-top:8px">새로 만들기로 돌아가기</button>' : ''}</div>` : '';
    return { ov, panel: pcols(sum + (sel ? spDetail(sel) : spForm(I)), list + spCompare(sel ? { ...sel } : { kind: spMake.kind, body: spMake.body, color: pvColor, year: y, chassisSeed: 1 + s.nextId, faceSeed: 2 + s.nextId })), look };
  }
  /** 일반 차와 나란히(같은 차급·같은 시드) */
  function spCompare(c: { kind: 'concept' | 'halo'; body: string; color: string; year: number; chassisSeed?: number; faceSeed?: number }): string {
    return `<div class="card sp-cmp"><p class="lbl">일반 차와 나란히</p><div class="sp-pair"><figure>${thumb(spLook(c), -0.65, 240, 150)}<figcaption>${spKindName(c)}</figcaption></figure><figure>${thumb(spPlain(c), -0.65, 240, 150)}<figcaption>같은 차급 일반 차</figcaption></figure></div>
      <p class="note">전시용 차는 더 낮고 넓으며 큰 바퀴와 에어로 부품을 답니다. ${c.kind === 'concept' ? '콘셉트카는 진주빛 도장과 빛나는 띠를 두릅니다.' : '초고급차는 금속감이 깊은 도장과 금색 캘리퍼를 씁니다.'}</p></div>`;
  }
  const spSeg = (act: string, items: { v: string; label: string; sub?: string; on: boolean; dis?: string | null }[], aria: string) =>
    `<div class="seg ms-steps sp-seg" role="group" aria-label="${aria}">${items.map((x) => `<button data-act="${act}" data-v="${x.v}" aria-pressed="${x.on}" ${x.dis ? `disabled title="${esc(x.dis)}"` : ''}>${esc(x.label)}${x.sub ? `<small>${x.sub}</small>` : ''}</button>`).join('')}</div>`;
  /** 새로 만들기(콘셉트카·초고급차) */
  function spForm(I: SpI): string {
    const s = game!.state, k = spMake.kind, C = config.special.concept, H = config.special.halo;
    const tabs = spSeg('spKind', [{ v: 'concept', label: '콘셉트카', sub: `본사 ${C.hq}등급부터`, on: k === 'concept' }, { v: 'halo', label: '초고급차', sub: `본사 ${H.hq}등급·평판 ${H.minRep}`, on: k === 'halo' }], '만들 차');
    const brands = I.brands.length ? `<p class="lbl">이름</p>${spSeg('spBrand', [{ v: '', label: s.companyName, sub: '본사', on: spMake.brand === null }, ...I.brands.map((b) => ({ v: String(b.id), label: b.name, sub: `고급 브랜드 · ${b.tierName}`, on: spMake.brand === b.id }))], '이름으로 낼 곳')}` : '';
    const bodies = (k === 'concept' ? I.concept.bodies : I.halo.bodies).map((b) => ({ v: b.id, label: b.name, on: spMake.body === b.id }));
    let body = '', why: string | null, btn = '';
    if (k === 'concept') {
      const fx = Q.conceptFx(s, spMake.theme, spMake.step), cost = I.concept.steps[spMake.step].cost;
      why = I.concept.why ?? Q.conceptError(s, { body: spMake.body, theme: spMake.theme, step: spMake.step, brand: spMake.brand });
      body = `<p class="lbl">차급</p>${spSeg('spBody', bodies, '차급')}<p class="lbl">주제${ib('term:콘셉트카 주제')}</p>${spSeg('spTheme', C.themes.map((t) => ({ v: t.id, label: t.name, sub: esc(t.desc.split('.')[0]), on: spMake.theme === t.id })), '주제')}${brands}
        <p class="lbl">예산 단계</p>${spSeg('spStep', I.concept.steps.map((x) => ({ v: String(x.i), label: x.name, sub: `${money(x.cost)} · ${x.months}개월`, on: spMake.step === x.i })), '예산 단계')}
        <table class="tbl sp-fx"><tr><td>공개 때 평판</td><td class="r">+${Math.round(fx.rep * (spMake.brand !== null ? config.special.halo.brand.hqRep * 2 : 1))}</td></tr><tr><td>${spMake.brand === null ? '본사' : '브랜드'} 차 수요</td><td class="r">+${Math.round(fx.demand * 1000) / 10}% · ${fx.demandMonths}개월</td></tr>
        <tr><td>양산 반영${ib('term:양산 반영')}</td><td class="r">${fx.window}개월 안 ${esc(bodyById(spMake.body).name)} 신차 평론 +${fx.critic}</td></tr><tr><td>디자이너 경험</td><td class="r">상위 ${C.expN}명 능력 +${fx.exp}</td></tr>${spMake.brand !== null ? `<tr><td>브랜드 유산</td><td class="r">+${fx.her}</td></tr>` : ''}</table>
        ${fx.boosted ? '<p class="hint">끝낸 미래 기술 과제를 보여 주어 효과가 +50% 커집니다.</p>' : ''}`;
      btn = `<button class="go" data-act="spStart" ${why ? 'disabled' : ''}>제작 시작 · ${money(cost)}</button>`;
    } else {
      const P = Q.haloPlan(s, spMake.body, spMake.step, spMake.elite);
      why = I.halo.why ?? Q.haloError(s, { body: spMake.body, step: spMake.step, brand: spMake.brand, elite: spMake.elite });
      const b = I.brands.find((x) => x.id === spMake.brand), HB = H.brand;
      body = `<p class="lbl">차급</p>${bodies.length ? spSeg('spBody', bodies, '차급') : '<p class="hint">쿠페·대형 세단·대형 SUV·스포츠카를 쓸 수 있어야 합니다.</p>'}${brands}
        <p class="lbl">예산 단계</p>${spSeg('spStep', I.halo.steps.map((x) => ({ v: String(x.i), label: x.name, sub: `${money(x.cost)} · ${x.months}개월 · ${x.units}대`, on: spMake.step === x.i })), '예산 단계')}
        <div class="toggle sp-elite"><span>직속 전담팀이 맡기<small>${I.halo.eliteWhy ? esc(I.halo.eliteWhy) : `평론 +${H.eliteCritic}·평판 +${Math.round(H.eliteRep * 100)}%, 그동안 전담팀은 다른 차를 개발하지 않습니다`}</small></span><button class="btn${spMake.elite ? ' ink' : ''}" data-act="spElite" aria-pressed="${spMake.elite}" ${I.halo.eliteWhy ? 'disabled' : ''}>${spMake.elite ? '맡김' : '맡기지 않음'}</button></div>
        <table class="tbl sp-fx"><tr><td>예상 평론</td><td class="r">${P.review.toFixed(1)}</td></tr><tr><td>인도 대수</td><td class="r">${P.sold}/${P.units}대 · 대당 ${money(P.price)}</td></tr><tr><td>판매액 − 생산 원가</td><td class="r">${money(P.sold * (P.price - P.uc))}</td></tr>
        <tr><td>본사 평판</td><td class="r">+${Math.round(P.rep * (b ? HB.hqRep : 1))}</td></tr>${b ? `<tr><td>「${esc(b.name)}」 유산·격 목표</td><td class="r">+${HB.her[spMake.step]} · +${HB.pts[spMake.step]}점(${HB.ptsMonths}개월)</td></tr><tr><td>브랜드 모델 수요</td><td class="r">+${Math.round(HB.vol[spMake.step] * 100)}% · ${H.demandMonths}개월</td></tr>` : `<tr><td>본사 차 수요</td><td class="r">+${Math.round(P.demand * 100)}% · ${H.demandMonths}개월</td></tr>`}</table>
        <p class="note">개발비가 크고 판매액으로 다 돌아오지 않습니다. 주된 보상은 평판·브랜드 격·유산입니다. 큰 결정이라 위임하지 않습니다.${ib('term:초고급차')}</p>`;
      btn = `<button class="go" data-act="spStart" ${why ? 'disabled' : ''}>개발 시작 · ${money(P.cost)}</button>`;
    }
    const name = `<label class="sp-name"><span class="lbl">이름(비우면 자동)</span><input type="text" maxlength="20" aria-label="이름" value="${esc(spMake.name)}" placeholder="${k === 'concept' ? '예: 비전 ' + yearOf(s.week) : '예: ' + esc(s.companyName) + ' 원'}"></label>`;
    return `<div class="card sp-form"><p class="lbl">새로 만들기</p>${tabs}${body}${name}${why ? `<div class="badbox sp-why">${esc(why)}</div>` : ''}${btn}<p class="note">착수비는 이번 달 결산에서 나갑니다. 낸 뒤에도 운영비 ${I.reserveMonths}개월 치가 남아야 시작할 수 있습니다. 회사가 클수록 비용이 큽니다(지금 ${Math.round(I.scale * 100) / 100}배).</p></div>`;
  }
  /** 고른 차 자세히 */
  function spDetail(c: SpCar): string {
    const rows: [string, string][] = [['착수', `${c.year}년 · ${money(c.cost)}`], ['예산 단계', esc(c.stepName)], ['이름', esc(c.brandName)]];
    if (c.status === 'build') rows.push([c.kind === 'concept' ? '공개' : '완성', `${c.monthsLeft}개월 뒤${c.elite ? ' · 직속 전담팀이 맡음' : ''}`]);
    else if (c.kind === 'concept') {
      rows.push(['공개', `${c.doneYear}년 모터쇼`], ['평판', `+${Math.round(c.rep ?? 0)}`], [`${c.brand === null ? '본사' : '브랜드'} 차 수요`, `+${Math.round((c.demand ?? 0) * 1000) / 10}%${c.demandLeft ? ` · ${c.demandLeft}개월 남음` : ' · 끝남'}`],
        ['양산 반영', `${c.bodyName} 신차 평론 +${c.critic}${c.criticLeft ? ` · ${c.criticLeft}개월 남음` : ' · 끝남'}`]);
      if (c.designers?.length) rows.push(['디자이너 경험', esc(c.designers.join('·'))]);
      if (c.her) rows.push(['브랜드 유산', `+${c.her}`]);
    } else {
      rows.push(['완성', `${c.doneYear}년`], ['평론', (c.review ?? 0).toFixed(1)], ['인도', `${c.sold ?? 0}대${c.left ? ` · 남은 ${c.left}대` : ''} · 대당 ${money(c.price ?? 0)}`], ['판매액', money(c.rev ?? 0)], ['평판', `+${Math.round(c.rep ?? 0)}`],
        [`${c.brand === null ? '본사 차' : '브랜드 모델'} 수요`, `+${Math.round((c.demand ?? 0) * 100)}%${c.demandLeft ? ` · ${c.demandLeft}개월 남음` : ' · 끝남'}`]);
      if (c.her) rows.push(['브랜드 유산·격 목표', `+${c.her} · +${c.pts}점${c.ptsLeft ? `(${c.ptsLeft}개월 남음)` : '(끝남)'}`]);
    }
    return `<div class="card sp-det"><p class="lbl">${spKindName(c)}${c.themeName ? ` · ${esc(c.themeName)}` : ''}</p><h2>${esc(c.name)}</h2>${c.status === 'build' ? `<div class="prog"><u style="width:${(c.prog * 100).toFixed(1)}%"></u></div>` : ''}
      <table class="tbl">${rows.map(([a, b]) => `<tr><td>${a}</td><td class="r">${b}</td></tr>`).join('')}</table>${c.status !== 'build' && !c.ack ? `<button class="btn ink" data-act="spAck" data-id="${c.id}" style="width:100%;margin-top:8px">확인</button>` : ''}</div>`;
  }
  /** 오늘 탭: 공개·완성([확인]·[보기]), 초고급차 제안 */
  function specialTodo(t: Q.TodoItem): string {
    const id = Number(t.key.split(':')[1] ?? 0);
    if (t.kind === 'specialHalo') return tdHead('특별한 차', t.title, t.detail) + `<div class="row td-btns"><button class="btn ink" data-act="spGo" data-v="halo">초고급차 살펴보기</button><button class="btn" data-act="spAck" data-id="0">다음에</button></div>`;
    return tdHead('특별한 차', t.title, t.detail) + `<div class="td-card"><div class="sp-pair">${(() => { const c = Q.specialInfo(game!.state).cars.find((x) => x.id === id); return c ? `<figure>${thumb(spLook(c), -0.65, 240, 150)}<figcaption>${esc(c.name)}</figcaption></figure>` : ''; })()}</div><div class="row td-btns"><button class="btn ink" data-act="spAck" data-id="${id}">확인</button><button class="btn" data-act="spGo" data-v="${id}">전시 무대에서 보기</button></div></div>`;
  }
  /** 6.1.0 그룹 › 본사: 위기 대비 수단(켜고 끄기, 월 유지비·효과), 이번 달 위기 확률과 종류별 몫 */
  function prepCard(): string {
    const C = Q.crisisInfo(game!.state);
    if (C.mode === 'off') return '';
    const odds = C.block ? `<p class="hint">${esc(C.block)}</p>` : `<p class="hint">이번 달 위기가 일어날 확률 약 ${Math.round(C.chance * 1000) / 10}%</p><table class="tbl"><tr><th>종류</th><th class="r">몫</th><th>조건</th></tr>${C.weights.map((w) => `<tr><td>${esc(w.name)}</td><td class="r">${Math.round(w.share * 100)}%</td><td><small>${esc(w.why)}</small></td></tr>`).join('')}</table>`;
    return `<div class="card cr-prep"><p class="lbl">위기 대비 ${ib('term:위기 대비')} · 위기 사건 ${esc(C.modeName)}</p><h2>평소에 준비해 두면 위기가 덜 자주, 덜 아프게 옵니다</h2>
      <div class="set-list">${C.prep.map((p) => `<div class="toggle"><span>${esc(p.name)} <b class="cr-up">월 ${money(p.upkeep)}</b><small>${esc(p.effect)}</small></span><button class="btn" data-act="crPrep" data-v="${p.id}" aria-pressed="${p.on}">${p.on ? '켜짐' : '꺼짐'}</button></div>`).join('')}</div>
      <p class="note">유지비는 최근 월평균 매출에 비례하고 월 결산의 '위기 대비 유지비' 줄로 나갑니다. 지금 합계 월 ${money(C.prepTotal)}.</p>${odds}</div>`;
  }
  /** 그룹 › 본사: 맞춤 제작 부서 */
  function shopCard(): string {
    const s = game!.state, I = Q.specialInfo(s), sh = I.shop, L = sh.levels, nx = L[sh.lv], pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
    const rates = sh.rates.length ? `<table class="tbl"><tr><th>대상</th><th class="r">맞춤 주문 비율</th><th class="r">웃돈</th></tr>${sh.rates.map((r) => `<tr><td>${esc(r.name)}</td><td class="r">${pct(r.rate)}</td><td class="r">+${pct(r.prem)}</td></tr>`).join('')}</table>` : '';
    const last = s.special?.lastBespoke;
    return `<div class="card sp-shop"><p class="lbl">맞춤 제작 부서${ib('term:맞춤 제작 부서')} · ${sh.lv ? `${sh.lv}등급` : '없음'}</p><h2>${sh.lv ? `${esc(sh.target)} 구매자의 맞춤 주문` : '고급 차 구매자의 맞춤 주문을 받는 부서'}</h2>
      <div class="kpis">${kpi('월 유지비', sh.lv ? money(L[sh.lv - 1].upkeep) : '—')}${kpi('지난달 웃돈', last ? money(last) : '—')}${kpi('특별 주문', `${sh.orders}<span>건</span>`)}${kpi('누적 수입', money((I.parts?.earned.bespoke ?? 0) + (I.parts?.earned.order ?? 0)))}</div>${rates}
      ${sh.build ? `<p class="hint">${sh.build.level}등급 공사 중 · ${sh.build.left}개월 남음</p>` : nx ? `<table class="tbl" style="margin-top:8px"><tr><th>${sh.lv ? '증설하면' : '세우면'} · ${sh.lv + 1}등급</th><th class="r"></th></tr><tr><td>맞춤 주문 비율·웃돈(격 0 기준)</td><td class="r">${pct(nx.rate)} · +${pct(nx.prem)}</td></tr><tr><td>월 유지비</td><td class="r">${money(nx.upkeep)}</td></tr><tr><td>특별 주문${ib('term:특별 주문')}</td><td class="r">한 달 ${pct(config.special.shop.order.chance[sh.lv])} 확률</td></tr></table>
        ${sh.why ? `<div class="badbox" style="margin-top:8px">${esc(sh.why)}</div>` : ''}<button class="go" data-act="spShop" ${sh.why ? 'disabled' : ''}>${sh.lv ? '부서 증설' : '부서 세우기'} · ${money(nx.cost)} <small>(${nx.months}개월)</small></button>` : '<p class="hint">가장 높은 등급입니다.</p>'}
      <p class="note">고급 브랜드가 있으면 그 브랜드 구매자, 없으면 본사 대형 세단·대형 SUV·쿠페·스포츠카 구매자가 대상입니다. 브랜드 격이 높을수록 비율과 웃돈이 큽니다. 부서 건설은 위임하지 않습니다.</p></div>`;
  }

  // ----- 신차 기획 첫 화면(8.7) -----
  const EQ_WORD = (q: number) => (q < 0.03 ? '아직 없음' : q < 0.1 ? '조금' : q < 0.18 ? '보통' : '높음');
  const equityBar = (q: number) => `<div class="equity" title="이름값 ${Math.round(q * 100)}점"><span>이름값${ib('term:이름값')}</span><div class="life"><u style="width:${Math.min(100, (q / 0.3) * 100).toFixed(1)}%"></u></div><b>${EQ_WORD(q)}</b></div>`;
  /** 갈래(풀체인지·페이스리프트) 카드의 가능 여부: 차종 하나라도 되면 가능, 아니면 가장 빨리 풀리는 차종의 이유 */
  function branchOk(list: Q.NameplateEntry[], k: 'fullChange' | 'facelift'): { ok: boolean; reason: string | null } {
    const busy = busyReason();
    if (busy) return { ok: false, reason: busy };
    if (list.some((e) => e[k].ok)) return { ok: true, reason: null };
    const e = [...list].sort((a, b) => (a[k].monthsLeft || 1e9) - (b[k].monthsLeft || 1e9))[0];
    return { ok: false, reason: e ? `「${e.name}」 ${e[k].reason}` : '아직 낸 차종이 없습니다.' };
  }
  function startView(): View {
    const s = game!.state, ent = Q.planEntries(s), list = ent.nameplates, fc = branchOk(list, 'fullChange'), fl = branchOk(list, 'facelift');
    const choice = (act: string, v: string, ok: boolean, head: string, sub: string, why: string | null) =>
      `<button class="choice" data-act="${act}" data-v="${v}" ${ok ? '' : 'disabled'} aria-pressed="${startSel === v}"><b>${head}</b><small>${sub}</small>${ok || !why || ent.blockedBy && why.endsWith(ent.blockedBy) ? '' : `<em class="why">${esc(why)}</em>`}</button>`;
    const blocked = ent.blockedBy ? `<div class="badbox reg-block" style="margin-bottom:12px">지금은 개발을 시작할 수 없습니다. ${esc(ent.blockedBy)}<button class="btn" data-act="goCo" data-v="research" style="width:100%;margin-top:8px">연구 화면</button></div>` : '';
    const card1 = `<div class="card"><p class="lbl">신차 기획</p><h2>어디서 시작할까요?</h2>${blocked}<div class="choices">
      ${choice('pickNew', 'new', ent.newModel.ok, '새 차종 만들기', '새 이름으로 1세대를 만듭니다.', ent.newModel.reason)}
      ${choice('startSel', 'full', fc.ok, '풀체인지', '이름과 이름값을 이어받아 다음 세대를 새로 만듭니다.', fc.reason)}
      ${choice('startSel', 'lift', fl.ok, '페이스리프트', '판매 중인 차의 얼굴과 옵션만 바꿉니다.', fl.reason)}</div></div>`;
    const rows = list.map((e) => {
      const f = elig(e.fullChange), l = elig(e.facelift);
      return `<div class="np" data-np="${e.nameplateId}"><div class="nphead"><b>${esc(e.name)}</b><small>${e.generation}세대 · ${e.status === 'onSale' ? '판매 중' : e.status === 'ending' ? '이번 달 단종' : '단종'}</small></div>
        <p class="hint">최근 평론 <b>${score(e.reviewAvg)}</b> · 누적 판매 <b>${num(e.totalSold)}</b>대</p>${equityBar(e.equity)}
        <div class="row"><button class="btn ${startSel === 'full' ? 'ink' : ''}" data-act="goFull" data-id="${e.nameplateId}" ${f.ok ? '' : 'disabled'}>풀체인지</button><button class="btn ${startSel === 'lift' ? 'ink' : ''}" data-act="goLift" data-id="${e.generationId}" ${l.ok ? '' : 'disabled'}>페이스리프트</button></div>
        ${f.ok || f.reason === ent.blockedBy ? '' : `<p class="note why">풀체인지: ${esc(f.reason ?? '')}</p>`}${l.ok || l.reason === ent.blockedBy ? '' : `<p class="note why">페이스리프트: ${esc(l.reason ?? '')}</p>`}</div>`;
    }).join('');
    const card2 = `<div class="card" id="np-list"><p class="lbl">내 차종 ${list.length}개</p><div class="nps">${rows}</div><p class="note">이름값은 평론과 누적 판매로 쌓입니다. 이름값이 높을수록 풀체인지한 다음 세대의 출시 초기 인지도가 높습니다.</p>
      <button class="btn" data-act="cancelPlan" style="width:100%;margin-top:8px">돌아가기</button></div>`;
    const sel = sellingGens(s)[0];
    return { ov: ovTop('신차 기획', '어디서 시작할까요?', '새 차종 · 풀체인지 · 페이스리프트'), panel: card1 + card2, look: sel ? genLook(sel) : null };
  }

  // ----- 기획 초안 유지(탭 이동·저장·불러오기) -----
  /** 개발 탭을 누르면: 기획 중이면 하던 기획 단계로, 아니면 개발 화면 */
  const devScreen = (): Screen => (draft ? 'plan' : lift ? 'lift' : 'dev');
  const draftName = (): string => draft ? (draft.nameplateId ? game!.state.nameplates.find((n) => n.id === draft!.nameplateId)?.name ?? '' : draft.name.trim() || defaultName()) : lift ? nameOf(Q.generationById(game!.state, lift.genId)!) : '';
  /** 새 기획을 시작하기 전에 지금 초안을 버릴지 묻는다 */
  const dropDraft = async (): Promise<boolean> => {
    if (!draft && !lift) return true;
    if (!(await ask(`기획 중인 「${draftName()}」${lift ? ' 페이스리프트' : ''} 초안을 버리고 새로 기획할까요?`, '새로 기획', true))) return false;
    draft = null; lift = null; draftNote = ''; return true;
  };
  /** 저장 데이터의 초안 → 화면 상태(모양만 검사하고, 값이 맞는지는 fixDraft·fixLift가 화면을 그릴 때 본다) */
  function restorePlan(p: S.PlanSave | undefined): void {
    if (!p || typeof p !== 'object') return;
    const obj = (x: unknown) => !!x && typeof x === 'object';
    if (obj(p.draft) && typeof p.draft!.body === 'string' && obj(p.draft!.direction) && Array.isArray(p.draft!.options) && Array.isArray(p.draft!.team)) {
      draft = p.draft as unknown as Draft; planTab = (p.planTab === 'sum' || ALL_TABS.some(([k]) => k === p.planTab) ? p.planTab : 'body') as PlanTab;
    } else if (obj(p.lift) && Number.isInteger(p.lift!.genId) && Array.isArray(p.lift!.options) && Array.isArray(p.lift!.team)) { const L = p.lift as unknown as LiftSet; if (Number.isInteger(L.faceSeed) && Number.isInteger(L.tier)) lift = L; }
    if (obj(p.launch) && Number.isInteger(p.launch!.pid) && Q.projectById(game!.state, p.launch!.pid)) { const L = p.launch as unknown as LaunchSet; if ([L.price, L.marketing, L.wheels].every(Number.isFinite) && typeof L.color === 'string') { if (!Number.isInteger(L.show) || L.show! < 0 || L.show! >= Q.UNVEIL_SIZES.length) L.show = 0; if (typeof L.venue !== 'string') L.venue = 'hq'; launch = L; } }
  }
  /** 낡은 초안 맞추기: 맞지 않는 값만 기본값으로 바꾸고 무엇을 바꿨는지 한 줄로 남긴다 */
  function fixDraft(d: Draft): void {
    const s = game!.state, y = yearOf(s.week), out: string[] = [];
    // 저장 파일에서 온 값의 모양부터 맞춘다(틀리면 기본값)
    const base = newDraft(), int = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 0xffffffff;
    if (typeof d.name !== 'string') d.name = '';
    if (!SEGMENTS.some((g) => g.id === d.segment)) d.segment = base.segment;
    if (d.segment2 !== undefined && (d.segment2 === d.segment || !SEGMENTS.some((g) => g.id === d.segment2))) delete d.segment2; // 7.7.0
    if (!(d.budget in BUDGET)) d.budget = base.budget;
    if (!config.dev.designWeeks.includes(d.designWeeks)) d.designWeeks = base.designWeeks;
    if (!STATS.every((k) => Number.isInteger(d.direction[k]) && d.direction[k] >= 0 && d.direction[k] <= config.dev.dirMax)) d.direction = { ...base.direction };
    if (!int(d.chassisSeed)) d.chassisSeed = base.chassisSeed;
    if (!int(d.faceSeed)) d.faceSeed = base.faceSeed;
    if (typeof d.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(d.color)) d.color = base.color;
    if (!Number.isInteger(d.nameplateId) || (d.nameplateId && !s.nameplates.some((n) => n.id === d.nameplateId))) { d.nameplateId = 0; out.push('대상 차종을 찾을 수 없어 새 차종으로'); }
    d.options = d.options.filter((o) => typeof o === 'string'); d.team = d.team.filter((x) => Number.isInteger(x));
    const bodies = Q.bodiesAt(s).map((b) => b.id), pts = Q.powertrainsAt(s).map((x) => x.id), opts = new Set(Q.optionsAt(s).map((o) => o.id));
    if (!bodies.includes(d.body)) { out.push(`차체를 ${bodyById(bodies[0]).name}${josa(bodyById(bodies[0]).name, '으로/로')}`); d.body = bodies[0]; }
    if (!pts.includes(d.powertrain)) { out.push(`동력을 ${powertrainById(pts[0]).name}${josa(powertrainById(pts[0]).name, '으로/로')}`); d.powertrain = pts[0]; }
    if (d.battery !== undefined && !Q.BATTERIES.includes(d.battery)) delete d.battery; // 1.2.0 저장 파일에서 온 배터리 값
    const nt = powertrainById(d.powertrain).tiers.length; if (!(d.tier >= 1 && d.tier <= nt)) { d.tier = Math.min(2, nt); out.push('동력 등급을 표준으로'); }
    { const e = eqOf(d), lost = Object.keys(e).filter((o) => !opts.has(o)); setEquip(d, Object.fromEntries(Object.entries(e).filter(([o]) => opts.has(o)))); if (lost.length) out.push(`쓸 수 없는 장비 ${lost.length}개를 뺌`); } // 1.1.0 장비 구성 기준(options는 파생)
    const team = keepIdle(d.team); if (team.length !== d.team.length) { out.push(`다른 일을 맡았거나 회사를 떠난 직원 ${d.team.length - team.length}명을 팀에서 뺌`); d.team = team; }
    if (d.year !== undefined && d.year !== y) out.push(`해가 바뀌어(${d.year}년 → ${y}년) 예상 등급을 다시 계산함`);
    d.year = y;
    if (out.length) draftNote = `초안을 지금 상황에 맞췄습니다: ${out.join(', ')}.`;
  }
  function fixLift(L: LiftSet): void {
    const s = game!.state, opts = new Set(Q.optionsAt(s).map((o) => o.id)), out: string[] = [];
    { const e = eqOf(L), lost = Object.keys(e).filter((o) => !opts.has(o)); setEquip(L, Object.fromEntries(Object.entries(e).filter(([o]) => opts.has(o)))); if (lost.length) out.push(`쓸 수 없는 장비 ${lost.length}개를 뺌`); }
    const team = keepIdle(L.team); if (team.length !== L.team.length) { out.push(`다른 일을 맡았거나 회사를 떠난 직원 ${L.team.length - team.length}명을 팀에서 뺌`); L.team = team; }
    if (out.length) draftNote = `초안을 지금 상황에 맞췄습니다: ${out.join(', ')}.`;
  }
  const noteBox = () => (draftNote ? `<div class="warnbox draft-note" style="margin-bottom:12px">${esc(draftNote)}</div>` : '');

  // ----- 신차 기획(새 차종·풀체인지) -----
  function newDraft(npId = 0): Draft {
    const s = game!.state, n = npId ? s.nameplates.find((x) => x.id === npId) : undefined, prev = n?.generations.at(-1);
    const seeds = { nameplateId: npId, chassisSeed: Q.lookCandidates(s, npId, 'chassis')[0], faceSeed: Q.lookCandidates(s, npId, 'face', 'nextGen')[0], team: idleDev().map((x) => x.id) };
    if (n && prev) { // 0.8.0 전작 그대로: 고객층·동력·옵션에 개발 방향·예산·설계 기간까지(예전 저장의 세대는 기본값). 쓸 수 없게 된 값은 fixDraft가 맞춘다
      const e = currentEdition(prev), opts = new Set(Q.optionsAt(s).map((o) => o.id)), pl = prev.plan, req = new Set(Q.requiredOptions(s));
      const d: Draft = { name: n.name, body: prev.body, segment: prev.segment, ...(prev.segment2 ? { segment2: prev.segment2 } : {}), powertrain: prev.powertrain, tier: e.tier, options: e.options.filter((o) => opts.has(o) && !req.has(o)), direction: pl ? { ...pl.direction } : { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: pl?.budget ?? 'normal', designWeeks: pl?.designWeeks ?? config.dev.designWeeks[1] ?? config.dev.designWeeks[0], color: PAINT[(Math.max(0, PAINT.findIndex((p) => p[1] === e.color)) + 3) % PAINT.length][1], mode: 'sum', ...seeds }; // 1.0.0 풀체인지는 새 색을 제안
      // 1.0.0 풀체인지 기본 모양: 전작과 충분히 다른 첫 후보(옆모습·얼굴)
      const base = lookOf({ body: d.body, powertrain: d.powertrain, tier: d.tier, color: d.color, wheels: 1, year: yearOf(s.week), chassisSeed: d.chassisSeed, faceSeed: d.faceSeed });
      d.chassisSeed = LP.firstDistinct('chassis', planCtx(d, 'chassis', base)); d.faceSeed = LP.firstDistinct('face', planCtx(d, 'face', { ...base, chassisSeed: d.chassisSeed }));
      setEquip(d, edEquip(e, d.options), 'prev'); // 1.1.0 풀체인지는 전작 구성을 물려받는다
      if (e.battery) d.battery = e.battery; // 1.2.0 전작 배터리 용량
      return d;
    }
    const first = !s.nameplates.length && !s.projects.length && (() => { try { return localStorage.getItem(PLANNED_KEY) !== '1'; } catch { return true; } })();
    const okB = Q.bodiesAt(s).filter((b) => !Q.lockReason(s, 'body', b.id)), okP = Q.powertrainsAt(s).filter((x) => !Q.lockReason(s, 'powertrain', x.id)); // 6.2.0 판 조건이 막지 않는 첫 차체·동력
    const d0: Draft = { name: '', body: (okB[0] ?? Q.bodiesAt(s)[0]).id, segment: 'worker', powertrain: (okP[0] ?? Q.powertrainsAt(s)[0]).id, tier: 2, options: [], direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1] ?? config.dev.designWeeks[0], color: PAINT[0][1], mode: first ? 'step' : 'sum', ...seeds };
    d0.segment = Q.planPreview(s, d0).bestSegment; // 기본 고객층: 이 차가 가장 매력적인 고객층
    setEquip(d0, EQ.recommendedEquip(s, d0.body, d0.segment, d0.powertrain), 'rec'); // 1.1.0 새 기획은 추천 구성으로 시작
    return d0;
  }
  // ----- 1.1.0 장비 구성: equip이 기준, options(넣은 장비 전부)는 지금 sim에 넘기는 파생값 -----
  /** 판의 장비 구성(sim에 equip이 없으면 옵션 = 모두 기본 장비) */
  const edEquip = (e: { options: string[] }, fallback?: string[]): EQ.Equip => { const x = (e as { equip?: EQ.Equip }).equip; return x ? { ...x } : EQ.fromOptions(fallback ?? e.options); };
  function setEquip(o: { equip?: EQ.Equip; options: string[]; equipMode?: string }, e: EQ.Equip, mode?: 'rec' | 'prev' | 'custom'): void {
    const req = new Set(Q.requiredOptions(game!.state)); o.equip = Object.fromEntries(Object.entries(e).filter(([k]) => !req.has(k))); o.options = EQ.toOptions(o.equip);
    if (mode && 'equipMode' in o || mode) o.equipMode = mode;
  }
  const eqOf = (o: { equip?: EQ.Equip; options: string[] }): EQ.Equip => (o.equip ??= EQ.fromOptions(o.options));
  /** 판매 중인 세대의 장비 정보(지금 판의 구성). legacy는 판에 붙은 표시도 본다 */
  const genEquipInfo = (g: Generation) => { const ed = currentEdition(g), ei = EQ.equipInfo(game!.state, { body: g.body, segment: g.segment, powertrain: g.powertrain, equip: edEquip(ed), equipLegacy: !!ed.equipLegacy }); return { ...ei, legacy: !!ei.totals.legacy, legacyText: ei.totals.legacyText ?? '옛 구성 · 다음 페이스리프트부터 장비 기대가 적용됩니다' }; };
  const MODE_WORD = { rec: '추천 구성', prev: '전작 구성', custom: '직접 고름' } as const;
  /** 전작 이후 기대가 바뀐 장비(규제 의무 장비는 자동으로 들어가므로 빼고 보인다) */
  const eqChanges = (e: EQ.Equip, body: string, seg: string) => { const req = new Set(Q.requiredOptions(game!.state)); return EQ.equipChanges(game!.state, e, body, seg).filter((c) => !req.has(c.id)); };
  /** 1.1.0 개발 중(설계 단계) 장비 다시 고르기 창 */
  let projEq: { pid: number; options: string[]; equip?: EQ.Equip; equipMode?: string } | null = null;
  function showProjEquip(): void {
    const s = game!.state, p = projEq && Q.projectById(s, projEq.pid); if (!p || !projEq) return;
    sheetBody.innerHTML = `<div class="proj-eq"><div class="eyebrow"><i></i>개발 중 · ${esc(p.name)}</div><h2>장비 다시 고르기</h2><p class="hint">설계 단계에서만 바꿀 수 있고 비용은 들지 않습니다.</p>
      ${EQ.equipPicker(s, { body: p.body, segment: p.segment, powertrain: p.powertrain, tier: p.tier, equip: eqOf(projEq) }, 'proj', ib)}
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">닫기</button><button class="btn ink" data-act="projEquipApply">이 구성으로 바꾸기</button></div></div>`;
    openSheet(); renderTop();
  }
  /** 장비 고르기 칸(기획·페이스리프트 공통) */
  function equipView(t: 'plan' | 'lift'): string {
    const s = game!.state;
    if (t === 'plan' && draft) { const e = eqOf(draft), prev = draft.nameplateId ? s.nameplates.find((n) => n.id === draft!.nameplateId)?.generations.at(-1) : undefined;
      return EQ.equipPicker(s, { ...draft, equip: e }, 'plan', ib, prev ? eqChanges(e, draft.body, draft.segment) : [], MODE_WORD[draft.equipMode ?? 'custom']); }
    if (t === 'lift' && lift) { const g = Q.generationById(s, lift.genId); if (!g) return ''; const e = eqOf(lift);
      return EQ.equipPicker(s, { body: g.body, segment: g.segment, powertrain: g.powertrain, tier: lift.tier, equip: e }, 'lift', ib, eqChanges(e, g.body, g.segment)); }
    return '';
  }
  /** 팀으로 고를 수 있는 직원: 프로젝트에 배치되지 않은 개발 직무(교육·휴식 중이면 그동안 일하지 않음) */
  const idleDev = () => { const lab = new Set(game!.state.staff.filter((x) => x.lab).map((x) => x.id)); return Q.staffInfo(game!.state).filter((x) => x.projectId === null && x.role !== 'sales' && !lab.has(x.id)); }; // 전담 연구원은 개발에 넣지 않는다
  /** 팀 고르기(기획 마지막 단계·페이스리프트). 고를 수 없게 된 직원은 빼고 돌려준다 */
  // 1.0.0 고객층에 맞는 자동 배치: 선택(엔지니어 1명 연구에 남기기·다른 개발 중인 직원 포함)과 마지막 결과 요약(팀이 그대로일 때만 보인다)
  const teamOpt = { keepEng: true, busy: false };
  let autoNote: { act: string; team: string; html: string } | null = null;
  /** 고를 수 있는 직원: 쉬는 개발 직원 + (선택) 다른 개발 중인 직원. 전담 연구원은 넣지 않는다 */
  const pickable = () => { const lab = new Set(game!.state.staff.filter((x) => x.lab).map((x) => x.id)); return Q.staffInfo(game!.state).filter((x) => x.role !== 'sales' && !lab.has(x.id) && (x.projectId === null || teamOpt.busy)); };
  /** 페이스리프트 팀 고르기용 기획 값(그 세대의 차체·고객층·동력, 방향은 고르게). shortcut: 페이스리프트는 디자인 점수만 쌓이므로 매력 추정은 근사 */
  const liftSpec = (L: LiftSet): ProjectSpec | null => { const g = Q.generationById(game!.state, L.genId); if (!g) return null; const w = Q.faceliftPreview(game!.state, L.genId, { options: L.options, tier: L.tier })?.designWeeks ?? config.dev.designWeeks[0];
    const even = Math.floor(config.dev.dirTotal / STATS.length); return { name: nameOf(g), body: g.body, segment: g.segment, powertrain: g.powertrain, tier: L.tier, options: L.options, direction: Object.fromEntries(STATS.map((k) => [k, even])) as Stats, budget: 'normal', designWeeks: w }; };
  function teamPicker(team: number[], act: string, spec?: ProjectSpec | null): string {
    const list = pickable(), busy = busyReason(), s = game!.state, pname = (id: number | null) => s.projects.find((p) => p.id === id)?.name ?? '';
    const sw = (k: 'keepEng' | 'busy', label: string) => `<label class="chk"><input type="checkbox" data-topt="${k}" ${teamOpt[k] ? 'checked' : ''}> ${label}</label>`;
    const auto = spec ? `<div class="auto-team"><button class="btn ink" data-act="autoTeam" data-v="${act}">고객층에 맞게 자동 배치</button>${sw('keepEng', '연구에 엔지니어 1명 남기기')}${sw('busy', '다른 개발 중인 직원도 포함')}</div>
      ${autoNote?.act === act && autoNote.team === [...team].sort((a, b) => a - b).join() ? autoNote.html : ''}` : '';
    const E = Q.eliteInfo(s), fBusy = Q.futureEliteBusy(s), mBusy = Q.motorEliteBusy(s) || fBusy, eIdle = list.filter((x) => x.elite && x.projectId === null), withE = team.some((id) => s.staff.find((y) => y.id === id)?.elite);
    const eMiss = E.missing.filter((r) => !eIdle.some((x) => ROLE_NAME[x.role] === r)), eRoles = (['디자이너', '엔지니어', '테스터'] as const).filter((r) => !eIdle.some((x) => ROLE_NAME[x.role] === r));
    const elite = !E.open || !E.used ? '' : `<div class="elite-pick"><button class="btn ink" data-act="eliteTeam" data-v="${act}" ${E.busy || mBusy || !eIdle.length ? 'disabled' : ''}>직속 전담팀 ${eIdle.length}명 고르기</button>${ib('term:직속 전담팀')}
      ${E.busy ? '<small class="hint">전담팀이 다른 차를 개발 중입니다.</small>' : fBusy ? '<small class="hint">전담팀이 미래 기술 과제에 배치되어 있습니다. 연구 화면에서 빼면 차를 개발할 수 있습니다.</small>' : mBusy ? '<small class="hint">전담팀이 올해 모터스포츠에 배치되어 12월 결산까지 차를 개발할 수 없습니다.</small>' : eRoles.length && eIdle.length ? `<small class="warn-t">전담팀에 지금 쉬는 ${esc(eRoles.join('·'))}${josa(eRoles.at(-1)!, '이/가')} 없습니다${eMiss.length ? '' : '(개발·교육 중)'}.</small>` : withE ? '<small class="hint">전담팀원이 들어가 이 개발은 전담팀 자리를 씁니다.</small>' : ''}</div>`;
    const regBusy = Q.teamsUsed(s) >= Q.devTeams(s) && !withE ? `<div class="warnbox">${mBusy ? `일반 개발팀이 모두 바쁘고 직속 전담팀은 ${fBusy ? '미래 기술 과제' : '모터스포츠'}에 배치되어 있습니다. 진행 중인 개발이 끝나면 시작할 수 있습니다.` : '일반 개발팀이 모두 바쁩니다. 전담팀원을 넣어야 시작할 수 있습니다.'}</div>` : '';
    return `<div class="team-pick"><p class="lbl" style="margin-top:14px">개발팀 구성 <span class="team-n">${team.length}명</span></p>
      ${busy ? `<div class="badbox">${esc(busy)}</div>` : ''}${elite}${regBusy}${auto}
      ${list.length ? `<div class="picks">${list.map((x) => `<button class="pick${x.elite ? ' elite' : ''}" data-act="${act}" data-id="${x.id}" aria-pressed="${team.includes(x.id)}"><i aria-hidden="true"></i><span><b>${esc(x.name)}${x.elite ? ' <em class="e-tag">전담</em>' : ''}</b><small>${ROLE_NAME[x.role]} · ${ROLE_SKILL[x.role]} ${x.ability}${x.projectId !== null ? ` · 「${esc(pname(x.projectId))}」 개발 중(넣으면 그 개발에서 빠짐)` : x.status === 'training' ? ` · 교육 중(${x.weeksLeft}주 동안 일 못 함)` : x.status === 'resting' ? ` · 휴식 중(${x.weeksLeft}주)` : x.conditionMult < 1 ? ' · 지침' : ''}</small></span></button>`).join('')}</div>`
        : '<div class="warnbox">쉬고 있는 개발 직원이 없습니다. 회사 탭에서 채용하거나 다른 개발에서 직원을 빼야 합니다.</div>'}
      <p class="note">${teamOpt.busy ? '다른 차를 개발 중인 직원을 넣으면 개발을 시작할 때 그 개발에서 빠집니다.' : '다른 차를 개발 중인 직원은 고를 수 없습니다(위 선택을 켜면 고를 수 있습니다).'} 인원을 줄이면 예상 등급이 내려가고 개발비(인건비)는 줄어듭니다.</p></div>`;
  }
  /** [고객층에 맞게 자동 배치]: Q.bestTeam 결과로 팀을 바꾸고 요약(고른 사람, 매력 전→후, 개발비·기간)을 남긴다 */
  function autoTeam(act: string): void {
    const s = game!.state, o = act === 'liftTeam' ? lift : act === 'dvTeam' ? derive : draft, spec = act === 'liftTeam' ? (lift ? liftSpec(lift) : null) : act === 'dvTeam' ? (derive ? deriveSpec(derive) : null) : draft;
    if (!o || !spec) return;
    const before = Q.teamPreview(s, o.team, spec), r = Q.bestTeam(s, spec, { keepEngineer: teamOpt.keepEng, includeBusy: teamOpt.busy });
    if (!r.team.length) return err('배치할 수 있는 직원이 없습니다. 교육·휴식 중이거나 다른 개발에 배치된 직원은 넣지 않습니다.');
    o.team = r.team;
    const names = r.team.map((id) => { const x = s.staff.find((y) => y.id === id)!; return `${esc(x.name)}(${ROLE_NAME[x.role]}${x.projectId !== null ? ' · 다른 개발에서 옮김' : ''})`; }).join(', ');
    autoNote = { act, team: r.team.join(), html: `<div class="okbox auto-note"><b>자동 배치 ${r.team.length}명</b>: ${names}<br>고객층 매력 ${score(before.segmentScore)} → <b>${score(r.segmentScore)}</b> · 예상 개발비 ${money(before.cost)} → <b>${money(r.cost)}</b> · 기간 약 ${r.weeks}주${r.reason.length ? `<ul>${r.reason.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<small>그대로 쓰거나 아래에서 직접 고칠 수 있습니다(고치면 이 요약은 사라집니다).</small></div>` };
    render();
  }
  /** 개발 시작 직전: 다른 개발에서 옮겨 올 직원을 먼저 빼고, 시작이 실패하면 원래 개발로 돌려놓는다 */
  function withMoved(team: number[], start: () => boolean): boolean {
    const g = game!, moved = g.state.staff.filter((x) => team.includes(x.id) && x.projectId !== null).map((x) => [x.id, x.projectId as number] as const);
    for (const [id] of moved) g.command({ type: 'assign', staffId: id, projectId: null });
    const ok = start();
    if (!ok) for (const [id, pid] of moved) g.command({ type: 'assign', staffId: id, projectId: pid });
    return ok;
  }
  const keepIdle = (team: number[]) => { const ok = new Set(pickable().map((x) => x.id)); return team.filter((id) => ok.has(id)); };
  const defaultName = () => { const n = game!.state.nameplates.length, list = ['아리아', '노바', '솔라', '루나', '벨로', '오로라', '테라', '시리우스', '카덴', '에르타']; return list[n % list.length]; };
  const dirLeft = (d: Draft) => config.dev.dirTotal - STATS.reduce((a, k) => a + d.direction[k], 0);
  const COMPARE = { better: '전작보다 좋음', worse: '전작만 못함', same: '전작과 비슷함' } as const;
  function planView(): View {
    const s = game!.state, d = draft!, y = yearOf(s.week), full = d.nameplateId > 0;
    const n = full ? s.nameplates.find((x) => x.id === d.nameplateId) : undefined, prev = n?.generations.at(-1);
    fixDraft(d);
    const sub = d.subId === undefined ? undefined : s.subs?.find((x) => x.id === d.subId), steam = sub ? Q.subTeam(s, sub) : []; // 3.1.0 자회사 신차 기획: 가상 팀, 영역 안
    const teamPv = (spec: ProjectSpec) => (sub ? Q.planPreview(s, spec, steam) : Q.teamPreview(s, d.team, spec)), spv = sub ? Q.subPlanPreview(s, sub, d, sub.lux ? planPlat : 'hq') : null;
    const fcp = full ? Q.fullChangePreview(s, d.nameplateId, d) : null, name = full ? n!.name : d.name.trim() || defaultName();
    const tp = teamPv(d), est = { ...tp, cost: spv ? spv.cost : tp.cost * (fcp?.costMult ?? 1) }; // 고른 팀 기준(풀체인지는 개발비 할인 반영)
    if (sub) { const segs = (SUBS.kinds[sub.kind] as { segments?: string[] }).segments ?? []; tp.bestSegment = [...segs].sort((a, b) => teamPv({ ...d, segment: b }).segmentScore - teamPv({ ...d, segment: a }).segmentScore || (a < b ? -1 : 1))[0] ?? d.segment; } // 더 맞는 고객층도 영역 안에서
    const compare = fcp ? (est.avg > fcp.prevAvg ? 'better' : est.avg < fcp.prevAvg ? 'worse' : 'same') : 'same';
    const lk = (o: Partial<Draft> = {}) => { const x = { ...d, ...o }; return lookOf({ body: x.body, powertrain: x.powertrain, tier: x.tier, color: x.color, wheels: 1, year: y, chassisSeed: x.chassisSeed, faceSeed: x.faceSeed }); };
    const look = lk(), tabs = planTabs(d);
    if (planTab !== 'sum' && !tabs.some(([k]) => k === planTab)) planTab = d.mode === 'step' ? tabs[0][0] : 'sum';
    const onSum = planTab === 'sum', sumMode = d.mode !== 'step';
    const ovh = ovTop(sub ? `${esc(sub.name)} 신차 기획 · 직접 운영` : full ? `풀체인지 기획 · ${(prev?.number ?? 0) + 1}세대` : '새 차 기획 · 설계 전', `<span id="pname-ov">${esc(name)}</span>${full ? `<small>${(prev?.number ?? 0) + 1}세대</small>` : ''}`, specLine(d.body, d.powertrain, d.tier, d.segment)) + ovScore(`예상 등급${ib('term:예상 등급')}`, est.avg) + ovHint;
    const bodyWarn = fcp?.bodyChanged ? `<div class="warnbox body-warn" style="margin-top:10px">차체를 바꾸면 이름값이 절반만 이어집니다(${EQ_WORD(fcp.equityBase)} → ${EQ_WORD(fcp.equity)}). 개발비 할인도 없어집니다.</div>` : '';
    let body = '';
    if (onSum) body = planSummary(d, est, tp, fcp, compare, look);
    else if (planTab === 'prev' && prev) {
      const e = currentEdition(prev), sold = n!.generations.reduce((a, g) => a + g.totalSold, 0);
      body = `<div class="prevsum"><div class="ph">${thumb(genLook(prev), -0.65, 240, 150)}</div><div><b>${esc(n!.name)} ${prev.number}세대${e.kind === 'facelift' ? ' · 페이스리프트' : ''}</b><p class="hint">${Q.monthLabel(prev.launchMonth)} 출시 · ${bodyById(prev.body).name} · ${segName(prev.segment)}용</p></div></div>
        <div class="kpis" style="margin-top:10px">${kpi(`평론 평균${ib('term:평론 평균')}`, score(prev.reviewAvg))}${kpi('누적 판매', `${qty(sold)}<span>대</span>`)}${kpi('예상 재구매', `월 ${num(fcp?.rebuyPerMonth ?? 0)}<span>대</span>`)}</div>
        ${equityBar(fcp?.equityBase ?? 0)}
        <p class="lbl" style="margin-top:12px">이어받는 것</p><ul class="inherit"><li>차 이름 「${esc(n!.name)}」${josa(n!.name, '과/와')} 이름값(출시 초기 인지도 가산)</li><li>전 세대 고객의 재구매(첫 12개월, 매달 약 ${num(fcp?.rebuyPerMonth ?? 0)}대)</li><li>같은 차체면 개발비 ${Math.round(config.lifecycle.fullChange.sameBodyCost * 100)}%만 듭니다</li></ul>
        <div class="okbox" style="margin-top:10px">새 세대를 출시하면 ${prev.number}세대는 그 달 말에 단종됩니다(생산 라인을 이어 씁니다).</div>`;
    } else if (planTab === 'body') {
      const open = new Set(Q.bodiesAt(s).map((b) => b.id).filter((b) => !sub || sub.bodies.includes(b)));
      body = `${sub ? `<p class="hint" style="margin-bottom:8px">${esc(sub.name)}${josa(sub.name, '이/가')} 맡은 영역의 차급만 고를 수 있습니다.</p>` : ''}<div class="opts">${BODIES.filter((b) => open.has(b.id)).map((b) => { const why = sub ? null : Q.lockReason(s, 'body', b.id); return `<button class="opt${why ? ' rule-lock' : ''}" data-act="pick" data-k="body" data-v="${b.id}" data-tip="body:${b.id}" aria-pressed="${d.body === b.id}"${why ? ' disabled aria-disabled="true"' : ''}>${ib(`body:${b.id}`, b.name)}${silhouetteSvg(lk({ body: b.id }))}<b>${esc(b.name)}</b><small>기준 가격 ${money(b.basePrice)}</small>${why ? `<small class="why">잠김: ${esc(why)}(판 조건)</small>` : `<span class="cost">원가 ${money(b.cost)}</span>`}</button>`; }).join('')}</div>${!sub && BODIES.some((b) => !open.has(b.id)) ? `<p class="lbl" style="margin-top:12px">연구로 여는 차체</p><div class="locked-row">${BODIES.filter((b) => !open.has(b.id)).map((b) => lockedOpt('body', b.id, `<b>${esc(b.name)}</b>`, 'lock-chip')).join('')}</div>` : ''}<p class="note">아직 못 쓰는 차체는 연구로 엽니다. 누르면 연구 화면으로 갑니다.</p>${bodyWarn}
      <p class="lbl" style="margin-top:14px">색상(출시 때 바꿀 수 있음)</p>${paints('pick', d.color)}`;
    }
    else if (planTab === 'look') {
      // 1.0.0 후보 6개 + 다른 후보 보기 + 직접 고르기, 풀체인지는 전작과 나란히
      LP.lookKey(`plan:${d.nameplateId}:${d.body}`);
      const cmp = full && prev ? `<p class="lbl">${prev.number}세대 → 새 세대</p>${LP.compareHtml({ ...genLook(prev), color: look.color }, look, thumb, true, [`${prev.number}세대`, `${prev.number + 1}세대(고른 모양)`])}` : '';
      body = `${cmp}<p class="lbl"${cmp ? ' style="margin-top:14px"' : ''}>옆모습(차대) 후보</p>${LP.candHtml('chassis', planCtx(d, 'chassis', look), d.chassisSeed, thumb, 'pick')}
        <p class="lbl" style="margin-top:14px">얼굴(앞뒤 모습) 후보</p>${LP.candHtml('face', planCtx(d, 'face', look), d.faceSeed, thumb, 'pick')}
        <p class="note">모양은 겉모습만 바꾸며 능력치와는 관계가 없습니다. 고른 모양은 무대의 차에 바로 반영됩니다.</p>`;
    } else if (planTab === 'seg') body = `<p class="lbl">겨냥 고객층${ib('term:겨냥 고객층')}</p><div class="opts">${SEGMENTS.filter((g) => !sub || (SUBS.kinds[sub.kind] as { segments?: string[] }).segments?.includes(g.id)).map((g) => {
      const top = (Object.entries(g.w) as [Stat, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => STAT_NAME[k]).join('·');
      const mk = Q.comboMark(s, d.body, g.id), tag = mk ? `<span class="tag mk">${mk} ${MARK_WORD[mk]}</span>` : '<span class="tag q">? 출시해 보면 알 수 있습니다</span>';
      return `<button class="opt" data-act="pick" data-k="segment" data-v="${g.id}" data-tip="seg:${g.id}" aria-pressed="${d.segment === g.id}">${ib(`seg:${g.id}`, g.name)}<b>${esc(g.name)}</b><small class="appeal">매력 <b>${score(teamPv({ ...d, segment: g.id }).segmentScore)}</b>${g.id === tp.bestSegment ? ' · 가장 맞음' : ''}</small><small>중시: ${top}</small><small>${g.eps >= 2 ? '가격에 민감함' : '가격보다 만족도 중시'}</small>${tag}</button>`;
    }).join('')}</div>${sub ? '' : seg2Box(d)}${buyerBox(d, tp.stats)}<p class="note">궁합${ib('term:궁합')} 차체와 고객층에는 궁합(◎ 잘 맞음 · ○ 무난 · △ 덜 맞음 · × 안 맞음)이 있습니다. 한 번 출시해 본 조합만 궁합이 보입니다. 기록 탭의 조합 노트에 모입니다.</p>`;
    else if (planTab === 'power') {
      const open = new Set(Q.powertrainsAt(s).map((x) => x.id)), pt = powertrainById(d.powertrain), add = Q.ptCostAdd(s, d.powertrain, d.battery, Q.projectPlatform(s, d));
      body = `<p class="lbl">동력 종류 <span class="lblterms">동력 단계${ib('term:동력 단계')}</span></p><div class="seg pts">${POWERTRAINS.map((x) => { const t = UNLOCK_TECH.get(`powertrain:${x.id}`); return open.has(x.id) || !t
        ? (Q.lockReason(s, 'powertrain', x.id) ? `<button class="rule-lock" data-act="pick" data-k="powertrain" data-v="${x.id}" data-tip="pt:${x.id}" aria-pressed="false" disabled aria-disabled="true">${esc(x.name)}${ib(`pt:${x.id}`, x.name)}<small>잠김: ${esc(Q.lockReason(s, 'powertrain', x.id)!)}</small></button>` // 6.2.0 판 조건
          : `<button data-act="pick" data-k="powertrain" data-v="${x.id}" data-tip="pt:${x.id}" aria-pressed="${d.powertrain === x.id}">${esc(x.name)}${ib(`pt:${x.id}`, x.name)}<small>${Q.ptLevel(s, x.id)}단계까지 연구</small></button>`)
        : `<button class="locked" data-act="goResearch" data-v="${t.id}" data-lock="powertrain:${x.id}" data-tip="pt:${x.id}">${esc(x.name)}${ib(`pt:${x.id}`, x.name)}<small>연구 필요</small></button>`; }).join('')}</div>
        <p class="lbl">${esc(pt.name)} 등급${ib('term:동력 등급')}</p><div class="opts">${pt.tiers.map((t, i) => `<button class="opt" data-act="pick" data-k="tier" data-v="${i + 1}" data-tip="tier:${i + 1}" aria-pressed="${d.tier === i + 1}">${ib(`tier:${i + 1}`, t.name)}<b>${esc(t.name)}</b><small class="lv">${esc(pt.name)} ${Q.levelForTier(s, d.powertrain, i + 1)}단계</small><small>${TIER_SUB[i] ?? ''}</small><span class="cost">${t.costAdd ? `원가 +${Math.round(t.costAdd * 100)}%` : '원가 기본'}</span></button>`).join('')}</div>
        ${add ? `<p class="hint pt-add" style="margin-top:10px">${esc(pt.name)} 동력은 차 원가가 <b>${Math.round(add * 100)}%</b> 더 듭니다.${pt.minCostAdd !== undefined ? ' 배터리를 연구하면 줄어듭니다.' : ''}</p>` : ''}${ptNote(pt)}${d.powertrain === EV ? batteryBox(d) + chargeBox() : ''}
        <p class="note">단계는 연구로 오릅니다. 등급은 연구한 가장 높은 단계(고급)에서 한두 단계 낮춘 것입니다. 고급 동력을 고르면 차에 스포일러가 붙습니다.</p>`;
    } else if (planTab === 'opt') body = equipView('plan');
    else if (planTab === 'dir') {
      const left = dirLeft(d);
      body = `<p class="left">남은 점수 <b>${left}</b> / ${config.dev.dirTotal}점${ib('term:개발 방향')}</p>${STATS.map((k) => `<div class="dir"><span>${STAT_NAME[k]}${ib(`stat:${k}`, STAT_NAME[k])}</span><button data-act="dir" data-k="${k}" data-v="-1" aria-label="${STAT_NAME[k]} 빼기" ${d.direction[k] <= 0 ? 'disabled' : ''}>−</button><div class="dots" aria-label="${STAT_NAME[k]} ${d.direction[k]}점">${Array.from({ length: config.dev.dirMax }, (_, i) => `<i class="${i < d.direction[k] ? 'on' : ''}"></i>`).join('')}</div><button data-act="dir" data-k="${k}" data-v="1" aria-label="${STAT_NAME[k]} 더하기" ${d.direction[k] >= config.dev.dirMax || left <= 0 ? 'disabled' : ''}>+</button></div>`).join('')}<p class="note">한 능력치에 0~${config.dev.dirMax}점을 줄 수 있습니다. 2점이 보통이며, 많이 줄수록 그 능력치가 더 크게 오릅니다. ${config.dev.dirTotal}점을 모두 나눠야 개발을 시작할 수 있습니다.</p>`;
    } else body = `<p class="lbl">예산</p><div class="opts">${(Object.keys(BUDGET) as Budget[]).map((b) => `<button class="opt" data-act="pick" data-k="budget" data-v="${b}" aria-pressed="${d.budget === b}"><b>${BUDGET[b].name}</b><small>${BUDGET[b].sub}</small></button>`).join('')}</div>
      <p class="lbl" style="margin-top:14px">설계 기간</p><div class="opts">${config.dev.designWeeks.map((w, i) => `<button class="opt" data-act="pick" data-k="designWeeks" data-v="${w}" aria-pressed="${d.designWeeks === w}"><b>${w}주</b><small>${['빠르지만 점수가 적음', '보통', '오래 걸리지만 점수가 많음'][i] ?? ''}</small></button>`).join('')}</div>${bodyWarn}${sub ? `<div class="okbox" style="margin-top:14px">개발은 ${esc(sub.name)}의 가상 개발팀(${steam.length}명, 능력 ${steam[0]?.ability ?? 0})이 합니다. 자회사에는 자체 직원이 없어 본사 개발 직원 평균 능력으로 계산하고, 사장이 있으면 능력이 조금 오릅니다. 본사 직원은 빠지지 않습니다.</div>` : teamPicker(d.team, 'teamPick', d)}`;
    const ti = tabs.findIndex(([k]) => k === planTab), last = ti === tabs.length - 1 && !sumMode, left = dirLeft(d), dirNo = tabs.findIndex(([k]) => k === 'dir') + 1;
    const nameBox = full ? `<p class="lbl">차 이름(이어받음)</p><p class="namefix">${esc(name)} <small>${(prev?.number ?? 0) + 1}세대</small></p>${rmNextLine(d.nameplateId)}`
      : `<p class="lbl">차 이름</p><div class="name-row"><input class="namein" id="pname" type="text" maxlength="${config.nameMax}" value="${esc(d.name)}" placeholder="${esc(defaultName())}" aria-label="차 이름">${pastBtn('pname')}</div>${rmPicker(d.subId, 'rmPick', d.name.trim())}${namePick('plan', d.name.trim(), d.body)}`;
    const card1 = `<div class="card">${nameBox}
      ${onSum ? '' : `<div class="seg steps" role="tablist" style="margin-top:12px">${sumMode ? '<button role="tab" data-act="ptab" data-v="sum" aria-selected="false">≡<small>요약</small></button>' : ''}${tabs.map(([k, l], i) => `<button role="tab" data-act="ptab" data-v="${k}" aria-selected="${planTab === k}">${i + 1}<small>${l}</small></button>`).join('')}</div>`}
      ${noteBox()}${regBox(d)}${onSum ? '' : `<h3>${tabs[ti][1]}</h3>`}${body}
      ${last && left ? `<div class="warnbox" style="margin-top:12px">개발 방향 점수가 ${left}점 남았습니다(${dirNo}번 단계).</div>` : ''}
      ${fcp && !fcp.eligibility.ok ? `<div class="badbox" style="margin-top:12px">${esc(fcp.eligibility.reason ?? '')}</div>` : ''}
      ${onSum ? '' : sumMode ? '<div class="row" style="margin-top:12px"><button class="btn" data-act="ptab" data-v="sum">← 요약으로</button><button class="go" data-act="startDev">개발 시작 <span aria-hidden="true">→</span></button></div>'
        : `<div class="row" style="margin-top:12px">${ti > 0 ? `<button class="btn" data-act="ptab" data-v="${tabs[ti - 1][0]}">← 이전</button>` : ''}${last ? '<button class="go" data-act="startDev">개발 시작 <span aria-hidden="true">→</span></button>' : `<button class="btn" data-act="ptab" data-v="${tabs[ti + 1][0]}">다음 →</button>`}</div><button class="btn ink plan-mode" data-act="planMode" data-v="sum" style="width:100%;margin-top:8px">한 화면 요약으로 보기</button>`}</div>`;
    const fcKpis = fcp ? `${kpi('전작 대비', COMPARE[compare], compare === 'worse' ? 'neg' : compare === 'better' ? 'pos' : '')}${kpi('이어받는 이름값', EQ_WORD(fcp.equity))}${kpi('예상 재구매', `월 ${num(fcp.rebuyPerMonth)}<span>대</span>`)}${kpi('개발비 할인', fcp.costMult < 1 ? `${Math.round((1 - fcp.costMult) * 100)}<span>%</span>` : '없음')}` : '';
    const subBox = spv ? `<div class="kpis" style="margin-top:10px;grid-template-columns:repeat(2,1fr)">${kpi('예상 평론', score(spv.critic))}${kpi('개발 기간', `${spv.months}<span>개월</span>`)}${kpi('쓸 수 있는 자본', money(Q.subDetail(s, sub!.id)!.funds))}${kpi('공유 범위', `${Q.SHARE_NAMES[sub!.share]}`)}</div>${sub!.lux ? `<p class="lbl" style="margin-top:10px">플랫폼${ib('term:브랜드 플랫폼')}</p><div class="seg plan-plat">${(['hq', 'own'] as const).map((p) => `<button data-act="planPlat" data-v="${p}" aria-pressed="${planPlat === p}">${p === 'hq' ? '본사 공유' : '브랜드 전용'}<small>${p === 'hq' ? '지금까지와 같음' : `개발비 +${Math.round((config.lux.plat.dev - 1) * 100)}% · 원가 +${Math.round((config.lux.plat.cost - 1) * 100)}% · 격 상한↑`}</small></button>`).join('')}</div>` : ''}${spv.error || spv.fundError ? `<div class="badbox" style="margin-top:8px">${esc(spv.error ?? spv.fundError ?? '')}</div>` : ''}` : '';
    const card2 = `<div class="card plan-est" data-avg="${est.avg.toFixed(3)}" data-max="${est.max.toFixed(3)}"><p class="lbl">예상(대략) · ${sub ? `${esc(sub.name)} 가상 개발팀 ${steam.length}명 기준` : `고른 직원 ${d.team.length}명 기준`}</p>${statBars(est.grades)}
      <div class="kpis" style="margin-top:10px;grid-template-columns:repeat(2,1fr)">${kpi(`예상 등급${ib('term:예상 등급')}`, `${score(est.min)}~${score(est.max)}`)}${kpi('예상 개발비', money(est.cost))}${fcKpis}${kpi('대당 원가', money(Q.unitCost(d.body, d.powertrain, d.tier, d.options, Q.costMultOf(s, d.powertrain), Q.ptCostAdd(s, d.powertrain, d.battery, Q.projectPlatform(s, d)))))}${sub ? '' : kpi('현금', money(s.cash), s.cash < 0 ? 'neg' : '')}</div>${subBox}
      ${fcp ? `<p class="hint" style="margin-top:8px">전 세대 출시 때 등급 ${score(fcp.prevAvg)} → 이번 예상 ${score(est.avg)}. ${compare === 'worse' ? '전작보다 못하면 평론가 모두 점수를 깎고 "전작만 못하다" 기사가 납니다.' : compare === 'better' ? '전작보다 좋으면 평론가 점수가 조금 오르고 "진화했다" 기사가 납니다.' : ''}${fcp.revival ? ' 오래 쉰 이름이라 "부활"로 이름값이 절반만 이어집니다.' : ''}</p>` : ''}
      ${fcp?.hints.length ? `<div class="warnbox fc-hints" style="margin-top:8px"><b>전작보다 낫게 하려면</b><ul>${fcp.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
      ${sub ? `<p class="note">자회사 차는 기술을 공유 범위만큼 본사 것을 씁니다(나온 지 ${SUBS.shareLag[sub.share]}년이 안 된 동력·장비는 못 씀, 동력 등급 ${SUBS.shareTier[sub.share]}까지). 개발비는 자회사 자본에서 나가고, 기간이 지나면 시험까지 마친 상태로 출시합니다.</p>` : ''}
      <p class="note">등급은 그해 다른 차와 비교한 점수(0~10, 5가 보통)입니다. 낮은 쪽은 직원 컨디션이 나쁘고 최소 시험만 한 경우, 높은 쪽은 컨디션이 좋고 결함을 다 없앤 경우입니다. 개발비는 설계와 최소 시험 ${config.dev.minTestWeeks}주 기준이며, 시험을 길게 하면 더 듭니다.</p>
      <button class="btn" data-act="cancelPlan" style="width:100%;margin-top:8px">기획 그만두기</button></div>`;
    // 패널 위에 붙는 요약(스크롤해도 보인다): 예상 등급, 고른 고객층의 매력, 더 맞는 고객층
    const sum = `<div class="plan-sum" id="plan-sum" data-live><span>예상 등급${ib('term:예상 등급')} <b>${score(est.min)}~${score(est.max)}</b></span><span>고객층 매력${ib('term:고객층 매력')} <b>${score(tp.segmentScore)}</b> · ${esc(segName(d.segment))}</span>${tp.bestSegment !== d.segment ? `<button class="btn sum-best" data-act="pick" data-k="segment" data-v="${tp.bestSegment}">더 맞는 고객층: ${esc(segName(tp.bestSegment))}</button>` : ''}</div>`;
    return { ov: ovh, panel: (onSum ? '' : sum) + card1 + cheatPlan(d.body, tp.grades) + card2, look };
  }
  /** 7.7.0 보조 겨냥 고르기(없음 + 겨냥 고객층이 아닌 다섯 층) */
  function seg2Box(d: Draft): string {
    return `<p class="lbl" style="margin-top:14px">보조 겨냥 <small class="hint">선택</small></p><div class="seg seg2" role="group" aria-label="보조 겨냥 고객층"><button data-act="pick" data-k="segment2" data-v="" aria-pressed="${!d.segment2}">없음</button>${SEGMENTS.filter((g) => g.id !== d.segment).map((g) => `<button data-act="pick" data-k="segment2" data-v="${g.id}" aria-pressed="${d.segment2 === g.id}">${esc(g.name)}</button>`).join('')}</div>`;
  }
  /** 7.7.0 예상 구매층 막대(국내, 아직 모르는 궁합은 보통으로 어림) */
  const BUY_COL: Record<string, string> = { youth: '#FFC94A', family: '#0B1F3A', worker: '#5B7DB1', rich: '#9AA7B8', fleet: '#3F5675', enthusiast: '#E0A82E' };
  function buyBar(mix: { seg: string; share: number }[], cls = ''): string {
    const pc = (x: number) => Math.round(x * 100);
    return `<div class="buy-bar${cls ? ` ${cls}` : ''}" role="img" aria-label="${esc(mix.map((x) => `${segName(x.seg)} ${pc(x.share)}%`).join(', '))}">${mix.map((x) => `<i style="flex:${x.share.toFixed(4)};background:${BUY_COL[x.seg] ?? '#9AA7B8'}" title="${esc(segName(x.seg))} ${pc(x.share)}%"></i>`).join('')}</div><p class="buy-line">${mix.filter((x) => pc(x.share) >= 1).map((x) => `<span><i style="background:${BUY_COL[x.seg] ?? '#9AA7B8'}"></i>${esc(segName(x.seg))} ${pc(x.share)}%</span>`).join('')}</p>`;
  }
  function buyerBox(d: Draft, stats: Stats): string {
    const s = game!.state, B = Q.buyerMix(s, d, stats);
    if (!B.mix.length) return '';
    const g = B.guessed.filter((x) => B.mix.some((m) => m.seg === x && m.share >= 0.01)), of = (m: typeof B.mix, k: string) => m.find((x) => x.seg === k)?.share ?? 0;
    const flat = d.segment2 && Math.abs(of(B.mix, d.segment2) - of(Q.buyerMix(s, { ...d, segment2: undefined }, stats).mix, d.segment2)) < 0.005; // 인지도가 이미 가득이면 가산이 막힌다(상한 100%)
    return `<div class="buyer-box"><p class="lbl" style="margin-top:14px">예상 구매층${ib('term:예상 구매층')} <small class="hint">겨냥 고객층 ${esc(segName(d.segment))}은 ${B.rank}위</small></p>${buyBar(B.mix)}${flat ? `<p class="note s2-note">지금 평판이면 출시 뒤 인지도가 곧 가득 차서, 보조 겨냥(${esc(segName(d.segment2!))})은 인지도가 오르는 출시 초기에만 차이가 납니다.</p>` : ''}${g.length ? `<p class="note">${g.map(segName).join('·')}${josa(segName(g[g.length - 1]), '은/는')} 이 차체로 아직 출시해 보지 않아 궁합을 보통으로 보고 어림했습니다.</p>` : ''}</div>`;
  }
  /** 0.8.0 한 화면 요약: 항목마다 한 줄(누르면 그 항목 화면), 예상, [단계별로]·[프리셋]·[개발 시작] */
  function planSummary(d: Draft, est: { min: number; max: number; cost: number }, tp: ReturnType<typeof Q.teamPreview>, fcp: Q.FullChangePreview | null, compare: keyof typeof COMPARE, look: CarLook): string {
    const s = game!.state, pt = powertrainById(d.powertrain), left = dirLeft(d), reg = Q.regulationError(s, d), block = Q.regulationBlock(s), req = Q.requiredOptions(s).filter((o) => !d.options.includes(o));
    const staff = s.staff.filter((x) => d.team.includes(x.id)), busy = d.subId === undefined ? busyReason() : null, minT = config.dev.minTestWeeks, sub = d.subId === undefined ? undefined : s.subs?.find((x) => x.id === d.subId);
    const roles = (['designer', 'engineer', 'tester'] as const).map((r) => [r, staff.filter((x) => x.role === r).length] as const).filter(([, n]) => n).map(([r, n]) => `${ROLE_NAME[r]} ${n}`).join(' · ');
    const rows: { tab: PlanTab; k: string; label: string; value: string; note?: string; bad?: boolean }[] = [
      { tab: 'body', k: 'body', label: '차체', value: bodyById(d.body).name, note: fcp?.bodyChanged ? '전작과 다른 차체: 이름값 절반' : '' },
      { tab: 'seg', k: 'seg', label: '겨냥 고객층', value: `${segName(d.segment)}${d.segment2 ? ` · 보조 ${segName(d.segment2)}` : ''} · 매력 ${score(tp.segmentScore)}`, note: tp.bestSegment !== d.segment ? `더 맞는 고객층: ${segName(tp.bestSegment)}` : '가장 맞는 고객층' },
      { tab: 'power', k: 'power', label: '동력', value: `${pt.name} ${tierName(d.powertrain, d.tier)} · ${Q.levelForTier(s, d.powertrain, d.tier)}단계${d.powertrain === EV ? (({ c }) => ` · ${c.name} 배터리 ${num(c.rangeKm)}km`)(batteryOf(d)) : ''}`, note: reg && !block ? reg : '', bad: !!reg && !block },
      { tab: 'opt', k: 'opt', label: `장비 · ${MODE_WORD[d.equipMode ?? 'custom']}`, value: EQ.equipLine(eqOf(d)), note: block ? '규제 의무 장비 연구 필요' : req.length ? `의무 장비 ${req.length}개 자동 포함` : '', bad: !!block },
      { tab: 'dir', k: 'dir', label: '개발 방향', value: STATS.every((k) => d.direction[k] === d.direction.P) ? `고르게 ${d.direction.P}점씩` : `${STATS.filter((k) => d.direction[k] > 2).sort((a, b) => d.direction[b] - d.direction[a]).map((k) => `${STAT_NAME[k]} ${d.direction[k]}`).join(' · ') || '낮춘 능력치 있음'} 중시`, note: left ? `${left}점 남음` : STATS.filter((k) => d.direction[k] < 2).map((k) => `${STAT_NAME[k]} ${d.direction[k]}`).join(' · '), bad: left > 0 },
      { tab: 'look', k: 'look', label: '외관', value: `${paintName(d.color)} · ${describeLook(look).chassis}` },
      sub ? { tab: 'budget', k: 'team', label: '개발팀', value: `${esc(sub.name)} 가상 팀 ${SUBS.team.roles.length}명`, note: `능력 ${Q.subTeam(s, sub)[0].ability}` } : { tab: 'budget', k: 'team', label: '개발팀', value: `${d.team.length}명`, note: busy ?? (d.team.length ? roles : '고른 직원이 없습니다'), bad: !!busy || !d.team.length },
      { tab: 'budget', k: 'weeks', label: '설계 기간', value: `${d.designWeeks}주 + 시험 ${minT}주부터` },
      { tab: 'budget', k: 'budget', label: '예산', value: `${BUDGET[d.budget].name} · ${BUDGET[d.budget].sub}` },
    ];
    const nt = full(d) ? newTech(d) : null;
    const ntBox = nt && (nt.items.length || nt.info.length) ? `<div class="okbox new-tech" style="margin-bottom:10px"><b>전작 이후 새로 가능</b><ul>${[...nt.items, ...nt.info].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${nt.items.length ? '<button class="btn ink" data-act="applyNew" style="width:100%;margin-top:6px">새 기술 반영</button>' : ''}</div>` : '';
    const k4 = `<div class="kpis sum-kpis" style="margin-top:10px">${kpi(`예상 등급${ib('term:예상 등급')}`, `${score(est.min)}~${score(est.max)}`)}${fcp ? kpi('전작 대비', ({ better: '더 좋음', worse: '못함', same: '비슷함' } as const)[compare], compare === 'worse' ? 'neg' : compare === 'better' ? 'pos' : '') : kpi(`고객층 매력${ib('term:고객층 매력')}`, score(tp.segmentScore))}${kpi('예상 개발비', money(est.cost))}${kpi('기간', `약 ${d.designWeeks + minT}<span>주</span>`)}</div>`;
    return `${ntBox}<div class="sumrows">${rows.map((r) => `<button class="sumrow${r.bad ? ' bad' : ''}" data-act="ptab" data-v="${r.tab}" data-row="${r.k}"><small>${r.label}</small><b>${esc(r.value)}</b>${r.note ? `<em>${esc(r.note)}</em>` : ''}</button>`).join('')}</div>${k4}
      ${fcp?.hints.length ? `<div class="warnbox fc-hints" style="margin-top:8px"><b>전작보다 낫게 하려면</b><ul>${fcp.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
      <div class="row sum-go" style="margin-top:10px"><button class="btn" data-act="planMode" data-v="step">단계별로</button>${sub ? '' : '<button class="btn" data-act="presets">프리셋</button>'}<button class="go" data-act="startDev">개발 시작 <span aria-hidden="true">→</span></button></div>`;
  }
  const full = (d: Draft) => d.nameplateId > 0;
  /** 풀체인지: 전작 이후 새로 가능해진 것. items는 [새 기술 반영]이 적용하는 것(새 옵션), info는 알림만(의무 장비·연구로 오른 동력 단계) */
  function newTech(d: Draft): { items: string[]; info: string[]; opts: string[] } {
    const s = game!.state, n = s.nameplates.find((x) => x.id === d.nameplateId), prev = n?.generations.at(-1), out = { items: [] as string[], info: [] as string[], opts: [] as string[] };
    if (!prev) return out;
    const e = currentEdition(prev), pt = powertrainById(d.powertrain), lv = (t: number) => Q.levelForTier(s, d.powertrain, t);
    // 동력 등급은 연구한 최신 단계 기준이라, 연구로 단계가 오르면 같은 등급이 곧 더 높은 단계다(따로 반영할 것 없음)
    if (d.powertrain === prev.powertrain && lv(d.tier) > e.level) out.info.push(`${pt.name} 동력이 전작 ${e.level}단계에서 ${lv(d.tier)}단계로 오릅니다(연구).`);
    const req = new Set(Q.requiredOptions(s)), known = prev.plan?.opts;
    if (known) {
      const fresh = Q.optionsAt(s).filter((o) => !known.includes(o.id) && !req.has(o.id) && !d.options.includes(o.id));
      if (fresh.length) { out.opts = fresh.map((o) => o.id); out.items.push(`새 장비(선택 사양으로): ${fresh.map((o) => o.name).join(', ')}`); } // 1.1.0 장비 수 제한 없음
    }
    const newReq = [...req].filter((o) => !e.options.includes(o));
    if (newReq.length) out.info.push(`새 의무 장비: ${newReq.map((o) => optionById(o).name).join(', ')}(자동으로 들어갑니다)`);
    if (!out.opts.length) { out.info.unshift(...out.items); out.items = []; } // 적용할 것이 없으면 알림만
    return out;
  }
  /** 아직 연구 안 한 차체·옵션·동력 칸: 흐리게 + "연구 필요: ○○", 누르면 그 기술의 연구 화면으로 */
  function lockedOpt(type: 'body' | 'option', id: string, inner: string, cls = ''): string {
    const t = UNLOCK_TECH.get(`${type}:${id}`);
    return `<button class="opt locked${cls ? ` ${cls}` : ''}" data-act="goResearch" data-v="${t?.id ?? ''}" data-lock="${type}:${id}" data-tip="${type === 'option' ? 'opt' : 'body'}:${id}">${inner}<small class="need">연구 필요: ${esc(t?.name ?? '')}${t && t.year > yearOf(game!.state.week) ? ` (${t.year}년쯤)` : ''}</small></button>`;
  }
  /** 규제 경고(11장): 의무 장비 기술을 연구하지 않았거나 금지된 동력이면 */
  function regBox(car: { options: string[]; powertrain: string }): string {
    const reg = Q.regulationError(game!.state, car);
    return reg ? `<div class="badbox reg-warn" style="margin-bottom:12px">${esc(reg)} ${ib('term:유예 기간')}</div>` : '';
  }
  /** 1.2.0 기획의 배터리 용량 선택지(지금 고른 차체·등급·전용 플랫폼 기준)와 고른 것 */
  const batteryOf = (d: Pick<ProjectSpec, 'body' | 'powertrain' | 'tier' | 'battery'>) => { const s = game!.state, plat = Q.projectPlatform(s, d), C = Q.batteryChoices(s, { body: d.body, level: Q.levelForTier(s, d.powertrain, d.tier), platform: plat, tier: d.tier }); return { C, c: C.find((x) => x.id === (d.battery ?? 'std'))!, plat }; };
  /** 1.2.0 배터리 용량 고르기(전기차 기획): 선택지마다 주행 거리·표준 대비 원가·기준가·매력 한 줄, 아래 고른 배터리의 주행 거리·충전·전용 플랫폼 */
  const batteryBox = (d: Pick<ProjectSpec, 'body' | 'powertrain' | 'tier' | 'battery'>, act = 'pick'): string => {
    const { C, c, plat } = batteryOf(d), sg = (v: number) => `${Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '±'}${num(Math.abs(Math.round(v)))}만원`;
    const ap = (v: number) => { const p = Math.round((v - 1) * 100); return p ? `매력 ${p > 0 ? '+' : '−'}${Math.abs(p)}%` : '매력 그대로'; };
    return `<p class="lbl" style="margin-top:14px">배터리 용량${ib('term:배터리 용량')}</p><div class="opts bat-opts">${C.map((x) => `<button class="opt" data-act="${act}" data-k="battery" data-v="${x.id}" aria-pressed="${c.id === x.id}"><b>${esc(x.name)}${x.id === 'std' ? ' <small>기본</small>' : ''}</b><small class="bat-km">주행 거리 ${num(x.rangeKm)}km</small><small>원가 ${sg(x.costDelta)} · 기준가 ${sg(x.priceDelta)} · ${ap(x.appeal)}</small></button>`).join('')}</div>
      <p class="hint ev-sum" style="margin-top:8px">주행 거리 <b>${num(c.rangeKm)}km</b>(이 차급의 기대 ${num(c.expectedKm)}km)${ib('term:주행 거리')} · 10→80% 충전 ${c.chargeMinutes}분 · 전용 플랫폼${ib('term:전용 플랫폼')} ${plat ? '적용' : '미적용'}</p>`;
  };
  /** 전기차 충전 인프라 안내(전기 동력을 고를 때) */
  /** 7.9.0 동력의 시장 성격 한 줄: 고객층 궁합 배수, 시장 기준가 가감, 플러그인 하이브리드의 충전 인프라 배수 */
  const ptNote = (pt: (typeof POWERTRAINS)[number]): string => {
    const s = game!.state, m = Math.floor(s.week / config.time.weeksPerMonth), t = m / config.time.monthsPerYear + config.time.startYear, sg = (v: number) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
    const out: string[] = [], segs = Object.entries(pt.segs ?? {}).filter(([, v]) => v !== 1).sort((a, b) => b[1] - a[1]);
    if (segs.length) out.push(`고객층 궁합 ${segs.map(([k, v]) => `${segmentById(k).name} ${sg(v - 1)}`).join(' · ')}`);
    const pr = Q.ptPremium(pt.id, t);
    if (pr < 0) out.push(`시장 기준가 ${sg(pr)}`);
    if (pt.id === config.events.charging.plugin.powertrain) out.push(`충전 인프라 ${Math.round(Q.activeEvents(s).chargingInfra * 100)}%에서 수요 ×${Q.ptInfraMult(s.seed, m, pt.id).toFixed(2)}(전기차 ×${Q.ptInfraMult(s.seed, m, EV).toFixed(2)})`);
    return out.length ? `<p class="hint pt-note" style="margin-top:6px">${esc(out.join('. '))}.${ib(`pt:${pt.id}`, pt.name)}</p>` : '';
  };
  const chargeBox = (): string => {
    const c = Q.activeEvents(game!.state).chargingInfra, pct = Math.round(c * 100);
    return `<div class="warnbox charge" style="margin-top:10px">${c <= 0 ? `충전 인프라 보급률이 ${pct}%여서 전기차는 거의 팔리지 않습니다. 전기차 시대가 열리면 해마다 오릅니다.` : c < 1 ? `충전 인프라 보급률이 ${pct}%여서 전기차 수요가 그만큼 제한됩니다. 보급률은 해마다 오릅니다.` : '충전 인프라가 충분히 갖춰졌습니다.'} ${ib('term:충전 인프라')}</div>`;
  };

  // ----- 0.8.0 기획 프리셋(게임마다 저장 칸의 UiExtra에) -----
  const presetLine = (p: S.PlanPreset) => [p.body ? BODIES.find((b) => b.id === p.body)?.name ?? p.body : '차체 제외', segName(p.segment), `${POWERTRAINS.find((x) => x.id === p.powertrain)?.name ?? p.powertrain} ${tierName(p.powertrain, p.tier)}`, `장비 ${Object.keys((p as { equip?: object }).equip ?? p.options).length}개`, `${p.designWeeks}주`, BUDGET[p.budget as Budget]?.name ?? ''].join(' · ');
  // ----- 1.5.0 출시 뒤 이름 바꾸기(차고 상세의 [이름 변경]) -----
  function showRename(id: number): void {
    const s = game!.state, n = s.nameplates.find((x) => x.id === id); if (!n) return;
    const kids = s.nameplates.filter((x) => x.baseOf === n.id && x.name.startsWith(`${n.name} `));
    sheetBody.innerHTML = `<div class="rename-sheet"><div class="eyebrow"><i></i>차고 · 이름 변경</div><h2>「${esc(n.name)}」 이름 바꾸기</h2>
      <p class="hint">계보·판매 기록·이름값·명예의 전당은 그대로 이어집니다. 지난 뉴스와 보고의 문장은 바뀌지 않습니다.</p>
      <label class="lbl" for="rn-name">새 이름</label><div class="name-row"><input class="namein" id="rn-name" type="text" maxlength="${config.nameMax}" value="${esc(n.name)}" autocomplete="off">${pastBtn('rn-name')}</div>
      ${kids.length ? `<label class="chk"><input type="checkbox" id="rn-kids" checked> 파생 모델 이름도 함께 바꾸기(${kids.map((k) => `「${esc(k.name)}」`).join(', ')})</label>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn ink" data-act="renameDo" data-id="${n.id}">이름 바꾸기</button><button class="btn" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(); renderTop();
    const inp = $<HTMLInputElement>('#rn-name'); inp?.focus(); inp?.select();
  }
  function showPresets(): void {
    if (!draft) return;
    const list = ui.presets ?? [], bn = bodyById(draft.body).name;
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>기획 프리셋</div><h2>조합 저장·불러오기</h2><p class="hint">고객층·동력·옵션·개발 방향·설계 기간·예산을 이름을 붙여 저장합니다. 이 게임의 저장 칸에 함께 저장됩니다(최대 ${S.PRESET_MAX}개).</p>
      <div class="preset-new"><input class="namein" id="preset-name" type="text" maxlength="16" placeholder="프리셋 ${list.length + 1}" aria-label="프리셋 이름"><label class="chk"><input type="checkbox" id="preset-body" checked> 차체도 저장(${esc(bn)})</label><button class="btn ink" data-act="presetSave">지금 조합 저장</button></div>
      ${list.length ? `<div class="menu-slots presets">${list.map((p, i) => `<div class="slot preset"><div><b>${esc(p.name)}</b><small>${esc(presetLine(p))}</small></div><div class="row"><button class="btn ink" data-act="presetLoad" data-v="${i}">불러오기</button><button class="btn" data-act="presetDel" data-v="${i}">지우기</button></div></div>`).join('')}</div>` : '<p class="note">저장한 프리셋이 없습니다.</p>'}
      <p class="note">불러올 때 지금 쓸 수 없는 차체·동력·옵션(연구 전 등)은 빼고 알려 줍니다.</p><button class="btn" data-act="closeSheet" style="width:100%;margin-top:10px">닫기</button>`;
    openSheet();
  }
  /** 프리셋을 초안에 넣는다. 지금 쓸 수 없는 것은 빼고 그 이름 목록을 돌려준다 */
  function applyPreset(d: Draft, p: S.PlanPreset): string[] {
    const s = game!.state, out: string[] = [], opts = new Set(Q.optionsAt(s).map((o) => o.id)), req = new Set(Q.requiredOptions(s));
    if (p.body) { if (Q.bodiesAt(s).some((b) => b.id === p.body)) d.body = p.body; else out.push(`차체 ${BODIES.find((b) => b.id === p.body)?.name ?? p.body}`); }
    if (SEGMENTS.some((x) => x.id === p.segment)) d.segment = p.segment;
    if (Q.powertrainsAt(s).some((x) => x.id === p.powertrain)) { d.powertrain = p.powertrain; d.tier = Math.max(1, Math.min(powertrainById(p.powertrain).tiers.length, Math.round(p.tier) || 2)); }
    else out.push(`동력 ${POWERTRAINS.find((x) => x.id === p.powertrain)?.name ?? p.powertrain}`);
    // 1.1.0 프리셋의 장비 구성(equip). 옛 프리셋(options만)은 모두 기본 장비로 읽는다
    const pe = (p as { equip?: EQ.Equip }).equip ?? EQ.fromOptions(p.options ?? []);
    for (const o of Object.keys(pe)) if (!opts.has(o)) out.push(`장비 ${OPTIONS.find((x) => x.id === o)?.name ?? o}`);
    setEquip(d, Object.fromEntries(Object.entries(pe).filter(([o, v]) => opts.has(o) && !req.has(o) && (v === 'std' || v === 'opt'))), 'custom');
    const dir = p.direction as Partial<Stats>;
    if (STATS.every((k) => Number.isInteger(dir[k]) && dir[k]! >= 0 && dir[k]! <= config.dev.dirMax) && STATS.reduce((a, k) => a + dir[k]!, 0) === config.dev.dirTotal) d.direction = { ...(dir as Stats) };
    if (config.dev.designWeeks.includes(p.designWeeks)) d.designWeeks = p.designWeeks;
    if (p.budget in BUDGET) d.budget = p.budget as Budget;
    { const b = (p as { battery?: Battery }).battery; if (b && Q.BATTERIES.includes(b)) d.battery = b; else delete d.battery; } // 1.2.0 배터리 용량(없으면 표준)
    return out;
  }

  // ----- 페이스리프트 기획(8.2) -----
  function liftView(): View {
    const s = game!.state, L = lift!, g = Q.generationById(s, L.genId)!, e = currentEdition(g), np = Q.nameplateOf(s, g.id)!;
    fixLift(L);
    const pv = Q.faceliftPreview(s, g.id, { options: L.options, tier: L.tier, ...{ equip: eqOf(L) } })!, cur = genLook(g);
    LP.lookKey(`lift:${g.id}`);
    const dBefore = Q.grades(e.stats, yearOf(s.week + pv.designWeeks + pv.minTestWeeks)).D, pt = powertrainById(g.powertrain), ok = elig(pv.eligibility);
    const ovh = ovTop('페이스리프트 기획 · 지금 모습', `${esc(np.name)}<small>${editionName(g)}</small>`, specLine(g.body, g.powertrain, e.tier, g.segment)) + ovHint;
    // 1.0.0 지금 얼굴과 고른 새 얼굴을 나란히(달라진 부품 한 줄) + 후보 6개·다른 후보 보기·직접 고르기
    const card1 = `<div class="card">${noteBox()}<p class="lbl">1. 새 얼굴 고르기</p><div class="faces lift-cmp">${LP.compareHtml(cur, { ...cur, faceSeed: L.faceSeed }, thumb, false, ['지금 얼굴', '새 얼굴'])}</div>
      ${LP.candHtml('face', liftCtx(g), L.faceSeed, thumb, 'liftPick', 'face')}
      <p class="note">차대(옆모습·차체 크기)는 그대로 두고 앞뒤 모습만 바꿉니다.</p></div>`;
    const card2 = `<div class="card"><p class="lbl">2. 옵션 갱신</p>${equipView('lift')}
      <p class="lbl" style="margin-top:14px">3. 동력 등급(${esc(pt.name)})</p><div class="opts">${pt.tiers.map((t, i) => `<button class="opt" data-act="liftPick" data-k="tier" data-v="${i + 1}" aria-pressed="${L.tier === i + 1}" ${i + 1 < e.tier ? 'disabled' : ''}><b>${esc(t.name)}</b><small class="lv">${esc(pt.name)} ${Q.levelForTier(s, g.powertrain, i + 1)}단계</small><small>${i + 1 < e.tier ? '낮출 수 없음' : i + 1 === e.tier ? '지금 등급' : '한 등급 올리기'}</small></button>`).join('')}</div>
      <p class="note">동력 종류와 차체는 바꿀 수 없습니다. 바꾸려면 풀체인지가 필요합니다.</p></div>`;
    const bar = (label: string, a: number, b: number, term = '') => `<p class="lbl" style="margin-top:12px">${label}${term ? ib(`term:${term}`) : ''}</p><div class="ba"><span>지금</span><div class="life"><u style="width:${(a * 100).toFixed(1)}%"></u></div><b>${Math.round(a * 100)}%</b></div><div class="ba"><span>바꾼 뒤</span><div class="life"><u style="width:${(b * 100).toFixed(1)}%"></u></div><b>${Math.round(b * 100)}%</b></div>`;
    const card3 = `<div class="card lift-est"><p class="lbl">4. 예상</p><div class="kpis">${kpi('비용', money(pv.cost))}${kpi('기간', `${pv.designWeeks + pv.minTestWeeks}<span>주~</span>`)}${kpi('디자인', `${score(dBefore)}→${score(pv.grades.D)}`)}${kpi('평균 등급', `${score(pv.avgBefore)}→${score(pv.avg)}`)}</div>
      <p class="hint" style="margin-top:6px">설계 ${pv.designWeeks}주 + 시험 ${pv.minTestWeeks}주 이상. 디자이너만 일하고 점수는 디자인에만 쌓입니다. 남은 결함은 절반으로 줄어 시작합니다.</p>
      <div class="kpis lift-money" style="margin-top:10px">${kpi(`예상 월 판매${ib('term:예상 월 판매')}`, `${num(pv.salesBefore)}→${num(pv.salesAfter)}<span>대</span>`)}${kpi('예상 월 이익', `${money(pv.profitBefore, true)}→${money(pv.profitAfter, true)}`, pv.profitAfter >= pv.profitBefore ? 'pos' : 'neg')}${kpi('비용 회수', pv.paybackMonths === null ? '회수 못 함' : `약 ${pv.paybackMonths}<span>개월</span>`, pv.paybackMonths === null ? 'neg' : '')}</div>
      <p class="note" style="margin-top:4px">지금 달 시장·같은 가격·광고 기준 어림입니다. 월 이익은 광고비를 빼고 직원 월급·유지비는 넣지 않은 값입니다.</p>
      ${pv.tooEarly ? `<div class="warnbox lift-early" style="margin-top:8px">출시 ${config.lifecycle.facelift.goodFromMonths}개월 전이라 지금은 효과가 작습니다. 수명이 덜 되돌아갑니다.</div>` : ''}
      ${bar('수명', pv.lifeBefore, pv.lifeAfter, '수명')}${bar('인지도', pv.awarenessBefore, pv.awarenessAfter, '인지도')}
      <p class="note">평론가는 다시 평가하지 않고 신문에 기사가 실립니다. 바꾸는 달에는 생산이 30% 줄어듭니다.</p>
      ${teamPicker(L.team, 'liftTeam', liftSpec(L))}<p class="note">페이스리프트는 디자이너가 점수를 내고 테스터가 결함을 잡습니다. 처음에는 추천 팀(쉬는 디자이너·테스터, 엔지니어는 연구에 남김)이 골라져 있습니다.</p>
      ${ok.ok ? '' : `<div class="badbox" style="margin-top:10px">${esc(ok.reason ?? '')}</div>`}
      <div class="row" style="margin-top:12px"><button class="btn" data-act="cancelPlan">그만두기</button><button class="go" data-act="startLift" ${ok.ok ? '' : 'disabled'}>페이스리프트 시작 <span aria-hidden="true">→</span></button></div></div>`;
    return { ov: ovh, panel: card1 + card2 + card3, look: cur };
  }

  // ----- 1.3.0 파생 모델 고르기: 4종 카드(특색·개발비·기간·고객층·불가 이유) → 이름·팀·(전기차판) 배터리 → 개발 시작 -----
  /** 파생 모델의 모습(바탕 세대의 차대, 이 파생 차종의 첫 얼굴 후보, 지금 연도): 개발을 시작하면 실제로 이 모습이 된다 */
  const deriveLook = (g: Generation, o: ReturnType<typeof Q.derivativeOptions>[number]): CarLook => { const e = currentEdition(g);
    return lookOf({ body: g.body, powertrain: o.powertrain ?? g.powertrain, tier: e.tier, color: e.color, wheels: e.wheels, year: yearOf(game!.state.week), chassisSeed: g.chassisSeed, faceSeed: Q.lookCandidates(game!.state, o.into ?? 0, 'face', 'nextGen')[0], variant: o.id }); };
  /** 파생 개발 기획 값(팀 자동 배치·예상용). 고르지 않았거나 안 되면 null */
  const deriveSpec = (D: DeriveSet): ProjectSpec | null => { if (!D.variant) return null; const p = Q.derivativePlan(game!.state, D.genId, D.variant, { name: D.name, ...(D.battery ? { battery: D.battery } : {}) }); return typeof p === 'string' ? null : p.spec; };
  const multLine = (id: string) => { const v = Q.variantById(id); return v ? STATS.filter((k) => Math.abs(v.mult[k] - 1) >= 0.005).map((k) => `${STAT_NAME[k]} ${v.mult[k] > 1 ? '+' : '−'}${Math.round(Math.abs(v.mult[k] - 1) * 100)}%`).join(' · ') || '능력치는 바탕 차와 같음' : ''; };
  function openDerive(genId: number, variant: string | null = null): void {
    derive = { genId, variant: null, name: '', team: [] };
    if (variant) pickDerive(variant);
    go('derive');
  }
  function pickDerive(v: string): void {
    const D = derive!, o = Q.derivativeOptions(game!.state, D.genId).find((x) => x.id === v);
    if (!o?.ok) return;
    D.variant = v; D.name = o.into === null ? o.defaultName : ''; D.battery = undefined;
    const spec = deriveSpec(D), t = spec ? Q.bestTeam(game!.state, spec, { keepEngineer: teamOpt.keepEng }).team : [];
    D.team = t.length ? t : idleDev().map((x) => x.id); // 기본: 고객층에 맞는 자동 배치
  }
  function deriveView(): View {
    const s = game!.state, D = derive!, g = Q.generationById(s, D.genId)!, np = Q.nameplateOf(s, g.id)!, O = Q.derivativeOptions(s, g.id), o = O.find((x) => x.id === D.variant && x.ok);
    if (D.variant && !o) D.variant = null;
    const team = keepIdle(D.team); if (team.length !== D.team.length) D.team = team;
    const look = o ? deriveLook(g, o) : genLook(g), first = (t: string) => `${t.split('. ')[0].replace(/\.$/, '')}.`;
    const title = o ? (o.into !== null ? s.nameplates.find((n) => n.id === o.into)?.name ?? '' : D.name.trim() || o.defaultName) : np.name;
    const ovh = ovTop('파생 모델 기획', `<span id="dname-ov">${esc(title)}</span><small>${o ? esc(o.name) : `${g.number}세대 바탕`}</small>`, `「${np.name}」 ${g.number}세대 바탕 · ${bodyById(o?.id === 'coupe' ? 'coupe' : g.body).name}${o?.powertrain ? ` · ${powertrainById(o.powertrain).name}` : ''}`) + ovHint;
    const cards = O.map((x) => `<button class="opt dv" data-act="dvPick" data-v="${x.id}" aria-pressed="${D.variant === x.id}" ${x.ok ? '' : 'disabled'}><span class="dv-th">${thumb(deriveLook(g, x), -0.65, 200, 124)}</span><b>${esc(x.name)}${x.into !== null ? ' <small>다음 세대</small>' : ''}</b><small class="dv-info">${esc(first(x.info))}</small><small class="dv-mult">${esc(multLine(x.id))}</small>
      ${x.ok ? `<small>개발비 약 ${money(x.cost)} · ${x.weeks}주~ · 고객층 ${esc(segName(x.segment ?? g.segment))}</small>` : `<em class="why">${esc(x.reason ?? '')}</em>`}</button>`).join('');
    const card1 = `<div class="card dv-card"><p class="lbl">1. 파생 모델 고르기${ib('term:파생 모델')}</p><div class="opts dv-opts">${cards}</div>
      <p class="note">바탕 차(「${esc(np.name)}」 ${g.number}세대)의 차대·장비를 그대로 쓰고 일부만 바꿔 짧게 개발합니다. 별도 차종으로 팔리며 바탕 차와 생산 라인을 함께 씁니다.</p></div>`;
    if (!o) return { ov: ovh, panel: card1 + `<div class="card"><div class="row"><button class="btn" data-act="dvCancel">그만두기</button></div></div>`, look };
    const spec = deriveSpec(D), into = o.into !== null ? s.nameplates.find((n) => n.id === o.into) : undefined;
    const nameBox = into ? `<p class="hint">「${esc(into.name)}」의 다음 세대로 개발합니다(이름은 그대로).</p>` : `<label class="lbl" for="dname">이름</label><div class="name-row"><input class="namein" id="dname" type="text" maxlength="16" value="${esc(D.name)}" placeholder="${esc(o.defaultName)}" autocomplete="off">${pastBtn('dname')}</div>${rmPicker(undefined, 'rmDPick', D.name.trim(), 'deriv')}${namePick('deriv', D.name.trim(), o.id === 'coupe' ? 'coupe' : g.body)}<p class="note">비우면 「${esc(o.defaultName)}」${josa(o.defaultName, '으로/로')} 합니다.</p>`;
    const bat = o.powertrain === 'ev' ? batteryBox({ body: g.body, powertrain: 'ev', tier: currentEdition(g).tier, battery: D.battery }, 'dvBattery') : '';
    const busy = busyReason();
    const card2 = `<div class="card dv-go"><p class="lbl">2. ${into ? '다음 세대' : '이름'}</p>${nameBox}${bat}
      <div class="kpis" style="margin-top:10px">${kpi('개발비(설계 + 최소 시험)', money(o.cost))}${kpi('기간', `${o.weeks}<span>주~</span>`)}${kpi('겨냥 고객층', esc(segName(spec?.segment ?? o.segment ?? g.segment)) + (spec?.segment2 ? `<span> · 보조 ${esc(segName(spec.segment2))}</span>` : ''))}</div>
      ${teamPicker(D.team, 'dvTeam', spec)}
      <div class="row" style="margin-top:12px"><button class="btn" data-act="dvCancel">그만두기</button><button class="go" data-act="dvStart" ${busy ? 'disabled' : ''}>파생 모델 개발 시작 <span aria-hidden="true">→</span></button></div></div>`;
    return { ov: ovh, panel: pcols(card1, card2), look };
  }

  // ----- 개발 진행(사무실) -----
  const kindLabel = (p: Project) => p.kind === 'fix' ? '긴급 개선 중' : p.kind === 'facelift' ? '페이스리프트 중' : p.kind === 'fullchange' ? `풀체인지 중 · ${(prevOf(p)?.number ?? 0) + 1}세대` : p.kind === 'derivative' ? `파생 모델 개발 중 · ${Q.variantById(p.variant)?.name ?? ''}${p.into !== undefined ? ` ${(prevOf(p)?.number ?? 0) + 1}세대` : ''}` : '개발 중';
  /** 개발 중 표시 등급. shortcut: 페이스리프트는 sim의 projectPreview가 디자인 점수만 보고 계산해 등급이 0에 가깝게 나오므로, 지금 판매 중인 판의 등급을 보여 준다(sim에 페이스리프트용 미리보기가 생기면 바꿀 것) */
  function devGrades(p: Project): { grades: Stats; avg: number } | null {
    const s = game!.state, g = p.kind === 'facelift' || p.kind === 'fix' ? Q.generationById(s, p.targetId ?? -1) : undefined;
    return g ? { grades: Q.generationGrades(s, g), avg: Q.avgGrade(currentEdition(g).stats, yearOf(s.week)) } : Q.projectPreview(s, p.id);
  }
  /** 개발 탭에서 보는 프로젝트(고른 것, 없으면 첫 프로젝트) */
  const curProj = (): Project | undefined => { const s = game!.state; return s.projects.find((p) => p.id === devSel) ?? s.projects[0]; };
  const phaseText = (p: Project) => p.phase === 'design' ? `설계 ${p.weeksDone}/${p.designWeeks}주` : `시험 ${p.testWeeks}주째`;
  /** 개발 화면 맨 위: 기획 중인 초안 알림 */
  const draftCard = (): string => {
    if (!draft && !lift) return '';
    const tabs = draft ? planTabs(draft) : [], i = draft ? Math.max(0, tabs.findIndex(([k]) => k === planTab)) : 0;
    const what = draft ? (planTab === 'sum' ? '한 화면 요약' : `${i + 1}/${tabs.length}단계 · ${tabs[i][1]}`) : '페이스리프트 기획';
    return `<div class="card draft-card"><p class="lbl">기획 중</p><p class="draft-line"><b>기획 중인 차가 있습니다: 「${esc(draftName())}」</b> · ${what}</p><div class="row" style="margin-top:8px"><button class="btn ink" data-act="resumePlan">이어서 하기</button><button class="btn" data-act="cancelPlan">그만두기</button></div></div>`;
  };
  function devView(): View {
    const s = game!.state, p = curProj(), teams = Q.devTeams(s), free = canPlan();
    if (!p) {
      return { ov: `<div class="ov ofc"><div class="ofc-t"><div class="eyebrow"><i></i>개발팀 · 쉬는 중</div><b>진행 중인 개발이 없습니다</b><span class="ofc-s">새 차를 기획하면 직원들이 설계를 시작합니다.</span></div>${free ? '<button class="go" data-act="plan">신차 기획</button>' : ''}</div>`,
        panel: `<div class="card"><p class="lbl">개발</p><h2>개발팀이 쉬고 있습니다</h2><p class="hint" style="margin-top:8px">직원 ${s.staff.length}명 가운데 기획 때 고른 개발 직원이 그 차를 맡습니다. 개발팀은 ${teams}개라 한 번에 ${teams}대까지 개발할 수 있습니다.${s.hqLevel < config.hq.levels.length ? ' 본사를 키우면 개발팀이 늘어납니다.' : ''}</p>${free ? '<button class="go" data-act="plan">신차 기획 시작</button>' : ''}</div>${draftCard()}`, office: officeView() };
    }
    // 동시 개발: 위쪽에 프로젝트 전환 칩. 빈 개발팀이 있으면 [신차 기획]
    const chips = s.projects.length >= 2 || free ? `<div class="pchips"><span class="lbl">개발팀 ${Q.teamsUsed(s)}/${teams}${s.projects.some((x) => x.elite) ? ' · 전담팀 1' : ''}</span>${s.projects.length >= 2 ? s.projects.map((x) => `<button class="pchip" data-act="devSel" data-id="${x.id}" aria-pressed="${x.id === p.id}"><b>${esc(x.name)}</b><small>${phaseText(x)}${x.elite ? ' · 전담팀' : ''}</small></button>`).join('') : ''}${free ? '<button class="btn ink" data-act="plan">+ 신차 기획</button>' : ''}</div>` : '';
    const pv = devGrades(p)!, minT = config.dev.minTestWeeks, ready = p.kind !== 'fix' && p.phase === 'test' && p.testWeeks >= minT, adv = Q.defectAdvice(p, s);
    const phase = phaseText(p);
    const pi = s.projects.indexOf(p), nav = s.projects.length >= 2 ? `<div class="ofc-nav" role="group" aria-label="프로젝트 넘기기"><button class="btn" data-act="devStep" data-v="-1" aria-label="이전 프로젝트">‹</button><span>${pi + 1}/${s.projects.length}</span><button class="btn" data-act="devStep" data-v="1" aria-label="다음 프로젝트">›</button></div>` : ''; // 1.0.0 동시 개발: 띠에서도 넘긴다
    const ovh = `<div class="ov ofc"><div class="ofc-t"><div class="eyebrow"><i></i>${kindLabel(p)} · ${phase}</div><b>${esc(p.name)}</b><span class="ofc-s">${STATS.map((k) => `${STAT_NAME[k]} ${score(pv.grades[k])}`).join(' · ')} · 결함 약 ${num(p.defectEst)}개</span></div>${nav}<div class="ofc-g"><small>지금 등급${ib('term:지금 등급')}</small><b>${score(pv.avg)}</b></div></div>`;
    const pct = p.phase === 'design' ? (p.weeksDone / p.designWeeks) * 100 : 100;
    const log = devLog.get(p.id) ?? [];
    // 넓은 화면에서는 사무실 아래에 [진행·능력치] [결함·개발비·버튼] [주간 기록] 세 칸으로 나란히
    const team = s.staff.filter((x) => x.projectId === p.id);
    const card1 = `<div class="card dev-prog"><p class="lbl">${kindLabel(p)} · ${p.phase === 'design' ? '설계 단계' : '시험 단계'}</p><h2>${esc(p.name)}<small>${phase}</small></h2>
      ${devSteps(p, pct, team)}
      <p class="hint team-line">${p.waiting && !team.length ? '출시 대기 중이라 팀이 풀려났습니다. 엔지니어는 연구를 합니다.' : `만드는 사람 ${team.length}명: ${team.map((x) => `${esc(x.name)}(${ROLE_NAME[x.role]})`).join(', ') || '없음 — 회사 탭에서 직원을 넣으세요'}`}</p>
      <p class="lbl" style="margin-top:12px">${p.kind === 'facelift' ? '지금 판매 중인 판의 능력치(출시하면 디자인이 오릅니다)' : '지금 능력치(등급)'}</p>${statBars(pv.grades)}${winsList(p.wins)}</div>`;
    const ps = Q.projectStatus(s, p.id), wait = !!ps?.waiting;
    const costLine = ps && !wait ? `<p class="hint cost-line" style="margin-top:8px">${esc(ps.costNote)}</p>` : '';
    // 태블릿 가로(1024×768)에서 [출시 준비]가 스크롤 없이 보이게 버튼을 수치 바로 아래에 둔다
    const card2 = `<div class="card"><div class="kpis">${kpi(`남은 결함${ib('term:결함')}`, `약 ${num(p.defectEst)}<span>개</span>`)}${kpi('지금까지 쓴 개발비', money(p.spent))}</div>
      ${wait ? '<div class="okbox wait-badge" style="margin-top:10px"><b>출시 대기</b> · 개발비가 들지 않습니다</div>' : ''}
      <button class="go${wait && ready ? ' pulse' : ''}" data-act="toLaunch" ${ready ? '' : 'disabled'}>${ready ? '출시 준비 →' : p.phase === 'design' ? '설계가 끝나면 시험을 시작합니다' : `시험 ${minT}주 뒤 출시할 수 있습니다`}</button>
      ${p.phase === 'test' ? defectBox(adv) : `<p class="hint" style="margin-top:10px">${p.kind === 'facelift' ? '디자이너가 새 얼굴을 그리고 있습니다. 점수는 디자인에만 쌓입니다.' : '직원들이 매주 능력치를 쌓고 있습니다. 결함도 함께 생깁니다.'}</p>`}${costLine}
      ${p.phase === 'design' && p.kind !== 'fix' && !p.equip ? '<p class="hint eq-legacy" style="margin-top:8px">새 장비 규칙이 생겼습니다. 출시 전에 장비를 다시 고를 수 있습니다.</p>' : ''}
      ${p.phase === 'design' && p.kind !== 'fix' ? `<button class="btn" data-act="projEquip" data-id="${p.id}" style="width:100%;margin-top:10px">장비 다시 고르기 <small>설계 단계에서만 · 비용 없음</small></button>` : ''}
      <button class="btn danger" data-act="cancelDev" style="width:100%;margin-top:10px">개발 취소</button>
      ${p.phase === 'test' && !wait ? '<p class="note">시험을 길게 할수록 결함이 줄어 리콜 위험이 낮아지지만 그동안 개발비가 계속 듭니다. 출시 시점은 직접 정합니다.</p>' : ''}</div>`;
    const card3 = `<div class="card dev-side"><p class="lbl">주간 기록</p>${log.length ? `<ul class="log">${log.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p class="hint">한 주가 지나면 기록이 쌓입니다. 위쪽 빠르기 버튼으로 시간을 진행합니다.</p>'}${waitTodo(free)}</div>`;
    return { ov: ovh, panel: draftCard() + chips + card1 + card2 + card3, office: officeView(p) };
  }

  /** 진행 단계(설계 → 시험 → 결함 잡기), 출시까지 남은 기간 어림, 팀 컨디션 */
  function devSteps(p: Project, pct: number, team: Staff[]): string {
    const minT = config.dev.minTestWeeks, wait = !!p.waiting, test = p.phase === 'test', fix = test && p.testWeeks >= minT;
    const cls = (done: boolean, on: boolean) => (done ? 'done' : on ? 'on' : '');
    const steps = `<ol class="dsteps" aria-label="개발 단계"><li class="${cls(test, !test)}" style="--p:${pct.toFixed(0)}%">1 설계<b>${p.weeksDone}/${p.designWeeks}주</b></li>
      <li class="${cls(fix, test && !fix)}" style="--p:${((p.testWeeks / minT) * 100).toFixed(0)}%">2 시험<b>${test ? `${Math.min(p.testWeeks, minT)}/${minT}주` : `최소 ${minT}주`}</b></li>
      <li class="${cls(wait, fix && !wait)}" style="--p:50%">3 결함 잡기<b>${wait ? '끝' : `약 ${num(p.defectEst)}개 남음`}</b></li></ol>`;
    const rate = testCut(team, game!.state.week, Q.boostOf(game!.state, p, team)), ok = config.critics.okDefects; // 시험 주당 결함 감소(sim과 같은 식)
    const fixLine = (n: number) => rate <= 0 ? '시험할 테스터·엔지니어가 없어 결함이 줄지 않습니다' : `결함 ${ok}개 이하까지 약 <b>${Math.ceil(Math.max(0, n - ok) / rate)}주</b> · 0개까지 약 <b>${Math.ceil(n / rate)}주</b>${ib('term:출시 기준 결함', '출시 기준 결함')}`;
    const mins = (w: number) => { const m = Math.round((w * WEEK_MS) / 60000); return m >= 1 ? ` · 보통 빠르기로 약 ${m}분` : ''; };
    const left = p.designWeeks - p.weeksDone + minT;
    const eta = wait ? '<b>출시 대기</b> · 언제든 출시할 수 있습니다'
      : !test ? `출시까지 최소 <b>${left}주</b>(설계 ${p.designWeeks - p.weeksDone}주 + 시험 ${minT}주)${mins(left)}${rate > 0 ? ` · 시험에서 결함이 한 주 약 ${(Math.round(rate * 10) / 10).toLocaleString('ko-KR')}개씩 줄어듭니다` : ''}`
      : `${fix ? '' : `시험 <b>${minT - p.testWeeks}주</b> 뒤 출시할 수 있습니다 · `}${fixLine(p.defectEst)}`;
    const avg = team.length ? team.reduce((a, x) => a + x.condition, 0) / team.length : 0, w = condWord(avg);
    const cond = team.length ? `<div class="team-cond">팀 컨디션 <span class="cbar c${w === '좋음' ? 0 : w === '보통' ? 1 : 2}"><u style="width:${Math.round(avg * 100)}%"></u></span><b>${w}</b>${w === '지침' ? '<span>· 회사 탭 직원 화면에서 휴식을 줄 수 있습니다</span>' : ''}</div>` : '';
    return `${steps}<p class="eta"><span>${eta}</span></p>${cond}`;
  }
  /** 개발을 기다리는 동안 할 수 있는 일: 채용, 연구, 다음 차 기획 */
  function waitTodo(free: boolean): string {
    const s = game!.state, h = Q.hiringInfo(s), r = Q.researchInfo(s);
    const b = (act: string, v: string, name: string, sub: string) => `<button class="btn" data-act="${act}" data-v="${v}"><span>${name}<small>${sub}</small></span><span aria-hidden="true">→</span></button>`;
    return `<p class="lbl wait-lbl">기다리는 동안 할 수 있는 일</p><div class="wait-todo">${b('goCo', 'staff', '직원 채용', h.candidates.length ? `후보 ${h.candidates.length}명이 기다립니다` : h.full ? `정원 ${h.staffCount}/${h.capacity}명이 찼습니다` : `정원 ${h.staffCount}/${h.capacity}명 · 공고를 낼 수 있습니다`)}
      ${b('goCo', 'research', '연구', r.pointsPerWeek <= 0 ? '일할 수 있는 엔지니어가 없어 지금은 연구 점수가 0입니다' : r.used < r.slots ? `연구 칸 ${r.slots - r.used}개가 비어 있습니다 · 개발 중에도 연구가 조금씩 됩니다` : `연구 ${r.used}개 진행 중 · 한 주 ${pts1(r.pointsPerWeek)}점`)}
      ${draft || lift ? b('resumePlan', '', '다음 차 기획', '기획 중인 초안을 이어서 합니다') : free ? b('plan', '', '다음 차 기획', '비어 있는 개발팀이 있습니다') : sellingGens(s).length ? b('tab', 'garage', '판매 중인 차 살피기', '가격·광고를 조정합니다') : b('goCo', 'hq', '본사', '본사를 키우면 정원과 개발팀이 늘어납니다')}</div>`;
  }
  /** 1.3.0 개발 중 직원 성과 목록(언제·누가·무엇을). 글에 이름이 들어 있다 */
  const winsList = (ws: StaffWin[] | undefined) => ws?.length ? `<div class="wins"><p class="lbl">직원 성과 ${ws.length}건${ib('term:직원 성과')}</p><ul class="log wins-list">${ws.map((w) => `<li>${esc(w.text)} <small>${ROLE_NAME[w.role]} · ${esc(Q.dateLabel(w.week))}</small></li>`).join('')}</ul></div>` : '';
  /** 1.3.0 평론가별 시승기(평론가 이름·매체·점수·글) */
  const critiqueList = (genId: number) => { const C = Q.critiquesOf(game!.state, genId); return C.length ? `<div class="crits">${C.map((c) => `<div class="crit"><div class="crit-h"><b>${esc(c.name)}</b><small>${esc(c.outlet)}</small><span class="crit-s">${score(c.score)}</span></div><p>${esc(c.text)}</p></div>`).join('')}</div>` : ''; };
  /** 결함 안내 한 줄(시험 단계·출시 화면) */
  const defectBox = (a: ReturnType<typeof Q.defectAdvice>) => `<div class="${a.level === 'many' ? 'badbox' : a.level === 'some' ? 'warnbox' : 'okbox'} defect-adv" data-level="${a.level}" style="margin-top:10px">${esc(a.text)}</div>`;

  // ----- 출시 -----
  /** 새 생산 라인 없이 이어서 낼 수 있는가(페이스리프트, 판매 중인 전 세대가 있는 풀체인지) */
  const prevOf = (p: Project) => { const id = p.kind === 'fullchange' ? p.targetId : p.kind === 'derivative' ? p.into : undefined; return id === undefined ? undefined : game!.state.nameplates.find((n) => n.id === id)?.generations.at(-1); }; // 1.3.0 파생의 다음 세대는 그 파생 차종의 전 세대
  /** 1.3.0 파생 모델 개발의 바탕 세대(파생이 아니면 없음) */
  const derivBase = (p: Project) => (p.kind === 'derivative' ? Q.generationById(game!.state, p.targetId ?? -1) : undefined);
  /** 1.3.0 출시 예상 원가 배수: 파생 종류 배수와 개발 중 직원 성과(원가 인하)까지(페이스리프트는 그 세대의 값에 더한다) */
  const projCostMult = (p: Project) => { const tg = p.kind === 'facelift' ? Q.generationById(game!.state, p.targetId ?? -1) : undefined, cut = (p.wins ?? []).filter((w) => w.kind === 'cost').reduce((a, w) => a + w.value, 0);
    return Q.genCostMult(game!.state, { powertrain: p.powertrain, variant: p.variant, costCut: Math.min(config.staffWins.costCutMax, (tg?.costCut ?? 0) + cut) }); };
  function launchView(): View {
    const s = game!.state, L = launch!, p = Q.projectById(s, L.pid)!, fl = p.kind === 'facelift', prev = prevOf(p), db = derivBase(p);
    const inherits = fl || (!!prev && prev.status !== 'discontinued') || (!!db && sellingGens(s).some((g) => Q.lineRoot(Q.nameplateOf(s, g.id)!) === Q.lineRoot(Q.nameplateOf(s, db.id)!))); // 1.3.0 파생 차종은 바탕 차종의 생산 라인을 함께 쓴다
    const up = Q.unitProfit(p.body, p.powertrain, p.tier, p.options, L.price, projCostMult(p), Q.ptCostAdd(s, p.powertrain, p.battery, Q.projectPlatform(s, p))), ex = fl ? null : Q.expectedReviews(s, p.id, L.price), fc = fl ? null : Q.salesForecast(s, p.id, L.price, L.marketing), free = inherits || Q.hasFreeLine(s), reg = Q.regulationError(s, p);
    const look = projLook(p, L.color, L.wheels);
    const ovh = ovTop(fl ? '페이스리프트 출시 준비' : p.kind === 'fullchange' ? '풀체인지 출시 준비' : db ? `파생 모델 출시 준비 · ${esc(Q.variantById(p.variant)?.name ?? '')}` : '출시 준비', esc(p.name) + (fl ? '<small>페이스리프트</small>' : ''), `${specLine(p.body, p.powertrain, p.tier, p.segment)} · ${paintName(L.color)} · ${WHEELS[L.wheels].name}`) + ovHint;
    const adv = Q.defectAdvice(p, s);
    // 혹평 예고: 예상 평점이 혹평 기준 + 0.5 이하면(실제 평론은 ±0.7 안팎) "출시해도 좋습니다" 대신 붉은 경고
    const flopRisk = !!ex && ex.avg <= config.critics.flop + 0.5, rd = ex ? repDelta(ex.avg) : 0;
    // 0.9.0 출시 전 점검 수치는 무대 아래 띠(결함·리콜 위험·평판 변화·예상 평점), 패널에는 경고 글만
    const keys = `<div class="key"><small>남은 결함${ib('term:결함')}</small><b>약 ${num(p.defectEst)}<span>개</span></b></div><div class="key"><small>리콜 위험(연)${ib('term:리콜')}</small><b class="${adv.level === 'many' ? 'neg' : ''}">연 ${Math.round(adv.recallYear * 100)}<span>%</span></b></div>
      ${ex ? `<div class="key"><small>평판 변화${ib('term:평판')}</small><b class="${rd < 0 ? 'neg' : rd > 0 ? 'pos' : ''}">${repWord(rd).replace('평판 ', '')}</b></div><div class="key key-rv">${ring(ex.avg)}<div><small>예상 평점${ib('term:예상 평점')}</small><b>${score(ex.avg)}</b></div></div>` : ''}`;
    const card0 = `<div class="card launch-check"><p class="lbl">출시 전 점검</p>
      ${flopRisk ? `<div class="badbox flop-risk" style="margin-top:10px">예상 평점 ${score(ex!.avg)}점으로 혹평(${config.critics.flop}점 이하) 위험이 큽니다. 혹평이면 평판이 ${(Math.round(-config.critics.flopRep * diffOf(s).repLossMult * 10) / 10).toLocaleString('ko-KR')} 떨어지고 판매도 부진합니다. 가격을 낮추거나 개발을 더 하는 편이 낫습니다.</div>${adv.level === 'ok' ? '' : defectBox(adv)}` : defectBox(adv)}${reg ? `<div class="badbox reg-why" style="margin-top:10px">${esc(reg)}</div>` : ''}</div>`;
    const fln = fl ? Q.priceForecast(s, p.targetId ?? -1, L.price) : null, mk = fl ? (Q.generationById(s, p.targetId ?? -1)?.marketing ?? 0) : L.marketing; // 페이스리프트: 지금 차 기준 어림
    const pr = fc ? [monthProfit(fc.min, up, mk), monthProfit(fc.max, up, mk)] : fln !== null ? [monthProfit(fln, up, mk)] : null;
    const card1 = `<div class="card price-card"><p class="lbl">판매 가격${fl ? '(다시 정하기)' : ''}</p>${priceBlock('lprice', { ref: (() => { const tg = fl ? Q.generationById(s, p.targetId ?? -1) : undefined; return tg ? Q.genBasePrice(s, tg) : Q.carBasePrice(s, p); })(), price: L.price, body: p.body, up,
      sales: fc ? `${fc.min === fc.max ? num(fc.min) : `${num(fc.min)}~${num(fc.max)}`}<span>대</span>` : fln !== null ? `약 ${num(fln)}<span>대</span>` : '—', profit: pr ? [...new Set(pr.map((x) => `<span class="nw">${money(x, true).replace(/(만원|억)$/, '<span>$1</span>')}</span>`))].join('~<wbr>') : '—', pcls: !pr ? '' : pr.every((x) => x >= 0) ? 'pos' : pr.every((x) => x < 0) ? 'neg' : '' })}
      ${fc ? `<p class="hint sales-fc px-note" id="lprice-fc" data-live>출시 ${config.forecast.months}개월째 기준 어림: 한 달에 약 <b>${num(fc.min)}~${num(fc.max)}대</b>(±${Math.round(config.forecast.spread * 100)}%, 공장 한도 ${num(Q.capacityOf(s))}대). 월 이익은 광고비를 빼고 직원 월급·유지비는 넣지 않은 값입니다.</p>` : `<p class="hint px-note">가격을 낮추면 판매량은 늘지만 대당 이익이 줄어듭니다. 월 이익은 광고비를 빼고 직원 월급·유지비는 넣지 않은 값입니다.</p>`}
      ${bestRow('lprice', `l${p.id}`, L.price, '')}
      ${fl ? '' : `<p class="lbl" style="margin-top:10px">광고${ib('term:광고')} · 매달 광고비가 듭니다 · 처음에는 '조금'</p><div class="seg">${MARKETING.map((m, i) => `<button data-act="lset" data-k="marketing" data-v="${i}" aria-pressed="${L.marketing === i}">${m}<small>${i ? money(config.awareness.marketingCost[i]) : '0원'}</small></button>`).join('')}</div>`}</div>`;
    const card2 = `<div class="card"><p class="lbl">색상${fl ? '(그대로 두거나 바꾸기)' : ''}</p>${paints('lset', L.color)}
      <p class="lbl" style="margin-top:14px">휠</p><div class="opts">${WHEELS.map((w, i) => `<button class="opt" data-act="lset" data-k="wheels" data-v="${i}" aria-pressed="${L.wheels === i}" style="min-height:0"><svg viewBox="0 0 80 42" aria-hidden="true"><circle cx="40" cy="21" r="${13 + i * 3}" fill="none" stroke="currentColor" stroke-width="${5 - i}"/><circle cx="40" cy="21" r="2.5" fill="currentColor"/></svg><b>${w.name}</b><small>${w.sub} · 겉모습만</small></button>`).join('')}</div></div>`;
    const critics = config.critics.list;
    const card3 = ex ? `<div class="card"><p class="lbl">예상 평론</p>
      ${critics.map((c, i) => `<div class="stat"><span>${c.name}${ib(`critic:${c.id}`, c.name)}</span><div class="track"><u style="width:${ex.scores[i] * 10}%"></u></div><b>${score(ex.scores[i])}</b></div>`).join('')}
      <p class="note">예상 월 판매는 인지도가 어느 정도 오른 출시 ${config.forecast.months}개월째를 기준으로 한 어림이며 ±${Math.round(config.forecast.spread * 100)}% 범위로 보입니다. 출시 직후는 이보다 적게 팔립니다. 실제 평론 점수는 예상과 0.7점 안팎 차이가 날 수 있습니다.${prev ? ' 풀체인지는 전작과 비교해 평론이 조금 오르내립니다.' : ''}</p></div>` : '';
    const sum = fl ? `새 얼굴로 바꿔 내놓습니다: <b>${num(L.price)}만원</b>(대당 이익 ${money(up, true)}) · 결함 약 ${num(p.defectEst)}개. 평론가는 다시 평가하지 않고 신문에 기사가 납니다.`
      : `이 조건으로 출시합니다: <b>${num(L.price)}만원</b>(대당 이익 ${money(up, true)}) · 광고 ${MARKETING[L.marketing]} · 예상 평점 ${ex ? score(ex.avg) : '—'} · 월 ${fc ? `${num(fc.min)}~${num(fc.max)}대` : '—'} · 결함 약 ${num(p.defectEst)}개 · ${showSum(p, L)}`;
    const card4 = `<div class="card launch-go"><p class="lbl">출시 요약</p><p class="hint launch-sum">${sum}</p>
      ${prev && prev.status === 'onSale' ? `<div class="warnbox prev-end" style="margin-top:10px">출시하면 ${prev.number}세대는 이번 달 말에 단종됩니다(재고 처분 1개월).</div>` : ''}
      ${free ? '' : `<div class="badbox" style="margin-top:10px">공장의 생산 라인 ${Q.linesOf(s)}개를 모두 쓰고 있습니다. 판매 중인 차를 단종하면 그달 말부터 라인이 빕니다. 공장을 증설하면 라인이 늘어납니다.</div><div class="row line-fix" style="margin-top:8px">${weakest() ? `<button class="btn" data-act="goWeak">가장 안 팔리는 「${esc(nameOf(weakest()!))}」 보기 · 단종</button>` : ''}<button class="btn" data-act="goCo" data-v="factory">공장 증설 보기</button></div>`}
      <div class="row" style="margin-top:12px"><button class="btn" data-act="devHome">← 개발 화면으로</button><button class="go" data-act="doLaunch" ${free && !reg ? '' : 'disabled'}>출시하기 <span aria-hidden="true">→</span></button></div></div>`;
    const t = tallStage(); // 키 큰 화면: 예상 평론 카드를 무대 아래로
    return { ov: ovh, panel: pcols(card1 + showCard(p, L), card4 + card0 + (t ? '' : card3) + card2), look, keys: keys + (t && card3 ? `<div class="key-more">${card3}</div>` : '') }; // 0.9.0 왼쪽: 가격, 오른쪽 위: 출시 요약·[출시하기](태블릿 가로에서 스크롤 없이), 그 아래 점검·평론·색
  }

  // ----- 7.0.0 공개 행사: 출시 화면의 카드(규모·장소·지난번과 같게·위임), 출시 요약 한 줄 -----
  const unvInfo = (p: Project, L: LaunchSet) => { const s = game!.state; return Q.unveilInfo(s, p, L.price, Q.preorderBase(s, p.id, L.price, L.marketing), monthOf(s.week)); };
  function showSum(p: Project, L: LaunchSet): string {
    const I = unvInfo(p, L); if (!I.on) return '';
    if (I.delegated) return '공개 행사는 기획 임원이 정함';
    const lv = L.show ?? 0; return lv ? `${Q.UNVEIL_SIZES[lv].name}(${esc(Q.venueText(L.venue ?? 'hq'))}) 행사비 ${money(I.sizes[lv].cost)}` : '조용히 출시';
  }
  function showCard(p: Project, L: LaunchSet): string {
    const I = unvInfo(p, L); if (!I.on) return '';
    const head = `<p class="lbl">공개 행사${ib('term:공개 행사')}</p>`;
    if (I.delegated) return `<div class="card show-card">${head}<p class="note">기획 임원이 정합니다(위임: 신차 공개 행사 자동 결정${ib('term:공개 행사 위임')}). 출시하면 연 행사와 사전 계약 대수가 보고함에 남습니다.</p></div>`;
    const lv = L.show ?? 0, ven = L.venue ?? 'hq', sz = I.sizes[lv], v = I.venues.find((x) => x.id === ven) ?? I.venues[0];
    const sizes = `<div class="seg show-seg" role="group" aria-label="행사 규모">${I.sizes.map((x) => `<button data-act="lset" data-k="show" data-v="${x.lv}" aria-pressed="${lv === x.lv}" ${x.why ? 'disabled' : ''} title="${esc(x.why ?? x.desc)}">${esc(x.name)}<small>${x.lv ? (x.why ? '열 수 없음' : money(x.cost)) : '0원'}</small></button>`).join('')}</div>`;
    const why = I.sizes.filter((x) => x.why).map((x) => `${x.name}: ${x.why}`);
    const venues = lv ? `<p class="lbl" style="margin-top:12px">공개 장소</p><div class="seg show-seg ven" role="group" aria-label="공개 장소">${I.venues.map((x) => `<button data-act="lset" data-k="venue" data-v="${x.id}" aria-pressed="${ven === x.id}" ${x.why ? 'disabled' : ''} title="${esc(x.why ?? '')}">${esc(x.name)}<small>${x.why ? '잠김' : [x.pre ? `계약 +${Math.round(x.pre * 100)}%` : '', x.aw ? `인지도 +${Math.round(x.aw * 100)}%p` : '', x.rep ? `평판 +${x.rep}` : '', x.regionAw ? '권역 인지도' : ''].filter(Boolean).join(' · ') || '기본'}</small></button>`).join('')}</div>` : '';
    const pre = lv ? I.preOf(lv, ven) : 0;
    const eff = lv ? `<div class="kpis" style="margin-top:12px">${kpi('행사비', money(sz.cost))}${kpi('사전 계약 어림', `약 ${num(pre)}<span>대</span>`)}${kpi('인지도', `+${Math.round((sz.aw + v.aw) * 100)}<span>%p</span>`)}${kpi('평판', `+${sz.rep + v.rep}`)}</div>
      <p class="hint">사전 계약 어림은 예상 평점으로 본 값이라 실제 평론에 따라 조금 달라집니다. 사전 계약은 출시 첫 ${config.unveil.spread}개월에 나눠 인도하고, 생산이 모자라면 다음 달로 넘깁니다. 다음 달 결산에 첫 시승 기사가 나옵니다.${ib('term:시승 기사')}${I.teased ? ` 콘셉트카 「${esc(I.teased)}」로 예고된 차라 사전 계약이 더 붙습니다.` : ''}</p>` : `<p class="hint">행사 없이 뉴스 한 줄로 출시합니다. 사전 계약·시승 기사는 없습니다.</p>`;
    const last = I.last ? `<button class="btn" data-act="showLast" ${I.lastPick.lv === lv && (I.lastPick.venue ?? 'hq') === ven ? 'disabled' : ''}>지난번과 같게 · ${esc(Q.UNVEIL_SIZES[I.lastPick.lv].name)}${I.lastPick.lv ? `(${esc(Q.venueText(I.lastPick.venue ?? 'hq'))})` : ''}</button>` : '';
    return `<div class="card show-card">${head}${sizes}${why.length ? `<p class="hint">${esc(why.join(' '))}</p>` : ''}${venues}${eff}${last ? `<div class="row" style="margin-top:10px">${last}</div>` : ''}</div>`;
  }
  /** 판매 중인 차 가운데 지난달 판매가 가장 적은 차(라인 막힘 해결 바로 가기) */
  const weakest = (): Generation | undefined => sellingGens(game!.state).filter((g) => g.status === 'onSale').sort((a, b) => (a.sales.at(-1) ?? 0) - (b.sales.at(-1) ?? 0))[0];
  /** 출시 준비 화면 열기. 고르던 값(가격·광고·색·휠)이 있으면 그대로 */
  function openLaunch(pid: number): void {
    const s = game!.state, p = Q.projectById(s, pid); if (!p) return;
    devSel = pid;
    if (launch?.pid === p.id) { go('launch'); return; }
    const g = p.kind === 'facelift' ? Q.generationById(s, p.targetId ?? -1) : undefined, e = g && currentEdition(g); // 페이스리프트: 지금 가격·색·휠·광고에서 시작
        launch = e ? { pid: p.id, price: e.price, marketing: g!.marketing, color: e.color, wheels: e.wheels } : { pid: p.id, price: Math.round(Q.carBasePrice(s, p) / 10) * 10, marketing: 1, color: ui.colors[p.id] ?? PAINT[0][1], wheels: 1, show: 0, venue: 'hq' }; // 7.0.0 공개 행사 기본은 조용히 출시
    go('launch');
  }

  // ----- 리뷰 -----
  /** 평론 평균 → 출시 때 평판 변화(sim과 같은 식: 5 넘는 만큼 +, 명차 +4, 혹평 −3 × 난이도 감점 배수) */
  const repDelta = (avg: number) => { const c = config.critics, R = config.reputation; return Math.max(0, avg - R.launchBase) * R.launchPer + (avg >= c.masterpiece ? c.masterpieceRep : avg <= c.flop ? c.flopRep * diffOf(game!.state).repLossMult : 0); };
  const repWord = (d: number) => `평판 ${d >= 0.05 ? '+' : d <= -0.05 ? '−' : '±'}${(Math.round(Math.abs(d) * 10) / 10).toLocaleString('ko-KR')}`;
  function showReview(g: Generation, repChange = repDelta(g.reviewAvg)): void {
    const s = game!.state, name = nameOf(g), list = config.critics.list, avg = g.reviewAvg, c = config.critics, crit = Q.critiquesOf(s, g.id); // 1.3.0 평론가별 시승기
    const best = g.reviews.indexOf(Math.max(...g.reviews)), worst = g.reviews.indexOf(Math.min(...g.reviews));
    const head = g.editions[0].headline ?? (avg >= c.masterpiece ? `「${name}」 명차 탄생, 평론가들 극찬` : avg >= 6 ? `「${name}」 순조로운 데뷔` : avg > c.flop ? `「${name}」 무난하지만 아쉬움 남겨` : `「${name}」 혹평 쏟아져, "다시 만들어라"`);
    const bodyTxt = `${list[best].name}${josa(list[best].name, '은/는')} ${score(g.reviews[best])}점으로 가장 후한 점수를 줬고, ${list[worst].name}${josa(list[worst].name, '은/는')} ${score(g.reviews[worst])}점에 그쳤다. ${avg >= 6 ? '전시장에는 첫 주부터 손님이 몰렸다.' : avg > c.flop ? '업계는 가격과 입소문이 판매를 가를 것으로 본다.' : '판매 담당자들의 표정이 어둡다.'}`;
    const rival = [...s.rivals].sort((a, b) => (b.cells[g.body] ?? 0) - (a.cells[g.body] ?? 0))[0];
    const quote = avg >= 7 ? '긴장하고 있다' : avg >= 5 ? '지켜보겠다' : '걱정하지 않는다';
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>출시 평가 · ${esc(Q.monthLabel(g.launchMonth))}</div><h2>「${esc(name)}」 평론가 4명의 점수</h2>
      <div class="rgrid"><div><div class="critics">${list.map((cr, i) => { const t = crit.find((x) => x.critic === cr.id); return `<div class="critic wait" data-i="${i}" data-tip="critic:${cr.id}"><small>${cr.name}${ib(`critic:${cr.id}`, cr.name)}</small><em>${t ? `${esc(t.name)} · ${esc(t.outlet)}` : CRITIC_SUB[cr.id] ?? ''}</em><b>${score(g.reviews[i])}<span> / 10</span></b>${t ? `<p class="crit-t">${esc(t.text)}</p>` : ''}</div>`; }).join('')}</div>
      <div class="avgline later" id="rv-avg"><div><small class="hint">평균</small><b>${score(avg)}</b></div>${g.opus ? `<span class="badge opus">직속 전담팀의 수작</span>` : ''}${g.masterpiece ? `<span class="badge">명차 등록 · ${repWord(repChange)}</span>` : avg <= c.flop ? `<span class="badge flop">혹평 · ${repWord(repChange)}</span>` : avg >= 6 ? `<span class="chip on">호평 · ${repWord(repChange)}</span>` : `<span class="chip">무난한 평가 · ${repWord(repChange)}</span>`}</div></div>
      <div class="later" id="rv-news"><div class="news"><div class="mast"><span>모터 데일리</span><span>${esc(Q.monthLabel(g.launchMonth))}</span></div><h3>${esc(head)}</h3><p>${esc(bodyTxt)}</p>${rival ? `<div class="rv">${logo(rival.id, 22)}<span>${esc(rival.name)} 관계자: "${quote}"</span></div>` : ''}</div>
      ${winsList(g.wins)}<button class="go dark" data-act="closeReview">닫기</button></div></div>`;
    openSheet(true); renderTop();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, gap = still ? 0 : 650;
    list.forEach((_, i) => reviewTimers.push(window.setTimeout(() => { const el = sheetBody.querySelector(`.critic[data-i="${i}"]`); el?.classList.remove('wait'); el?.classList.add('pop'); }, gap * (i + 1))));
    reviewTimers.push(window.setTimeout(() => { $('#rv-avg').classList.add('show'); sfx(avg >= 7 ? 'reviewGood' : avg >= 4.5 ? 'reviewMid' : 'reviewBad'); }, gap * (list.length + 1)));
    reviewTimers.push(window.setTimeout(() => { $('#rv-news').classList.add('show'); sheetBody.querySelector<HTMLElement>('[data-act="closeReview"]')?.focus(); }, gap * (list.length + 2)));
  }

  /** 신문 한 장(페이스리프트 출시 기사, 소식 알림) */
  function showNews(head: string, body = '', month = monthOf(game!.state.week), label = '신문', byMe = false): void {
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>${esc(label)} · ${esc(Q.monthLabel(month))}</div><div class="news paper"><div class="mast"><span>모터 데일리</span><span>${esc(Q.monthLabel(month))}</span></div><h3>${esc(head)}</h3>${body ? `<p>${esc(body)}</p>` : ''}${byMe ? `<div class="rv me-by">${myLogo(22)}<span>${esc(game!.state.companyName)}</span></div>` : ''}</div>
      <button class="go dark" data-act="closeReview">닫기</button>`;
    openSheet(); renderTop();
    sheetBody.querySelector<HTMLElement>('[data-act="closeReview"]')?.focus();
  }

  // ----- 시대 사건(11장) -----
  /** 뉴스 한 줄: 앞의 [사건 이름]은 본문이 그 이름으로 시작하거나 예고면 떼고, 아니면 "사건 이름: 본문" */
  const newsLine = (text: string) => { const m = text.match(/^\[([^\]]*)\]\s*/), rest = m ? text.slice(m[0].length) : text; return !m || m[1] === '예고' || rest.startsWith(m[1]) ? rest : `${m[1]}: ${rest}`; };
  const NEWS_KIND: Record<NewsCategory, string> = { preview: '예고', start: '사건 시작', end: '사건 끝', regulation: '규제 시행', choice: '선택 사건', result: '결정 결과', research: '연구', rival: '경쟁사 동향', sub: '자회사', world: '세계 시장', other: '모터 데일리' };
  /** 뉴스 한 줄 → 신문 한 장. 시작 기사면 지금 걸린 효과를 본문에 */
  function showNewsItem(text: string, week: number, k: NewsCategory = 'other'): void {
    const head = text.replace(/^\[[^\]]*\]\s*/, ''), tag = text.match(/^\[([^\]]*)\]/)?.[1] ?? '';
    const ev = k === 'start' || k === 'regulation' ? Q.activeEvents(game!.state).events.find((x) => x.name === tag) : undefined;
    showNews(head, ev ? `지금 걸려 있는 효과: ${ev.effects.join(' ')}` : k === 'preview' ? '아직 시작되지 않은 사건입니다. 몇 달 안에 일어날 수 있습니다.' : '', monthOf(week), `${NEWS_KIND[k]}${tag && tag !== '예고' ? ` · ${tag}` : ''}`);
  }
  /** 3.7.1 자동 승인을 켠 종류인데 결정 창이 뜬 이유 */
  const heldWhy = (id: number): string => { const s = game!.state, pc = s.events.pending.find((p) => p.id === id)!, why = Q.autoHold(s, pc, Q.autoPick(s, pc).choice);
    return why ? `자동 승인을 켠 종류지만 정한 답을 바로 하지 않고 묻습니다: ${why}(설정 › 결정).` : '자동 승인을 켜기 전에 생긴 결정이라 묻습니다.'; };
  /** 답을 기다리는 무작위 사건(맨 앞 것) 창: 선택지와 결과, 남은 주, [나중에] */
  /** 5.0.0 결정할 사건은 창 대신 오늘 탭 상세에 연다(맨 앞 것) */
  function showChoice(): void {
    const c = Q.pendingChoices(game!.state)[0];
    sheet.hidden = true;
    if (c) todaySel = `choice:${c.id}`;
    go('today');
  }
  /** 옛 결정 창(쓰지 않음, 문구 참고용) */
  function showChoiceSheet(): void {
    const list = Q.pendingChoices(game!.state), c = list[0];
    if (!c) { sheet.hidden = true; render(); return; }
    const def = c.choices[c.defaultChoice]?.label ?? '';
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="choice-sheet" data-id="${c.id}"><div class="eyebrow"><i></i>결정이 필요합니다${list.length > 1 ? ` · ${list.length}건 중 1` : ''}</div><h2>${esc(c.name)}</h2><p class="ev-text">${esc(c.text)}</p>
      <div class="evchoices">${c.choices.map((x, i) => `<button class="evc" data-act="resolveEv" data-id="${c.id}" data-v="${i}"><b>${esc(x.label)}${i === c.defaultChoice ? ' <small>(고르지 않으면 이것)</small>' : ''}</b><small>${esc(x.result)}</small>${x.costText ? `<span class="ev-cost ${x.cost > 0 ? 'neg' : 'pos'}">${esc(x.costText)}</span>` : ''}</button>`).join('')}</div>
      <p class="hint" style="margin-top:10px">${c.weeksLeft}주 안에 고르지 않으면 「${esc(def)}」${josa(def, '으로/로')} 정해집니다. 이 창이 떠 있는 동안 시간이 멈춥니다.</p>
      ${Q.autoOn(game!.state, c.eventId) ? `<p class="hint auto-held">${esc(heldWhy(c.id))}</p>` : `<label class="chk auto-chk"><input type="checkbox" data-ad="${esc(c.eventId)}"> 이 종류(${esc(c.name)})는 앞으로 지금 고르는 답으로 자동 승인 ${ib('term:결정 자동 승인')}</label>`}
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="later">나중에</button></div></div>`;
    openSheet(); renderTop();
  }
  /** 진행 중인 사건 창: 효과, 충전 인프라 보급률, 필수 옵션, 다가오는 사건 */
  function showEvents(): void {
    const s = game!.state, a = Q.activeEvents(s), up = Q.upcomingEvents(s);
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="events-sheet"><div class="eyebrow"><i></i>시대 사건 · ${esc(game!.dateLabel)}</div><h2>지금 걸려 있는 사건 ${a.events.length}개</h2>
      ${a.events.length ? `<div class="evlist">${a.events.map((x) => `<div class="evbox"><div class="prod-h"><b>${esc(x.name)}</b><small>${x.monthsLeft === null ? '계속 이어짐' : `앞으로 ${x.monthsLeft}개월`}</small></div>${x.kind === 'era' ? `<p class="hint">${esc(x.text)}</p>` : ''}<ul>${x.effects.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('')}</div>` : '<p class="hint">지금 걸려 있는 사건이 없습니다.</p>'}
      <div class="kpis" style="margin-top:12px">${kpi(`충전 인프라 보급률${ib('term:충전 인프라')}`, `${Math.round(a.chargingInfra * 100)}<span>%</span>`)}${kpi(`출시에 꼭 필요한 옵션${ib('term:유예 기간')}`, a.requiredOptions.length ? a.requiredOptions.map((o) => esc(optionById(o).name)).join('·') : '없음')}</div>
      ${up.length ? `<p class="lbl" style="margin-top:14px">다가오는 사건(예고)</p><ul class="uplist">${up.map((x) => `<li>${esc(x.warn)} <small class="hint">· 약 ${x.monthsLeft}개월 뒤</small></li>`).join('')}</ul>` : ''}
      <p class="note">이 게임의 역사 사건과 시장 수치는 게임에 맞게 어림한 것이라 실제와 다를 수 있습니다.</p>
      <div class="row end" style="margin-top:12px"><button class="btn ink" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(); renderTop();
  }

  // ----- 회사(9장): 안쪽 탭 재무 / 직원 / 본사 / 공장 -----
  const CO_TABS: [CoTab, string][] = [['sum', '요약'], ['staff', '직원'], ['exec', '임원'], ['hq', '본사'], ['factory', '공장'], ['sub', '자회사'], ['world', '세계'], ['mob', '모빌리티'], ['land', '랜드마크'], ['chron', '연대기']];
  const ROLE_ORDER: Role[] = ['designer', 'engineer', 'tester', 'sales'];
  const condWord = (c: number) => (c < config.staff.condition.low ? '지침' : c < config.staff.condition.mid ? '보통' : '좋음');
  const growWord = (gap: number) => (gap >= 25 ? '성장 여지 큼' : gap >= 15 ? '성장 여지 보통' : '성장 여지 작음');
  const SALES_EFFECT = '영업 직원이 있으면 인지도가 빨리 오르고 법인 판매가 늘어납니다.';
  /** 비교 줄. cost = 늘면 나쁜 값(유지비) */
  const cmpRow = (label: string, a: string, b: string, cost = false) => `<tr><td>${label}</td><td class="r">${a}</td><td class="r"><b class="${a === b ? '' : cost ? 'neg' : 'pos'}">${b}</b></td></tr>`;
  // ----- 6.0.0 회사 연대기(그룹 탭): 시대(10년)를 고르고 연도별 주요 일. 한 해에 많으면 중요한 것만, 나머지는 펼치기 -----
  let chrDec: number | null = null;
  function chronTab(): string {
    const s = game!.state, ys = Q.chronicleYears(s), all = ys.flatMap((y) => [...y.top, ...y.more]);
    const decs = [...new Set(ys.map((y) => Math.floor(y.year / 10) * 10))];
    if (chrDec === null || !decs.includes(chrDec)) chrDec = decs[0] ?? null;
    const li = (x: Q.ChronItem) => `<li><span class="chr-m">${(x.m % 12) + 1}월</span><span class="chr-t${x.w === 3 ? ' big' : ''}">${esc(x.text)}</span></li>`;
    const start = s.start?.year ?? config.time.startYear, keyKinds = new Set(['found', 'first', 'profit', 'sold']);
    const keys = all.filter((x) => keyKinds.has(x.kind)).sort((a, b) => a.m - b.m);
    const left = `<div class="card chr-sum"><p class="lbl">회사 연대기${ib('term:회사 연대기')}</p><h2>${start}년 창립 · 기록 ${all.length}건</h2>
      <p class="hint">한 해에 일이 많으면 중요한 ${config.museum.show}건만 보이고 나머지는 펼쳐 봅니다.</p>${Q.archiveFrom(s) !== null ? `<p class="hint">이 판은 6.0.1 이전 기록 일부(고급 브랜드 격 변화·자회사 매각)가 최근 뉴스에 남은 만큼만 보입니다.</p>` : ''}
      <div class="seg chr-d" role="group" aria-label="시대">${decs.map((d) => `<button data-act="chrDec" data-v="${d}" aria-pressed="${chrDec === d}">${d}년대<small>${ys.filter((y) => Math.floor(y.year / 10) * 10 === d).reduce((a, y) => a + y.top.length + y.more.length, 0)}건</small></button>`).join('')}</div></div>
      ${keys.length ? `<div class="card chr-keys"><p class="lbl">이정표</p><ul class="chr-l">${keys.map((x) => `<li><span class="chr-m wide">${Q.monthLabel(x.m)}</span><span class="chr-t">${esc(x.text)}</span></li>`).join('')}</ul></div>` : ''}`;
    const right = ys.filter((y) => Math.floor(y.year / 10) * 10 === chrDec).map((y) => `<div class="card chr-y"><h3>${y.year}년</h3><ul class="chr-l">${y.top.map(li).join('')}</ul>
      ${y.more.length ? fold(`chr${y.year}`, `나머지 ${y.more.length}건`, esc(y.more.map((x) => x.text).slice(0, 2).join(' · ')), `<div class="card"><ul class="chr-l">${y.more.map(li).join('')}</ul></div>`) : ''}</div>`).join('');
    return pcols(left, right || '<div class="card"><p class="hint">아직 기록이 없습니다.</p></div>');
  }
  function companyView(): string {
    return (coTab === 'chron' ? chronTab() : coTab === 'sum' ? V.companySummary(game!.state) : coTab === 'exec' ? execTab() : coTab === 'hq' ? hqTab() : coTab === 'factory' ? factoryTab() : coTab === 'sub' ? subTab() : coTab === 'world' ? worldTab() : coTab === 'mob' ? mobTab() : coTab === 'land' ? landTab() : staffTab());
  }
  // ----- 4.0.0 세계 시장 -----
  let worldSel = 'na';
  /** 7.10.0 세계 지도: 실제 지도가 아닌 블록 배치(대략의 동서남북만 따른다). 권역 ID → [x, y, 너비, 높이] */
  const WBLOCK: Record<string, [number, number, number, number]> = {
    na: [8, 10, 98, 64], sa: [38, 84, 68, 70], eu: [116, 10, 76, 46], mea: [116, 66, 76, 88],
    ind: [202, 66, 54, 52], ea: [202, 10, 94, 46], sea: [264, 66, 62, 52], oc: [264, 126, 88, 28], domestic: [304, 10, 48, 46],
  };
  function worldMap(views: WD.RegionView[]): string {
    const s = game!.state, dom = sellingGens(s).reduce((a, g) => a + (g.sales.at(-1) ?? 0), 0);
    const cell = (id: string, cls: string, label: string, sub: string) => { const B = WBLOCK[id]; if (!B) return ''; const [x, y, w, h] = B, cx = x + w / 2, cy = y + h / 2;
      return `<g class="wm-r ${cls}" ${id === 'domestic' ? '' : `data-act="wSel" data-v="${id}" role="button" tabindex="0" aria-label="${esc(label)} ${esc(sub)}"`}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/><text x="${cx}" y="${cy - 1}" text-anchor="middle">${esc(label)}</text><text class="wm-sub" x="${cx}" y="${cy + 10}" text-anchor="middle">${esc(sub)}</text></g>`; };
    const st = (v: WD.RegionView) => (v.open ? (v.office ? `법인 ${v.office}${v.plant?.level ? `·공장 ${v.plant.level}` : ''}` : '수출') : v.from && yearOf(s.week) < v.from ? `${v.from}년~` : '진출 전'); // 블록이 좁아 표와 같은 줄임말
    return `<svg class="wmap" viewBox="0 0 360 164" role="group" aria-label="세계 지도(권역 배치)">${views.map((v) => cell(v.id, `${v.open ? 'open' : v.error ? 'shut' : 'ready'}${worldSel === v.id ? ' sel' : ''}`, v.name, st(v))).join('')}${cell('domestic', 'home', '국내', `${num(dom)}대`)}</svg>`;
  }
  function worldTab(): string {
    const s = game!.state, views = WD.regionViews(s), y = yearOf(s.week);
    if (!views.some((v) => v.id === worldSel)) worldSel = views[0].id;
    const domSold = sellingGens(s).reduce((a, g) => a + (g.sales.at(-1) ?? 0), 0), L = s.ledger.at(-1);
    const gr = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(Math.abs(x) < 0.01 && x !== 0 ? 1 : 0)}%`;
    const pref = (v: WD.RegionView) => `<small>${v.topBodies.map((b) => esc(bodyById(b).name)).join('·')}</small><small>${v.topPts.map((p) => esc(powertrainById(p).name)).join('·')}</small>`; // 둘째 줄: 가솔린 다음 동력
    const state = (v: WD.RegionView) => v.open ? `${v.office ? `법인 ${v.office}등급` : '수출만'}${v.plant?.level ? ` · 공장 ${v.plant.level}` : ''}` : v.from && y < v.from ? `${v.from}년부터` : '진출 전';
    const rows = views.map((v) => `<tr class="${worldSel === v.id ? 'on' : ''}${v.open ? '' : ' shut'}" data-act="wSel" data-v="${v.id}"><td><b>${esc(v.name)}</b><small>${state(v)}</small></td><td class="r">${num(v.market)}대<small>${gr(v.growth)}/년</small></td><td class="r">${v.open ? `${num(v.sold)}대<small>${(v.share * 100).toFixed(1)}%</small>` : '—'}</td><td class="r">${v.open ? Math.round(v.rep) : '—'}</td><td class="r ${v.open ? (v.profit >= 0 ? 'pos' : 'neg') : ''}">${v.open ? money(v.profit, true) : '—'}</td><td class="w-pref">${pref(v)}</td></tr>`).join('');
    const head = `<div class="card w-head"><h3>세계 시장 <small class="hint">해외 ${views.length}개 권역 · 진출 ${views.filter((v) => v.open).length}곳</small> ${ib('term:해외 진출')}</h3>${worldMap(views)}
      <div class="tblwrap"><table class="tbl w-sum"><tr><th>권역</th><th class="r">시장(월)${ib('term:권역 비교')}</th><th class="r">내 판매</th><th class="r">평판</th><th class="r">지난달 이익</th><th>선호</th></tr><tr><td><b>국내</b><small>본사</small></td><td class="r">—</td><td class="r">${num(domSold)}대</td><td class="r">${Math.round(s.reputation)}</td><td class="r">—</td><td></td></tr>${rows}</table></div>
      ${L?.world ? `<p class="hint">지난달 해외 매출 ${money(Object.values(L.world).reduce((a, x) => a + x.revenue, 0))} · 전체 매출의 ${Math.round(WD.overseasShare(L.revenue, L.world) * 100)}% · 관세 ${money(L.tariff ?? 0)} · 운송비 ${money(L.ship ?? 0)}</p>` : '<p class="hint">권역을 누르면 시장 규모와 취향, 진출 조건을 봅니다. 진출하면 국내 공장에서 만든 차를 수출합니다.</p>'}</div>`;
    return `<div class="w-wrap">${head}${regionCard(views.find((v) => v.id === worldSel)!)}</div>`;
  }
  function regionCard(v: WD.RegionView): string {
    const s = game!.state, mx = Math.max(...v.bodies.map((b) => b.share));
    const taste = `<p class="lbl">시장 취향 · 차급 비중</p><div class="w-bars">${v.bodies.slice(0, 8).map((b) => `<div class="w-bar"><span>${esc(bodyById(b.body).name)}</span><i><u style="width:${((b.share / mx) * 100).toFixed(0)}%"></u></i><small>${Math.round(b.share * 100)}%</small></div>`).join('')}</div>
      <p class="hint">${esc(v.taste)}</p><p class="hint">한 달 시장 약 ${num(v.market)}대(앞으로 5년 한 해 ${v.growth >= 0 ? '+' : '−'}${Math.abs(Math.round(v.growth * 100))}%) · 관세 ${Math.round(v.tariffRate * 100)}%(대당 원가에)${ib('term:관세')} · 운송비 대당 ${money(v.shipCost)}${ib('term:운송비')}${v.infra > 0 ? ` · 충전 인프라 ${Math.round(v.infra * 100)}%` : ''}${v.from ? ` · ${v.from}년부터 진출 가능` : ''}</p>`;
    if (!v.open) return `<div class="card w-reg"><h3>${esc(v.name)} <small class="hint">진출 전</small></h3>${taste}
      <div class="kpis">${kpi('진출 조건', esc(v.rule))}${kpi('진출비', money(v.entry))}${kpi('시작 권역 평판', String(Math.round(v.rep)))}</div>
      ${tariffNote(v)}${v.error ? `<div class="badbox">${esc(v.error)}</div>` : ''}<button class="go" data-act="wOpen" data-v="${v.id}" ${v.error ? 'disabled' : ''}>${esc(v.name)} 진출(수출) · ${money(v.entry)}</button>${jvBlock(v)}${regsBlock(v)}${makersBlock(v.id)}</div>`; // 7.10.0 진출 전에도 현지 경쟁사. 7.11.0 관세 안내·합작 법인·규제 예고
    const cars = WD.regionCars(s, v.id), nx = v.officeNext;
    const kp = `<div class="kpis">${kpi('지난달 판매', `${num(v.sold)}<span>대</span>`)}${kpi(`판매 상한${ib('term:판매 상한')}`, `${num(v.cap)}<span>대</span>`)}${kpi('점유', `${(v.share * 100).toFixed(1)}<span>%</span>`)}${kpi('지난달 이익', money(v.profit, true), v.profit >= 0 ? 'pos' : 'neg')}${kpi(`권역 인지도${ib('term:권역 인지도')}`, `${Math.round(v.aw * 100)}<span>%</span>`)}${kpi(`권역 평판${ib('term:권역 평판')}`, String(Math.round(v.rep)))}</div><p class="hint w-rep">권역 평판 지난 12개월 +${v.rep12.toFixed(1)} · 지금 조건의 한 해 최대 +${v.repMax.toFixed(1)}${ib('term:권역 평판 성장')}</p>`; // 7.6.0
    const steps = `<ol class="lv5 w-steps">${config.world.capShare.map((c, i) => `<li class="${i < v.office ? 'done' : i === v.office ? 'on' : ''}"><b>${i}</b><small>${i ? '' : '수출 '}${Math.round(c * 100)}%</small></li>`).join('')}</ol>`; // 7.5.0 등급 줄(0 = 수출만, 판매 상한 = 시장의 몫)
    const need = nx && (nx.hq || nx.rep) ? ` 조건: 본사 ${nx.hq}등급(지금 ${s.hqLevel}), ${esc(v.name)} 평판 ${nx.rep}(지금 ${Math.floor(v.rep)}).` : '';
    const use = nx ? `<p class="hint w-use">이번 달 이 권역 주문 약 ${num(WD.regionOrders(s, v.id))}대 · 지금 상한 ${num(v.cap)}대 · 승급 뒤 상한 ${num(v.market * nx.capShare)}대</p>${config.world.p2.on ? `<p class="hint w-best">${v.best > v.office ? `지금 주문과 대당 이익으로는 판매 법인 <b>${v.best}등급</b>까지가 이득입니다.` : `지금 주문과 대당 이익으로는 <b>${v.office}등급</b>이 가장 이득입니다. 더 올리면 유지비가 늘어난 판매보다 큽니다.`}${ib('term:이득인 등급')}</p>` : ''}` : ''; // 7.11.0 이득인 등급 // 7.5.0 실제 값 안내(기록된 지난달 주문은 상한으로 깎인 값이라 지금 차·가격으로 다시 어림)
    const office = `<div class="w-office"><p class="lbl">판매 법인${ib('term:판매 법인')} · ${v.office ? `${v.office}등급 · 월 유지비 ${money(v.upkeep)}` : '없음(수출만)'}</p>${steps}
      ${nx ? `<p class="hint">${nx.level}등급: 투자비 ${money(nx.cost)}, 월 유지비 ${money(nx.upkeep)}, 판매 상한 시장의 ${Math.round(v.capShare * 100)}% → ${Math.round(nx.capShare * 100)}%, 인지도가 더 빨리 오릅니다.${need}</p>${use}<button class="btn" data-act="wOffice" data-v="${v.id}" ${nx.error ? 'disabled' : ''}>판매 법인 ${nx.level}등급 투자 · ${money(nx.cost)}</button>${nx.error ? `<p class="hint">${esc(nx.error)}</p>` : ''}` : '<p class="hint">가장 높은 등급입니다.</p>'}</div>`;
    const auto = `<label class="chk w-auto"><input type="checkbox" data-act="wAuto" data-v="${v.id}" ${v.auto ? 'checked' : ''}> 자동 수출${ib('term:자동 수출')} <small class="hint">이익이 나는 새 차를 넣고 단종·적자 차를 뺍니다</small></label>`;
    const list = cars.length ? `<div class="tblwrap"><table class="tbl w-cars"><tr><th>차종</th><th>수출</th><th class="r">권역 가격</th><th class="r">지난달</th><th class="r">대당 이익</th><th class="r">누적 이익</th>${config.world.p2.on ? '<th>전략형</th>' : ''}</tr>${cars.map((c) => `<tr><td>${esc(c.name)} <small class="hint">${esc(bodyById(c.body).name)}</small>${c.block ? `<br><small class="neg">${esc(c.block)}</small>` : ''}</td>
      <td><button class="btn sm ${c.on ? 'ink' : ''}" data-act="wExp" data-id="${c.id}" data-k="${v.id}" data-v="${c.on ? 'off' : 'on'}" ${c.block && !c.on ? 'disabled' : ''} aria-pressed="${c.on}">${c.on ? '수출 중' : '켜기'}</button></td>
      <td class="r"><button class="lnk" data-act="wPrice" data-id="${c.id}" data-k="${v.id}">${money(c.price)}</button><br><small class="hint">${c.manual ? '수동' : '자동'}</small></td><td class="r">${num(c.sold)}대</td><td class="r ${c.unit >= 0 ? 'pos' : 'neg'}">${money(c.unit, true)}</td><td class="r ${c.profit >= 0 ? 'pos' : 'neg'}">${money(c.profit, true)}</td>${config.world.p2.on ? `<td class="w-lmc">${c.lm && (c.on || c.lm.on || c.lm.left) ? lmCell(c.id, v.id) : ''}</td>` : ''}</tr>`).join('')}</table></div>`
      : '<p class="hint">판매 중인 차가 없습니다.</p>';
    const rank = regionRank(v), plant = v.plant ? plantBlock(v, cars) : `<p class="hint w-plant">현지 공장${ib('term:현지 공장')}은 판매 법인 ${config.world.plant.office}등급부터 지을 수 있습니다.</p>`;
    const trade = v.trade.length || v.deal ? `<div class="w-trade"><p class="lbl">무역 사건${ib('term:무역 사건')}</p><ul class="w-tl">${[...v.trade, ...(v.deal ? [v.deal] : [])].map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '';
    return `<div class="card w-reg"><h3>${esc(v.name)} <small class="hint">${monthLabelOf(v.since!)} 진출 · 누적 ${num(v.total)}대 · 누적 이익 ${money(v.totalProfit, true)}</small></h3>${kp}${fxLine(v)}${tariffNote(v)}${office}${jvBlock(v)}${v.jv?.since !== null && v.jv ? '' : plant}${labBlock(v)}${trade}${regsBlock(v)}${auto}
      <p class="lbl">수출 차종 <small class="hint">관세 ${money(v.tariff)} · 운송비 ${money(v.ship)}(지난달)</small></p>${list}${taste}${rank}${makersBlock(v.id)}</div>`;
  }
  // ----- 7.11.0 세계 시장 2부: 관세 안내·합작 법인·현지 연구소·환율·규제 예고 -----
  const pct0 = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 100))}%`;
  function tariffNote(v: WD.RegionView): string {
    if (!config.world.p2.on || !v.high || (v.open && (v.plant?.level || v.jv?.since !== null && v.jv))) return '';
    return `<div class="warnbox w-tariff">관세가 ${Math.round(v.tariffRate * 100)}%(대당 원가에)라 수출로는 남기 어렵습니다. 현지에서 만들면 관세가 0입니다: 합작 법인(바로) 또는 현지 공장(판매 법인 ${config.world.plant.office}등급부터).${ib('term:관세')}</div>`;
  }
  function jvBlock(v: WD.RegionView): string {
    const J = v.jv, X = config.world.p2.jv; if (!J || (v.open && J.since === null && !v.high)) return '';
    if (J.since !== null) return `<div class="w-jv"><p class="lbl">합작 법인${ib('term:합작 법인')} · 상대 ${esc(J.partner)} 지분 ${Math.round(J.share * 100)}% · ${monthLabelOf(J.since)} 설립</p>
      <p class="hint">상대 공장에서 만들어 관세·운송비가 없고 국내 공장 한도를 쓰지 않습니다. 최근 12개월 상대 몫 ${money(J.take12, true)}.</p>
      <p class="hint">지분 인수 값 ${money(J.price)}(상대 지분 × 쌓인 투자 가치와 최근 12개월 권역 이익 × ${X.buyYears}년 중 큰 값). 사면 권역 손익을 모두 가져오고 합작 공장은 현지 공장 ${X.plant}등급(한 달 ${num(config.world.plant.levels[X.plant - 1].capacity)}대)이 됩니다. 그보다 많이 팔면 넘는 차에는 관세가 붙습니다.</p>
      <button class="btn" data-act="wJVBuy" data-v="${v.id}" ${game!.state.cash < J.price ? 'disabled' : ''}>지분 인수 · ${money(J.price)}</button></div>`;
    return `<div class="w-jv"><p class="lbl">합작 법인${ib('term:합작 법인')}</p><p class="hint">현지 회사 ${esc(J.partner)}${josa(J.partner, '과/와')} 함께 세웁니다. 투자비 ${money(J.cost)}${v.open ? '' : '(진출 포함)'}, 판매 법인 1등급으로 시작합니다. 상대 공장에서 만들어 관세·운송비가 없고 국내 공장 한도를 쓰지 않습니다. 대신 권역 손익의 ${Math.round(J.share * 100)}%는 상대 몫입니다(적자도 나눕니다). 나중에 지분을 사서 단독 법인이 될 수 있습니다.</p>
      <button class="btn${v.high ? ' ink' : ''}" data-act="wJV" data-v="${v.id}" ${J.error ? 'disabled' : ''}>합작 법인 설립 · ${money(J.cost)}</button>${J.error ? `<p class="hint">${esc(J.error)}</p>` : ''}</div>`;
  }
  function labBlock(v: WD.RegionView): string {
    const L = v.lab, X = config.world.p2.lab; if (!L) return '';
    const now = L.level ? ` · 지금 수요 +${Math.round(X.demand[L.level - 1] * 100)}%, 평판 성장 +${Math.round(X.rep[L.level - 1] * 100)}%, 전략 모델 개발 −${Math.round(X.speed[L.level - 1] * 100)}%` : '', n = L.next;
    return `<div class="w-lab"><p class="lbl">현지 연구소·디자인 센터${ib('term:현지 연구소')} · ${L.level ? `${L.level}등급 · 월 유지비 ${money(L.upkeep)}` : '없음'}</p>${now ? `<p class="hint">${now.slice(3)}</p>` : ''}
      ${n ? `<p class="hint">${n.level}등급: 투자비 ${money(n.cost)}, 월 유지비 ${money(n.upkeep)}, 그 권역 수요 +${Math.round(n.demand * 100)}%, 권역 평판 성장 +${Math.round(n.rep * 100)}%, 전략 모델 개발 기간 −${Math.round(n.speed * 100)}%.${n.gain > 0 ? ` 지난달 기준 월 이익 약 ${money(n.gain)} 늘어납니다.` : ''}</p><button class="btn" data-act="wLab" data-v="${v.id}" ${n.error ? 'disabled' : ''}>현지 연구소 ${n.level}등급 · ${money(n.cost)}</button>${n.error ? `<p class="hint">${esc(n.error)}</p>` : ''}` : '<p class="hint">가장 높은 등급입니다.</p>'}</div>`;
  }
  function fxLine(v: WD.RegionView): string {
    if (!config.world.p2.on || v.fxTrend.every((x) => x === 0)) return '';
    const T = v.fxTrend, mx = Math.max(0.02, ...T.map(Math.abs)), w = 120, h = 24, y = (x: number) => (h / 2 - (x / mx) * (h / 2 - 2)).toFixed(1);
    const pts = T.map((x, i) => `${((i / (T.length - 1)) * w).toFixed(1)},${y(x)}`).join(' '), local = v.plant?.level || (v.jv && v.jv.since !== null);
    return `<p class="hint w-fx">환율 영향 <b class="${v.fx >= 0 ? 'pos' : 'neg'}">${pct0(v.fx)}</b>(받는 판매 대금${local ? ', 현지 생산으로 줄어든 값' : ''})${ib('term:환율')} <svg class="w-spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="지난 10년 환율 영향 추이"><line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}"/><polyline points="${pts}"/></svg><small>지난 10년</small></p>`;
  }
  function regsBlock(v: WD.RegionView): string {
    if (!v.regs.length) return '';
    return `<div class="w-trade w-rega"><p class="lbl">규제 예고${ib('term:권역 규제')}</p><ul class="w-tl">${v.regs.map((x) => `<li><b>${monthLabelOf(x.at)}</b> ${esc(x.name)}: ${esc(x.what)}${x.cars.length ? [...new Set(x.cars.map((c) => c.fix))].map((f) => `<br><small>${[...new Set(x.cars.filter((c) => c.fix === f).map((c) => `「${esc(c.name)}」`))].join('·')}: ${esc(f)}</small>`).join('') : '<br><small class="hint">지금 판매 중인 차는 걸리지 않습니다.</small>'}</li>`).join('')}</ul></div>`;
  }
  /** 권역 경쟁사 순위(5.5.0 현지 경쟁사·내 자회사 포함) */
  function regionRank(v: WD.RegionView): string {
    const rk = WD.regionRanking(game!.state, v.id), top = Math.max(...rk.map((x) => x.share), 1e-9);
    const nm = (x: WD.RankRow) => x.mine || x.local ? esc(x.name) : x.sub ? `${subMark(x.name, x.color ?? '#777', 16)}${esc(x.name)} <small class="hint">자회사</small>` : `${logo(x.id, 16)}${esc(x.name)}${x.maker ? ' <small class="hint">현지</small>' : ''}`;
    return `<p class="lbl">${esc(v.name)} 경쟁사 순위 <small class="hint">대략 점유</small></p><div class="w-bars w-rank">${rk.map((x, i) => `<div class="w-bar ${x.mine ? 'me' : ''}${x.maker ? ' mk' : ''}"><span><em class="w-n">${i + 1}. ${nm(x)}</em>${x.local ? ib('term:기타 현지 업체') : x.maker ? ib('term:현지 경쟁사') : ''}</span><i><u style="width:${((x.share / top) * 100).toFixed(0)}%"></u></i><small>${(x.share * 100).toFixed(1)}%</small></div>`).join('')}</div>`;
  }
  /** 5.5.0 현지 경쟁사 소개 */
  function makersBlock(rid: string): string {
    const L = WD.regionMakers(rid); if (!L.length) return '';
    return `<p class="lbl">현지 경쟁사${ib('term:현지 경쟁사')}</p><div class="w-makers">${L.map((x) => `<div class="w-mk">${logo(x.id, 28)}<div><b>${esc(x.name)}</b> <small class="hint">${esc(x.trait)}</small><p class="hint">${esc(x.desc)}</p><small>${x.models.map((m) => `「${esc(m.name)}」 ${esc(bodyById(m.body).name)}`).join(' · ')}</small></div></div>`).join('')}</div>`;
  }
  /** 5.5.0 현지 공장 구역: 등급·생산·누적 손익, 다음 등급 건설, 현지 생산 차종 */
  function plantBlock(v: WD.RegionView, cars: WD.RegionCarView[]): string {
    const p = v.plant!, n = p.next, on = cars.filter((c) => c.on);
    const head = `<p class="lbl">현지 공장${ib('term:현지 공장')} · ${p.level ? `${p.level}등급 · 한 달 ${num(p.cap)}대 · 월 유지비 ${money(p.upkeep)}` : '없음'}${p.build ? ` · ${p.build.level}등급 공사 중(${p.build.monthsLeft}개월 남음)` : ''}</p>`;
    const stat = p.level || p.build ? `<p class="hint">지난달 현지 생산 ${num(p.made)}대 · 누적 ${num(p.total)}대 · 누적 손익(현지 생산 차의 이익 − 건설비 − 유지비) <b class="${p.saved >= 0 ? 'pos' : 'neg'}">${money(p.saved, true)}</b></p>` : '';
    const next = n ? `<p class="hint">${n.level}등급: 건설비 ${money(n.cost)}, 월 유지비 ${money(n.upkeep)}, 한 달 ${num(n.capacity)}대, ${n.months}개월 공사. 지난달 수출 기준 월 이익이 약 ${money(n.save)} 늘어납니다(관세·운송비 절감, 국내 공장이 모자라면 더 파는 몫 포함).</p><button class="btn" data-act="wPlant" data-v="${v.id}" ${n.error ? 'disabled' : ''}>현지 공장 ${n.level}등급 건설 · ${money(n.cost)}</button>${n.error ? `<p class="hint">${esc(n.error)}</p>` : ''}` : p.build ? '' : '<p class="hint">가장 높은 등급입니다.</p>';
    const loc = (p.level || p.build) && on.length ? `<p class="lbl" style="margin-top:8px">현지 생산 차종${ib('term:현지 생산 차종')} <small class="hint">${p.auto ? '자동 · 관세·운송비가 큰 차부터' : '직접 고름'}</small></p>
      <div class="row w-loc">${on.map((c) => `<button class="btn sm${c.local ? ' ink' : ''}" data-act="wLoc" data-k="${v.id}" data-id="${c.id}" aria-pressed="${c.local}" ${p.auto && p.cars ? 'disabled' : ''}>${esc(c.name)} <small class="w-loc-b">${esc(bodyById(c.body).name)}</small>${c.loc ? ` <small>${num(c.loc)}대</small>` : ''}</button>`).join('')}${p.cars ? `<button class="btn sm" data-act="wLocAuto" data-v="${v.id}">자동으로</button>` : ''}</div>${p.auto && p.cars ? '<p class="hint">위임(생산 배분·해외 운영)이 켜져 있어 자동으로 고릅니다.</p>' : ''}` : '';
    return `<div class="w-plant">${head}${stat}${next}${loc}</div>`;
  }
  function showPlantBuild(id: string): void {
    const s = game!.state, v = WD.regionViews(s).find((x) => x.id === id)!, p = v.plant, n = p?.next; if (!p || !n) return;
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>세계 시장</div><h2>${esc(v.name)} 현지 공장 ${n.level}등급</h2>
      <table class="tbl"><tr><th>무엇이 바뀌나</th><th class="r">지금</th><th class="r">완공 뒤</th></tr>${cmpRow('한 달 현지 생산', `${num(p.cap)}대`, `${num(n.capacity)}대`)}${cmpRow('월 유지비', money(p.upkeep), money(n.upkeep), true)}${cmpRow('관세 인상·수입 규제', p.level ? '받지 않음' : '받음', '받지 않음')}</table>
      <div class="kpis" style="margin-top:10px">${kpi('건설비', money(n.cost))}${kpi('공사', `${n.months}<span>개월</span>`)}${kpi('늘어나는 월 이익(어림)', money(n.save), 'pos')}</div>
      <p class="note">현지 공장이 만든 차는 관세·운송비가 없고 국내 공장 한도를 쓰지 않습니다. 대신 대당 원가가 ${Math.round((config.world.plant.costMult - 1) * 100)}% 더 들고, 그 권역 판매 상한 안에서만 팔립니다. 생산 차종은 자동(관세·운송비가 큰 차부터)이며 직접 고를 수도 있습니다.</p>
      ${n.error ? `<div class="badbox">${esc(n.error)}</div>` : ''}<div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">취소</button><button class="btn ink" data-act="wPlantDo" data-v="${id}" ${n.error ? 'disabled' : ''}>건설 · ${money(n.cost)}</button></div>`;
    openSheet();
  }
  const monthLabelOf = (m: number) => `${yearOfMonth(m)}년 ${(m % 12) + 1}월`;
  function showWorldOpen(id: string): void {
    const s = game!.state, v = WD.regionViews(s).find((x) => x.id === id)!;
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>세계 시장</div><h2>${esc(v.name)} 진출</h2><p>${esc(v.taste)}</p>
      <table class="tbl"><tr><td>진출비</td><td class="r">${money(v.entry)}</td></tr><tr><td>한 달 시장 규모</td><td class="r">약 ${num(v.market)}대</td></tr><tr><td>판매 상한(판매 법인 없음)</td><td class="r">${num(v.cap)}대(시장의 ${Math.round(v.capShare * 100)}%)</td></tr><tr><td>관세·운송비</td><td class="r">원가의 ${Math.round(v.tariffRate * 100)}% + ${money(v.shipCost)}/대</td></tr><tr><td>시작 권역 평판·인지도</td><td class="r">${Math.round(v.rep)} · ${Math.round(config.world.awStart * 100)}%</td></tr></table>
      ${config.world.p2.on && v.high ? `<p class="note">관세가 높아 수출로는 남기 어렵습니다. 세계 화면의 합작 법인이나 현지 공장(판매 법인 ${config.world.plant.office}등급부터)으로 현지에서 만들면 관세가 0입니다.</p>` : ''}<p class="note">국내 공장에서 만들어 보내므로 생산 한도를 국내와 나눠 씁니다. 생산이 모자라면 대당 이익이 큰 곳부터 채웁니다. 자동 수출과 자동 권역 가격이 켜진 채로 시작하며, 다음 월 결산부터 팔립니다.</p>
      ${v.error ? `<div class="badbox">${esc(v.error)}</div>` : ''}<div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">취소</button><button class="btn ink" data-act="wOpenDo" data-v="${id}" ${v.error ? 'disabled' : ''}>진출 · ${money(v.entry)}</button></div>`;
    openSheet();
  }
  function showOfficeInvest(id: string): void {
    const s = game!.state, v = WD.regionViews(s).find((x) => x.id === id)!, n = v.officeNext; if (!n) return;
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>세계 시장</div><h2>${esc(v.name)} 판매 법인 ${n.level}등급</h2>
      <table class="tbl"><tr><th>무엇이 바뀌나</th><th class="r">지금</th><th class="r">투자 뒤</th></tr>${cmpRow('판매 상한', `${num(v.cap)}대`, `${num(v.market * n.capShare)}대`)}${cmpRow('인지도 목표 가산', `+${Math.round(config.world.office.aw[v.office] * 100)}%`, `+${Math.round(config.world.office.aw[n.level] * 100)}%`)}${cmpRow('월 유지비', money(v.upkeep), money(n.upkeep), true)}</table>
      <div class="kpis" style="margin-top:10px">${kpi('투자비', money(n.cost))}${kpi('지난달 판매', `${num(v.sold)}<span>대</span>`)}${kpi('이번 달 주문 어림', `${num(WD.regionOrders(s, id))}<span>대</span>`)}${kpi('지난달 권역 이익', money(v.profit, true), v.profit >= 0 ? 'pos' : 'neg')}${n.hq ? kpi('필요한 본사', `${n.hq}<span>등급 이상 (지금 ${s.hqLevel})</span>`) : ''}${n.rep ? kpi('필요한 권역 평판', `${n.rep}<span>이상 (지금 ${Math.floor(v.rep)})</span>`) : ''}</div>
      ${n.error ? `<div class="badbox">${esc(n.error)}</div>` : ''}<div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">취소</button><button class="btn ink" data-act="wOfficeDo" data-v="${id}" ${n.error ? 'disabled' : ''}>투자 · ${money(n.cost)}</button></div>`;
    openSheet();
  }
  let wPriceSet: { gen: number; rid: string } | null = null;
  function showRegionPrice(gen: number, rid: string): void {
    const s = game!.state, c = WD.regionCars(s, rid).find((x) => x.id === gen); if (!c) return;
    wPriceSet = { gen, rid };
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>${esc(WD.regionName(rid))} 권역 가격${ib('term:권역 가격')}</div><h2>${esc(c.name)}</h2>
      <p class="hint">권역 기준가 ${money(c.base)} · 지금 ${money(c.price)}(${c.manual ? '수동' : '자동'}) · 대당 관세 ${money(c.tariff)} · 운송비 ${money(c.ship)}</p>
      <label class="lbl" for="w-price">권역 가격(만원)</label><input class="namein" id="w-price" type="number" inputmode="numeric" step="10" value="${c.price}">
      <label class="chk w-auto"><input type="checkbox" data-act="wDomFirst" data-id="${gen}" ${Q.generationById(s, gen)?.domFirst ? 'checked' : ''}> 생산이 모자라면 국내 우선${ib('term:국내 우선')}</label>
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="wPriceAuto">자동으로</button><button class="btn" data-act="closeSheet">취소</button><button class="btn ink" data-act="wPriceDo">이 값으로</button></div>`;
    openSheet();
  }


  /** 경쟁사가 강한 차급: 점유 점수가 높은 순 최대 3개 + "외 n"(초반에 모두 같으면 "모든 차급 고르게") */
  const rivalStrong = (cells: Record<string, number>): string => {
    const e = Object.entries(cells).sort((a, b) => b[1] - a[1]), top = e.filter(([, v]) => v >= e[0][1] * 0.97);
    if (!e.length || top.length === e.length) return '모든 차급 고르게';
    return `${top.slice(0, 3).map(([b]) => bodyById(b).name).join('·')}${top.length > 3 ? ` 외 ${top.length - 3}` : ''} 강함`;
  };
  let finRange: V.FinRange = '1y'; // 1.0.0 재무 기간(1년=달마다 / 5년 / 전체)
  function finTab(): string {
    const s = game!.state, L = s.ledger.at(-1), limit = Q.loanLimit(s), rate = Q.loanRate(s), led = s.ledger;
    const hqUp = Q.hqInfo(s).current.upkeep, fUp = Q.factoryInfo(s).current.upkeep, bUp = Q.batteryPlantInfo(s).upkeep, y = yearOf(s.week), ys = led.filter((e) => e.year === y), ytd = ys.reduce((a, e) => a + e.profit, 0);
    const sum = `<div class="card fin-sum"><h3>재무</h3><div class="kpis">${kpi('현금', money(s.cash), s.cash < 0 ? 'neg' : '')}${L ? kpi(`지난달 이익 <small>${L.monthOfYear}월</small>`, money(L.profit, true), L.profit >= 0 ? 'pos' : 'neg') : ''}${ys.length ? kpi(`올해 이익 <small>${ys.length}개월</small>`, money(ytd, true), ytd >= 0 ? 'pos' : 'neg') : ''}</div>
      <p class="hint" style="margin-top:8px">매달 고정비: 본사 유지비 ${money(hqUp)} · 공장 유지비 ${money(fUp)}${bUp ? ` · 배터리 공장 유지비 ${money(bUp)}` : ''} · 직원 월급 ${money(s.staff.reduce((a, x) => a + Q.salaryOf(x.ability), 0))}</p>
      ${L ? `<button class="btn" data-act="monthOpen" data-v="${led.length - 1}" style="width:100%;margin-top:8px">지난달 결산 펼쳐 보기(차종별·지출 내역·전월 대비)</button>` : ''}</div>`;
    // 대출·구제 금융 조작은 한 카드에
    const loan = `<div class="card fin-loan"><h3>대출·구제 금융</h3><div class="kpis">${kpi('대출', money(s.loan.balance))}${kpi('대출 한도', money(limit))}${kpi(`월 이자${ib('term:대출 이자')}`, `${(rate * 100).toFixed(1)}<span>%</span>`)}</div>
      ${loanBtns()}
      <p class="note">한도는 ${money(diffOf(s).loanBase)}에 최근 1년 매출의 ${Math.round(config.loan.revenueRatio * 100)}%를 더한 값입니다. 한도의 ${Math.round(config.loan.highUse * 100)}% 넘게 빌리면 이자가 올라갑니다. 현금이 ${diffOf(s).bankruptcyMonths}개월 넘게 마이너스면 파산합니다.</p>
      <p class="hint bail-line" style="margin-top:6px">${bailInfo().line} · 난이도 ${esc(diffName(s.difficulty))}</p>
      ${s.cash < 0 && !s.loan.bailoutUsed ? `<div class="badbox" style="margin-top:10px">현금이 ${s.negMonths}개월째 마이너스입니다. 구제 금융(남은 ${bailInfo().left}번)을 받으면 현금이 0이 되지만 평판이 ${-config.bankruptcy.bailoutRep} 떨어지고 대출 한도가 절반이 됩니다.</div><button class="btn danger" data-act="bailout" style="width:100%;margin-top:8px">구제 금융 받기</button>` : ''}</div>`;
    const months = led.length ? `<div class="card mon-list"><h3>월 결산 <small class="hint">최근 ${led.length}개월 · 누르면 펼쳐 봅니다</small></h3>${[...new Set(led.map((e) => e.year))].reverse().map((y) => `<p class="lbl mon-y">${y}년</p><div class="mbtns">${led.map((e, i) => [e, i] as const).filter(([e]) => e.year === y).reverse().map(([e, i]) => `<button class="btn mbtn" data-act="monthOpen" data-v="${i}" aria-label="${y}년 ${e.monthOfYear}월 결산 보기"><b>${e.monthOfYear}월</b><small class="${e.profit >= 0 ? 'pos' : 'neg'}">${money(e.profit, true)}</small></button>`).join('')}</div>`).join('')}</div>` : '';
    return `<div class="fin-wrap"><div class="fin-l">${V.finMain(s, finRange)}${groupCard()}</div><div class="colstack">${sum}${loan}${months}${s.subs?.length ? subHqCard(true) : ''}</div></div>`;
  }
  /** 5.0.0 시장 탭 › 경쟁사: 회사별 관계·라인업(누르면 라인업·기술 제휴·인재 영입·인수 창) */
  let rivalSel: string | null = null;
  // ---------- 7.8.0 시장 › 동력별 점유: 권역 고르기, 올해 동력별 비중(전기 강조)·연도별 추이, 내 회사, 경쟁사별 비중, 충전 인프라 ----------
  let ptRegion = 'domestic';
  function ptView(): string {
    const s = game!.state, d = PT.ptShareView(s, ptRegion), EVID = config.events.charging.powertrain, ptn = (id: string) => POWERTRAINS.find((p) => p.id === id)?.name ?? id;
    const pc = (v: number) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`, rname = ptRegion === 'domestic' ? '국내' : WD.regionName(ptRegion), wide = todayWide();
    const regs = [['domestic', '국내'], ...REGIONS.map((r) => [r.id, r.name])] as [string, string][];
    const seg = `<div class="seg pt-reg" role="tablist" aria-label="권역">${regs.map(([id, n]) => `<button role="tab" data-act="ptRegion" data-v="${id}" aria-selected="${ptRegion === id}">${esc(n)}</button>`).join('')}</div>`;
    const order = [...d.ids].sort((a, b) => Number(b === EVID) - Number(a === EVID)); // 전기를 맨 위에
    const stack = `<div class="pt-stack" role="img" aria-label="동력별 비중">${d.ids.map((id, k) => d.share[id] > 0 ? `<i class="${V.ptCls(id, k)}" style="width:${(d.share[id] * 100).toFixed(2)}%" title="${esc(ptn(id))} ${pc(d.share[id])}"></i>` : '').join('')}</div>`;
    const rows = `<table class="tbl st-bars pt-rows">${order.map((id) => `<tr class="${id === EVID ? 'ev' : ''}"><td>${esc(ptn(id))}</td><td class="st-bar"><i style="width:${Math.max(0.5, d.share[id] * 100).toFixed(1)}%"></i></td><td class="r">${pc(d.share[id])}</td></tr>`).join('')}</table>`;
    const head = `<div class="card pt-card">${seg}<h3>동력별 점유 <small class="hint">${rname} · ${d.year}년${d.months < 12 ? ` ${d.months}개월` : ''} · 시장 ${num(Math.round(d.total))}대</small>${ib('term:동력별 점유')}</h3>
      <p class="pt-head"><span>전기차 점유</span><b>${pc(d.share[EVID] ?? 0)}</b><small class="hint">충전 인프라 보급률 ${pc(d.infra)}</small></p>${stack}${rows}</div>`;
    const trend = `<div class="card pt-card"><h3>연도별 추이 <small class="hint">${d.history[0]?.year ?? ''}~${d.year}년</small></h3>${V.ptChart(d.history, d.ids, ptn)}<p class="note">경쟁사 차의 동력은 시대 곡선으로 어림한 값입니다. 내 판매는 실제 기록입니다.</p></div>`;
    const me = d.mine, mineCard = `<div class="card pt-card"><h3>내 회사 <small class="hint">${rname} · ${d.year}년</small></h3>${!me ? '<p class="hint">이 권역의 동력별 판매는 7.8.0부터 기록합니다. 다음 결산부터 보입니다.</p>' : !me.total ? '<p class="hint">올해 이 권역에서 판 차가 없습니다.</p>'
      : `<div class="kpis">${kpi('내 판매 중 전기', pc(me.share[EVID] ?? 0))}${kpi('전기차 시장에서 내 몫', pc(me.evOfMarket))}${kpi('내 판매', `${num(me.total)}<span>대</span>`)}</div><table class="tbl st-bars pt-rows">${order.map((id) => `<tr class="${id === EVID ? 'ev' : ''}"><td>${esc(ptn(id))}</td><td class="st-bar"><i style="width:${Math.max(0.5, me.share[id] * 100).toFixed(1)}%"></i></td><td class="r">${pc(me.share[id])}</td></tr>`).join('')}</table>`}</div>`;
    const tbl = `<div class="card pt-card"><h3>경쟁사별 동력 비중 <small class="hint">어림</small>${ib('term:동력별 점유')}</h3><div class="tblwrap"><table class="tbl pt-tbl"><tr><th>회사</th>${order.map((id) => `<th class="r${id === EVID ? ' ev' : ''}">${esc(ptn(id))}</th>`).join('')}</tr>
      ${me && me.total ? `<tr><td><b>${esc(s.companyName)}</b></td>${order.map((id) => `<td class="r${id === EVID ? ' ev' : ''}">${pc(me.share[id])}</td>`).join('')}</tr>` : ''}${d.rivals.map((r) => `<tr><td>${esc(r.name)}</td>${order.map((id) => `<td class="r${id === EVID ? ' ev' : ''}">${pc(r.share[id])}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
    return wide ? `<div class="split"><div class="sp-l">${head}${mineCard}</div><section class="sp-r" aria-label="추이와 경쟁사">${trend}${tbl}</section></div>` : head + trend + mineCard + tbl;
  }
  /** 7.12.0 등장 예정 회사(본거지에서만 활동 중인 곳 포함): 이름·성격·본거지·진출 예정 연도 */
  function rvLater(C: Q.CompanyCard[]): string {
    const L = C.filter((c) => c.kind === 'soon' || c.kind === 'later');
    return L.length ? `<p class="lbl" style="margin-top:12px">진출 예정${ib('term:진출 예정 경쟁사')}</p><div class="rv-later">${L.map((c) => `<div class="rv-lt">${logo(c.id, 22)}<span><b>${esc(c.name)}</b> <small class="hint">${esc(c.trait)}</small><br><small>${c.kind === 'soon' ? `${esc(c.homeName)}에서 활동 중 · ` : ''}${c.entry}년쯤 국내 진출</small></span></div>`).join('')}</div>` : '';
  }
  /** 7.12.0 권역 현지 회사(그 권역에서만 판다. 인수·협력 대상이 아니다) */
  function rvLocals(C: Q.CompanyCard[]): string {
    const L = C.filter((c) => c.kind === 'local');
    return L.length ? `<details class="rv-locals"><summary>권역 현지 회사 ${L.length}곳${ib('term:현지 경쟁사')}</summary><div class="rv-later">${L.map((c) => `<div class="rv-lt">${logo(c.id, 22)}<span><b>${esc(c.name)}</b> <small class="hint">${esc(c.homeName)} · ${esc(c.trait)}</small><br><small>${c.models.map((m) => `「${esc(m.name)}」`).join(' ')}</small></span></div>`).join('')}</div></details>` : '';
  }
  /** 7.12.0 권역별·차급별 강자 표: 줄마다 위 3곳(내 회사는 굵게) */
  function rvStrong(mode: 'region' | 'body'): string {
    const s = game!.state, rows = mode === 'region' ? Q.strongByRegion(s) : Q.strongByBody(s);
    const modes = `<div class="row rv-mode" role="group" aria-label="보기">${([['co', '회사'], ['region', '권역별'], ['body', '차급별']] as const).map(([k, n]) => `<button class="btn sm${rvMode === k ? ' ink' : ''}" data-act="rvMode" data-v="${k}" aria-pressed="${rvMode === k}">${n}</button>`).join('')}</div>`;
    const who = (x: Q.StrongRow['rows'][number]) => x.mine ? `<b class="rv-me">${esc(x.name)}</b>` : `${logo(x.id, 16)}<span>${esc(x.name)}${x.maker ? ' <small class="hint">현지</small>' : ''}</span>`;
    return `<div class="card rivals-card"><h3>${mode === 'region' ? '권역별' : '차급별'} 강자 <small class="hint">대략 점유</small></h3>${modes}<div class="rv-st">${rows.map((r) => `<div class="rv-sr"><b>${esc(r.name)}</b><span class="rv-top">${r.rows.length ? r.rows.map((x, i) => `<span class="rv-ti">${i + 1}. ${who(x)} <small>${(x.share * 100).toFixed(0)}%</small></span>`).join('') : '<small class="hint">아직 열리지 않은 시장</small>'}</span>${mode === 'body' ? trendHtml(r.id) : ''}</div>`).join('')}</div>
      <p class="note">${mode === 'region' ? '국내는 지난달 판매 어림, 해외는 권역 경쟁사 순위(현지 회사 포함)입니다. 진출하지 않은 권역도 보입니다.' : `국내 차급마다 지난달 점유 어림입니다. 아래 작은 줄은 해마다 1월에 적은 내 몫 추이입니다(경쟁 세기 보통 이상). ${Q.competeLevel(s) === 'weak' ? '경쟁 세기 약함: 경쟁사가 늘면 한 회사의 몫은 줄고 시장 전체의 경쟁 세기는 그대로입니다.' : '경쟁사가 늘수록, 경쟁사 기세가 오를수록 내 몫을 가져갑니다.'}`}</p></div>`;
  }
  /** 7.13.0 차급별 보기의 내 몫 추이(최근 6해 + 지금) */
  function trendHtml(body: string): string {
    const s = game!.state, T = Q.shareTrend(s, body).slice(-6), pc = (x: number) => `${(x * 100).toFixed(0)}%`;
    return T.length ? `<small class="rv-tr">내 몫 ${T.map((x) => `${String(x.year % 100).padStart(2, '0')}년 ${pc(x.share)}`).join(' → ')}</small>` : '';
  }
  let rvMode: 'co' | 'region' | 'body' = 'co';
  function rivalsView(): string {
    const s = game!.state, mine = sellingGens(s).reduce((a, g) => a + WD.madeLast(g), 0), rel = Q.rivalRelations(s), wide = todayWide();
    if (rivalSel && !Q.rivalLineup(s, rivalSel)) rivalSel = null;
    const C = Q.companyCards(s), cc = (id: string) => C.find((x) => x.id === id), coLine = (id: string) => { const c = cc(id); return c ? `<small class="rv-home">${esc(c.homeName)} · ${c.entry && c.entry > config.time.startYear ? `${c.entry}년 진출` : '처음부터'}</small>` : ''; };
    const modes = `<div class="row rv-mode" role="group" aria-label="보기">${([['co', '회사'], ['region', '권역별'], ['body', '차급별']] as const).map(([k, n]) => `<button class="btn sm${rvMode === k ? ' ink' : ''}" data-act="rvMode" data-v="${k}" aria-pressed="${rvMode === k}">${n}</button>`).join('')}</div>`;
    const cards0 = rvMode !== 'co' ? rvStrong(rvMode) : `<div class="card rivals-card"><h3>경쟁사 ${s.rivals.length - rel.filter((x) => x.out).length}곳</h3>${modes}<div class="rivals">${s.rivals.map((r, i) => rel[i].out ? (Q.nemTakenBy(s, r.id) ? `<div class="rv-co rv-out">${logo(r.id, 26)}<span>${esc(r.name)}<br><small>${esc(Q.nemTakenBy(s, r.id)!)}에 인수됨</small></span><small class="rv-strong">숙적이 가져감</small></div>` : `<div class="rv-co rv-out">${logo(r.id, 26)}<span>${esc(r.name)}<br><small>인수함 · 내 자회사</small></span><small class="rv-strong">${esc(s.subs?.find((x) => x.from === r.id)?.name ?? '')}</small></div>`) : `<button class="rv-co" data-act="rivalOpen" data-v="${r.id}" aria-label="${esc(r.name)} 라인업 보기">${logo(r.id, 26)}<span>${esc(r.name)}<br><small>${esc(RIVALS.find((x) => x.id === r.id)?.trait ?? '')}</small>${coLine(r.id)}${relTags(rel[i])}</span><small class="rv-strong">${rivalStrong(r.cells)}<br><b class="rv-sold">국내 월 판매 약 ${num(Math.round(Q.rivalValue(s, r.id).monthly / 100) * 100)}대</b><br>라인업 ${Object.keys(r.models).length}종 ›</small></button>`).join('')}<div class="me">${myLogo(26)}<span>${esc(s.companyName)}<br><small>평판 ${Math.round(s.reputation)}</small></span><span>지난달 ${num(mine)}대</span></div></div>${rvLater(C)}${rvLocals(C)}<p class="note">회사를 누르면 모델 라인업과 지난 세대, 기술 제휴·인재 영입·인수를 봅니다. 경쟁사 이름·모델 이름·로고는 실제 브랜드를 본뜬 가상의 것이며, 도형은 새로 그렸습니다.</p></div>`;
    const ce = Q.crisisInfo(s).rivals; // 6.1.0 진행 중인 경쟁사 사건
    const cards = nemCard() + (ce.length ? `<div class="card rv-evts"><h3>경쟁사 사건 ${ib('term:경쟁사 사건')}</h3><ul class="rv-ev">${ce.map((e) => `<li><b>${esc(e.name)} · ${esc(e.who)}</b><small>${esc(e.effect)} · ${e.monthsLeft}개월 남음</small></li>`).join('')}</ul></div>` : '') + cards0; // 진행 중인 사건을 목록 위에
    const det = rivalSel ? rivalHtml(rivalSel) : '<div class="td-empty"><h1>경쟁사를 고르세요</h1><p>회사를 누르면 모델 라인업·지난 세대와 기술 제휴·인재 영입·인수가 여기 열립니다.</p></div>';
    return wide ? `<div class="split"><div class="sp-l">${cards}</div><section class="sp-r card" aria-label="경쟁사 자세히">${det}</section></div>` : cards + (rivalSel ? `<div class="card rv-in">${det}</div>` : '');
  }

  // ---------- 5.6.0 시장 › 모터스포츠: 머리(상태 한 줄 + 참가 급·올해 예산·현재 순위·통산 우승), 왼쪽 급 목록 / 오른쪽 상세(세로는 한 칸 펼침) ----------
  let msSel: string | null = null; // 고른 급. null = 처음(가로는 첫 급), '' = 접음(세로)
  function motorHead(): string {
    const s = game!.state, I = Q.motorInfo(s, false), on = I.series.filter((x) => x.season), best = on.length ? Math.min(...on.map((x) => x.season!.rank)) : null;
    const line = !I.on ? '모터스포츠가 꺼져 있습니다.' : !I.open ? `모터스포츠는 본사 ${I.series[0].hq}등급부터 나갈 수 있습니다.`
      : on.length ? `${I.year} 시즌 ${on.length}개 급 참가 중 · ${on.map((x) => `${esc(x.short)} ${x.season!.races}/${x.season!.of}전 종합 ${x.season!.rank}위`).join(' · ')}`
      : I.locked ? `${I.year} 시즌에는 나가지 않습니다 · 지금 정하는 계획은 ${I.planYear} 시즌부터` : `<b>${I.year} 시즌 계획을 2월 결산까지 정하세요</b>`;
    const dl = I.delegated ? ` · 시장 조사 임원에게 위임(연 예산 합 현금의 ${Math.round(I.autoShare * 100)}% 안)` : '';
    const pre = !on.length && !I.locked ? I.series.filter((x) => x.plan && x.eligible) : null; // 5.6.1 1~2월(확정 전)에는 계획한 급·예산을 보인다(전에는 계획이 있어도 0으로 보였다)
    return `<div class="card tab-head ms-head"><p class="th-line">${line}${dl}</p><div class="kpis">${pre ? `${kpi('계획한 급', `${pre.length}<span>/ ${I.series.length}</span>`)}${kpi('계획한 연 예산', money(I.total))}` : `${kpi('참가 급', `${on.length}<span>/ ${I.series.length}</span>`)}${kpi('올해 예산', money(I.seasonBudget))}`}${kpi('현재 순위', best === null ? '—' : `${best}<span>위</span>`)}${kpi('통산 우승', `${I.wins}<span>회</span>`)}</div></div>`;
  }
  type MsSeries = ReturnType<typeof Q.motorInfo>['series'][number];
  const msLogo = (id: string, z = 20) => id === 'me' ? myLogo(z) : logo(id, z);
  function motorDetail(I: ReturnType<typeof Q.motorInfo>, x: MsSeries, inline = false): string { // inline: 세로 화면에서 목록 줄 아래 펼침(이름은 줄에 있다)
    const p = x.plan, py = I.planYear;
    const head = `<p class="lbl">${esc(x.region ? `본사 ${x.hq}등급 + 해외 권역 진출` : `본사 ${x.hq}등급부터`)}</p>${inline ? '' : `<h2 class="ms-h">${esc(x.name)}${ib('term:모터스포츠')}</h2>`}`;
    if (!x.eligible) return `${head}<p class="hint">${esc(x.why ?? '')}</p>${x.history.length ? motorHist(x) : ''}`;
    const steps = `<div class="seg ms-steps" role="group" aria-label="${esc(x.name)} 예산 단계"><button data-act="msStep" data-k="${x.id}" data-v="off" aria-pressed="${!p}">불참<small>0원</small></button>${x.steps.map((st) => `<button data-act="msStep" data-k="${x.id}" data-v="${st.step}" aria-pressed="${p?.step === st.step}">${esc(st.name)}<small>${money(st.budget)}</small></button>`).join('')}</div>`;
    const cars = !x.needCar ? '<p class="hint">포뮬러는 출전 차를 고르지 않습니다. 관련 연구 점수가 크게 들어갑니다.</p>'
      : x.cars.length ? `<div class="ms-cars" role="group" aria-label="출전 차">${x.cars.map((c) => `<button class="ms-car" data-act="msCar" data-k="${x.id}" data-id="${c.nameplate}" aria-pressed="${p?.car === c.nameplate}" ${p ? '' : 'disabled'}><b>${esc(c.name)}</b><small>${esc(bodyById(c.body).name)} · 평론 ${score(c.review)}</small></button>`).join('')}</div>${p && p.car === undefined ? '<p class="hint">고르지 않으면 2월 결산 때 평론이 가장 높은 차가 나갑니다.</p>' : ''}`
      : `<p class="hint">판매 중인 ${esc(x.bodies.join('·'))} 차가 없습니다. 출전 차 없이 나가면 차 점수가 0입니다.</p>`;
    const eliteOn = !!p?.elite, eliteBtn = I.eliteN ? `<button class="btn${eliteOn ? ' ink' : ''} ms-elite" data-act="msElite" data-k="${x.id}" data-v="${eliteOn ? '0' : '1'}" aria-pressed="${eliteOn}" ${p ? '' : 'disabled'}>${eliteOn ? '전담팀 배치함 · 누르면 뺍니다' : `직속 전담팀 ${I.eliteN}명 배치하기`}</button>` : '<p class="hint">직속 전담팀원이 없습니다(본사 3등급부터 사람 › 직속 전담팀).</p>';
    const pr = x.parts, fc = x.fc, total = pr ? pr.budget + pr.research + pr.car + pr.elite + pr.exp : 0;
    const power = pr ? `<div class="ms-pw"><p class="lbl">팀 전력${ib('term:팀 전력')}</p><table class="tbl ms-pt"><tr><td>예산 단계</td><td class="r">${Math.round(pr.budget)}</td></tr><tr><td>관련 연구</td><td class="r">${Math.round(pr.research)}</td></tr>${x.needCar ? `<tr><td>출전 차</td><td class="r">${Math.round(pr.car)}</td></tr>` : ''}<tr><td>직속 전담팀</td><td class="r">${Math.round(pr.elite)}</td></tr><tr><td>연속 참가 경험</td><td class="r">${Math.round(pr.exp)}</td></tr><tr class="sum"><td>합계</td><td class="r">${Math.round(total)}</td></tr></table>
      ${fc ? `<p class="ms-fc"><b>예상 순위 ${fc.best === fc.worst ? `${fc.best}위` : `${fc.best}~${fc.worst}위`}</b> <small>${fc.of}팀 중 · 우승 확률 약 ${Math.round(fc.win * 100)}%</small>${ib('term:예상 순위')}</p>` : ''}</div>` : '';
    const planCard = `<section class="ms-plan"><p class="lbl">${py} 시즌 계획${ib('term:모터스포츠 예산')}</p>${x.mult > 1.005 ? `<p class="hint ms-mult">회사 규모 배수 ${x.mult.toFixed(2)}배가 들어간 연 예산입니다${ib('term:모터스포츠 예산 규모')}</p>` : ''}<p class="hint">${I.locked ? `올해 시즌은 2월 결산에 확정되었습니다. 지금 바꾸면 ${py} 시즌부터 적용됩니다.` : '2월 결산에 확정되어 3월부터 10경기를 치릅니다.'}${I.delegated ? ` 시장 조사 임원에게 위임되어 2월 결산 때 예산 단계를 현금의 ${Math.round(I.autoShare * 100)}% 안에서 다시 정합니다.` : ''}</p>${steps}
      <p class="lbl">출전 차</p>${cars}<p class="lbl">직속 전담팀 배치${ib('term:전담팀 모터스포츠 배치')}</p>${eliteBtn}<p class="note">배치하면 전력이 크게 오르지만 그 시즌(12월 결산까지) 전담팀은 차를 개발할 수 없습니다.</p>${power}${I.warn ? `<p class="note why ms-warn">${esc(I.warn)}</p>` : ''}</section>`;
    const se = x.season, season = se ? `<section class="ms-season"><p class="lbl">${I.year} 시즌 · ${se.races}/${se.of}전</p><div class="kpis">${kpi('종합 순위', `${se.rank}<span>위 / ${se.table.length}팀</span>`)}${kpi('점수', `${se.pts}<span>점</span>`)}${kpi('낸 예산', `${money(se.paid)}<span> / ${money(se.budget)}</span>`)}${kpi('전력', String(Math.round(se.power)))}</div>
      <p class="hint">${se.car ? `출전 차 「${esc(se.car)}」` : '출전 차 없음'}${se.elite ? ' · 직속 전담팀 배치' : ''}${se.races ? ` · 지난 경기 ${se.lastPos}위` : ' · 3월 결산에 첫 경기'}</p>
      <table class="tbl ms-table"><tr><th>순위</th><th>팀</th><th class="r">점수</th></tr>${se.table.map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.rank}</td><td><span class="ms-team">${msLogo(r.id)}<span>${esc(r.name)}</span></span></td><td class="r">${r.pts}</td></tr>`).join('')}</table></section>` : '';
    return head + (se ? season : '') + planCard + motorHist(x);
  }
  function motorHist(x: MsSeries): string {
    return `<section class="ms-hist"><p class="lbl">지난 시즌 기록 · 통산 우승 ${x.wins}회</p>${x.history.length ? `<table class="tbl ms-ht"><tr><th>해</th><th>순위</th><th class="r">점수</th><th class="r">낸 예산</th><th>출전 차</th></tr>${x.history.slice(0, 12).map((h) => `<tr class="${h.rank === 1 ? 'win' : ''}"><td>${h.year}</td><td>${h.rank}위 <small class="hint">/ ${h.of}</small></td><td class="r">${h.pts}</td><td class="r">${money(h.paid)}</td><td>${esc(h.car || '—')}${h.elite ? ' <small class="hint">전담팀</small>' : ''}</td></tr>`).join('')}</table>` : '<p class="hint">아직 기록이 없습니다.</p>'}</section>`;
  }
  function motorView(): string {
    const s = game!.state, I = Q.motorInfo(s), wide = todayWide();
    if (!I.on) return '<div class="card"><p class="hint">모터스포츠가 꺼져 있습니다.</p></div>';
    if (msSel && !I.series.some((x) => x.id === msSel)) msSel = null;
    const sel = msSel === null ? (wide ? (I.series.find((x) => x.eligible) ?? I.series[0]).id : '') : msSel;
    const sub = (x: MsSeries) => !x.eligible ? (x.why ?? '') : x.season ? `${x.season.races}/${x.season.of}전 · 종합 ${x.season.rank}위 · ${x.season.pts}점` : x.plan ? `${I.planYear} 시즌 ${I.stepNames[x.plan.step]} · ${money(x.steps[x.plan.step].budget)}` : `${I.planYear} 시즌 불참`;
    const item = (x: MsSeries) => { const on = x.id === sel; return `<div class="ms-wrap${on ? ' on' : ''}"><button class="ms-it${x.eligible ? '' : ' off'}" data-act="msSel" data-v="${x.id}" ${wide ? `aria-pressed="${on}"` : `aria-expanded="${on}"`}><span class="ms-n"><b>${esc(x.name)}</b><small>${esc(sub(x))}</small></span><span class="ms-w">${x.wins ? `우승 ${x.wins}회` : ''}${wide ? '' : `<i aria-hidden="true">${on ? '접기' : '열기'}</i>`}</span></button>${!wide && on ? `<div class="ms-in">${motorDetail(I, x, true)}</div>` : ''}</div>`; };
    const extra = [...I.boosts.map((b) => `<li>${esc(b.name)} · ${b.kind === 'sales' ? `${esc((b.bodies ?? []).map((k) => bodyById(k).name).join('·'))}·고성능판 판매 +${(b.value * 100).toFixed(1)}%` : b.kind === 'brand' ? `전 차종 판매 +${(b.value * 100).toFixed(1)}%` : b.kind === 'aw' ? `진출 권역 인지도 목표 +${(b.value * 100).toFixed(1)}%p` : `관련 분야 연구 속도 +${Math.round(b.value * 100)}%`} <small class="hint">${b.left}개월 남음</small></li>`),
      ...I.limited.map((L) => `<li>우승 기념 한정판 「${esc(L.name)}」 ${num(L.units - L.left)}/${num(L.units)}대 판매 · ${money(L.rev)}</li>`)];
    const list = `<div class="card ms-list"><h3>대회</h3><div class="ms-items" role="list">${I.series.map(item).join('')}</div>
      ${extra.length ? `<p class="lbl" style="margin-top:12px">받고 있는 보상${ib('term:모터스포츠 보상')}</p><ul class="ms-boosts">${extra.join('')}</ul>` : ''}
      <p class="note">누적 예산 ${money(I.spent)}${I.earned ? ` · 한정판 판매 ${money(I.earned)}` : ''}. 성적이 나빠도 평판이 깎이지 않고, 잃는 것은 쓴 예산뿐입니다. 경기 장면은 없고 순위표로 봅니다.</p></div>`;
    const cur = I.series.find((x) => x.id === sel);
    return wide ? `<div class="split ms-split"><div class="sp-l">${list}</div><section class="sp-r card ms-det" aria-label="대회 자세히">${cur ? motorDetail(I, cur) : ''}</section></div>` : list;
  }

  // ----- 0.8.0 직원 표 정렬·필터 -----
  const STATUS_RANK: Record<Q.StaffRow['status'], number> = { working: 0, idle: 1, training: 2, resting: 3, sales: 4 };
  const staffFits = (x: Q.StaffRow, f: StaffFilter): boolean => f === '' ? true : f === 'exec' ? false : f === 'idle' ? x.status === 'idle' : f === 'working' ? x.status === 'working' : f === 'trainable' ? x.canTrain
    : f === 'tired' ? x.condition < config.staff.condition.low && x.status !== 'resting' && x.status !== 'training' : x.role === f; // 지친 직원: 할 일 목록과 같은 기준
  /** 필터로 보이는 직원(정렬 적용, 같으면 ID 순) */
  function visibleStaff(): Q.StaffRow[] {
    const k = staffView.sort, cmp = (a: Q.StaffRow, b: Q.StaffRow): number => k === 'name' ? a.name.localeCompare(b.name, 'ko') : k === 'role' ? ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
      : k === 'abil' ? a.ability - b.ability : k === 'grow' ? (a.potential - a.ability) - (b.potential - b.ability) : k === 'pay' ? a.salary - b.salary : k === 'cond' ? a.condition - b.condition
      : STATUS_RANK[a.status] - STATUS_RANK[b.status] || (a.projectId ?? 0) - (b.projectId ?? 0);
    return Q.staffInfo(game!.state).filter((x) => !x.elite && staffFits(x, staffView.filter)).sort((a, b) => (staffView.desc ? -1 : 1) * cmp(a, b) || a.id - b.id);
  }
  const sortBtn = (k: StaffSort, label: string) => { const on = staffView.sort === k; return `<button class="sh" data-act="staffSort" data-v="${k}" aria-pressed="${on}"${on ? ` aria-label="${label} ${staffView.desc ? '내림차순' : '오름차순'} 정렬됨"` : ''}>${label}${on ? `<i aria-hidden="true">${staffView.desc ? '▼' : '▲'}</i>` : ''}</button>`; };
  const staffFilterChips = (rows: Q.StaffRow[], execN: number) => `<div class="s-chips" role="group" aria-label="직원 거르기">${STAFF_FILTERS.map(([k, l]) => `<button class="s-chip" data-act="staffFilter" data-v="${k}" aria-pressed="${staffView.filter === k}">${l}<small>${k === 'exec' ? execN : rows.filter((x) => staffFits(x, k)).length}</small></button>`).join('')}</div>`;
  function staffTab(): string {
    const s = game!.state, all = Q.staffInfo(s), rows = all.filter((x) => !x.elite), h = Q.hiringInfo(s); // 4.1.0 전담팀원은 따로
    if (staffSel !== null && !all.some((x) => x.id === staffSel)) staffSel = null;
    const pname = (id: number | null) => s.projects.find((p) => p.id === id)?.name ?? '';
    const lab = new Set(s.staff.filter((x) => x.lab).map((x) => x.id));
    const doing = (x: Q.StaffRow) => x.status === 'working' ? `「${esc(pname(x.projectId))}」 개발${x.role === 'engineer' ? ` · 연구 ${Math.round(config.research.projectShare * 100)}%` : ''}` : x.status === 'training' ? `교육 중 · ${x.weeksLeft}주 남음` : x.status === 'resting' ? `휴식 중 · ${x.weeksLeft}주 남음` : x.status === 'sales' ? '영업' : lab.has(x.id) ? '전담 연구원' : x.role === 'engineer' ? '쉬는 중 · 연구' : '쉬는 중';
    const abil = (x: Q.StaffRow) => `<span class="abil2" title="능력 ${x.ability} · 잠재력 ${x.potential}"><u style="width:${x.ability}%"></u><em style="left:${x.potential}%"></em></span><b>${x.ability}</b>${x.atPotential ? '<small class="cap">더 못 큼</small>' : ''}`;
    const cond = (c: number) => { const w = condWord(c); return `<span class="cbar c${w === '좋음' ? 0 : w === '보통' ? 1 : 2}"><u style="width:${Math.round(c * 100)}%"></u></span>${w}`; };
    const vis = visibleStaff(), f = staffView.filter, srow = (x: Q.StaffRow) => `<div class="srow-w"><button class="s-pick" data-act="staffPick" data-id="${x.id}" aria-pressed="${staffPick.has(x.id)}" aria-label="${esc(x.name)} 고르기"></button><button class="srow" data-act="staffSel" data-id="${x.id}" aria-pressed="${staffSel === x.id}"><span class="s-name"><b>${esc(x.name)}</b><small>${ROLE_NAME[x.role]}</small></span><span class="s-abil">${abil(x)}</span><span class="s-pay">${money(x.salary)}</span><span class="s-cond">${cond(x.condition)}</span><span class="s-do s-${x.status}">${doing(x)}</span></button></div>`;
    const list = vis.map((x, i) => (staffView.sort === 'role' && x.role !== vis[i - 1]?.role ? `<p class="lbl grp">${ROLE_NAME[x.role]} ${vis.filter((y) => y.role === x.role).length}명</p>` : '') + srow(x)).join(''); // 직무순이면 직무 머리줄
    const ex = Q.execInfo(s).roles.filter((r) => r.holder); // 0.7.0 임원은 직함으로(누르면 임원 화면)
    const execRows = ex.length && (f === '' || f === 'exec') ? `<p class="lbl grp">임원 ${ex.length}명</p>${ex.map((r) => `<div class="srow-w"><span class="s-pick" aria-hidden="true"></span><button class="srow s-exec" data-act="cotab" data-v="exec"><span class="s-name"><b>${esc(r.holder!.name)}</b><small>${esc(r.title)}</small></span><span class="s-abil">임원 능력 <b>${r.holder!.skill}</b></span><span class="s-pay">${money(r.holder!.pay)}</span><span class="s-cond"></span><span class="s-do">${r.holder!.hired ? '외부 임원' : `${ROLE_NAME[r.holder!.staffRole]} 출신`}</span></button></div>`).join('')}` : '';
    const pay = rows.reduce((a, x) => a + x.salary, 0), salesN = rows.filter((x) => x.role === 'sales').length;
    for (const id of staffPick) if (!rows.some((x) => x.id === id)) staffPick.delete(id); // 해고·퇴사한 직원(4.1.0 전담팀으로 옮긴 직원)은 뺀다
    const nPick = staffPick.size, bulk = `<div class="row bulk"><button class="btn" data-act="pickVisible" ${vis.length ? '' : 'disabled'}>보이는 ${vis.length}명 모두 고르기</button><button class="btn ink" data-act="trainPicked" ${nPick ? '' : 'disabled'}>고른 ${nPick}명 교육 보내기</button><button class="btn" data-act="restPicked" ${nPick ? '' : 'disabled'}>고른 ${nPick}명 2주 쉬기</button>${nPick ? '<button class="btn" data-act="pickNone">고르기 해제</button>' : ''}</div>`;
    const card1 = `<div class="card staff-list"><h3>직원 ${rows.length}명 <small class="hint">정원 ${h.staffCount}/${h.capacity}명 · 월급 합계 ${money(pay)}/월</small></h3>${Q.presidents(s).length ? `<p class="hint sub-pres-n">자회사 사장 ${Q.presidents(s).length}명은 직원 목록과 정원에서 빠져 있습니다. <button class="btn" data-act="cotab" data-v="sub">자회사 보기</button></p>` : ''}${rows.length ? bulk : ''}
      ${rows.length ? staffFilterChips(rows, ex.length) : ''}<div class="srow-w head"><span class="s-pick"></span><div class="srow head"><span class="sh2">${sortBtn('name', '이름')}${sortBtn('role', '직무')}</span><span class="sh2">${sortBtn('abil', '능력')}${sortBtn('grow', '성장 여지')}</span><span>${sortBtn('pay', '월급')}</span><span>${sortBtn('cond', '컨디션')}</span><span>${sortBtn('do', '하는 일')}</span></div></div>${execRows}${list || `<p class="hint" style="margin:8px 10px">${rows.length ? (f === 'exec' && ex.length ? '' : '조건에 맞는 직원이 없습니다.') : '직원이 없습니다. 채용에서 공고를 내면 후보 3명이 옵니다.'}</p>`}
      <p class="note">${salesN ? SALES_EFFECT : `영업 직원이 없습니다. ${SALES_EFFECT}`} 능력 막대의 점선은 성장 한계입니다. 머리글을 누르면 정렬, 다시 누르면 반대로 정렬합니다. 직원을 누르면 교육·휴식·배치·해고를 할 수 있습니다. 왼쪽 네모를 눌러 여러 명을 고르면 한 번에 교육·휴식을 보낼 수 있습니다.</p></div>`;
    const x = all.find((y) => y.id === staffSel), E = Q.eliteInfo(s);
    let card2 = '';
    if (x) {
      const T = x.elite ? config.elite.train : config.staff.train, mvErr = x.elite ? Q.moveOutError(s, s.staff.find((y) => y.id === x.id)!) : Q.moveInError(s, s.staff.find((y) => y.id === x.id)!);
      const move = x.role === 'sales' || (!E.open && !x.elite) ? '' : x.elite ? `<p class="lbl" style="margin-top:14px">직속 전담팀${ib('term:직속 전담팀')}</p><button class="btn" data-act="eliteOut" data-id="${x.id}" ${mvErr ? 'disabled' : ''} style="width:100%">전담팀에서 빼기 <small>(일반 직원으로, 월급 ${money(Q.salaryOf(x.ability))})</small></button>${mvErr ? `<p class="note why">${esc(mvErr)}</p>` : ''}`
        : `<p class="lbl" style="margin-top:14px">직속 전담팀${ib('term:직속 전담팀')}</p><button class="btn ink" data-act="eliteIn" data-id="${x.id}" ${mvErr ? 'disabled' : ''} style="width:100%">전담팀으로 옮기기 <small>(월급 ${money(x.salary)} → ${money(Math.round(Q.salaryOf(x.ability) * E.payMult))})</small></button>${mvErr ? `<p class="note why">${esc(mvErr)}</p>` : ''}`;
      const assign = x.role === 'sales' ? `<p class="hint">영업 직원은 개발에 넣지 않습니다. 회사에 있는 것만으로 판매를 돕습니다.</p>`
        : x.projectId !== null ? `<button class="btn" data-act="assign" data-id="${x.id}" data-v="" style="width:100%">「${esc(pname(x.projectId))}」 개발에서 빼기</button>`
        : s.projects.length ? `<div class="row">${s.projects.map((p) => `<button class="btn" data-act="assign" data-id="${x.id}" data-v="${p.id}">「${esc(p.name)}」 개발에 넣기</button>`).join('')}</div>` : '<p class="hint">개발 중인 차가 없습니다. 신차를 기획할 때 팀을 고릅니다.</p>';
      card2 = `<div class="card staff-card" id="staff-card"><p class="lbl">${x.elite ? '전담팀원 자세히' : '직원 자세히'}</p><h2>${esc(x.name)}<small>${ROLE_NAME[x.role]} · ${ROLE_SKILL[x.role]} ${x.ability}${x.elite ? ' · 직속 전담팀' : ''}</small></h2>
        <div class="kpis" style="margin-top:10px">${kpi('능력', `${x.ability}<span>/ 한계 ${x.elite ? x.trainCap : x.potential}</span>`)}${kpi('월급', money(x.salary))}${kpi('컨디션', condWord(x.condition))}${kpi('올해 교육', `${x.trainingsThisYear}<span>/ ${x.trainPerYear}번</span>`)}</div>
        <p class="hint" style="margin-top:8px">지금 하는 일: <b>${doing(x)}</b>. ${x.ability >= x.trainCap ? '성장 한계에 닿아 더 크지 못합니다.' : `앞으로 ${x.trainCap - x.ability}만큼 더 클 수 있습니다.`}</p>
        <p class="lbl" style="margin-top:14px">교육${x.elite ? ib('term:전담팀 자동 교육') : ''}</p><button class="btn ink" data-act="train" data-id="${x.id}" ${x.canTrain ? '' : 'disabled'} style="width:100%">교육 보내기 · ${money(x.trainCost)} <small>(능력 +${T.gainMin}~${T.gainMax}, ${T.weeks}주 동안 일 못 함)</small></button>${x.canTrain ? '' : `<p class="note why">${esc(x.trainReason ?? '')}</p>`}
        <p class="lbl" style="margin-top:14px">휴식</p><div class="row">${[2, 4].map((w) => `<button class="btn" data-act="rest" data-id="${x.id}" data-v="${w}" ${x.status === 'training' ? 'disabled' : ''}>${w}주 쉬기</button>`).join('')}</div><p class="note">쉬는 동안 일하지 않고 컨디션이 회복됩니다. 개발에서 빠지지는 않습니다.</p>
        <p class="lbl" style="margin-top:14px">개발 배치</p>${assign}${x.role !== 'engineer' ? '' : lab.has(x.id) ? `<p class="hint" style="margin-top:8px">전담 연구원입니다. 개발에 넣지 않고 연구 점수를 1.5배로 냅니다.</p><button class="btn" data-act="assign" data-id="${x.id}" data-v="" style="width:100%;margin-top:6px">연구소에서 빼기</button>`
          : s.hqLevel >= config.research.labHq ? `<button class="btn lab-btn" data-act="assign" data-id="${x.id}" data-v="lab" style="width:100%;margin-top:8px">전담 연구원으로 <small>(연구 점수 1.5배, 개발에는 못 넣음)</small></button>` : `<p class="note">본사 ${config.research.labHq}등급부터 전담 연구원으로 둘 수 있습니다. 엔지니어는 그냥 두어도 연구합니다(개발 중이면 ${Math.round(config.research.projectShare * 100)}% 속도).</p>`}
 ${move}
        ${I.careerBlock(s, x.id)}
        <hr><button class="btn danger" data-act="fire" data-id="${x.id}" style="width:100%">해고 · 퇴직금 ${money(x.severance)}</button>
        <button class="btn" data-act="staffSel" data-id="${x.id}" style="width:100%;margin-top:8px">닫기</button></div>`;
    }
    const post = `<p class="lbl">어떤 직원을 뽑을까요?</p><div class="seg">${ROLE_ORDER.map((r) => `<button data-act="hireRole" data-v="${r}" aria-pressed="${hireRole === r}">${ROLE_NAME[r]}<small>${ROLE_SKILL[r]}</small></button>`).join('')}</div>
      ${hireRole === 'sales' ? `<p class="hint" style="margin:-6px 0 10px">${SALES_EFFECT}</p>` : ''}
      <div class="opts">${h.tiers.map((t) => `<button class="opt" data-act="postJob" data-v="${t.tier}"><b>공고 ${['작게', '보통', '크게'][t.tier - 1]}</b><small>기대 능력 ${t.abilityMin}~${t.abilityMax}</small><span class="cost">${money(t.cost)}</span></button>`).join('')}</div>
      <p class="note">공고를 내면 후보 3명이 옵니다. 평판이 높을수록 조금 더 나은 사람이 옵니다.</p>`;
    const cands = `<p class="hint">후보 ${h.candidates.length}명이 기다립니다. 고르지 않으면 ${Math.max(0, ...h.candidates.map((c) => c.weeksLeft))}주 뒤 다른 회사로 갑니다.</p><div class="cands">${h.candidates.map((c) => `<div class="cand"><b>${esc(c.name)}</b><small>${ROLE_NAME[c.role]} · ${ROLE_SKILL[c.role]} <b>${c.ability}</b></small><span class="chip">${growWord(c.potential - c.ability)}</span><small>요구 월급 ${money(c.salary)} · ${c.weeksLeft}주 남음</small><button class="btn ink" data-act="hire" data-id="${c.id}">채용</button></div>`).join('')}</div>
      <button class="btn" data-act="dismissCands" style="width:100%;margin-top:8px">모두 돌려보내기</button>`;
    const fullBox = `<div class="warnbox hire-full">${esc(h.reason ?? '')}</div><p class="hint" style="margin-top:8px">본사를 키우면 더 뽑을 수 있습니다.</p><button class="btn ink" data-act="cotab" data-v="hq" style="width:100%;margin-top:8px">본사 보기</button>`;
    const former = h.former.length ? `<details class="former"${h.former.length <= 3 ? ' open' : ''}><summary><b>전 직원 ${h.former.length}명</b>${ib('term:전 직원')} <small class="hint">나간 뒤 ${config.former.months}개월 동안 다시 채용할 수 있습니다</small></summary><div class="cands">${h.former.map((f) => `<div class="former-c"><b>${esc(f.name)}</b><small>${ROLE_NAME[f.role]} · ${ROLE_SKILL[f.role]} <b>${f.ability}</b> · 한계 ${f.potential}${f.cars ? ` · 참여한 차 ${f.cars}대` : ''}</small><small>월급 ${money(f.salary)} · ${f.monthsLeft}개월 남음</small><button class="btn" data-act="rehire" data-id="${f.id}" ${h.full ? 'disabled' : ''}>다시 채용 · ${money(f.fee)}</button></div>`).join('')}</div></details>` : '';
    const card3 = `<div class="card hire-card"><h3>채용 <small class="hint">정원 <b class="cap-n">${h.staffCount}/${h.capacity}</b>명</small></h3>${h.candidates.length ? cands + (h.full ? fullBox : '') : h.full ? fullBox : post}${former}</div>`;
    // 5.1.0 사람 탭 구역: 직원(표 + 오른쪽 자세히) / 채용 / 직속 전담팀
    const pick = '<div class="card staff-pick"><div class="td-empty"><h1>직원을 고르세요</h1><p>표에서 직원을 누르면 능력·교육·휴식·개발 배치·경력이 여기 열립니다.</p></div></div>';
    if (pSec === 'hire') return `<div class="cols co-staff co-hire"><div class="colstack">${card3}</div><div class="colstack">${card2}</div></div>`;
    if (pSec === 'elite') return `<div class="cols co-staff co-elite"><div class="colstack">${eliteCard(all)}</div><div class="colstack">${card2 || ''}</div></div>`;
    return `<div class="cols co-staff"><div class="colstack">${card1}</div><div class="colstack">${card2 || (h.candidates.length ? '' : pick)}${card3}</div></div>`; // 오른쪽: 고른 직원 자세히, 아래 채용(후보가 오면 먼저)
  }
  /** 4.1.0 직속 전담팀 구역: 자리·팀원·팀 호흡·자동 교육·전용 후보 */
  function eliteCard(all: Q.StaffRow[]): string {
    const s = game!.state, E = Q.eliteInfo(s), head = `<h3>직속 전담팀${ib('term:직속 전담팀')} <small class="hint">자리 <b>${E.used}/${E.seats}</b>명 · 정원과 따로</small></h3>`;
    if (!E.open) return `<div class="card elite-card locked">${head}<p class="hint">${esc(E.locked ?? '')} 위임이 쓰지 않는 플레이어 전용 최정예 팀으로, 일반 개발팀과 따로 한 대를 더 만듭니다.</p></div>`;
    const mem = all.filter((x) => x.elite), pname = (id: number | null) => s.projects.find((p) => p.id === id)?.name ?? '';
    const doing = (x: Q.StaffRow) => x.status === 'working' ? `「${esc(pname(x.projectId))}」 개발` : x.status === 'training' ? `교육 중 · ${x.weeksLeft}주` : x.status === 'resting' ? `휴식 중 · ${x.weeksLeft}주` : '쉬는 중';
    const rowsH = mem.length ? `<div class="e-mem">${mem.map((x) => `<button class="e-row" data-act="staffSel" data-id="${x.id}" aria-pressed="${staffSel === x.id}"><b>${esc(x.name)}</b><small>${ROLE_NAME[x.role]} · ${ROLE_SKILL[x.role]} <b>${x.ability}</b></small><small>${money(x.salary)}/월</small><small class="s-${x.status}">${doing(x)}</small></button>`).join('')}</div>` : '<p class="hint">아직 팀원이 없습니다. 아래 전용 후보를 영입하거나, 직원을 눌러 전담팀으로 옮기세요.</p>';
    const chem = `<span class="chem"><u style="width:${((E.chem / E.chemMax) * 100).toFixed(0)}%"></u></span> +${Math.round(E.chem * 100)}%p`;
    const cands = E.cands.length ? `<div class="cands">${E.cands.map((c) => `<div class="e-cand"><b>${esc(c.name)}</b><small>${ROLE_NAME[c.role]} · ${ROLE_SKILL[c.role]} <b>${c.ability}</b> · 한계 ${c.potential}</small><small>월급 ${money(c.pay)} · ${c.monthsLeft}개월 뒤 바뀜</small><button class="btn ink" data-act="hireElite" data-v="${c.key}" ${E.used >= E.seats ? 'disabled' : ''}>영입 · ${money(c.fee)}</button></div>`).join('')}</div>` : '<p class="hint">이번 주기의 후보를 모두 데려왔습니다. 다음 주기에 새 후보가 옵니다.</p>';
    return `<div class="card elite-card">${head}
      <div class="kpis">${kpi(`팀 호흡${ib('term:팀 호흡')}`, chem)}${kpi('함께 완성한 차', `${E.cars}<span>대</span>`)}${kpi('개발', E.busy ? '진행 중' : '쉬는 중')}</div>
      ${E.keep < 1 && E.chem > 0 ? `<p class="note">마지막으로 차를 완성한 구성과 ${Math.round(E.keep * 100)}%가 같습니다. 이 구성으로 다음 차를 완성하면 팀 호흡이 그만큼만 남고 더해집니다.</p>` : ''}
      ${rowsH}${mem.length && E.missing.length ? `<div class="warnbox">전담팀에 ${esc(E.missing.join('·'))}${josa(E.missing.at(-1)!, '이/가')} 없습니다. 이대로 개발하면 그 직무의 점수(디자인·기술·꼼꼼함)가 비고, 시험에서 결함이 덜 줄어듭니다.</div>` : ''}
      <label class="chk e-train"><input type="checkbox" data-etrain="1" ${E.train ? 'checked' : ''}> 개발이 없는 동안 자동 교육${ib('term:전담팀 자동 교육')}</label>
      <p class="lbl" style="margin-top:12px">전용 후보 <small class="hint">영입비 ${money(E.fee)} · 월급은 일반의 ${E.payMult}배</small></p>${cands}
      <p class="note">전담팀은 일반 개발팀 ${Q.devTeams(s)}개와 따로 한 대를 더 개발합니다. 신차 기획·풀체인지·파생·페이스리프트의 팀 고르기에서 [직속 전담팀]을 누르면 한 번에 고를 수 있고, 일반 직원과 섞어도 됩니다. 임원 위임·자회사는 전담팀원을 쓰지 않습니다.${E.nextSeatHq ? ` 본사 ${E.nextSeatHq}등급부터 자리가 늘어납니다.` : ''}</p></div>`;
  }

  // ----- 임원(0.7.0) -----
  const EXEC_DESC: Record<Q.ExecInfo['roles'][number]['role'], string> = {
    hr: '해고·교육·휴식·채용을 권하고, 교체 고용을 제안합니다. 위임하면 휴식·교육·채용·해고를 대신 합니다.', product: '페이스리프트·풀체인지 적기와 단종을 권하고, 위임하면 세대교체를 대신 합니다.',
    finance: '현금 부족을 미리 알리고 대출 상환·가격 조정을 권합니다.', production: '공장 증설·생산 라인·생산 배분을 권합니다.',
    research: '규제 대비 연구와 다음 연구를 권합니다.', market: '무엇을 만들지(차급·고객층·예상 판매)와 광고 수준을 권합니다.',
    world: '해외 진출·판매 법인·현지 공장 투자 시기를 권하고, 위임하면 자동 수출·권역 가격·현지 생산 차종을 자동으로 두고 무역 협정에 답합니다. 권역 인지도가 더 빨리 오릅니다.',
  };
  const TIER_WORD = ['', '뭉뚱그려 말함', '대상을 짚어 말함', '수치까지 말함'];
  function execTab(): string {
    const s = game!.state, e = Q.execInfo(s);
    const sum = `<div class="card exec-sum"><p class="lbl">임원</p><h2>임원 자리 ${e.used}/${e.seats}석</h2>
      <p class="hint" style="margin-top:6px">임원은 월 결산 때 분야별로 제안을 보고함에 올립니다(임원마다 한 달 최대 ${config.exec.perExec}건). 화면에 튀어나오지 않으니 상단의 할 일 버튼에서 보고를 확인하세요. 임원은 직원 정원 밖이라, 직원을 임원으로 임명하면 그 자리에 한 명을 더 뽑을 수 있습니다.${e.used >= e.seats && e.nextSeatHq ? ` 본사 ${e.nextSeatHq}등급이 되면 자리가 늘어납니다.` : ''}</p>
      <p class="note">임원 능력${ib('term:임원 능력')}이 높을수록 제안이 구체적입니다${ib('term:제안의 구체성')}. 능력 ${e.delegateSkill} 이상이면 일부 일을 위임할 수 있습니다(위임한 일도 보고함에 기록됩니다). 가격은 차마다 자동 가격 정책으로 정하고, 해고·출시는 따로 켠 경우에만 임원이 합니다.</p></div>`;
    // 1.3.0 기획 임원 카드의 세대교체 위임: 차종별 켜기/끄기, 출시까지 자동, 전체 켜기/끄기, 다음 예정·기다림
    const GA = gaInfo(), gaSec = GA.cars.length || GA.whyNot ? `<div class="ga-sec"><p class="lbl" style="margin-top:12px">세대교체 위임${ib('term:세대교체 위임')}</p>${GA.whyNot ? `<p class="note why ga-why">${esc(GA.whyNot)}</p>` : ''}
      ${GA.cars.length ? `<div class="row ga-all"><button class="btn" data-act="genAutoAll" data-v="1" ${GA.available && GA.cars.some((c) => !c.on) ? '' : 'disabled'}>모두 켜기</button><button class="btn" data-act="genAutoAll" data-v="0" ${GA.cars.some((c) => c.on) ? '' : 'disabled'}>모두 끄기</button></div>
      ${GA.cars.map((c) => `<div class="toggle ga-row${c.derivative ? ' deriv' : ''}" data-np="${c.nameplateId}"><span>${c.derivative ? '↳ ' : ''}${esc(c.name)}<small>${esc(gaLine(c))}</small></span><span class="ga-btns">${gaLaunchBtn(c.nameplateId)}${gaBtn(c.nameplateId)}</span></div>`).join('')}
      <p class="note">켜 둔 차종은 때가 되면 기획 임원이 전작 그대로의 기획으로 페이스리프트·풀체인지(파생 차종은 바탕 차의 새 세대로 다음 세대)를 시작하고 보고합니다. '출시까지 위임'이면 개발이 끝난 뒤 출시도 하며, 출시 장면 없이 알림으로만 알립니다.</p>` : '<p class="hint">아직 낸 차종이 없습니다.</p>'}</div>` : '';
    const card = (r: Q.ExecInfo['roles'][number]) => {
      const h = r.holder, head = `<p class="lbl">${esc(r.title)}</p>`, desc = `<p class="hint">${esc(EXEC_DESC[r.role])}</p>`, ga = r.role === 'product' ? gaSec : '';
      if (h) {
        const del = r.delegations.length ? `<p class="lbl" style="margin-top:12px">위임</p>${r.delegations.map((d) => `<div class="toggle deleg" data-k="${d.key}" style="margin-top:6px"><span>${esc(d.label)}${d.note ? `<small>${esc(d.note)}</small>` : ''}${d.warn ? `<small class="deleg-warn">${esc(d.warn)}</small>` : ''}</span><button class="btn" data-act="execDeleg" data-role="${r.role}" data-k="${d.key}" data-v="${d.on ? '0' : '1'}" aria-pressed="${d.on}" aria-label="${esc(d.label)} ${d.on ? '끄기' : '켜기'}" ${d.available ? '' : 'disabled'}>${d.on ? '켜짐' : '꺼짐'}</button></div>${d.whyNot ? `<p class="note why">${esc(d.whyNot)}</p>` : ''}`).join('')}` : r.role === 'product' ? '' : '<p class="note">이 자리는 제안만 합니다(위임할 일이 없습니다).</p>';
        return `<div class="card exec-card filled" data-role="${r.role}">${head}<h2>${esc(h.name)}<small>${h.hired ? '외부 임원' : `${ROLE_NAME[h.staffRole]} 출신`}</small></h2>${desc}
          <div class="kpis" style="margin-top:8px">${kpi(`임원 능력${ib('term:임원 능력')}`, String(h.skill))}${kpi(`제안${ib('term:제안의 구체성')}`, TIER_WORD[h.tier], '', 'kpi-word')}${kpi('월급', money(h.pay))}</div>${del}${ga}
          <button class="btn danger" data-act="execDismiss" data-role="${r.role}" style="width:100%;margin-top:12px">해임${h.hired ? ` · 퇴직금 ${money(h.pay * config.staff.severanceMonths)}` : ' · 원래 직무로 복귀'}</button></div>`;
      }
      if (!r.canFill) return `<div class="card exec-card locked" data-role="${r.role}">${head}<h2>잠긴 자리</h2>${desc}<p class="note">임원 자리 ${e.seats}석이 모두 찼습니다.${e.nextSeatHq ? ` 본사 ${e.nextSeatHq}등급(${esc(config.hq.levels[e.nextSeatHq - 1].name)})부터 자리가 늘어납니다.` : ' 다른 임원을 해임하면 이 자리를 채울 수 있습니다.'}</p></div>`;
      const pick = execPick === r.role ? `<div class="exec-pick">${r.internal.slice(0, 8).map((x) => `<button class="opt" data-act="execAppoint" data-role="${r.role}" data-id="${x.staffId}"><b>${esc(x.name)}</b><small>${ROLE_NAME[x.role]} · 임원 능력 ${x.skill} · ${TIER_WORD[Q.execTier(x.skill)]}</small>${x.busyWith ? `<small class="neg">${esc(x.busyWith)} · 임명하면 빠집니다</small>` : ''}</button>`).join('') || '<p class="hint">임명할 직원이 없습니다.</p>'}</div>` : '';
      const cands = r.candidates.length ? `<div class="cands">${r.candidates.map((c) => `<div class="cand"><b>${esc(c.name)}</b><small>임원 능력 <b>${c.skill}</b> · ${TIER_WORD[c.tier]}</small><small>월급 ${money(c.pay)} · ${c.weeksLeft}주 남음</small><button class="btn ink" data-act="execHire" data-role="${r.role}" data-id="${c.id}">채용</button></div>`).join('')}</div>` : '';
      return `<div class="card exec-card empty" data-role="${r.role}">${head}<h2>빈 자리</h2>${desc}
        <div class="row" style="margin-top:8px"><button class="btn ink" data-act="execPick" data-v="${r.role}" aria-pressed="${execPick === r.role}">직원 임명</button>${r.candidates.length ? '' : `<button class="btn" data-act="execPost" data-role="${r.role}">공고 내기 · ${money(e.postCost)}</button>`}</div>
        ${pick}${cands}${ga}<p class="note">임명한 직원은 개발·연구에서 빠지고 월 수당 ${money(config.exec.allowance)}이 붙습니다. 외부 임원은 바로 쓸 수 있지만 월급이 ${config.exec.hiredPayMult}배입니다. 임원이 ${config.exec.seatAllowance.findIndex((x) => x > 0) + 1}명 이상이면 임원마다 수당이 더 붙습니다(${config.exec.seatAllowance.map((x, i) => x > 0 ? `${i + 1}명 ${money(x)}` : '').filter(Boolean).join(', ')}).</p></div>`;
    };
    return `<div class="exec">${sum}<div class="exec-grid">${e.roles.map(card).join('')}</div></div>`;
  }

  // ----- 3.0.0 자회사 -----
  let subSel: number | null = null, subPick: '' | 'pres' | 'add' = '', foundKind: SubKind = 'premium', foundColor = '';
  let subView: number | null = null, subCar = '', garageSub: { id: number; body: string } | null = null, ordSet: { id: number; body: string; character: SubCharacter; band: PriceBand; plat: 'own' | 'hq' } | null = null, planPlat: 'own' | 'hq' = 'hq', tgtKind: 'sold' | 'profit' = 'sold'; // 3.1.0 운영 전환(UI 상태, 저장하지 않음)
  const SUBS = config.subs;
  let luxTab: 'over' | 'prod' | 'org' = 'over'; // 5.7.5 고급 브랜드 전용 화면 안쪽 구역(UI 상태)
  const subMark = (name: string, color: string, z = 40) => `<span class="sub-mark" style="--c:${color};width:${z}px;height:${z}px${/^#[0-9a-f]{6}$/i.test(color) && 1.05 / (lumOf(hexRgb(color)) + 0.05) < 4.5 ? ';color:#14171c' : ''}" aria-hidden="true">${esc([...name][0] ?? '')}</span>`; // 3.1.1 밝은 로고 색(보급형 기본 주황 등)은 흰 글자 대비가 모자라 어두운 글자로
  /** 자회사 모델 썸네일: 경쟁 모델과 같은 방식, 색은 자회사 로고 색 */
  const subLook = (v: Q.SubModelView): CarLook => lookOf({ body: v.body, powertrain: v.powertrain, tier: v.tier, color: v.paint, wheels: 1, year: v.year, chassisSeed: v.chassisSeed, faceSeed: v.faceSeed, face: v.face }); // 3.1.0 실제 사양이 있으면 그 동력·등급·모양. 5.7.5 디자인 언어로 나온 모델은 그 얼굴·색
  function subTab(): string {
    const s = game!.state, info = Q.subsInfo(s);
    if (subSel !== null && !s.subs?.some((x) => x.id === subSel)) subSel = null;
    if (subSel !== null) return subDetailView(subSel);
    const rows = info.list.map((x) => `<button class="gsr sub-row" data-act="subSel" data-id="${x.id}">${subMark(x.name, x.color)}<span class="g-name"><b>${esc(x.name)}</b><small>${esc(x.kindName)} · ${esc(x.strategyName)}${x.switching ? ' <i class="sub-sw">전환 중</i>' : ''}</small></span><span>${isBrandK(x.kind) ? `모델 ${x.models}개` : '사업 자회사'}<br><small>사장 ${x.president ? esc(x.president) : '없음'}</small></span><span>최근 12개월 이익 <b class="${x.profit12 >= 0 ? 'pos' : 'neg'}">${money(x.profit12, true)}</b><br><small>배당 ${money(x.dividend12)}</small></span><span aria-hidden="true">→</span></button><button class="btn sub-go" data-act="subOpen" data-id="${x.id}">운영 전환</button>`).join('');
    const canFound = info.found.some((f) => f.ok);
    const why = canFound ? '' : `<ul class="sub-why">${info.found.map((f) => `<li><b>${esc(f.name)}</b> ${esc(f.reason ?? '')}</li>`).join('')}</ul>`;
    const pres = Q.presidents(s).length;
    return `<div class="cols co-sub"><div class="card sub-list"><h3>자회사${ib('term:자회사')} <small class="hint">${info.used}/${info.max}곳</small></h3>
      ${rows ? `<div class="sub-rows">${rows}</div>` : `<p class="hint" style="margin:8px 0">아직 자회사가 없습니다. 자회사는 본사 ${SUBS.hqMin}등급부터 세울 수 있고, 본사 등급마다 둘 수 있는 수가 정해져 있습니다(${SUBS.maxByHq.map((n, i) => (n ? `${i + 1}등급 ${n}곳` : '')).filter(Boolean).join(' · ')}).</p>`}
      <button class="go" data-act="subFoundOpen" ${canFound ? '' : 'disabled'}>자회사 설립</button>${why}
      <p class="note">자회사는 본사가 전략과 큰 방향만 지시하고 운영은 위임합니다(전반 위임${ib('term:전반 위임')}). 고급·보급형 브랜드는 직접 운영${ib('term:직접 운영')}으로 바꿔 신차를 직접 기획할 수 있고, [운영 전환]을 누르면 화면이 그 자회사 것으로 바뀝니다. 이익의 일부는 배당으로 본사에 들어오고(장부의 '자회사 배당'), 설립비·추가 투자는 '자회사 투자'로 적습니다.${pres ? ` 자회사 사장 ${pres}명은 본사 직원 목록에 없습니다.` : ''}</p></div>
      ${info.list.length ? subHqCard() : ''}</div>`;
  }
  /** 본사가 자회사에서 받은 효과(자회사 목록·재무 화면) */
  function subHqCard(link = false): string {
    const s = game!.state, e = Q.subHqEffects(s), info = Q.subsInfo(s);
    return `<div class="card sub-hq"><h3>자회사가 본사에 준 것</h3><div class="kpis">${kpi('최근 12개월 배당', money(e.dividend12), 'pos')}${kpi('최근 12개월 투자', money(e.invest12))}${e.costCut ? kpi('본사 차 대당 원가', `−${(e.costCut * 100).toFixed(1)}<span>%</span>`, 'pos') : ''}${e.salesBoost ? kpi('본사 판매(할부)', `+${(e.salesBoost * 100).toFixed(1)}<span>%</span>`, 'pos') : ''}</div>
      <table class="tbl" style="margin-top:8px"><tr><th>자회사</th><th class="r">최근 12개월 이익</th><th class="r">배당</th></tr>${info.list.map((x) => `<tr><td>${esc(x.name)} <small class="hint">${esc(x.kindName)}</small></td><td class="r ${x.profit12 >= 0 ? 'pos' : 'neg'}">${money(x.profit12, true)}</td><td class="r">${money(x.dividend12)}</td></tr>`).join('')}</table>${link ? '<button class="btn" data-act="goCo" data-v="sub" style="width:100%;margin-top:8px">자회사 화면</button>' : ''}</div>`;
  }
  /** 3.5.0 상장: 판 지분, 평가액, 다음 단계 단추(못 하면 이유) */
  function subListCard(d: Q.SubDetail): string {
    const s = game!.state, sub = s.subs!.find((x) => x.id === d.id)!, v = Q.subValue(sub), cur = Math.round(d.listed * 100);
    const steps = config.rivalry.ipo.steps.filter((p) => p > cur).map((p) => { const why = Q.listError(s, sub, p); return `<button class="btn${why ? '' : ' ink'}" data-act="listSub" data-id="${d.id}" data-v="${p}" ${why ? 'disabled' : ''}>${p}%까지 · 약 ${money(Math.round(v * (p / 100 - d.listed)))}</button>`; }).join('');
    const why = config.rivalry.ipo.steps.filter((p) => p > cur).map((p) => Q.listError(s, sub, p)).find(Boolean);
    return `<div class="card sub-ipo"><h3>상장${ib('term:상장')}</h3><div class="kpis">${kpi('판 지분', `${cur}<span>%</span>`)}${kpi('본사 지분', `${100 - cur}<span>%</span>`)}${kpi('평가액', money(v))}</div>
      ${steps ? `<div class="row sub-ipo-b" style="margin-top:8px">${steps}</div>` : `<p class="hint">팔 수 있는 지분(${config.rivalry.ipo.steps.at(-1)}%)을 모두 팔았습니다.</p>`}${why ? `<p class="hint">${esc(why)}</p>` : ''}
      <p class="note">평가액 = 자본 + 지난 12개월 이익 × ${config.rivalry.ipo.per}. 상장한 지분만큼 앞으로 배당과 매각 대금이 줄어듭니다. 판 지분은 되사지 않습니다.</p></div>`;
  }
  function subDetailView(id: number): string {
    const s = game!.state, d = Q.subDetail(s, id)!, B = d.brand;
    const head = `<div class="card sub-head">${subView === id ? '' : `<div class="row sub-top"><button class="btn" data-act="subBack">← 자회사 목록</button><button class="btn ink" data-act="subOpen" data-id="${id}">운영 전환</button></div>`}<div class="rv-head">${subMark(d.name, d.color, 48)}<div><h2>${esc(d.name)} <small class="hint">${esc(d.kindName)} · ${d.foundedYear}년 설립</small></h2><p class="hint">${esc(d.kindDesc)}</p></div></div>
      <div class="kpis">${kpi('자본', money(d.capital))}${B ? kpi('월 생산 한도', `${num(d.capacity)}<span>대</span>`) + kpi('모델', `${d.models.length}/${d.modelCap}<span>개</span>`) + kpi('브랜드 평판', String(Math.round(d.rep))) : ''}${d.hqEffect ? kpi('본사에 주는 효과', esc(d.hqEffect.text), 'pos', 'kpi-word') : ''}</div></div>`;
    const sell = `<div class="card sub-sell"><h3>매각</h3><p class="hint">지금 매각하면 자본의 ${Math.round(SUBS.sellShare * 100)}%${d.listed ? `에서 상장한 지분(${Math.round(d.listed * 100)}%)을 뺀` : ''} <b>${money(d.sellPrice)}</b>을 받습니다. 매각은 같은 주 안의 되돌리기 말고는 되돌릴 수 없고, 모델과 실적 기록이 사라집니다. 사장은 본사 직원으로 돌아옵니다.${d.from ? ' 인수한 회사는 다시 독립 경쟁사가 됩니다.' : ''}</p><button class="btn danger" data-act="subSell" data-id="${d.id}" style="width:100%;margin-top:8px">「${esc(d.name)}」 매각 · ${money(d.sellPrice)}</button></div>`;
    // 5.5.1 운영 전환의 그룹 탭: 머리 + 왼쪽(전략·라인업·해외) / 오른쪽 상세(운영 방식·목표·설정·사장·매각). 실적은 재무 탭
    const lux = d.lux ? luxBlock(d) : ''; // 5.7.0 고급 브랜드 전용 화면
    if (subView === id) return `<div class="sub-detail sub-ops">${head}${lux}${pcols(subStrategyCard(d) + (B ? subLineupCard(d) + subWorldCard(d) + subListCard(d) : ''), subModeCard(d) + subTargetCard(d) + subSettingsCard(d) + subPresidentCard(d) + sell)}</div>`;
    return `<div class="sub-detail">${head}${lux}<div class="cols">${subModeCard(d)}${subTargetCard(d)}</div>${subView === id ? '' : subWorkCard(d)}${subStrategyCard(d)}<div class="cols">${subSettingsCard(d)}${subPresidentCard(d)}</div>${B ? subLineupCard(d) : ''}${B ? subWorldCard(d) : ''}${subResultCard(d)}
      ${B ? subListCard(d) : ''}
      ${sell}</div>`;
  }
  // ----- 5.7.0 고급 브랜드 운영(전용 화면) -----
  const LX = config.lux;
  const luxBtn = (d: Q.SubDetail, k: string, v: string, label: string, on: boolean, sub = '', dis = false) => `<button data-act="luxSet" data-id="${d.id}" data-k="${k}" data-v="${v}" aria-pressed="${on}" ${dis ? 'disabled' : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`;
  const deleg = (on: boolean, what: string) => on ? `<span class="lux-dele">위임 · 사장이 정함${what ? `: ${esc(what)}` : ''}</span>` : '<span class="lux-dele own">직접 정함</span>';
  const sgn = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0');
  /** 배수를 '+6%'·'−3%'·'그대로'로 */
  const pctFx = (v: number) => (Math.abs(v - 1) < 1e-9 ? '그대로' : `${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`);
  /** 5.7.5 디자인 언어: 전조등·그릴·대표 색, 기함을 지금 얼굴과 새 얼굴로 나란히 */
  function luxLookCard(d: Q.SubDetail): string {
    const x = d.lux!, L5 = LX.look, l = x.look, flagV = d.models.find((m) => m.body === x.flag?.body) ?? d.models[0];
    const pick = (k: 'lamp' | 'grille', list: readonly string[], names: Record<string, string>) => `<div class="opts lux-lopts">${list.map((v) => `<button class="opt" data-act="luxLook" data-id="${d.id}" data-k="${k}" data-v="${v}" aria-pressed="${!x.lookAuto && l[k] === v}"><b>${esc(names[v] ?? v)}</b>${x.lookAuto && l[k] === v ? '<small>사장이 고른 것</small>' : ''}</button>`).join('')}</div>`;
    const sw = `<div class="lux-sw">${[['로고 색', d.color] as [string, string], ...L5.colors].map(([n, c]) => `<button data-act="luxLook" data-id="${d.id}" data-k="color" data-v="${c}" aria-pressed="${!x.lookAuto && l.color === c}" style="--c:${c}"><i aria-hidden="true"></i>${esc(n)}</button>`).join('')}</div>`;
    const pics = flagV ? `<div class="lux-pics"><figure>${thumb(subLook(flagV), -1.25, 240, 150)}<figcaption>지금 「${esc(flagV.name)}」</figcaption></figure><figure>${thumb(lookOf({ body: flagV.body, powertrain: flagV.powertrain, tier: flagV.tier, color: l.color, wheels: 1, year: yearOf(game!.state.week), chassisSeed: flagV.chassisSeed, faceSeed: flagV.faceSeed, face: l }), -1.25, 240, 150)}<figcaption>다음 세대부터(이 얼굴)</figcaption></figure></div>` : '';
    return `<div class="card lux-look"><h3>디자인 언어${ib('term:디자인 언어')} <small class="hint">같은 얼굴 ${x.famShare}%</small></h3><p class="lux-line">격 목표 +${x.lookPts} · 수요 +${(LX.look.vol * x.famShare).toFixed(1)}% ${deleg(x.lookAuto, `효과 ${Math.round(L5.auto * 100)}%`)}</p>${pics}
      <p class="lbl">전조등</p>${pick('lamp', L5.lamps, LAMP)}<p class="lbl" style="margin-top:10px">그릴</p>${pick('grille', L5.grilles, GRILLE)}<p class="lbl" style="margin-top:10px">대표 색</p>${sw}
      <div class="row" style="margin-top:10px"><button class="btn" data-act="luxSet" data-id="${d.id}" data-k="look" data-v="null" aria-pressed="${x.lookAuto}">위임(사장이 고른 얼굴, 로고 색)</button></div>
      <p class="hint" style="margin-top:8px">모델별 얼굴: ${x.models.map((m) => `${esc(m.name)} ${Math.round(m.look * 100)}%`).join(' · ') || '없음'}</p>
      <p class="note">정한 얼굴과 색은 새 모델과 다음 세대부터 씁니다. 같은 얼굴(전조등·그릴·색이 맞는 몫)의 비율이 높을수록 격 목표 최대 +${L5.pts}, 모든 모델 수요 최대 +${Math.round(L5.vol * 100)}%. 바꾸면 이미 나온 모델은 옛 얼굴이라 비율이 내려갔다가 세대교체마다 돌아옵니다. 전기차는 막힌 그릴로 그립니다.</p></div>`;
  }
  /** 5.7.5 특별판·연식 변경 */
  function luxProdCard(d: Q.SubDetail): string {
    const x = d.lux!, P = LX.special, Y = LX.year, sp = x.sp, held = !!sp || x.spNext > 0; // 브랜드 전체 이유(판매 중·간격)는 머리에 한 번만
    const rows = x.models.map((m) => `<div class="lux-mrow lux-prow"><span><b>${esc(m.name)}</b><small>${m.age}개월째 · 주기 ${m.cycle}개월 · 연식 변경 ${m.myN}/${Y.max}${m.spN ? ' · 이 세대 특별판 냄' : ''}</small></span><div class="row lux-pbtn">
      <button class="btn" data-act="luxSpecial" data-id="${d.id}" data-k="${m.body}" ${m.spErr ? 'disabled' : ''}>특별판 ${num(m.spUnits)}대</button><button class="btn" data-act="luxYear" data-id="${d.id}" data-k="${m.body}" ${m.yearErr ? 'disabled' : ''}>연식 변경 · ${money(m.yearCost)}</button></div>${(m.spErr && !held) || m.yearErr ? `<small class="hint lux-why">${esc([held ? null : m.spErr, m.yearErr].filter(Boolean).join(' '))}</small>` : ''}</div>`).join('');
    return `<div class="card lux-prod"><h3>특별판과 연식 변경${ib('term:특별판')} <small class="hint">${sp ? '특별판 판매 중' : x.spNext ? `다음 특별판까지 ${x.spNext}개월` : '특별판을 낼 수 있습니다'}</small></h3>
      <p class="lux-line">${sp ? `「${esc(sp.name)}」 ${num(sp.left)}/${num(sp.units)}대 남음 · 대당 ${money(Math.round(sp.price))}` : '판매 중인 특별판이 없습니다.'}</p>
      <div class="seg">${luxBtn(d, 'prod', 'null', '위임', x.prod === null, '때가 되면 사장이 냄')}${luxBtn(d, 'prod', 'manual', '직접 지시', x.prod === 'manual', '누를 때만')}</div>
      ${rows ? `<div class="lux-mrows">${rows}</div>` : '<p class="hint">모델이 없습니다.</p>'}
      <p class="note">특별판: 지난달 판매 × 12의 ${Math.round(P.share * 100)}%(최소 ${P.min}대)를 기본형 값의 ${Math.round(P.price * 100)}%에 ${P.months}개월 동안 팝니다(생산 상한과 따로). 유산 +${P.her}. 세대마다 한 번, 브랜드 전체 ${P.gap}개월에 한 번. 연식 변경: 노후를 ${Y.months}개월 되돌립니다(세대마다 ${Y.max}번, 비용은 자회사 자본). 위임하면 사장이 기함에 특별판을, 세대 나이가 주기의 ${Y.at.map((v) => `${Math.round(v * 100)}%`).join('·')}일 때 연식 변경을 냅니다.</p></div>`;
  }
  /** 5.7.5 브랜드 마케팅 네 갈래 */
  function luxMktCard(d: Q.SubDetail): string {
    const x = d.lux!, M = LX.mkt, eff = (i: number, e: number) => [`출시 뒤 ${M.show.months}개월 수요 +${Math.round(M.show.vol * e * 100)}%`, `브랜드 평판 해마다 +${(M.spon.rep * e).toFixed(1)}`, `정체성 효과 +${Math.round(M.amb.mult * e * 100)}%`, `수요 +${(M.owner.vol * e * 100).toFixed(1)}% · 주문 대기 이탈 −${Math.round(M.owner.leave * e * 100)}%`][i];
    const rows = x.mkt.map((r, i) => `<div class="lux-mk"><p class="lux-line"><b>${esc(r.name)}</b> ${deleg(r.auto, M.steps[M.auto])}<br><small class="hint">지금 ${esc(eff(i, r.eff))}</small></p>
      <div class="seg lux-mseg">${M.steps.map((n, k) => luxBtn(d, `mkt${i}`, String(k), n, !r.auto && r.level === k, k ? `매출의 ${+(M.rate[k] * 100).toFixed(2)}%` : '0원')).join('')}${luxBtn(d, `mkt${i}`, 'null', '위임', r.auto, M.steps[M.auto])}</div></div>`).join('');
    return `<div class="card lux-mkt"><h3>브랜드 마케팅${ib('term:브랜드 마케팅')}</h3><div class="kpis">${kpi('이번 달 어림', money(x.mktCost))}${kpi('지난달 브랜드 매출', money(x.revenue))}${kpi('누적 지출', money(Math.round(x.spent.mkt)))}</div>${rows}
      <p class="note">예산은 브랜드 매출에 비례하고 자회사가 냅니다. 단계를 올릴수록 효과는 늘지만 늘어나는 몫은 줄어듭니다(효과 ${M.eff.slice(1).map((e) => `${Math.round(e * 100)}%`).join('·')}, 비용 ${M.rate.slice(1).map((r) => `${+(r * 100).toFixed(2)}%`).join('·')}). 생산 상한에 막힌 브랜드는 수요가 늘어도 주문 대기만 늘어납니다.</p></div>`;
  }
  /** 5.7.5 전용 조직과 수석 디자이너 */
  function luxOrgCard(d: Q.SubDetail): string {
    const s = game!.state, x = d.lux!, O = LX.org;
    const one = (k: 'studio' | 'center') => { const lv = x.org[k], cost = O.cost[lv], eff = k === 'studio' ? (lv ? `새 모델 평론 +${O.studio[lv - 1]}` : `1등급이면 평론 +${O.studio[0]}`) : (lv ? `전용 플랫폼 개발비 −${Math.round(O.center.dev[lv - 1] * 100)}% · 개발 ${O.center.months[lv - 1]}개월 단축 · 평론 +${O.center.critic[lv - 1]}` : `1등급이면 전용 플랫폼 개발비 −${Math.round(O.center.dev[0] * 100)}% · 평론 +${O.center.critic[0]}`);
      return `<div class="lux-ob"><p class="lux-line"><b>${O.names[k]}</b> ${lv ? `${lv}등급` : '없음'}<br><small class="hint">${esc(eff)}${lv ? ` · 유지비 월 ${money(O.upkeep[lv - 1])}` : ''}</small></p>${lv < O.cost.length ? `<button class="btn${s.cash >= cost ? ' ink' : ''}" data-act="luxOrg" data-id="${d.id}" data-v="${k}" ${s.cash >= cost ? '' : 'disabled'}>${lv + 1}등급 세우기 · ${money(cost)}</button>${s.cash >= cost ? '' : '<small class="hint">본사 현금이 모자랍니다</small>'}` : '<small class="hint">가장 높은 등급입니다</small>'}</div>`; };
    const ch = x.chief, des = s.staff.filter((y) => y.role === 'designer').sort((a, b) => b.ability - a.ability || a.id - b.id).slice(0, 6);
    const chief = !x.org.studio ? '<p class="hint">디자인 스튜디오를 세우면 본사 디자이너 한 명을 수석 디자이너로 보낼 수 있습니다.</p>'
      : ch ? `<p class="lux-line">「${esc(ch.name)}」 능력 ${ch.ability} · 평론 +${ch.add}</p><button class="btn" data-act="luxChief" data-id="${d.id}" data-v="null">본사로 되돌리기</button>`
      : des.length ? `<div class="lux-mrows">${des.map((y) => `<div class="lux-mrow"><span><b>${esc(y.name)}</b><small>디자이너 · 능력 ${y.ability}${y.projectId !== null ? ' · 개발 중(빠집니다)' : ''}</small></span><button class="btn" data-act="luxChief" data-id="${d.id}" data-v="${y.id}">수석 디자이너로 보내기</button></div>`).join('')}</div>` : '<p class="hint">본사에 디자이너가 없습니다.</p>';
    return `<div class="card lux-org"><h3>전용 조직${ib('term:전용 조직')}</h3><div class="kpis">${kpi('월 유지비', money(x.org.upkeep))}${kpi('평론 가산', `+${x.org.critic}`)}${kpi('누적 지출', money(Math.round(x.spent.org)))}</div>${one('studio')}${one('center')}
      <p class="lbl" style="margin-top:12px">수석 디자이너${ib('term:수석 디자이너')}</p>${chief}
      <p class="note">건설비는 본사 현금에서, 유지비와 수석 디자이너 월급은 자회사가 냅니다. 평론 가산은 새로 나오는 모델(배지 모델 제외)에 붙고, 전용 플랫폼 모델은 개발 센터 몫(지금 +${x.org.criticOwn})까지 받습니다. 보낸 디자이너는 본사 직원 목록과 개발에서 빠지고, 되돌리면 돌아옵니다. 전용 조직은 위임하지 않습니다(세우는 것은 본사 결정).</p></div>`;
  }
  function luxBlock(d: Q.SubDetail): string {
    const x = d.lux!;
    const ladder = LX.tiers.map((n, i) => `<li class="${i === x.tier ? 'on' : i < x.tier ? 'past' : ''}"><b>${n}</b><small>점수 ${LX.pts[i]}${LX.her[i] ? ` · 유산 ${LX.her[i]}` : ''}</small></li>`).join('');
    const chk = (ok: boolean, text: string) => `<li class="${ok ? 'ok' : 'no'}"><i aria-hidden="true">${ok ? '✓' : '·'}</i>${text}</li>`;
    const nd = x.need, next = nd ? `<p class="lbl" style="margin-top:12px">다음 격(${esc(nd.name)})까지</p><ul class="lux-need">
      ${chk(nd.pts.ok, `격 점수 ${nd.pts.have} / ${nd.pts.need}${nd.pts.ok ? '' : ` (지금 목표 ${x.target ?? '—'}, 달마다 목표 쪽으로 ${Math.round(LX.drift * 100)}%씩)`}`)}
      ${chk(nd.her.ok, `유산 ${nd.her.have} / ${nd.her.need}`)}
      ${chk(nd.cap.ok, nd.cap.ok ? `격 상한 ${esc(x.platCapName)}` : nd.cap.wide && nd.tier > 1 && nd.tier - 1 >= x.platCap ? `공유 범위가 넓으면 격 상한이 ${esc(x.platCapName)}입니다. 보통이나 좁게로 바꾸세요` : `브랜드 전용 플랫폼 모델이 절반 이상이어야 합니다(지금 ${nd.cap.own}/${nd.cap.models})`)}</ul>` : '<p class="hint" style="margin-top:10px">가장 높은 격입니다.</p>';
    const parts = `<table class="tbl lux-parts"><tr><th>목표 점수 구성</th><th class="r">점수</th></tr>${x.parts.map((p) => `<tr><td>${esc(p.label)}</td><td class="r ${p.value > 0 && p.key !== 'base' ? 'pos' : p.value < 0 ? 'neg' : ''}">${p.key === 'base' ? p.value : sgn(p.value)}</td></tr>`).join('')}<tr><td><b>목표</b></td><td class="r"><b>${x.target ?? '—'}</b></td></tr></table>`;
    const tier = `<div class="card lux-tier"><h3>브랜드 격${ib('term:브랜드 격')} <small class="hint">${esc(x.tierName)}</small></h3><ol class="lux-ladder">${ladder}</ol>
      <div class="kpis">${kpi('격 점수', `${x.pts}<span>/100</span>`)}${kpi('유산', String(x.her))}${kpi('격 상한', esc(x.platCapName), '', 'kpi-word')}</div>
      <p class="hint" style="margin-top:8px">지금 격의 효과: 값 ${pctFx(x.effects.price)} · 수요 ${pctFx(x.effects.vol)} · ${x.effects.hqRep ? `본사 평판 해마다 +${x.effects.hqRep} · ` : ''}가격 수준 상한 ${x.effects.priceMax}%${x.effects.scaleCut > 0 ? ` · 규모 원가 −${(x.effects.scaleCut * 100).toFixed(1)}%${ib('term:규모 원가')}` : ''}</p>${next}${parts}
      <p class="note">격 점수는 달마다 목표 점수 쪽으로 조금씩 움직입니다. 격이 오를 때는 한 달에 한 단계, 내려갈 때는 점수가 문턱보다 ${LX.hold}점 넘게 낮아질 때만 한 단계씩 내려갑니다. 할인·많이 풀기·넓은 공유가 아니면 깎이는 것은 없습니다.</p></div>`;
    const dy = x.demandYear, pick = (r: number) => Math.max(100, Math.round(dy * r / 100) * 100), capTxt = (c: number | null) => (c === null || c >= LX.capMax ? '제한 없음' : `${num(c)}대`);
    const capBtns = dy > 0 ? [0.6, 0.75, 0.9].map((r) => luxBtn(d, 'cap', String(pick(r)), `수요의 ${Math.round(r * 100)}%`, !x.capAuto && x.cap !== null && Math.abs(x.cap / pick(r) - 1) < 0.03, `${num(pick(r))}대`)).join('') : '';
    const scar = `<div class="card lux-cap"><h3>생산 상한과 주문 대기${ib('term:희소성')}</h3><p class="lux-line">연 생산 상한 <b>${capTxt(x.capEff)}</b> ${deleg(x.capAuto, x.capAuto ? capTxt(x.capEff) : '')}</p>
      <div class="kpis">${kpi('지난 12개월 판매', `${num(x.soldYear)}<span>대</span>`)}${kpi('연 수요 어림', `${num(dy)}<span>대</span>`)}${kpi('주문 대기', `${num(x.backlog)}<span>대</span>`)}${kpi('대기', `${x.wait}<span>개월</span>`)}</div>
      <div class="seg lux-capseg">${capBtns}${luxBtn(d, 'cap', String(LX.capMax), '제한 없음', !x.capAuto && x.capEff === LX.capMax)}${luxBtn(d, 'cap', 'null', '위임', x.capAuto)}</div>
      ${!x.capAuto && x.cap !== null && x.cap < LX.capMax ? `<div class="row lux-step"><button class="btn" data-act="luxSet" data-id="${d.id}" data-k="cap" data-v="${Math.max(100, Math.round(x.cap * 0.9 / 100) * 100)}">−10%</button><b>${num(x.cap)}대</b><button class="btn" data-act="luxSet" data-id="${d.id}" data-k="cap" data-v="${Math.min(LX.capMax, Math.round(x.cap * 1.1 / 100) * 100)}">+10%</button></div>` : ''}
      <p class="hint">대기 ${LX.wait.peak}~${LX.wait.long}개월이면 격 목표 +${LX.wait.top}, 대기 웃돈은 지금 +${x.waitPrice}%(최대 ${LX.waitPrice.max}%). 상한에 막힌 주문은 달마다 ${Math.round(LX.leave * 100)}%씩 떠납니다.</p>
      <p class="note">상한을 수요보다 낮추면 판매는 줄지만 격과 웃돈이 오릅니다. 상한 없이 많이 팔면 판매가 늘고, 차급 점유가 ${Math.round(LX.mass.from * 100)}%를 넘으면 격이 천천히 내려갑니다. 위임하면 사장이 격이 최고급 이상일 때만 수요의 ${Math.round(LX.auto.capShare * 100)}%로 상한을 둡니다.</p></div>`;
    const prices: number[] = []; for (let p = LX.priceMin; p <= x.effects.priceMax; p += 5) prices.push(p);
    const price = `<div class="card lux-price"><h3>가격과 할인${ib('term:할인 정책')}</h3><p class="lux-line">가격 수준 <b>${x.price}%</b> ${deleg(x.priceAuto, '')}</p>
      <div class="seg lux-pseg">${prices.map((p) => luxBtn(d, 'price', String(p), `${p}%`, !x.priceAuto && x.priceSet === p)).join('')}${luxBtn(d, 'price', 'null', '위임', x.priceAuto, '100%')}</div>
      <p class="lux-line">할인 정책 <b>${esc(LX.disc.names[x.disc])}</b> ${deleg(x.discAuto, '')}</p>
      <div class="seg">${LX.disc.names.map((n, i) => luxBtn(d, 'disc', String(i), n, !x.discAuto && x.disc === i, i ? `값 ${pctFx(LX.disc.price[i])} · 격 목표 ${sgn(LX.disc.pts[i])}` : '값 그대로')).join('')}${luxBtn(d, 'disc', 'null', '위임', x.discAuto, '할인 없음')}</div>
      <p class="note">가격 수준은 브랜드 모든 차의 값에 곱하고 수요도 그만큼 움직입니다. 격이 높을수록 상한이 올라갑니다(지금 ${x.effects.priceMax}%). 할인은 판매를 늘리지만 격 목표 점수를 깎습니다.</p></div>`;
    const ident = `<div class="card lux-ident"><h3>브랜드 정체성${ib('term:브랜드 정체성')}</h3><p class="lux-line">지금 <b>${esc(x.identName ?? '없음')}</b> ${deleg(x.identAuto, x.identAuto ? `효과 ${Math.round(LX.ident.auto * 100)}%` : '')}${!x.identAuto && x.identMult < 1 ? ` <span class="lux-dele">효과 회복 중 ${Math.round(x.identMult * 100)}%</span>` : ''}</p>
      <div class="opts lux-iopts">${Q.LUX_IDENTS.map((k) => `<button class="opt" data-act="luxSet" data-id="${d.id}" data-k="ident" data-v="${k}" aria-pressed="${!x.identAuto && x.ident === k}"><b>${Q.IDENT_NAMES[k]}</b><small>${esc(Q.IDENT_DESC[k])}</small></button>`).join('')}<button class="opt" data-act="luxSet" data-id="${d.id}" data-k="ident" data-v="null" aria-pressed="${x.identAuto}"><b>위임</b><small>맞는 모델이 가장 많은 정체성(효과 ${Math.round(LX.ident.auto * 100)}%)</small></button></div>
      <p class="hint" style="margin-top:8px">맞는 모델 ${x.fit.length}/${x.models.length}개: 수요 ${pctFx(LX.ident.vol)}, 격 목표 최대 +${LX.ident.pts}(홍보대사가 키운다). 맞지 않는 모델은 효과가 없을 뿐 깎이지 않습니다. 바꾸면 ${LX.ident.ramp}개월에 걸쳐 효과가 돌아옵니다.</p>
      <label class="lbl" for="lux-slogan" style="margin-top:10px">슬로건(표시용)</label><div class="row lux-slogan"><input class="namein" id="lux-slogan" type="text" maxlength="${LX.sloganMax}" value="${esc(x.slogan)}" placeholder="예: 길 위의 응접실" autocomplete="off"><button class="btn" data-act="luxSlogan" data-id="${d.id}">저장</button></div>${x.slogan ? `<p class="lux-sl">“${esc(x.slogan)}”</p>` : ''}</div>`;
    const f = x.flag, RN = LX.ladder.names, NM = LX.naming;
    const rungBtns = (m: LuxView['models'][number]) => `<div class="seg lux-rseg">${RN.map((n, i) => `<button data-act="luxRung" data-id="${d.id}" data-k="${m.body}" data-v="${i}" aria-pressed="${m.rung === i}">${n}${m.rung === i && m.rungAuto ? '<small>위임</small>' : ''}</button>`).join('')}</div>`;
    const example = `${NM.letter[x.models.find((m) => m.rung === 2)?.body ?? 'sedanL'] ?? 'S'}${NM.num[x.models.find((m) => m.rung === 2)?.body ?? 'sedanL'] ?? 7}`;
    const flag = `<div class="card lux-flag lux-lad"><h3>라인업 사다리${ib('term:라인업 사다리')} <small class="hint">${x.ladderFull ? '세 자리가 모두 찼습니다' : '빈 자리가 있습니다'}</small></h3>
      ${f ? `<p class="lux-line">기함 「${esc(f.name)}」 · 평론 ${score(f.critic)} · 후광 ${f.halo}${f.bonus ? ` <i class="lux-badge">${f.bonus === 'opus' ? '수작' : '직속 전담팀'}</i>` : ''} ${deleg(f.auto, '평론이 가장 높은 모델')}${ib('term:기함')}</p>` : '<p class="hint">모델이 없습니다.</p>'}
      ${x.models.length ? `<div class="lux-mrows">${x.models.map((m) => `<div class="lux-mrow"><span><b>${esc(m.name)}</b><small>${esc(m.bodyName)} · 평론 ${score(m.critic)} · 지난달 ${num(m.sold)}대</small></span>${rungBtns(m)}</div>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:8px"><button class="btn" data-act="luxSet" data-id="${d.id}" data-k="ladder" data-v="null">라인업 자리 모두 위임</button></div>
      <p class="hint" style="margin-top:8px">세 자리가 모두 차면 입문 수요 +${Math.round(LX.ladder.entry * 100)}%, 주력 수요 +${Math.round(LX.ladder.core * 100)}%, 격 목표 +${LX.ladder.pts}(입문 차를 산 고객이 주력으로 올라갑니다). 기함급은 브랜드에 한 대, 기함 평론이 ${LX.flag.from}에서 ${LX.flag.from + LX.flag.span}으로 갈수록 격 목표 최대 +${LX.flag.max}, 다른 모델 수요 최대 +${Math.round(LX.flag.vol * 100)}%. 위임하면 평론이 가장 높은 모델이 기함급, 값이 가장 싼 차급이 입문입니다.</p>
      <p class="lbl" style="margin-top:12px">이름 규칙${ib('term:이름 규칙')} ${deleg(x.naming === null, '고유 이름')}</p>
      <div class="seg lux-nseg">${luxBtn(d, 'naming', 'alnum', NM.names.alnum, x.naming === 'alnum', `예: ${example}`)}${luxBtn(d, 'naming', 'word', NM.names.word, x.naming === 'word', '자료 목록에서')}${luxBtn(d, 'naming', 'null', '위임', x.naming === null, '고유 이름')}</div>
      <p class="note">이름 규칙은 새 모델 이름의 제안에만 씁니다. 신차 기획·제작 지시에서 고칠 수 있고, 이미 있는 이름은 바꾸지 않습니다.</p></div>`;
    const plat = (m: LuxView['models'][number]) => { const nx = m.platNext ?? m.plat; return `<div class="seg lux-plat">${m.badge ? '<button disabled>본사 공유<small>배지 모델</small></button>' : (['hq', 'own'] as const).map((p) => `<button data-act="luxPlat" data-id="${d.id}" data-k="${m.body}" data-v="${p}" aria-pressed="${nx === p}">${p === 'hq' ? '본사 공유' : '브랜드 전용'}${m.platNext && nx === p ? '<small>다음 세대부터</small>' : ''}</button>`).join('')}</div>`; };
    const models = `<div class="card lux-models"><h3>모델과 플랫폼${ib('term:브랜드 플랫폼')} <small class="hint">전용 ${x.models.filter((m) => m.plat === 'own').length}/${x.models.length}</small></h3>${x.models.length ? `<div class="lux-mrows">${x.models.map((m) => `<div class="lux-mrow"><span><b>${esc(m.name)}</b><small>${esc(m.bodyName)} · 평론 ${score(m.critic)} · 지금 ${m.plat === 'own' ? '브랜드 전용' : '본사 공유'}${m.flag ? ' · 기함' : ''}${m.fit ? ' · 정체성 맞음' : ''}</small></span>${plat(m)}</div>`).join('')}</div>` : '<p class="hint">아직 모델이 없습니다.</p>'}
      <p class="note">브랜드 전용 플랫폼은 개발비 +${Math.round((LX.plat.dev - 1) * 100)}%, 대당 원가 +${Math.round((LX.plat.cost - 1) * 100)}%이고, 모델 절반 이상이 전용이면 격 상한이 한 단계 오릅니다(공유 범위가 넓으면 고급까지, 그 밖은 최고급까지). 바꾼 플랫폼은 다음 세대부터 씁니다. 신차 기획·제작 지시 때도 고를 수 있습니다.</p></div>`;
    const her = `<div class="card lux-her"><h3>브랜드 유산${ib('term:브랜드 유산')} <small class="hint">${x.her}점</small></h3>${x.hist.length ? `<ol class="lux-hist">${x.hist.map((h) => `<li><small>${h.year}</small><span>${esc(h.text)}</span><b>+${h.pts}</b></li>`).join('')}</ol>` : '<p class="hint">아직 쌓인 유산이 없습니다.</p>'}
      <p class="note">수상 +${LX.heritage.award}, 본사 모터스포츠 우승 +${LX.heritage.motor}, 수작(평론 ${LX.heritage.opusCritic} 이상·수작 배지) +${LX.heritage.opus}, ${LX.heritage.longGen}세대부터 이어 가는 모델 +${LX.heritage.long}. 이 브랜드 이름으로 낸 콘셉트카·초고급차와 맞춤 제작 특별 주문도 유산을 더합니다. 유산은 줄지 않습니다.</p></div>`;
    const tabs = `<div class="seg lux-tabs" role="tablist">${([['over', '개요', '격·정체성·생산·가격'], ['prod', '제품', '디자인·라인업·특별판'], ['org', '마케팅·조직', '예산·전용 조직']] as const).map(([k, n, sm]) => `<button role="tab" data-act="luxTab" data-v="${k}" aria-selected="${luxTab === k}">${n}<small>${sm}</small></button>`).join('')}</div>`;
    const body = luxTab === 'prod' ? pcols(luxLookCard(d) + flag, models + luxProdCard(d)) : luxTab === 'org' ? pcols(luxMktCard(d), luxOrgCard(d)) : pcols(tier + her, ident + scar + price);
    return `<div class="lux-wrap"><div class="lux-title"><span class="lux-tier-tag">${esc(x.tierName)}</span><b>고급 브랜드 운영</b>${x.slogan ? `<i>“${esc(x.slogan)}”</i>` : ''}</div>${tabs}${body}</div>`;
  }
  /** 5.5.0 자회사 해외 판매: 본사가 진출한 권역마다 켜기·끄기(전반 위임은 자동도), 권역 인지도, 지난달 실적 */
  function subWorldCard(d: Q.SubDetail): string {
    const rows = Q.subRegionInfo(game!.state, d.id), direct = d.mode === 'direct';
    if (!rows.length) return `<div class="card sub-world"><h3>해외 판매${ib('term:자회사 해외 판매')}</h3><p class="hint">본사가 해외 권역에 진출하면 그 권역에서도 팔 수 있습니다(본사 판매 법인을 함께 쓰고 진출비는 따로 들지 않습니다).</p></div>`;
    const btn = (r: typeof rows[number], v: 'auto' | 'on' | 'off', label: string) => `<button data-act="subReg" data-id="${d.id}" data-k="${r.rid}" data-v="${v}" aria-pressed="${(v === 'auto' && r.mode === 'auto') || (v === 'on' && r.mode === true) || (v === 'off' && r.mode === false)}">${label}</button>`;
    return `<div class="card sub-world"><h3>해외 판매${ib('term:자회사 해외 판매')} <small class="hint">${direct ? '직접 운영: 권역을 직접 고릅니다' : '전반 위임: 자동은 대당 이익이 남는 모델만 수출합니다'}</small></h3>
      <div class="tblwrap"><table class="tbl sub-wt"><tr><th>권역</th><th>판매</th><th class="r">권역 인지도</th><th class="r">지난달</th><th class="r">이익</th></tr>${rows.map((r) => `<tr><td><b>${esc(r.name)}</b></td><td><div class="seg sub-rseg">${direct ? '' : btn(r, 'auto', '자동')}${btn(r, 'on', '켬')}${btn(r, 'off', '끔')}</div></td><td class="r">${Math.round(r.aw * 100)}%${r.inherited ? `<br><small class="hint">인수 회사 승계${ib('term:인지도 승계')}</small>` : ''}</td><td class="r">${num(r.sold)}대<br><small class="hint">${money(r.revenue)}</small></td><td class="r ${r.profit >= 0 ? 'pos' : 'neg'}">${money(r.profit, true)}</td></tr>`).join('')}</table></div>
      <p class="note">본사 판매 법인을 함께 써서 따로 진출비가 없습니다. 생산 한도는 국내 판매와 나눠 쓰고, 관세·운송비가 붙습니다(현지 공장은 본사 차만 만듭니다). 권역 판매 상한은 본사와 같은 비율입니다.</p></div>`;
  }
  function subStrategyCard(d: Q.SubDetail): string {
    const s = game!.state, list = d.brand ? d.strategies : d.strategies.filter((x) => (SUBS.business as readonly string[]).includes(x.id));
    const txt = (k: SubStrategy) => d.brand ? { desc: SUB_DATA.strategies[k], gain: SUB_DATA.gain[k], cost: SUB_DATA.cost[k] } : SUB_DATA.biz[k];
    const card = (x: Q.SubStrategyChoice) => { const t = txt(x.id); return `<button class="opt sub-st${x.ok ? '' : ' locked'}" data-act="subStrat" data-id="${d.id}" data-v="${x.id}" aria-pressed="${x.current}" ${x.ok && !x.current ? '' : x.current ? '' : 'disabled'}><b>${esc(x.name)}${x.current ? ' <i class="sub-now">지금</i>' : ''}</b><small>${esc(t.desc)}</small>${x.ok ? `<small class="pos">얻는 것: ${esc(t.gain)}</small><small class="neg">치르는 것: ${esc(t.cost)}</small>` : `<small class="need">${esc(x.reason ?? '')}</small>`}</button>`; };
    const tr = d.transition ? `<div class="build sub-tr"><p class="lbl">전환 중${ib('term:전환 기간')} · ${esc(d.transition.from.map((f) => f.name).join('·'))} → ${esc(d.strategyName)}</p><div class="prog"><u style="width:${(d.transition.progress * 100).toFixed(1)}%"></u></div><p class="hint">${d.transition.monthsLeft}개월 남았습니다. 전환 기간 동안 효과가 서서히 바뀝니다.</p></div>` : '';
    const rv = d.rival ? `<p class="lbl" style="margin-top:12px">상대 경쟁사</p><div class="row sub-rv"><button class="btn" data-act="subRival" data-id="${d.id}" data-v="" aria-pressed="${!d.rival.chosen}">자동(가장 큰 경쟁사)</button>${s.rivals.map((r) => `<button class="btn" data-act="subRival" data-id="${d.id}" data-v="${r.id}" aria-pressed="${d.rival!.chosen && d.rival!.id === r.id}">${esc(r.name)}</button>`).join('')}</div>
      <p class="hint" style="margin-top:6px">지금 상대: <b>${esc(d.rival.name)}</b> · 그 회사의 주력 차급(맡은 영역 안): <b>${d.rival.bodies.map((b) => bodyById(b).name).join('·') || '없음'}</b></p>` : '';
    return `<div class="card sub-strat"><p class="lbl">전략 지시</p><h2>지금 전략: ${esc(d.strategyName)}</h2>${tr}<div class="opts sub-opts">${list.map(card).join('')}</div>${rv}
      <p class="note">전략을 바꾸면 ${SUBS.switchMonths}개월에 걸쳐 효과가 새 전략으로 옮겨 갑니다. 모델 수·세대교체 같은 행동은 바로 새 전략을 따릅니다. 경쟁사 대응의 상대만 바꾸면 전환 기간이 없습니다.</p></div>`;
  }
  function subSettingsCard(d: Q.SubDetail): string {
    const s = game!.state, area = d.brand ? `<p class="lbl">맡을 영역 · 차급</p><div class="row sub-bodies">${d.bodyChoices.map((b) => { const on = d.bodies.includes(b), ready = d.areaReady.includes(b); return `<button class="btn" data-act="subBody" data-id="${d.id}" data-v="${b}" aria-pressed="${on}">${bodyById(b).name}${ready ? '' : ' <small>연구 전</small>'}</button>`; }).join('')}</div>
      <p class="lbl" style="margin-top:10px">고객층</p><div class="seg sub-segs">${d.segmentChoices.map((g) => `<button data-act="subSeg" data-id="${d.id}" data-v="${g}" aria-pressed="${d.segment === g}">${esc(segmentById(g).name)}</button>`).join('')}</div>
      <p class="note">영역에서 뺀 차급의 모델은 이번 달 말에 단종합니다. 본사가 연구하지 않은 차급은 영역에 넣어도 모델을 내지 않습니다.</p><hr>` : '';
    const capAfter = (a: number) => d.brand ? ` <small>생산 한도 ${num(Math.floor((d.capital + a) / SUBS.capPerCar))}대 · 모델 상한 ${Math.max(1, Math.min(d.areaReady.length, Math.floor((d.capital + a) / SUBS.capitalPerModel)))}개</small>` : '';
    const inv = [5000000, 10000000, 30000000].map((a) => `<button class="btn sub-inv" data-act="subInvest" data-id="${d.id}" data-v="${a}" ${s.cash >= a ? '' : 'disabled'}>${money(a)} 투자${capAfter(a)}</button>`).join('');
    const share = d.brand ? `<hr><p class="lbl">공유 범위${ib('term:공유 범위')}</p><div class="seg sub-share">${Q.SHARE_NAMES.map((n, i) => { const f = SUBS.shareFx[i]; return `<button data-act="subShare" data-id="${d.id}" data-v="${i}" aria-pressed="${d.share === i}">${n}<small>평론 ${f.a > 0 ? '+' : f.a < 0 ? '−' : '±'}${Math.abs(f.a * 10).toFixed(1)}</small><small>개발비 ×${f.dev} · 원가 ×${f.cost}</small></button>`; }).join('')}</div><p class="note">원가·개발비는 바로 바뀌고, 모델 세기(평론)는 다음 세대부터 바뀝니다.</p>` : '';
    return `<div class="card sub-set">${area}<p class="lbl">배당 비율${ib('term:배당')}</p><div class="row sub-div"><button class="btn" data-act="subDivi" data-id="${d.id}" data-v="${Math.max(0, d.dividend - 10)}" ${d.dividend > 0 ? '' : 'disabled'} aria-label="배당 비율 10%p 내리기">−10</button><b class="sub-divv">${d.dividend}%</b><button class="btn" data-act="subDivi" data-id="${d.id}" data-v="${Math.min(100, d.dividend + 10)}" ${d.dividend < 100 ? '' : 'disabled'} aria-label="배당 비율 10%p 올리기">+10</button></div>
      <p class="hint" style="margin-top:6px">실제 배당률 <b>${Math.round(d.payout * 100)}%</b>(전략의 배당 배수를 곱한 값). 나머지 이익은 자회사 자본으로 남아 생산 한도와 모델 수를 늘립니다.</p><hr>
      <p class="lbl">추가 투자</p><div class="sub-invs">${inv}</div><p class="note">투자한 돈은 자회사 자본이 되어 본사 현금으로 돌아오지 않습니다(매각하면 자본의 ${Math.round(SUBS.sellShare * 100)}%). ${d.brand ? '본사가 넣은 돈이 설립비의 두 배가 될 때마다 새 모델이 조금 더 셉니다.' : '자본이 클수록 본사에 주는 효과와 이익이 커집니다(설립비의 9배에서 최대).'}</p>${share}</div>`;
  }
  function subPresidentCard(d: Q.SubDetail): string {
    const s = game!.state, p = d.president;
    const pick = subPick === 'pres' ? `<div class="exec-pick">${[...s.staff].sort((a, b) => b.ability - a.ability || a.id - b.id).slice(0, 8).map((x) => `<button class="opt" data-act="subPresSet" data-id="${d.id}" data-v="${x.id}"><b>${esc(x.name)}</b><small>${ROLE_NAME[x.role]} · 능력 ${x.ability}</small>${x.projectId !== null ? `<small class="neg">「${esc(s.projects.find((q) => q.id === x.projectId)?.name ?? '')}」 개발 중 · 임명하면 빠집니다</small>` : ''}</button>`).join('') || '<p class="hint">임명할 직원이 없습니다.</p>'}</div>` : '';
    return `<div class="card sub-pres"><p class="lbl">사장</p>${p ? `<h2>${esc(p.name)}<small>${ROLE_NAME[p.role]} 출신 · 능력 ${p.ability}</small></h2>` : '<h2>사장 없음</h2><p class="hint">사장이 없어도 운영되지만 새 모델이 약하고 원가가 높습니다(능력 25인 사장과 같습니다).</p>'}
      <div class="row" style="margin-top:8px"><button class="btn ink" data-act="subPresPick" aria-pressed="${subPick === 'pres'}">${p ? '다른 직원으로 바꾸기' : '직원 임명'}</button>${p ? `<button class="btn danger" data-act="subPresSet" data-id="${d.id}" data-v="">해임 · 원래 직무로 복귀</button>` : ''}</div>${pick}
      <p class="note">사장이 된 직원은 본사 직원 목록(정원)에서 빠지고 개발·연구를 하지 않습니다. 월급에 수당 ${money(SUBS.presAllowance)}을 더해 자회사가 냅니다. 능력이 높을수록 새 모델이 세고 원가가 낮습니다${d.brand ? '' : '(사업 자회사는 규모가 커집니다)'}.</p></div>`;
  }
  function subLineupCard(d: Q.SubDetail): string {
    const free = d.areaReady.filter((b) => !d.models.some((m) => m.body === b));
    const row = (v: Q.SubModelView) => `<details class="rv-model"><summary><span class="g-th">${thumb(subLook(v), -0.65, 160, 100)}</span><span class="rv-n"><b>${esc(v.name)}</b><small>${v.bodyName} · ${v.number}세대 · ${v.year}년 출시${v.ev ? ' · 전기차' : ''}${v.keep ? ' · 본사 지시' : ''}</small></span><span class="rv-c">추정 평론 <b>${score(v.critic)}</b>${v.awards.length ? ' <small class="aw-s">수상</small>' : ''}<br>${num(v.price)}만원 · 점유 약 ${Math.round(v.share * 100)}% · 지난달 ${num(v.sold)}대</span></summary>
      <div class="row sub-mact"><button class="btn" data-act="subRenameOpen" data-id="${d.id}" data-k="${v.body}">이름 변경</button><button class="btn danger" data-act="subDrop" data-id="${d.id}" data-k="${v.body}">단종</button></div></details>`;
    const add = subPick === 'add' ? `<div class="row sub-add">${free.map((b) => `<button class="btn" data-act="subAdd" data-id="${d.id}" data-v="${b}">${bodyById(b).name}</button>`).join('') || '<p class="hint">새 모델을 낼 수 있는 차급이 없습니다. 맡을 영역에 차급을 넣거나 본사가 차급을 연구해야 합니다.</p>'}</div>` : '';
    const cw = d.capWhy, capHow = !cw ? '' : cw.capital <= cw.bodies ? `추가 투자로 자본 ${money(SUBS.capitalPerModel)}마다 1개씩 늘어납니다.` : cw.locked.length ? `본사에서 ${cw.locked.map((b) => bodyById(b).name).join('·')}${josa(bodyById(cw.locked.at(-1)!).name, '을/를')} 연구하면 늘어납니다.` : '맡을 영역에 차급을 더 넣으면 늘어납니다.';
    const rich = !!cw && cw.capital >= cw.bodies * 2 + 2; // 7.9.0 자본 기준이 차급 기준보다 훨씬 크면 숫자("자본 기준 1094개") 대신 말로
    const capLine = !cw ? '' : rich ? `<p class="hint sub-capwhy">모델 상한 ${d.modelCap}개: 차급 기준(맡은 ${cw.area}개 중 본사가 연 것)${ib('term:모델 상한')}. 자본은 충분합니다. ${capHow}</p>`
      : `<p class="hint sub-capwhy">모델 상한 ${d.modelCap}개: 자본 기준 ${cw.capital}개 · 차급 기준 ${cw.bodies}개(맡은 ${cw.area}개 중 본사가 연 것) 가운데 작은 값${ib('term:모델 상한')}. ${capHow}</p>`;
    return `<div class="card sub-lineup"><h3>라인업 <small class="hint">모델 ${d.models.length}/${d.modelCap}개</small></h3>${capLine}${d.models.length ? `<div class="rv-list">${d.models.map(row).join('')}</div>` : '<p class="hint">아직 모델이 없습니다. 첫 모델은 설립한 달 말에 나옵니다.</p>'}
      <div class="row" style="margin-top:10px"><button class="btn ink" data-act="subAddPick" aria-pressed="${subPick === 'add'}" ${d.models.length < d.modelCap ? '' : 'disabled'}>모델 추가</button></div>${d.models.length >= d.modelCap ? `<p class="note why">모델 상한에 닿아 더 둘 수 없습니다. ${capHow}</p>` : ''}${add}
      <p class="note">모델을 누르면 이름 변경·단종을 할 수 있습니다. 추가를 지시한 모델은 전략이 줄이지 않고, 단종을 지시한 차급에는 전략이 다시 내지 않습니다(추가 지시로 풀립니다). 추정 평론${ib('term:추정 평론')}은 경쟁 모델과 같은 방식으로 어림한 값입니다.</p></div>`;
  }
  function subResultCard(d: Q.SubDetail): string {
    const s = game!.state, L = d.lastMonth, Y = d.last12, T = d.total;
    const can = d.cannibal.length ? `<table class="tbl" style="margin-top:6px"><tr><th>본사 차</th><th class="r">줄어든 한 달 수요</th><th class="r">비율</th></tr>${d.cannibal.map((c) => { const g = Q.generationById(s, c.generationId); return `<tr><td>${g ? esc(nameOf(g)) : '—'} <small class="hint">${bodyById(c.body).name}</small></td><td class="r">${c.lost < 1 ? '1대 미만' : `약 ${c.lost >= 10 ? num(Math.round(c.lost)) : c.lost.toFixed(1)}대`}</td><td class="r">${(c.share * 100).toFixed(1)}%</td></tr>`; }).join('')}</table>` : '<p class="hint">같은 차급에서 겹치는 본사 차가 없습니다.</p>';
    return `<div class="cols"><div class="card sub-res"><h3>실적</h3>
      ${L ? `<p class="lbl">지난달</p><div class="kpis">${d.brand ? kpi('판매', `${num(L.sold)}<span>대</span>`) : ''}${kpi('매출', money(L.revenue))}${kpi('이익', money(L.profit, true), L.profit >= 0 ? 'pos' : 'neg')}${kpi('배당', money(L.dividend))}</div>` : '<p class="hint">아직 결산한 달이 없습니다.</p>'}
      <p class="lbl" style="margin-top:10px">최근 ${Y.months}개월</p><div class="kpis">${d.brand ? kpi('판매', `${num(Y.sold)}<span>대</span>`) : ''}${kpi('매출', money(Y.revenue))}${kpi('이익', money(Y.profit, true), Y.profit >= 0 ? 'pos' : 'neg')}${kpi('배당', money(Y.dividend))}</div>
      <p class="lbl" style="margin-top:10px">설립 뒤 누적</p><div class="kpis">${kpi('본사 투자', money(T.invested))}${kpi('이익', money(T.profit, true), T.profit >= 0 ? 'pos' : 'neg')}${kpi('배당', money(T.dividend))}${T.hqRep ? kpi('본사 평판', `+${T.hqRep.toFixed(1)}`, 'pos') : ''}</div>
      ${d.brand ? `<p class="lbl" style="margin-top:12px">자기 잠식${ib('term:자기 잠식')}</p>${can}` : ''}</div>
      <div class="card sub-rep"><h3>분기 보고 <small class="hint">최근 ${d.reports.length}건</small></h3>${d.reports.length ? `<ul class="sub-reports">${d.reports.map((r) => `<li><small>${yearOf(r.week)}년 ${(monthOf(r.week) % config.time.monthsPerYear) + 1}월</small>${esc(r.text)}</li>`).join('')}</ul>` : '<p class="hint">아직 보고가 없습니다. 분기마다 전략에 따른 행동과 실적을 보고합니다.</p>'}</div></div>`;
  }
  function showSubFound(): void {
    const s = game!.state, info = Q.subsInfo(s), f = info.found.find((x) => x.kind === foundKind) ?? info.found[0], brand = f.kind === 'premium' || f.kind === 'value';
    const prevName = ($<HTMLInputElement>('#sub-name')?.dataset.kind === f.kind ? $<HTMLInputElement>('#sub-name')?.value : null) ?? f.defaultName;
    if (!foundColor) foundColor = f.color;
    const kinds = info.found.map((x) => `<button class="opt" data-act="subFoundKind" data-v="${x.kind}" aria-pressed="${x.kind === f.kind}"><b>${esc(x.name)}</b><small>${esc(x.desc)}</small><small>평판 ${x.rep} 이상 · 본사 ${SUBS.hqMin}등급부터</small>${x.ok ? '' : `<small class="need">${esc(x.reason ?? '')}</small>`}<span class="cost">설립비 ${money(x.cost)}</span></button>`).join('');
    const colors = [...new Set([f.color, ...LOGO_BG.filter((c) => !['#ffffff', '#efeae0'].includes(c))])].map((c) => `<button class="lg-c" data-act="subColor" data-v="${c}" aria-pressed="${foundColor === c}" aria-label="${c}"><i style="background:${c}"></i></button>`).join('');
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="sub-found"><div class="eyebrow"><i></i>회사 · 자회사 설립</div><h2>자회사 설립 <small class="hint">${info.used}/${info.max}곳</small></h2>
      <div class="opts sub-kinds">${kinds}</div>
      <label class="lbl" for="sub-name" style="margin-top:12px">이름</label><input class="namein" id="sub-name" data-kind="${f.kind}" type="text" maxlength="${config.nameMax}" value="${esc(prevName)}" autocomplete="off">
      ${brand ? `<p class="lbl" style="margin-top:12px">로고 색</p><div class="lg-sw">${colors}</div>` : ''}
      ${f.ok ? '' : `<div class="badbox" style="margin-top:10px">${esc(f.reason ?? '')}</div>`}
      <div class="row" style="margin-top:12px"><button class="btn ink" data-act="subFoundDo" ${f.ok ? '' : 'disabled'}>${esc(f.name)} 설립 · ${money(f.cost)}</button><button class="btn" data-act="closeSheet">닫기</button></div>
      <p class="note">설립비는 현금에서 바로 나가고 장부에 '자회사 투자'로 적습니다. 처음 전략은 ${brand ? '성장 중심' : '안정 유지'}, 배당 비율 ${SUBS.defaultSub.dividend}%이며 설립 뒤 바꿀 수 있습니다.</p></div>`;
    openSheet(); renderTop();
  }
  function showSubRename(id: number, body: string): void {
    const d = Q.subDetail(game!.state, id), m = d?.models.find((x) => x.body === body); if (!d || !m) return;
    sheetBody.innerHTML = `<div class="rename-sheet"><div class="eyebrow"><i></i>${esc(d.name)} · 이름 변경</div><h2>「${esc(m.name)}」 이름 바꾸기</h2><p class="hint">${m.bodyName} · ${m.number}세대. 지난 뉴스와 보고의 문장은 바뀌지 않습니다.</p>
      <label class="lbl" for="sub-rn">새 이름</label><input class="namein" id="sub-rn" type="text" maxlength="${config.nameMax}" value="${esc(m.name)}" autocomplete="off">
      <div class="row" style="margin-top:12px"><button class="btn ink" data-act="subRenameDo" data-id="${id}" data-k="${body}">이름 바꾸기</button><button class="btn" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(); renderTop();
    const inp = $<HTMLInputElement>('#sub-rn'); inp?.focus(); inp?.select();
  }

  // ---------- 3.1.0 자회사 직접 운영·운영 전환 ----------
  const HOW_NAME: Record<string, string> = { plan: '직접 기획', order: '제작 지시', badge: '본사 차 배지' };
  const CHARS: [SubCharacter, string, string][] = [['luxury', '고급', '디자인·품질 중심'], ['sport', '스포츠', '성능·디자인 중심'], ['value', '실속', '연비·실용 중심']];
  const BANDS: [PriceBand, string, string][] = [['low', '낮게', '동력 1등급·낮은 예산·가격 ×0.9'], ['mid', '보통', '동력 2등급·보통 예산'], ['high', '높게', '동력 3등급·높은 예산·가격 ×1.1']];
  /** 지금 운영 전환 중인 자회사(없어졌으면 본사로) */
  const curSub = (): Subsidiary | null => { if (subView === null || !game) return null; const x = game.state.subs?.find((y) => y.id === subView); if (!x) subView = null; return x ?? null; };
  const isBrandK = (k: SubKind) => k === 'premium' || k === 'value' || k === 'acquired';
  /** 운영 전환: 화면이 그 자회사 것으로 바뀐다(UI 상태일 뿐, 저장하지 않는다) */
  function openSub(id: number, sc: Screen = 'company'): void {
    const x = game?.state.subs?.find((y) => y.id === id); if (!x) return;
    subView = id; subCar = ''; garageSub = null; subPick = ''; go(isBrandK(x.kind) ? sc : sc === 'records' ? 'records' : 'company');
  }
  function closeSub(): void { const id = subView; subView = null; subCar = ''; subSel = id; coTab = 'sub'; go('company'); }
  /** 자회사 화면 위 띠: 다른 자회사로 바로 전환 */
  function subBar(x: Subsidiary): string {
    const others = (game!.state.subs ?? []).filter((y) => y.id !== x.id);
    return `<div class="sub-bar"><span class="sub-bar-t">${subMark(x.name, x.color, 22)}<b>${esc(x.name)}</b><small>${esc(SUBS.kinds[x.kind].name)} · ${isBrandK(x.kind) ? (Q.isDirect(x) ? '직접 운영' : '전반 위임') : '전반 위임'}</small></span>${others.length ? `<span class="sub-bar-o"><small>다른 자회사</small>${others.map((y) => `<button class="btn" data-act="subOpen" data-id="${y.id}">${subMark(y.name, y.color, 18)}${esc(y.name)}</button>`).join('')}</span>` : ''}</div>`;
  }
  /** 자회사 차고(운영 전환 화면, 본사 차고에서 자회사 차 보기): 모델 목록·고른 모델의 3D·능력치·평론·가격 */
  function subGarageView(id: number, fromHq = false): View {
    const s = game!.state, x = s.subs!.find((y) => y.id === id)!, d = Q.subDetail(s, id)!, direct = d.mode === 'direct';
    const back = fromHq ? '<div class="row"><button class="btn" data-act="gsubBack">← 본사 차고</button></div>' : '';
    if (!d.models.length) return { ov: `<div class="ov empty"><div><h3>${esc(d.name)} 차고가 비어 있습니다</h3><p>${d.orders.length ? `개발 중인 차가 ${d.orders.length}대 있습니다.` : direct ? '개발 탭에서 신차를 기획하거나 제작을 지시하세요.' : '전략에 따라 이번 달 말에 첫 모델이 나옵니다.'}</p></div></div>`, panel: (fromHq ? back : subBar(x)) + `<div class="card"><p class="hint">아직 판매 중인 모델이 없습니다.</p></div>`, look: null };
    const v = d.models.find((m) => m.body === (fromHq ? garageSub?.body : subCar)) ?? d.models[0];
    if (fromHq) garageSub = { id, body: v.body }; else subCar = v.body;
    const list = d.models.map((m) => `<button class="gsr sub-car" data-act="${fromHq ? 'gsubOpen' : 'subCarSel'}" data-id="${id}" data-k="${m.body}" aria-pressed="${m.body === v.body}"><span class="g-th">${thumb(subLook(m), -0.65, 160, 100)}</span><span class="g-name"><b>${esc(m.name)}</b><small>${m.bodyName} · ${m.number}세대 · ${esc(m.how ? HOW_NAME[m.how] : '자체 개발')}</small></span><span>평론 ${score(m.critic)}${m.awards.length ? '<small class="aw-s">수상</small>' : ''}</span><span>지난달 ${num(m.sold)}대</span></button>`).join('');
    const crit = v.reviews ? `<p class="lbl" style="margin-top:12px">평론가 4명</p><div class="kpis">${config.critics.list.map((c, i) => kpi(esc(c.name), score(v.reviews![i] ?? 0))).join('')}</div>` : `<p class="note">이 모델은 자회사가 전략에 따라 스스로 개발했습니다. 평론은 추정 평론${ib('term:추정 평론')}입니다.</p>`;
    const pct = v.pricePct ?? null, step = (dv: number) => Math.min(SUBS.modelPrice.max, Math.max(SUBS.modelPrice.min, (pct ?? Math.round(v.price / Math.max(1, v.stdPrice) * 100)) + dv));
    const price = direct && !fromHq ? `<hr><div class="price-card"><p class="lbl">가격 · 브랜드 기준 가격 ${num(v.stdPrice)}만원</p><div class="row sub-px"><button class="btn" data-act="subPrice" data-id="${id}" data-k="${v.body}" data-v="${step(-5)}">−5%</button><b class="sub-divv">${pct === null ? '전략대로' : `${pct}%`}</b><button class="btn" data-act="subPrice" data-id="${id}" data-k="${v.body}" data-v="${step(5)}">+5%</button><button class="btn" data-act="subPrice" data-id="${id}" data-k="${v.body}" data-v="" ${pct === null ? 'disabled' : ''}>전략대로</button></div>
      <p class="note">가격은 브랜드 기준 가격의 ${SUBS.modelPrice.min}~${SUBS.modelPrice.max}%로 정합니다. 비싸게 받으면 대당 이익이 늘고 판매가 줄어듭니다. 정하지 않으면 전략이 정합니다.</p></div>` : '';
    const acts = fromHq ? `<button class="btn ink" data-act="subOpen" data-id="${id}" data-v="garage" style="width:100%;margin-top:10px">${esc(d.name)} 운영 전환</button>` : `<div class="row sub-mact" style="margin-top:10px"><button class="btn" data-act="subRenameOpen" data-id="${id}" data-k="${v.body}">이름 변경</button><button class="btn danger" data-act="subDrop" data-id="${id}" data-k="${v.body}">단종</button></div>`;
    const card = `<div class="card sub-car-card"><p class="lbl"><i class="sub-own">${fromHq ? '내 자회사' : esc(v.how ? HOW_NAME[v.how] : '자체 개발')}</i> ${esc(d.name)}</p><h2>${esc(v.name)} <small class="hint">${v.bodyName} · ${v.number}세대 · ${v.year}년</small></h2>${v.fromName ? `<p class="hint">본사 「${esc(v.fromName)}」의 배지 모델${ib('term:배지 모델')}</p>` : ''}
      ${statBars(v.grades)}<div class="kpis" style="margin-top:10px">${kpi('평론', score(v.critic))}${kpi('가격', `${num(v.price)}<span>만원</span>`)}${kpi('대당 원가', `${num(v.unitCost)}<span>만원</span>`)}${kpi('지난달 판매', `${num(v.sold)}<span>대</span>`)}${kpi('차급 점유', `${Math.round(v.share * 100)}<span>%</span>`)}${kpi('다음 세대교체', v.cycleLeft ? `${v.cycleLeft}<span>개월 뒤</span>` : '이번 달')}</div>
      ${v.awards.length ? `<p class="hint aw-line" style="margin-top:8px"><b>수상${ib('term:시상식')}</b> ${v.awards.map(esc).join(' · ')}${v.awardLeft ? ` <small>(판매 +${Math.round(config.rivalry.awards.salesBoost * 100)}%, ${v.awardLeft}개월 남음)</small>` : ''}</p>` : ''}
      ${crit}${price}${acts}</div>`;
    const ovh = ovTop(`${esc(d.name)} 차고 · ${fromHq ? '내 자회사' : esc(SUBS.kinds[x.kind].name)}`, `${esc(v.name)}<small>${v.number}세대</small>`, specLine(v.body, v.powertrain, v.tier, v.segment)) + ovScore('평론', v.critic) + ovHint;
    if (!fromHq) { // 5.5.1 운영 전환: 본사 차 탭과 같은 짜임(왼쪽 목록 + 무대 + 수치 띠 + 오른쪽 상세·행동 단추)
      isShow = true;
      const sh = `<div class="ov tl show-h"><div class="eyebrow"><i></i>${esc(d.name)} · ${esc(SUBS.kinds[x.kind].name)} · ${v.number}세대 · ${v.year}년 출시</div><div class="model">${esc(v.name)}</div><div class="spec">${esc(specLine(v.body, v.powertrain, v.tier, v.segment))}</div></div>
        <aside class="ov show-k" aria-label="이 차의 수치"><div class="sk-rv"><b>${score(v.critic)}</b><small>평론</small></div><div class="sk-g"><div><small>지난달</small><b>${num(v.sold)}대</b></div><div><small>대당 원가</small><b>${num(v.unitCost)}만원</b></div><div><small>차급 점유</small><b>${Math.round(v.share * 100)}%</b></div><div><small>가격</small><b>${num(v.price)}만원</b></div></div></aside>
        <div class="ov show-a" role="group" aria-label="이 차로 할 일"><button class="sa-main" data-act="devTab">개발 현황</button>${direct ? '<button data-act="carJump" data-v="price">가격</button>' : `<button data-act="subOpen" data-id="${id}" data-v="company">전략 지시</button>`}<button data-act="subRenameOpen" data-id="${id}" data-k="${v.body}">이름 변경</button><button data-act="subDrop" data-id="${id}" data-k="${v.body}">단종</button></div>`;
      const keys = `<div class="key"><small>지난달 판매</small><b>${num(v.sold)}<span>대</span></b></div><div class="key"><small>가격</small><b>${num(v.price)}<span>만원</span></b></div><div class="key"><small>대당 원가</small><b>${num(v.unitCost)}<span>만원</span></b></div><div class="key"><small>차급 점유</small><b>${Math.round(v.share * 100)}<span>%</span></b></div>`;
      return { ov: sh, panel: subBar(x) + card, look: subLook(v), keys };
    }
    return { ov: ovh, panel: back + `<div class="card gsec"><h3>${esc(d.name)} 모델 ${d.models.length}대</h3>${list}</div>` + card, look: subLook(v) };
  }
  /** 개발 중인 차와 새 차 내기(본사 자회사 상세·운영 전환의 개발 탭 공통) */
  function subWorkCard(d: Q.SubDetail): string {
    if (!d.brand) return '';
    const direct = d.mode === 'direct', inSub = subView === d.id;
    const ords = d.orders.length ? `<div class="sub-orders">${d.orders.map((o) => `<div class="sub-ord"><div><b>${esc(o.name || `${o.bodyName} 신차`)}</b><small>${o.bodyName} · ${HOW_NAME[o.how]}${o.character ? ` · ${o.character}·가격 ${o.band}` : ''}${o.replaces ? ` · 「${esc(o.replaces)}」 다음 세대` : ''}</small></div><div class="prog"><u style="width:${(((o.months - o.monthsLeft) / Math.max(1, o.months)) * 100).toFixed(1)}%"></u></div><span class="sub-ord-m">개발 중 · ${o.monthsLeft ? `${o.monthsLeft}개월 남음` : '이번 달 말 출시'}</span><button class="btn" data-act="subCancelOrd" data-id="${d.id}" data-v="${o.id}">취소</button></div>`).join('')}</div>` : '<p class="hint">개발 중인 차가 없습니다.</p>';
    return `<div class="card sub-work"><h3>개발 <small class="hint">자본 중 쓸 수 있는 돈 ${money(d.funds)} · 가상 개발팀 ${SUBS.team.roles.length}명, 능력 ${d.team}</small></h3>${ords}
      <div class="row sub-new" style="margin-top:10px"><button class="btn ink" data-act="subPlanNew" data-id="${d.id}" ${direct ? '' : 'disabled'}>신차 기획</button><button class="btn" data-act="subOrderOpen" data-id="${d.id}">제작 지시${ib('term:제작 지시')}</button><button class="btn" data-act="subBadgeOpen" data-id="${d.id}">본사 차 배지${ib('term:배지 모델')}</button></div>
      ${direct ? '' : `<p class="note why">신차를 직접 기획하려면 직접 운영${ib('term:직접 운영')}으로 바꾸세요. 제작 지시와 배지는 전반 위임에서도 쓸 수 있습니다.</p>`}
      <p class="note">개발비는 자회사 자본에서 그달 비용으로 나가고, 개발 기간이 지나면 그달 말에 출시합니다. 같은 차급에 모델이 있으면 그 다음 세대가 됩니다. 자본이 모자라면 본사에서 추가 투자하세요.${inSub ? '' : ' 신차 기획은 운영 전환 화면에서 합니다.'} 취소해도 낸 개발비는 돌아오지 않습니다.</p></div>`;
  }
  /** 운영 방식 카드 */
  function subModeCard(d: Q.SubDetail): string {
    const go2 = subView === d.id ? '' : `<button class="btn ink" data-act="subOpen" data-id="${d.id}" style="width:100%;margin-top:8px">운영 전환 · ${esc(d.name)} 화면으로</button>`;
    if (!d.brand) return `<div class="card sub-mode"><p class="lbl">운영 방식</p><h2>전반 위임${ib('term:전반 위임')}</h2><p class="hint">부품 회사·할부 금융은 전반 위임으로만 운영합니다.</p>${go2}</div>`;
    const direct = d.mode === 'direct';
    return `<div class="card sub-mode"><p class="lbl">운영 방식</p><div class="seg sub-modes"><button data-act="subMode" data-id="${d.id}" data-v="delegate" aria-pressed="${!direct}">전반 위임${ib('term:전반 위임')}<small>전략이 모델 수·세대교체·가격을 정함</small></button><button data-act="subMode" data-id="${d.id}" data-v="direct" aria-pressed="${direct}">직접 운영${ib('term:직접 운영')}<small>신차 기획·가격·단종을 직접</small></button></div>
      <p class="note">${direct ? '직접 운영 중에는 자회사가 스스로 모델을 늘리거나 줄이지 않습니다. 손대지 않은 차는 전략 주기에 맞춰 세대교체하고, 가격을 정하지 않은 차는 전략이 가격을 정합니다.' : '전략이 모델을 늘리거나 줄입니다. 직접 운영으로 바꾸면 그때부터 모델 수를 본사가 정합니다.'}</p>${go2}</div>`;
  }
  /** 연간 목표 카드 */
  function subTargetCard(d: Q.SubDetail): string {
    const t = d.target, unit = (k: 'sold' | 'profit', v: number) => (k === 'sold' ? `${num(v)}대` : money(v, true));
    const last = d.last12, kind = d.brand ? tgtKind : 'profit', guess = kind === 'sold' ? Math.max(100, Math.round(last.sold * 1.1 / 100) * 100) : Math.max(10000, Math.round(last.profit * 1.1 / 10000) * 10000);
    const cur = t ? `<p class="hint">${t.year}년 목표 <b>${t.kind === 'sold' ? '판매' : '이익'} ${unit(t.kind, t.value)}</b> · 지금까지 ${unit(t.kind, t.progress)}(${Math.round(Math.min(1, Math.max(0, t.progress / t.value)) * 100)}%)</p><div class="prog"><u style="width:${(Math.min(1, Math.max(0, t.progress / t.value)) * 100).toFixed(1)}%"></u></div>` : '<p class="hint">정한 목표가 없습니다.</p>';
    return `<div class="card sub-target"><p class="lbl">연간 목표${ib('term:자회사 목표')}</p>${cur}
      ${d.brand ? `<div class="seg" style="margin-top:8px"><button data-act="tgtKind" data-v="sold" aria-pressed="${kind === 'sold'}">판매 대수</button><button data-act="tgtKind" data-v="profit" aria-pressed="${kind === 'profit'}">이익</button></div>` : ''}
      <div class="row" style="margin-top:8px"><input class="namein sub-tgt-in" id="sub-tgt" type="number" min="1" step="${kind === 'sold' ? 100 : 10000}" value="${guess}" aria-label="목표 값(${kind === 'sold' ? '대' : '만원'})"><span class="hint">${kind === 'sold' ? '대' : '만원'}</span><button class="btn ink" data-act="tgtSet" data-id="${d.id}" data-v="${kind}">목표 정하기</button>${t ? `<button class="btn" data-act="tgtClear" data-id="${d.id}">지우기</button>` : ''}</div>
      <p class="note">최근 12개월 ${d.brand ? `판매 ${num(last.sold)}대, ` : ''}이익 ${money(last.profit, true)}. 12월 결산에서 목표를 이루면 브랜드 평판 +${SUBS.target.subRep}, 본사 평판 +${SUBS.target.hqRep}입니다. 못 미쳐도 벌칙은 없습니다.</p></div>`;
  }
  /** 운영 전환의 개발 탭 */
  function subDevView(id: number): View {
    const s = game!.state, x = s.subs!.find((y) => y.id === id)!, d = Q.subDetail(s, id)!;
    const draftCard2 = draft?.subId === id ? `<div class="card"><p class="lbl">기획 중</p><h2>${esc(draft.name.trim() || '이름 없음')}</h2><button class="go" data-act="tab" data-v="plan">기획 이어 하기</button></div>` : '';
    return { ov: '', panel: subBar(x) + draftCard2 + subWorkCard(d) + subModeCard(d), look: undefined };
  }
  /** 운영 전환의 기록 탭: 분기 보고와 이 자회사의 뉴스 */
  function subRecordsView(id: number): View {
    const s = game!.state, x = s.subs!.find((y) => y.id === id)!, d = Q.subDetail(s, id)!;
    const news = s.events.news.filter((n) => n.category === 'sub' && n.text.includes(`「${x.name}」`) && !n.text.startsWith('[')).slice(-30).reverse();
    const L = d.lastMonth, Y = d.last12, fhead = `<div class="card tab-head sub-fhead"><p class="th-line">${esc(x.name)} 재무${L ? ` · 지난달 이익 <b class="${L.profit >= 0 ? 'pos' : 'neg'}">${money(L.profit, true)}</b>` : ''}</p><div class="kpis">${kpi('자본', money(d.capital))}${d.brand ? kpi(`최근 ${Y.months}개월 판매`, `${num(Y.sold)}<span>대</span>`) : ''}${kpi(`최근 ${Y.months}개월 이익`, money(Y.profit, true), Y.profit >= 0 ? 'pos' : 'neg')}${kpi(`최근 ${Y.months}개월 배당`, money(Y.dividend))}</div></div>`;
    // 5.5.1 운영 전환의 재무 탭: 머리 + 실적·분기 보고(그룹 탭에서 옮김) + 뉴스
    return { ov: '', panel: subBar(x) + fhead + subResultCard(d) + `<div class="card"><h3>출시·전략 뉴스 <small class="hint">최근 ${news.length}건</small></h3>${news.length ? `<ul class="sub-reports">${news.map((n) => `<li><small>${yearOf(n.week)}년 ${(monthOf(n.week) % 12) + 1}월</small>${esc(n.text)}</li>`).join('')}</ul>` : '<p class="hint">아직 뉴스가 없습니다.</p>'}</div>`, look: undefined };
  }
  /** 제작 지시 창 */
  function showSubOrder(): void {
    const s = game!.state, o = ordSet, x = o && s.subs?.find((y) => y.id === o.id); if (!o || !x) return;
    const d = Q.subDetail(s, o.id)!, bodies = d.areaReady;
    if (!bodies.includes(o.body)) o.body = bodies.find((b) => !Q.subSlotError(s, x, b)) ?? bodies[0] ?? '';
    const err0 = o.body ? Q.subSlotError(s, x, o.body) : '맡은 영역에 연구한 차급이 없습니다.';
    const pv = o.body ? Q.subPlanPreview(s, x, Q.subAutoSpec(s, x, o.body, o.character, o.band), o.plat) : null;
    const why = err0 ?? pv?.fundError ?? null;
    sheetBody.innerHTML = `<div class="sub-order"><div class="eyebrow"><i></i>${esc(x.name)} · 제작 지시${ib('term:제작 지시')}</div><h2>${esc(x.name)}에 차 만들기 지시</h2>
      <p class="lbl" style="margin-top:10px">차급</p><div class="row sub-bodies">${bodies.map((b) => { const has = d.models.find((m) => m.body === b), busy = d.orders.some((x) => x.body === b); return `<button class="btn" data-act="ordPick" data-k="body" data-v="${b}" aria-pressed="${o.body === b}" ${busy ? 'disabled' : ''}>${bodyById(b).name}${busy ? '<small>개발 중</small>' : has ? `<small>「${esc(has.name)}」 다음 세대</small>` : ''}</button>`; }).join('') || '<p class="hint">맡은 영역에 본사가 연구한 차급이 없습니다.</p>'}</div>
      <p class="lbl" style="margin-top:10px">성격</p><div class="seg">${CHARS.map(([k, n, sub]) => `<button data-act="ordPick" data-k="character" data-v="${k}" aria-pressed="${o.character === k}">${n}<small>${sub}</small></button>`).join('')}</div>
      <p class="lbl" style="margin-top:10px">가격대</p><div class="seg">${BANDS.map(([k, n, sub]) => `<button data-act="ordPick" data-k="band" data-v="${k}" aria-pressed="${o.band === k}">${n}<small>${sub}</small></button>`).join('')}</div>
      ${x.lux ? `<p class="lbl" style="margin-top:10px">플랫폼${ib('term:브랜드 플랫폼')}</p><div class="seg">${(['hq', 'own'] as const).map((p) => `<button data-act="ordPick" data-k="plat" data-v="${p}" aria-pressed="${o.plat === p}">${p === 'hq' ? '본사 공유' : '브랜드 전용'}<small>${p === 'hq' ? '지금까지와 같음' : `개발비 +${Math.round((config.lux.plat.dev - 1) * 100)}% · 원가 +${Math.round((config.lux.plat.cost - 1) * 100)}% · 격 상한↑`}</small></button>`).join('')}</div>` : ''}
      <label class="lbl" for="ord-name" style="margin-top:10px">차 이름(비우면 자회사가 정함)</label><input class="namein" id="ord-name" type="text" maxlength="${config.nameMax}" value="${esc(($<HTMLInputElement>('#ord-name')?.value) ?? '')}" autocomplete="off">
      ${pv ? `<div class="kpis" style="margin-top:12px">${kpi('예상 평론', score(pv.critic))}${kpi('개발비', money(pv.cost))}${kpi('기간', `${pv.months}<span>개월</span>`)}${kpi('쓸 수 있는 자본', money(d.funds))}</div>` : ''}
      ${why ? `<div class="badbox" style="margin-top:10px">${esc(why)}</div>` : ''}
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">닫기</button><button class="btn ink" data-act="subOrderDo" ${why ? 'disabled' : ''}>제작 지시</button></div>
      <p class="note">자회사가 공유 범위 안의 본사 기술로 사양을 짜 개발합니다. 예상 평론은 평론가의 흔들림을 뺀 값입니다.</p></div>`;
    openSheet(); renderTop();
  }
  /** 본사 차 배지 창 */
  function showSubBadge(id: number): void {
    const s = game!.state, x = s.subs?.find((y) => y.id === id); if (!x) return;
    const list = Q.badgeChoices(s, x);
    sheetBody.innerHTML = `<div class="sub-badge"><div class="eyebrow"><i></i>${esc(x.name)} · 본사 차 배지${ib('term:배지 모델')}</div><h2>본사 차를 「${esc(x.name)}」 이름으로 내기</h2>
      <p class="hint">본사가 판매 중인 차 가운데 ${esc(x.name)}${josa(x.name, '이/가')} 맡은 차급의 차만 낼 수 있습니다. 개발비 ${Math.round(SUBS.badge.costShare * 100)}%·기간 약 ${Math.round(1 / SUBS.badge.timeShare)}분의 1, 평론 −${Math.abs(SUBS.badge.critic)}점, 본사 원본의 판매가 일반 자회사 모델보다 많이 줄어듭니다.</p>
      ${list.length ? `<div class="sub-badges">${list.map((b) => { const g = Q.generationById(s, b.generationId); return `<div class="sub-bd${b.ok ? '' : ' locked'}"><span class="g-th">${g ? thumb({ ...genLook(g), color: x.color }, -0.65, 140, 88) : ''}</span><span class="g-name"><b>${esc(b.name)}</b><small>${b.bodyName} · 본사 평론 ${score(b.hqCritic)} → ${score(b.critic)}${b.replaces ? ` · 「${esc(b.replaces)}」 다음 세대` : ''}</small><small>개발비 ${money(b.cost)} · ${b.months}개월</small>${b.reason ? `<small class="need">${esc(b.reason)}</small>` : ''}</span><button class="btn ink" data-act="subBadgeDo" data-id="${id}" data-v="${b.generationId}" ${b.ok ? '' : 'disabled'}>배지 모델로 내기</button></div>`; }).join('')}</div>` : '<div class="warnbox">맡은 차급에서 본사가 판매 중인 차가 없습니다.</div>'}
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(); renderTop();
  }
  /** 자회사 신차 기획 초안: 본사 기획 화면을 그대로 쓰고 차급·고객층은 그 자회사 영역 안, 개발팀은 가상 팀 */
  function newSubDraft(id: number): Draft | null {
    const s = game!.state, x = s.subs?.find((y) => y.id === id); if (!x) return null;
    const body = Q.subDetail(s, id)!.areaReady.find((b) => !Q.subSlotError(s, x, b)); if (!body) { err(Q.subSlotError(s, x, Q.subDetail(s, id)!.areaReady[0] ?? '') ?? '새 차를 낼 수 있는 차급이 없습니다.'); return null; }
    const sp = Q.subAutoSpec(s, x, body, x.kind === 'premium' ? 'luxury' : 'value', 'mid', Q.subModelName(s, x, body));
    return { ...sp, color: x.color, nameplateId: 0, chassisSeed: Q.lookCandidates(s, 0, 'chassis')[0], faceSeed: Q.lookCandidates(s, 0, 'face', 'nextGen')[0], team: [], mode: 'sum', equipMode: 'rec', subId: id };
  }
  /** 그룹 종합(재무 화면) */
  function groupCard(): string {
    const s = game!.state, G = Q.groupSummary(s); if (!G) return '';
    const T = G.total, share = (v: number) => (T.profit > 0 ? `${Math.round((v / T.profit) * 100)}%`.replace('-', '−') : '—'), shareS = (v: number) => (T.sold > 0 ? `${Math.round((v / T.sold) * 100)}%` : '—');
    const rows = G.months.map((m) => ({ label: Q.monthLabel(m.month), short: `${(m.month % 12) + 1}월`, profit: m.profit, sold: m.sold }));
    return `<div class="card group-card"><h3>그룹 종합${ib('term:그룹 종합')} <small class="hint">본사 + 자회사 ${G.companies.length - 1}곳</small></h3>
      <div class="kpis">${kpi('최근 12개월 판매', `${num(T.sold)}<span>대</span>`)}${kpi('매출', money(T.revenue))}${kpi('이익', money(T.profit, true), T.profit >= 0 ? 'pos' : 'neg')}${kpi('지난달 이익', money(G.last.profit, true), G.last.profit >= 0 ? 'pos' : 'neg')}</div>
      <div class="tblwrap"><table class="tbl" style="margin-top:8px"><tr><th>회사</th><th class="r">판매(12개월)</th><th class="r">매출</th><th class="r">이익</th><th class="r">이익 비중</th></tr>${G.companies.map((c) => `<tr><td>${c.kind === 'hq' ? '<b>본사</b> ' : subMark(c.name, c.color, 16) + ' '}${esc(c.name)}</td><td class="r">${c.kind === 'hq' || isBrandK(c.kind) ? `${num(c.sold)}대 <small class="hint">${shareS(c.sold)}</small>` : '—'}</td><td class="r">${money(c.revenue)}</td><td class="r ${c.profit >= 0 ? 'pos' : 'neg'}">${money(c.profit, true)}</td><td class="r">${share(c.profit)}</td></tr>`).join('')}</table></div>
      <div class="pcols"><div class="pcol"><p class="lbl" style="margin-top:10px">그룹 월 이익</p>${V.barChart(rows, (r) => r.profit, '그룹 월 이익')}</div><div class="pcol"><p class="lbl" style="margin-top:10px">그룹 월 판매</p>${V.barChart(rows, (r) => r.sold, '그룹 월 판매', (v) => `${num(v)}대`, (v) => `${num(v)}대`)}</div></div>
      ${(() => { const L12 = s.ledger.slice(-12), rev = L12.reduce((a, e) => a + e.revenue, 0), ov = L12.reduce((a, e) => a + Object.values(e.world ?? {}).reduce((b, x) => b + x.revenue, 0), 0); return ov > 0 ? `<p class="hint">본사 매출 중 해외 비중(최근 12개월): <b>${Math.round((ov / rev) * 100)}%</b> · 해외 매출 ${money(ov)}</p>` : ''; })()}
      ${(() => { const ab = (s.subs ?? []).filter((x) => x.abroad).map((x) => { const v = Object.values(x.abroad!), n = v.reduce((a, y) => a + y.sold, 0), pr = v.reduce((a, y) => a + y.profit, 0), all = x.months.at(-1)?.sold ?? 0; return `${esc(x.name)} ${num(n)}대(자회사 판매의 ${all > 0 ? Math.round((n / all) * 100) : 0}%) · 이익 ${money(pr, true)}`; }); return ab.length ? `<p class="hint">자회사 해외 판매(지난달)${ib('term:자회사 해외 판매')}: ${ab.join(' / ')}</p>` : ''; })()}
      <p class="note">본사 이익에서 자회사 배당은 빼고 자회사 설립·투자는 되돌려(그룹 안에서 옮겨 간 돈) 자회사 이익과 더했습니다. 이익 비중은 그룹 이익 대비입니다.</p></div>`;
  }
  /** 본사 차고의 자회사 차(구분 표시, 누르면 무대에 3D) */
  function subCarsCard(): string {
    const s = game!.state, list = (s.subs ?? []).flatMap((x) => (Q.subDetail(s, x.id)?.models ?? []).map((m) => ({ x, m })));
    if (!list.length) return '';
    return `<div class="card gsec sub-cars"><h3>자회사 차 ${list.length}대 <small class="hint">누르면 무대에서 봅니다</small></h3>${list.map(({ x, m }) => `<button class="gsr" data-act="gsubOpen" data-id="${x.id}" data-k="${m.body}"><span class="g-th">${thumb(subLook(m), -0.65, 160, 100)}</span><span class="g-name"><b>${esc(m.name)}</b><small><i class="sub-own">내 자회사</i> ${esc(x.name)} · ${m.bodyName} · ${m.number}세대</small></span><span>평론 ${score(m.critic)}${m.awards.length ? '<small class="aw-s">수상</small>' : ''}</span><span>지난달 ${num(m.sold)}대</span><span aria-hidden="true">→</span></button>`).join('')}</div>`;
  }

  // ----- 6.4.0 그룹 › 랜드마크: 건물 6곳(조건·건설비·기간·유지비·이득), 한 번에 한 곳 공사 -----
  const landReg: Record<string, string> = {}; // 착공 전 고른 권역(해외 플래그십 전시관)
  function landTab(): string {
    const s = game!.state, I = Q.landInfo(s), seat = !!s.execs?.seats.product, b = I.rows.find((r) => r.status === 'building');
    const del = seat ? `<div class="toggle deleg"><span>랜드마크 자동 건설${ib('term:랜드마크 위임')}<small>기획 임원이 해마다 1월에 현금 여유 안에서 싼 것부터 하나씩 짓습니다.</small></span><button class="btn" data-act="execDeleg" data-role="product" data-k="autoLandmark" data-v="${I.delegated ? '0' : '1'}" aria-pressed="${I.delegated}" aria-label="랜드마크 자동 건설 ${I.delegated ? '끄기' : '켜기'}">${I.delegated ? '켜짐' : '꺼짐'}</button></div>`
      : `<p class="note">기획 임원을 두면 '랜드마크 자동 건설'을 위임할 수 있습니다(사람 › 임원)${ib('term:랜드마크 위임')}.</p>`;
    const head = `<div class="card land-head"><p class="lbl">랜드마크${ib('term:랜드마크')}</p><h2>본사와 따로 짓는 상징 건물</h2>${landStrip(I)}
      <div class="kpis">${kpi('완공', `${I.built}<span>/ ${I.rows.length}곳</span>`)}${kpi('공사 중', b ? `${esc(b.name)}` : '없음')}${kpi('월 유지비', money(I.upkeep))}${kpi('누적 공사비·유지비', money(I.spent))}</div>
      <p class="note">한 번에 한 곳을 짓습니다. 건설비는 공사 기간에 나눠 월 결산에서 냅니다. 그달 공사비를 내면 운영비 ${I.reserveMonths}개월 치가 남지 않을 때는 공사를 한 달 쉽니다${ib('term:랜드마크 현금 보호')}. 완공한 건물은 계속 남고, 이득도 계속됩니다.</p>${del}</div>`;
    return `<div class="cols land-wrap">${head}${I.rows.map((r) => landCard(r)).join('')}</div>`;
  }
  /** 랜드마크 작은 그림(로우폴리 한 덩이, 쿼터뷰). st: 완공 = 색, 공사 중 = 비계, 지을 수 있음 = 흐린 색, 잠김 = 회색 윤곽 */
  const LAND_COL: Record<string, string> = { track: '#7f9c8a', hall: '#d98f5f', tower: '#6f86a6', design: '#b98bb0', park: '#e0b84f', flagship: '#5aa0a8' };
  const LAND_BOX: Record<string, [number, number, number][]> = { // 상자들(폭, 깊이, 높이), 차례로 쌓지 않고 옆으로 놓는다
    track: [[3.2, 2.0, 0.25], [0.8, 0.8, 0.9]], hall: [[2.2, 1.6, 1.1], [1.0, 1.6, 0.6]], tower: [[1.1, 1.1, 3.2], [1.8, 1.4, 0.5]],
    design: [[1.6, 1.6, 1.4], [1.2, 1.0, 0.8]], park: [[2.6, 2.0, 0.3], [0.6, 0.6, 1.6], [0.9, 0.9, 0.7]], flagship: [[1.8, 1.8, 1.8], [0.8, 0.8, 0.5]],
  };
  function landSvg(id: string, st: string, size = 64): string {
    const pale = (hex: string) => '#' + [16, 8, 0].map((b) => Math.round(((parseInt(hex.slice(1), 16) >> b) & 255) * 0.5 + 127.5).toString(16).padStart(2, '0')).join(''); // 7.1.1 지을 수 있는 곳은 제 색을 흐리게(잠긴 곳 회색과 구별)
    const U = 9, cx = 32, by = 46, col = st === 'done' ? LAND_COL[id] ?? '#8a96a3' : st === 'building' ? '#c9ced4' : st === 'open' ? pale(LAND_COL[id] ?? '#8a96a3') : '#e3e7ec', line = st === 'done' || st === 'open' ? '#0B1F3A' : '#9aa5b1';
    const shade = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.round(Math.min(255, Math.max(0, v * k))); return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`; };
    let x0 = 0, out = '';
    for (const [w, d, h] of LAND_BOX[id] ?? [[1.5, 1.5, 1.5]]) {
      const ox = cx + (x0 - 1.2) * U * 0.87, oy = by + (x0 - 1.2) * U * 0.5, a = (u: number, v: number, z: number) => `${(ox + (u - v) * U * 0.87).toFixed(1)},${(oy + (u + v) * U * 0.5 - z * U).toFixed(1)}`;
      out += `<polygon points="${a(0, d, 0)} ${a(w, d, 0)} ${a(w, d, h)} ${a(0, d, h)}" fill="${shade(col, 0.82)}" stroke="${line}" stroke-width=".6"/>`
        + `<polygon points="${a(w, 0, 0)} ${a(w, d, 0)} ${a(w, d, h)} ${a(w, 0, h)}" fill="${shade(col, 0.68)}" stroke="${line}" stroke-width=".6"/>`
        + `<polygon points="${a(0, 0, h)} ${a(w, 0, h)} ${a(w, d, h)} ${a(0, d, h)}" fill="${col}" stroke="${line}" stroke-width=".6"/>`;
      if (st === 'building') out += `<path d="M${a(0, d, 0)} L${a(w, d, h)} M${a(w, d, 0)} L${a(0, d, h)}" stroke="#FFC94A" stroke-width="1.2"/>`;
      x0 += Math.max(w, d) * 0.75;
    }
    return `<svg class="land-svg" viewBox="0 0 64 56" width="${size}" height="${Math.round(size * 56 / 64)}" aria-hidden="true">${out}</svg>`;
  }
  /** 머리 카드·본사 화면의 작은 줄: 6곳의 그림과 이름 */
  const landStrip = (I: ReturnType<typeof Q.landInfo>) => `<div class="land-strip" role="list" aria-label="랜드마크 ${I.built}곳 완공">${I.rows.map((r) => `<div role="listitem" class="land-mini st-${r.status}">${landSvg(r.id, r.status, 52)}<small>${esc(r.name)}<br>${r.status === 'done' ? '완공' : r.status === 'building' ? '공사 중' : r.status === 'open' ? '지을 수 있음' : '잠김'}</small></div>`).join('')}</div>`;
  function landCard(r: ReturnType<typeof Q.landInfo>['rows'][number]): string {
    const I = Q.landInfo(game!.state), cond = `본사 ${r.open.hq}등급 · ${r.open.year}년부터${r.open.rep ? ` · 평판 ${r.open.rep}` : ''}`;
    const st = r.status === 'done' ? `완공 · ${Q.monthLabel(r.done!)}${r.by === 'auto' ? ' · 위임' : ''}` : r.status === 'building' ? `공사 중 · ${r.left}개월 남음${r.by === 'auto' ? ' · 위임' : ''}` : r.status === 'open' ? '지을 수 있음' : '잠김';
    const gains = `<table class="tbl land-gain"><tr><th>지속 이득</th><th class="r">${r.status === 'done' ? '받는 중' : '완공하면'}</th></tr>${r.gains.map((g) => `<tr><td>${esc(g.label)}</td><td class="r"><b class="${r.status === 'done' ? 'pos' : ''}">${esc(g.text)}</b></td></tr>`).join('')}</table>`;
    const nums = `<div class="kpis">${kpi('건설비', money(r.cost))}${kpi('공사 기간', `${r.months}<span>개월</span>`)}${kpi('월 공사비', money(r.monthPay))}${kpi('월 유지비', money(r.upkeep))}</div>`;
    let act = '';
    if (r.status === 'building') act = `<div class="build"><p class="lbl">공사 진척 · 낸 공사비 ${money(r.paid)}</p><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((1 - r.left! / r.months) * 100)}" aria-label="${esc(r.name)} 공사 진척"><u style="width:${((1 - r.left! / r.months) * 100).toFixed(1)}%"></u></div>${r.hold ? '<p class="hint neg">현금 보호로 이달 공사를 쉬고 있습니다. 현금이 회복되면 다시 짓습니다.</p>' : ''}</div>`;
    else if (r.status === 'open') {
      const pick = r.needRegion ? (landReg[r.id] ?? I.regions[0]?.id ?? '') : '';
      const seg = r.needRegion ? `<p class="lbl">전시관을 지을 권역</p><div class="seg ms-steps mob-seg" role="group" aria-label="전시관 권역">${I.regions.map((x) => `<button data-act="landReg" data-k="${r.id}" data-v="${x.id}" aria-pressed="${pick === x.id}">${esc(x.name)}</button>`).join('')}</div>` : '';
      act = `${seg}<button class="go" data-act="landBuild" data-k="${r.id}" data-v="${pick}">${esc(r.name)} 착공 · ${money(r.cost)}</button><p class="hint">건설비는 ${r.months}개월에 나눠 냅니다.</p>`;
    } else if (r.status === 'locked') act = `<p class="hint">${esc(r.why ?? '')}</p>`;
    return `<div class="card land-card st-${r.status}" data-land="${r.id}"><div class="land-top">${landSvg(r.id, r.status)}<div><p class="lbl">${esc(r.name)}${r.regionName ? ` · ${esc(r.regionName)}` : ''} · ${st}</p><h2>${esc(r.desc)}</h2><p class="hint">조건: ${cond}</p></div></div>${nums}${gains}${act}</div>`;
  }

  // ----- 6.3.0 그룹 › 모빌리티: 사업 4갈래(권역·규모·투입 차), 본업에 준 이득 -----
  const mobPick: Record<string, number> = {}; // 진출 전 고른 규모(사업:권역)
  const mobSeg = (act: string, k: string, items: { v: string; label: string; sub?: string; on: boolean; dis?: string | null }[], aria: string) =>
    `<div class="seg ms-steps mob-seg" role="group" aria-label="${aria}">${items.map((x) => `<button data-act="${act}" data-k="${k}" data-v="${x.v}" aria-pressed="${x.on}" ${x.dis ? `disabled title="${esc(x.dis)}"` : ''}>${esc(x.label)}${x.sub ? `<small>${x.sub}</small>` : ''}</button>`).join('')}</div>`;
  function mobTab(): string {
    const s = game!.state, I = Q.mobInfo(s), live = I.biz.flatMap((b) => b.rows), seat = !!s.execs?.seats.product;
    const del = seat ? `<div class="toggle deleg"><span>모빌리티 사업 자동 운영${ib('term:모빌리티 위임')}<small>기획 임원이 해마다 1월에 현금 여유 안에서 진출·규모를 정합니다. 직접 정한 사업은 건드리지 않습니다.</small></span><button class="btn" data-act="execDeleg" data-role="product" data-k="autoMobility" data-v="${I.delegated ? '0' : '1'}" aria-pressed="${I.delegated}" aria-label="모빌리티 사업 자동 운영 ${I.delegated ? '끄기' : '켜기'}">${I.delegated ? '켜짐' : '꺼짐'}</button></div>`
      : `<p class="note">기획 임원을 두면 '모빌리티 사업 자동 운영'을 위임할 수 있습니다(사람 › 임원)${ib('term:모빌리티 위임')}.</p>`;
    const head = `<div class="card mob-head"><p class="lbl">모빌리티 사업${ib('term:모빌리티 사업')}</p><h2>내 차로 하는 대여·공유·호출·무인 택시</h2>
      <div class="kpis">${kpi('운영 중', `${live.length}<span>곳</span>`)}${kpi('굴리는 차', `${num(live.reduce((a, r) => a + r.n, 0))}<span>대</span>`)}${kpi('지난달 손익', money(I.lastProfit, true), I.lastProfit >= 0 ? 'pos' : 'neg')}${kpi(`사업부가 산 내 차${ib('term:투입 차')}`, `${num(I.lastUnits)}<span>대 · 지난달</span>`)}</div>
      <p class="note">사업부가 사는 차는 본사 공장이 만들어 판매 대수에 더합니다. 일반 주문을 밀어내지 않고 남는 생산 한도를 먼저 쓰며, 한도가 차 있으면 특근으로 한도의 ${Math.round(I.overtime.share * 100)}%까지 더 만듭니다${ib('term:특근 생산')}. 현금이 모자라면 운영비 ${I.reserveMonths}개월 치를 남기고 규모를 줄입니다${ib('term:모빌리티 현금 보호')}.</p>${del}</div>`;
    return `<div class="cols mob-wrap">${head}${I.biz.map((b) => mobCard(b)).join('')}</div>`;
  }
  function mobCard(b: ReturnType<typeof Q.mobInfo>['biz'][number]): string {
    const I = Q.mobInfo(game!.state), sz = I.sizes, pct = (x: number) => `${Math.round(x * 100)}%`;
    if (!b.open && !b.rows.length) return `<div class="card mob-biz mob-lock"><p class="lbl">${esc(b.name)} · 잠김</p><h2>${esc(b.desc)}</h2><p class="hint">${esc(b.why ?? '')}</p></div>`;
    const carName = (r: (typeof b.rows)[number]) => r.car ? `${esc(r.car.name)} <small class="hint">${r.car.auto ? '자동 · ' : ''}맞음 ${pct(r.car.fit)}</small>` : '<span class="neg">맞는 차 없음</span>';
    const rows = b.rows.map((r) => {
      const k = `${b.id}:${r.region}`;
      const sizeSeg = mobSeg('mobSize', k, [...sz.map((l, i) => ({ v: String(i), label: l, on: !r.quitting && r.want === i })), { v: 'quit', label: '철수', on: r.quitting }], `${r.regionName} 규모`);
      const carSeg = b.cars.length ? mobSeg('mobCar', k, [{ v: 'auto', label: '자동', sub: '가장 맞는 차', on: r.np === null }, ...b.cars.slice(0, 4).map((c) => ({ v: String(c.np), label: c.name, sub: `맞음 ${pct(c.fit)} · 이용률 ${pct(c.util)}`, on: r.np === c.np }))], `${r.regionName} 투입 차`) : '';
      return `<div class="mob-unit"><p class="lbl">${esc(r.regionName)} · ${r.quitting ? '이달 결산에 철수' : `${sz[Math.max(0, r.lv)]}${r.lowered ? ` <span class="neg">(현금 보호로 낮춤, 고른 규모: ${sz[r.want]})</span>` : ''}`}${r.by === 'auto' ? ' · 위임' : ''}</p>
        <div class="kpis">${kpi('차', `${num(r.n)}<span>/ ${num(r.target)}대</span>`)}${kpi(r.n ? '이용률' : '예상 이용률', r.n || r.car ? pct(r.util) : '—')}${kpi('지난달 손익', r.settled ? money(r.monthRev - r.monthCost, true) : '—', !r.settled ? '' : r.monthRev - r.monthCost >= 0 ? 'pos' : 'neg')}${kpi('누적 손익', money(r.rev - r.cost, true), r.rev - r.cost >= 0 ? 'pos' : 'neg')}</div>
        <p class="hint">투입 차: ${carName(r)} · ${r.settled ? `지난달 ${num(r.buy)}대 구입` : '첫 결산 전'} · 사업장 유지비 월 ${money(r.upkeep)}</p>${sizeSeg}${carSeg ? `<p class="lbl">투입 차</p>${carSeg}` : ''}</div>`;
    }).join('');
    const free = b.open ? b.free.map((f) => {
      const k = `${b.id}:${f.region}`, lv = mobPick[k] ?? 0;
      return `<div class="mob-unit mob-new"><p class="lbl">${esc(f.name)} 진출 · 진출비 ${money(f.entry)}</p>${f.why ? `<p class="hint">${esc(f.why)}</p>` : `${mobSeg('mobPick', k, sz.map((l, i) => ({ v: String(i), label: l, sub: `${num(f.targets[i])}대`, on: lv === i })), `${f.name} 진출 규모`)}
        <button class="go" data-act="mobOpen" data-k="${k}" data-v="${lv}">${esc(f.name)} ${esc(b.short)} 진출 · ${money(f.entry)}</button>`}</div>`;
    }).join('') : `<p class="hint">${esc(b.why ?? '')}</p>`;
    const gains = b.gains.length ? `<table class="tbl mob-gain"><tr><th>본업에 준 이득</th><th class="r">지금</th><th class="r">최대</th></tr>${b.gains.map((g) => `<tr><td>${esc(g.label)}</td><td class="r"><b class="pos">${g.now}</b></td><td class="r">${g.max}</td></tr>`).join('')}<tr><td>사업부가 산 내 차(누적)</td><td class="r"><b>${num(b.units)}대</b></td><td></td></tr><tr><td>이용자의 내 차 재구매 주문</td><td class="r">월 ${num(Math.round(b.rebuy))}대</td><td></td></tr></table>` : '';
    return `<div class="card mob-biz" data-biz="${b.id}"><p class="lbl">${esc(b.name)}${b.rows.length ? ` · ${b.rows.length}곳 · 지난달 손익 ${money(b.monthProfit, true)}` : ''}</p><h2>${esc(b.desc)}</h2>
      ${b.cars.length || !b.open ? `<p class="hint">맞는 차: ${esc(b.fitText)} · 차 수명 ${Math.round(b.life / 12 * 10) / 10}년</p>` : `<div class="badbox">이 사업에 맞는 차가 없습니다. 맞는 차: ${esc(b.fitText)}. 차를 만들거나 고치면 그 차로 사업부가 차를 사기 시작합니다.</div>`}${rows}${free}${gains}</div>`;
  }
  function hqTab(): string {
    const s = game!.state, h = Q.hqInfo(s), c = h.current, n = h.next;
    const steps = `<ol class="lv5">${config.hq.levels.map((l, i) => `<li class="${i + 1 < c.level ? 'done' : i + 1 === c.level ? 'on' : ''}"><b>${i + 1}</b><small>${esc(l.name)}</small></li>`).join('')}</ol>`;
    const cur = `<div class="card hq-cur"><p class="lbl">지금 본사 · ${c.level}등급</p><h2>${esc(c.name)}</h2>${steps}
      <div class="kpis">${kpi('정원', `${h.staffCount}/${c.staffCap}<span>명</span>`)}${kpi('동시에 개발할 수 있는 차', `${c.teams}<span>대</span>`)}${kpi('월 유지비', money((c.upkeep)))}</div>
      <p class="note">본사가 클수록 직원을 더 뽑고, 여러 차를 함께 개발하고, 차에 옵션을 더 넣을 수 있습니다. 개발 탭의 사무실도 넓어집니다.</p>${config.landmark.on ? `<p class="lbl" style="margin-top:12px">랜드마크${ib('term:랜드마크')}</p>${landStrip(Q.landInfo(s))}<button class="btn" data-act="cotab" data-v="land">랜드마크 화면으로</button>` : ''}</div>`;
    const next = n ? `<div class="card hq-next"><p class="lbl">다음 등급 · ${n.level}등급</p><h2>${esc(n.name)}</h2>
      <table class="tbl" style="margin-top:8px"><tr><th>무엇이 늘어나나</th><th class="r">지금</th><th class="r">키우면</th></tr>${cmpRow('정원', `${c.staffCap}명`, `${n.staffCap}명`)}${cmpRow('동시에 개발할 수 있는 차', `${c.teams}대`, `${n.teams}대`)}${config.research.slots[n.level - 1] !== config.research.slots[c.level - 1] ? cmpRow('동시에 할 수 있는 연구', `${config.research.slots[c.level - 1]}개`, `${config.research.slots[n.level - 1]}개`) : ''}${config.elite.seats[n.level - 1] ? cmpRow('직속 전담팀 자리', config.elite.seats[c.level - 1] ? `${config.elite.seats[c.level - 1]}명` : '없음', `${config.elite.seats[n.level - 1]}명`) : ''}${cmpRow('월 유지비', money((c.upkeep)), money((n.upkeep)), true)}</table>
      <div class="kpis" style="margin-top:10px">${kpi('승급 비용', money(n.cost))}${kpi('필요한 평판', n.rep ? `${n.rep}<span>이상 (지금 ${Math.floor(s.reputation)})</span>` : '없음')}</div>
      ${h.canUpgrade ? '' : `<div class="badbox" style="margin-top:10px">${esc(h.reason ?? '')}</div>`}
      <button class="go" data-act="upgradeHQ" ${h.canUpgrade ? '' : 'disabled'}>본사 키우기 · ${money(n.cost)}</button></div>`
      : '<div class="card"><h3>최고 등급입니다</h3><p class="hint">본사가 가장 큰 등급입니다.</p></div>';
    return `<div class="cols">${scenCard()}${traitCard()}${cur}${next}${config.special.on ? shopCard() : ''}${prepCard()}</div>`;
  }

  function factoryTab(): string {
    const s = game!.state, f = Q.factoryInfo(s), c = f.current, n = f.next, b = f.building, BM = Q.factoryBuildMonths(b?.level ?? n?.level ?? c.level);
    const cut = (m: number) => (m < 1 ? `${Math.round((1 - m) * 100)}%` : '없음');
    const build = b ? `<div class="build"><p class="lbl">증설 공사 중 · ${b.level}등급</p><div class="prog"><u style="width:${(Math.min(1, Math.max(0, (BM - b.monthsLeft) / BM)) * 100).toFixed(1)}%"></u></div><p class="hint">${b.monthsLeft}개월 남았습니다.${n ? ` 끝나면 한 달 생산 ${num(n.capacity)}대, 생산 라인 ${n.lines}개가 됩니다.` : ''}</p></div>` : '';
    const steps = `<ol class="lv5 fac-steps">${config.factory.levels.map((l, i) => `<li class="${i + 1 < c.level ? 'done' : i + 1 === c.level ? 'on' : ''}"><b>${i + 1}</b><small>${l.capacity >= 10000 ? `${l.capacity / 10000}만` : num(l.capacity)}대</small></li>`).join('')}</ol>`; // 7.3.0 등급 줄(한 달 생산)
    const cur = `<div class="card fac-cur"><p class="lbl">지금 공장 · ${c.level}등급</p>${steps}<div class="kpis">${kpi('한 달 생산', `${num(c.capacity)}<span>대</span>`)}${kpi(`생산 라인${ib('term:생산 라인')}`, `${f.linesUsed}/${c.lines}<span>개 사용</span>`)}${kpi('월 유지비', money((c.upkeep)))}${kpi('원가 절감', cut(c.costMult))}</div>${build}
      <p class="note">생산 라인 하나에 차 한 종류를 만듭니다. 주문이 생산량보다 많으면 나머지는 못 팝니다(재고는 없습니다).${f.futureCap > 0 ? ` 미래 기술 과제로 생산 한도 +${Math.round(f.futureCap * 100)}%(한 달 ${num(Math.round(f.capacity))}대).` : ''}</p></div>`;
    const next = n ? `<div class="card fac-next"><p class="lbl">${b ? '공사 중인 등급' : '증설하면'} · ${n.level}등급</p>
      <table class="tbl"><tr><th>무엇이 늘어나나</th><th class="r">지금</th><th class="r">증설 뒤</th></tr>${cmpRow('한 달 생산', `${num(c.capacity)}대`, `${num(n.capacity)}대`)}${cmpRow('생산 라인', `${c.lines}개`, `${n.lines}개`)}${cmpRow('월 유지비', money((c.upkeep)), money((n.upkeep)), true)}${cmpRow('원가 절감', cut(c.costMult), cut(n.costMult))}</table>
      <div class="kpis" style="margin-top:10px">${kpi('건설비', money(n.cost))}${kpi('공사 기간', `${BM}<span>개월</span>`)}${n.hq ? kpi('필요한 본사', `${n.hq}<span>등급 이상 (지금 ${s.hqLevel})</span>`) : ''}${n.rep ? kpi('필요한 평판', `${n.rep}<span>이상 (지금 ${Math.floor(s.reputation)})</span>`) : ''}</div>
      ${b ? '' : `<p class="hint fac-use" style="margin-top:8px">지난달 주문 ${num(f.demand)}대 기준으로 증설 뒤 능력의 ${Math.round(Math.min(1, f.demand / (n.capacity * f.capacity / c.capacity)) * 100)}%를 씁니다.</p>`}
      ${f.canExpand ? '' : `<div class="badbox" style="margin-top:10px">${esc(f.reason ?? '')}</div>`}
      <button class="go" data-act="expandFactory" ${f.canExpand ? '' : 'disabled'}>공장 증설 · ${money(n.cost)}</button></div>`
      : '<div class="card"><h3>최고 등급입니다</h3><p class="hint">공장이 가장 큰 등급입니다.</p></div>';
    const manualSum = f.cars.reduce((a, x) => a + (x.manual ?? 0), 0);
    const rows = f.cars.map((x) => {
      const mx = Math.max(x.demand, x.produced, 1), auto = x.manual === null, pct = Math.round((x.manual ?? 0) * 100);
      return `<div class="prod" data-gen="${x.generationId}"><div class="prod-h"><b>${esc(x.name)}</b><small>지난달 주문 ${num(x.demand)}대 · 생산 ${num(x.produced)}대${x.backlog >= 1 ? ` · <span class="neg">못 판 ${num(x.backlog)}대</span>` : ''}</small></div>
        <div class="pbar" role="img" aria-label="주문 ${num(x.demand)}대 중 ${num(x.produced)}대 생산"><u style="width:${((x.produced / mx) * 100).toFixed(1)}%"></u><i style="width:${((Math.max(0, x.backlog) / mx) * 100).toFixed(1)}%"></i></div>
        <div class="alloc"><div class="seg"><button data-act="allocAuto" data-id="${x.generationId}" aria-pressed="${auto}">자동</button><button data-act="allocManual" data-id="${x.generationId}" aria-pressed="${!auto}">직접</button></div>
        ${auto ? `<span class="hint">주문에 맞춰 나눕니다(지난달 ${Math.round(x.share * 100)}%)</span>` : `<input type="range" class="alloc-r" data-gen="${x.generationId}" min="0" max="100" step="5" value="${pct}" aria-label="${esc(x.name)} 생산 몫(%)"><b class="alloc-v">${pct}%</b>`}</div></div>`;
    }).join('');
    const prod = `<div class="card fac-prod"><h3>차종별 생산</h3>${f.cars.length ? `<div class="advice" style="margin:0 0 10px">${esc(Q.capacityAdvice(s))}</div>${rows}
      <p class="hint" style="margin-top:8px">직접 정한 몫 합계 <b class="alloc-sum">${Math.round(manualSum * 100)}%</b> (100%를 넘을 수 없습니다. 직접 정한 몫은 그 차에 먼저 떼어 두는 양이고, 나머지는 자동인 차가 주문에 맞춰 나눕니다. 그러고도 남는 생산은 주문이 남은 차가 만듭니다)</p>${allocWhy ? `<div class="badbox alloc-why" style="margin-top:8px">${esc(allocWhy)}</div>` : ''}
      <p class="note">막대: 진한 부분은 만든 차, 주황 부분은 주문을 받고도 못 만든 차입니다.</p>` : '<p class="hint">판매 중인 차가 없습니다. 차를 출시하면 여기서 차종별 생산량과 못 판 주문을 봅니다.</p>'}</div>`;
    return `<div class="cols">${cur}${next}${batteryPlantCard()}${prod}</div>`;
  }
  /** 1.2.0 배터리 공장: 공장 등급 카드와 같은 모양. 전기차 연구 전에는 숨김 */
  function batteryPlantCard(): string {
    const s = game!.state; if (!s.research.done.includes(config.ev.plant.tech)) return '';
    const B = Q.batteryPlantInfo(s), c = B.current, n = B.next, b = B.building, pct = (v: number | undefined) => (v ? `${Math.round(v * 100)}%` : '없음');
    // 다음 등급 어림: 지난달 전기차 원가(절감 전)에 다음 등급 절감률
    const gens = new Map(allGens(s).map((g) => [g.id, g])), evCogs = (s.ledger.at(-1)?.cars ?? []).reduce((a, x) => a + (gens.get(x.id)?.powertrain === EV ? x.cogs : 0), 0), raw = evCogs / (1 - (c?.cut ?? 0));
    const net = B.lastMonth.saving - B.upkeep, nNet = n ? raw * n.cut - n.upkeep : 0;
    const BM = b ? B.levels[b.level - 1].buildMonths : 0;
    const build = b ? `<div class="build"><p class="lbl">건설 공사 중 · ${b.level}등급</p><div class="prog"><u style="width:${(Math.min(1, Math.max(0, (BM - b.monthsLeft) / BM)) * 100).toFixed(1)}%"></u></div><p class="hint">${b.monthsLeft}개월 남았습니다. 끝나면 전기차 대당 원가가 ${pct(B.levels[b.level - 1].cut)} 줄어듭니다.</p></div>` : '';
    const gain = c ? `<p class="hint bat-net" style="margin-top:8px">지난달 전기차 ${num(B.lastMonth.evSold)}대 · 절감액 ${money(B.lastMonth.saving)} − 유지비 ${money(B.upkeep)} = <b class="${net >= 0 ? 'pos' : 'neg'}">${money(net, true)}</b> ${net >= 0 ? '이득' : '손해'}</p>` : '';
    const nx = n ? `<table class="tbl" style="margin-top:10px"><tr><th>${b ? '공사 중인 등급' : c ? '증설하면' : '지으면'} · ${n.level}등급</th><th class="r">지금</th><th class="r">${c ? '증설 뒤' : '건설 뒤'}</th></tr>${cmpRow('전기차 원가 절감', pct(c?.cut), pct(n.cut))}${cmpRow('월 유지비', money(B.upkeep), money(n.upkeep), true)}</table>
      <div class="kpis" style="margin-top:10px">${kpi('건설비', money(n.cost))}${kpi('공사 기간', `${n.buildMonths}<span>개월</span>`)}</div>
      <p class="hint bat-est" style="margin-top:8px">지난달 전기차 ${num(B.lastMonth.evSold)}대로 어림하면 ${n.level}등급의 월 절감 ${money(raw * n.cut)} − 유지비 ${money(n.upkeep)} = <b class="${nNet >= 0 ? 'pos' : 'neg'}">${money(nNet, true)}</b></p>
      ${B.canBuild || b ? '' : `<div class="badbox" style="margin-top:10px">${esc(B.reason ?? '')}</div>`}
      ${b ? '' : `<button class="go" data-act="buildBatteryPlant" ${B.canBuild ? '' : 'disabled'}>${c ? '배터리 공장 증설' : '배터리 공장 건설'} · ${money(n.cost)}</button>`}` : '<p class="hint" style="margin-top:10px">배터리 공장이 최고 등급입니다.</p>';
    return `<div class="card fac-bat"><p class="lbl">배터리 공장${ib('term:배터리 공장')} · ${c ? `${c.level}등급` : '없음'}</p><div class="kpis">${kpi('전기차 원가 절감', pct(c?.cut))}${kpi('월 유지비', money(B.upkeep))}</div>${build}${gain}${nx}</div>`;
  }

  // ----- 연구(10장) -----
  const ST_BADGE: Record<Q.TechStatus, string> = { done: '✓ 완료', active: '진행 중', available: '가능', locked: '먼저 할 연구 있음', hidden: '아직 먼 기술' };
  const pts1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('ko-KR');
  /** 비용 배수를 말로: "2배", "25% 더", "절반" */
  const multWord = (m: number) => (m === 0.5 ? '절반' : m < 1 ? `${Math.round((1 - m) * 100)}% 덜` : Number.isInteger(+m.toFixed(2)) ? `${+m.toFixed(2)}배` : `${Math.round((m - 1) * 100)}% 더`);
  /** 비용 배수 표시: 등장 연도보다 일찍(할증) / 8년 지나 따라잡기(할인) / 반복 기술 */
  const multTag = (t: Q.TechRow): string => {
    const m = t.cost.mult, y = yearOf(game!.state.week), x = `비용 ${multWord(m)}`;
    return m > 1 && y < t.year ? `일찍 연구: ${x}` : m < 1 ? `따라잡기: ${x}` : m > 1 ? `반복 연구: ${x}` : '';
  };
  const preNeed = (t: Q.TechRow) => t.pre.filter((p) => !p.done).map((p) => `「${p.name}」`).join(', ');
  /** 규제 필수 표시: "규제 필수 · 1975년 3월 시행" */
  const regTag = (r: { week: number }) => `규제 필수 · ${Q.monthLabel(Math.floor(r.week / config.time.weeksPerMonth))} 시행`;
  function techCard(t: Q.TechRow): string {
    if (t.status === 'hidden') return `<button class="tc hidden" data-act="techSel" data-v="${t.id}" data-tip="tech:${t.id}"><span class="tc-h"><b>${esc(t.name)}</b>${ib(`tech:${t.id}`, t.name)}</span><small class="yr">${t.year}년쯤 · 아직 먼 기술</small></button>`;
    const mt = multTag(t), prog = t.status === 'active' ? Math.min(1, 1 - t.pointsLeft / Math.max(1, t.cost.points)) : 0;
    return `<button class="tc ${t.status}" data-act="techSel" data-v="${t.id}" data-tip="tech:${t.id}"><span class="tc-h"><b>${esc(t.name)}</b>${ib(`tech:${t.id}`, t.name)}<em>${t.repeatable && t.count ? `✓ ${t.count}번` : ST_BADGE[t.status]}</em></span>
      <small class="yr">${t.year}년 기술</small>${t.requiredBy ? `<small class="req">${regTag(t.requiredBy)}</small>` : ''}<small class="desc">${esc(t.desc)}</small><small class="eff">${esc(t.effects)}</small>
      ${t.status === 'done' ? '' : t.status === 'active' ? `<span class="prog"><u style="width:${(prog * 100).toFixed(1)}%"></u></span><small class="left">${t.weeksLeft === null ? '연구 점수가 없어 멈춤' : `약 ${t.weeksLeft}주 남음`}</small>`
        : `<small class="cost">${money(t.cost.money)} + ${num(t.cost.points)}점${mt ? ` · <i>${mt}</i>` : ''}</small>`}
      ${t.status === 'locked' ? `<small class="why">${esc(preNeed(t))} 먼저</small>` : t.status === 'available' && t.reason ? `<small class="why">${esc(t.reason)}</small>` : ''}</button>`;
  }
  let techSel: string | null = null; const rfOpen = new Set<string>(); // 5.1.0 고른 기술, 펼쳐 둔 분야
  document.addEventListener('toggle', (e) => { const d = e.target as HTMLElement; if (d.matches?.('details.rfield')) { if ((d as HTMLDetailsElement).open) rfOpen.add(d.dataset.field!); else rfOpen.delete(d.dataset.field!); } }, true);
  function researchTab(): string {
    const s = game!.state, r = Q.researchInfo(s), engs = s.staff.filter((x) => x.role === 'engineer'), labN = s.staff.filter((x) => x.lab).length;
    const back = draft || lift ? `<button class="btn ink back-plan" data-act="backPlan" style="width:100%;margin-top:10px">← 기획으로 돌아가기</button>` : '';
    const zero = r.pointsPerWeek > 0 ? '' : `<div class="warnbox r-zero" style="margin-top:10px">${engs.length ? '엔지니어가 모두 교육·휴식 중이라 지금 연구 점수가 0입니다. 교육·휴식이 끝나면 다시 연구합니다.' : '엔지니어가 없어 연구 점수가 0입니다. 직원 탭에서 엔지니어를 뽑으세요.'}</div>`;
    const act = r.active.map((a) => `<div class="ract${a.priority ? ' pri' : ''}"><div class="prod-h"><b>${esc(a.name)}${a.priority ? ' <span class="chip on">먼저 하는 중</span>' : ''}${a.requiredBy ? ` <span class="chip bad">${regTag(a.requiredBy)}</span>` : ''}</b><small>${num(a.points)} / ${num(a.need)}점 · 한 주 ${pts1(a.pointsPerWeek)}점 · ${a.weeksLeft === null ? '연구 점수가 없어 멈춤' : `약 ${a.weeksLeft}주 남음`}</small></div><div class="prog"><u style="width:${((a.points / Math.max(1, a.need)) * 100).toFixed(1)}%"></u></div><div class="row">${r.active.length > 1 && !a.priority ? `<button class="btn ink" data-act="priRes" data-v="${a.techId}">먼저 하기 <small>(점수의 ${Math.round(config.research.priorityShare * 100)}%)</small></button>` : ''}<button class="btn" data-act="techSel" data-v="${a.techId}">자세히 · 취소</button></div></div>`).join('');
    const sum = `<div class="card r-sum"><p class="lbl">연구</p><h2 class="r-pts">엔지니어가 연구합니다. 지금 한 주에 ${pts1(r.pointsPerWeek)}점</h2>
      <div class="kpis" style="margin-top:10px">${kpi('한 주 연구 점수', `${pts1(r.pointsPerWeek)}<span>점</span>`)}${kpi('연구 칸', `${r.used}/${r.slots}<span>개 사용</span>`)}${kpi('완료한 기술', `${r.doneCount}<span>개</span>`)}${kpi('전담 연구원', `${labN}<span>명</span>`)}</div>
      ${zero}${s.research.done.includes(config.ev.plant.tech) ? (({ minutes, nextMinutes }) => `<p class="hint r-charge" style="margin-top:10px">전기차 충전 속도: 10→80% ${minutes}분(표준 배터리)${nextMinutes === null ? ' · 마지막 단계' : ` · 다음 충전 연구를 마치면 약 ${nextMinutes}분`}${Q.platformReady(s) ? ' · 전용 플랫폼 연구 완료' : ''}</p>`)(Q.chargeInfo(s)) : ''}${act ? `<p class="lbl" style="margin-top:12px">진행 중인 연구</p>${act}` : '<p class="hint" style="margin-top:10px">진행 중인 연구가 없습니다. 아래에서 "가능" 표시가 있는 기술을 눌러 시작합니다.</p>'}
      <p class="note">엔지니어가 매주 능력의 10분의 1만큼 점수를 냅니다. 개발에 들어간 엔지니어는 그 ${Math.round(config.research.projectShare * 100)}%만 냅니다. 돈은 시작할 때 내고, 점수가 다 쌓이면 완성됩니다. ${s.hqLevel >= config.research.labHq ? '직원 탭에서 엔지니어를 전담 연구원으로 두면 점수가 1.5배입니다.' : `본사 ${config.research.labHq}등급부터 전담 연구원(점수 1.5배)을 둘 수 있습니다.`} 본사 등급이 오르면 연구 칸이 늘어납니다(지금 ${r.slots}칸). 점수는 진행 중인 연구가 고르게 나눠 받고, [먼저 하기]를 누른 연구는 ${Math.round(config.research.priorityShare * 100)}%를 받습니다. 규제에 필요한 연구는 자동으로 먼저 합니다. 기술이 나오는 해보다 일찍 연구하면 비싸지만, 그 기술을 처음 쓰는 차가 "세계 최초"${ib('term:세계 최초')}로 평론 점수를 1점씩 더 받습니다. 나온 지 8년이 지나면 절반 값입니다.</p>${back}</div>`;
    const ORD: Record<string, number> = { available: 0, active: 1, locked: 2, done: 3, hidden: 4 }, wide = todayWide();
    if (techSel && !r.fields.some((f) => f.techs.some((t) => t.id === techSel))) techSel = null;
    const card = (t: Q.TechRow) => techCard(t) + (!wide && techSel === t.id ? `<div class="tech-in">${techHtml(t.id)}</div>` : '');
    const fields = r.fields.map((f) => { const ts = [...f.techs].sort((a, b) => ORD[a.status] - ORD[b.status] || Number(!!a.reason) - Number(!!b.reason) || a.year - b.year), nAv = f.techs.filter((t) => t.status === 'available' && !t.reason).length, open = nAv > 0 || f.techs.some((t) => t.status === 'active' || t.id === techSel) || rfOpen.has(f.id);
      return `<details class="card rfield" data-field="${f.id}"${open ? ' open' : ''}><summary><h3>${esc(f.name)} <small class="hint">${f.techs.filter((t) => t.status === 'done' || t.count).length}/${f.techs.length} 완료${nAv ? ` · 지금 시작 가능 ${nAv}` : ''}</small></h3></summary><div class="techs">${ts.map(card).join('')}</div></details>`; }).join('');
    const fut = futCard(wide);
    if (!wide) return `<div class="research">${sum}${fut}${fields}</div>`;
    return `<div class="split"><div class="sp-l research">${sum}${fut}${fields}</div><section class="sp-r card" aria-label="기술 자세히">${futSel ? futHtml(futSel) : techSel ? techHtml(techSel) : '<div class="td-empty"><h1>기술을 고르세요</h1><p>왼쪽에서 기술을 누르면 설명·효과·비용과 [연구 시작]이 여기 열립니다. 지금 시작할 수 있는 기술이 각 분야 맨 위에 있습니다.</p></div>'}</section></div>`;
  }
  // ----- 5.8.0 미래 기술 대형 과제(연구 화면의 구역, 가로 = 오른쪽 칸, 세로 = 줄 아래 펼침) -----
  let futSel: string | null = null;
  type FutP = ReturnType<typeof Q.futureInfo>['projects'][number];
  const futPct = (p: FutP) => Math.min(1, (p.stages.filter((x) => x.done).reduce((a, x) => a + x.cost, 0) + p.prog) / Math.max(1, p.total));
  const futCutTxt = (p: FutP) => `현금 보호로 낮춤(고른 단계: ${Q.futureInfo(game!.state).levels[p.want!]})`; // 5.8.1
  const futSub = (p: FutP) => !p.open && !p.started ? p.why ?? '' : p.fin ? `${p.of}단계 모두 완료` : `${p.stage}/${p.of}단계 · ${p.lv === null ? '멈춤' : `${Q.futureInfo(game!.state).levels[p.lv]} 투자`}${p.lowered ? ` · ${futCutTxt(p)}` : ''}${p.lv !== null && p.eta.year ? ` · ${p.eta.year}년 완료 예상` : ''}`;
  /** 연 투자 단계 고르기(멈춤 + 4단계, 단계마다 연 금액·완료 예상 연도) */
  function futSteps(p: FutP): string {
    return `<div class="seg ms-steps fut-steps" role="group" aria-label="${esc(p.name)} 연 투자 단계">${p.started ? `<button data-act="futLv" data-k="${p.id}" data-v="off" aria-pressed="${p.lv === null}">멈춤<small>0원</small></button>` : ''}${p.steps.map((x) => `<button data-act="futLv" data-k="${p.id}" data-v="${x.lv}" aria-pressed="${p.want === x.lv}">${esc(x.name)}<small>연 ${money(x.annual)}</small><small>${x.etaYear ? `${x.etaYear}년 완료` : ''}</small></button>`).join('')}</div>`;
  }
  /** 단계 표: 이름·진척 금액·이득·상태·경쟁사 */
  function futStageTable(p: FutP): string {
    const st = (x: FutP['stages'][number]) => x.done ? `<b class="pos">${x.doneAt === null ? '완료' : `${yearOfMonth(x.doneAt)}년 완료`}</b>${x.first ? ' <small class="chip on">세계 최초</small>' : ''}` : x.i === p.stage && p.started ? `진행 ${Math.round((p.prog / x.cost) * 100)}%` : '대기';
    const gain = (x: FutP['stages'][number]) => [`수요 +${Math.round(x.demand * 100)}%`, `평론 +${x.critic}`, ...(x.ptCut ? [`동력 원가 −${Math.round(x.ptCut * 100)}%`] : []), ...(x.cap ? [`생산 한도 +${Math.round(x.cap * 100)}%`] : []), `평판 +${x.rep}`].join(' · ');
    return `<table class="tbl fut-st"><tr><th>단계</th><th>이득</th><th>상태</th><th>경쟁사</th></tr>${p.stages.map((x) => `<tr class="${x.done ? 'done' : ''}"><td><b>${x.i + 1}. ${esc(x.name)}</b><br><small class="hint">진척 ${money(x.cost)}</small></td><td><small>${gain(x)}</small></td><td>${st(x)}${x.monopoly ? `<br><small class="hint">${x.rivalYear}년까지 독점</small>` : ''}</td><td><small>${x.rivalDone ? `${x.rivalYear}년 끝냄` : `${x.rivalYear}년 예상`}</small></td></tr>`).join('')}</table>`;
  }
  /** 과제 자세히 */
  function futHtml(id: string, inline = false): string {
    const s = game!.state, I = Q.futureInfo(s), p = I.projects.find((x) => x.id === id); if (!p) return '';
    const head = `<div class="eyebrow"><i></i>연구 · 미래 기술 과제</div>${inline ? '' : `<h2 class="ms-h">${esc(p.name)}${ib('term:미래 기술 과제')}</h2>`}<p class="hint">대상: ${esc(p.targetName)} · 열림: ${p.openYear}년, 본사 ${p.hq}등급, 「${esc(p.tech)}」 연구</p>`;
    if (!p.open && !p.started) return `<div class="fut-sheet">${head}<div class="badbox fut-why">${esc(p.why ?? '')}</div><p class="lbl">단계와 이득</p>${futStageTable(p)}</div>`;
    const sp = p.parts, pct = (v: number) => `+${Math.round(v * 100)}%`;
    const kp = `<div class="kpis">${kpi('투자 단계', p.fin ? '완료' : p.lv === null ? '멈춤' : esc(I.levels[p.lv]))}${kpi('예상 완료', p.fin ? '—' : p.eta.year ? `${p.eta.year}<span>년</span>` : '—')}${kpi('누적 투자', money(p.spent))}${p.fin ? '' : kpi('진척 속도', p.speed > 1.0001 ? pct(p.speed - 1) : '기본')}</div>`;
    const plan = p.fin ? `<p class="hint">과제를 모두 마쳤습니다. 끝낸 단계의 이득은 계속 받습니다.</p>` : `<section class="ms-plan"><p class="lbl">연 투자 단계${ib('term:투자 단계')}</p>${futSteps(p)}
      <p class="note">${I.delegated ? `연구소장에게 위임되어 해마다 1월에 현금의 ${Math.round(I.autoShare * 100)}% 안에서 다시 정합니다. 직접 고르면 다음 1월까지 그대로입니다.` : '투자가 적으면 기간만 늘어납니다. 멈춰도 쌓인 진척은 남습니다.'} 현금이 모자라면 운영비 ${I.reserveMonths}개월 치를 남기고 단계를 낮춥니다${ib('term:현금 보호')}.</p>
      ${p.lowered ? `<div class="warnbox fut-cut">${futCutTxt(p)}. 지금은 ${esc(I.levels[p.lv!])}으로 냅니다. 현금이 회복되면 고른 단계로 돌아갑니다.</div>` : ''}</section>`;
    const fast = p.fin ? '' : `<section class="ms-plan fut-fast"><p class="lbl">가속</p><table class="tbl"><tr><td>전용 연구소</td><td class="r">${sp.lab ? pct(sp.lab) : '없음'}</td></tr><tr><td>직속 전담팀</td><td class="r">${sp.elite ? pct(sp.elite) : '없음'}</td></tr><tr><td>모터스포츠 우승</td><td class="r">${sp.motor ? pct(sp.motor) : '없음'}</td></tr>${p.id === 'solid' ? `<tr><td>배터리 공장</td><td class="r">${sp.battery ? pct(sp.battery) : '없음'}</td></tr>` : ''}</table>
      <div class="row fut-acts"><button class="btn${p.elite ? ' ink' : ''}" data-act="futElite" data-v="${p.elite ? '' : p.id}" aria-pressed="${p.elite}" ${I.eliteN && (p.elite || !I.eliteBusy) ? '' : 'disabled'}>${p.elite ? '전담팀 배치함 · 누르면 뺍니다' : I.eliteN ? `직속 전담팀 ${I.eliteN}명 배치${I.elite && !p.elite ? '(다른 과제에서 옮김)' : ''}` : '직속 전담팀 없음'}</button>${ib('term:전담팀 과제 배치')}
      <button class="btn${p.joint ? ' ink' : ''}" data-act="futJoint" data-v="${p.id}" data-k="${p.joint ? '0' : '1'}" aria-pressed="${p.joint}" ${I.alliances || p.joint ? '' : 'disabled'}>${p.joint ? '공동 개발 중 · 누르면 끝냅니다' : I.alliances ? '경쟁사와 공동 개발' : '공동 개발(기술 제휴 필요)'}</button>${ib('term:공동 개발')}</div>
      <p class="note">전담팀을 배치한 동안 전담팀은 차를 개발하지 못합니다. 공동 개발은 비용이 절반이지만 그동안 끝낸 단계는 독점 가산이 없습니다.</p></section>`;
    const auto = p.id === 'auto' ? `<p class="note fut-next">완전 자율 주행을 끝내면 무인 택시 같은 모빌리티 신사업(앞으로 나올 기능)의 바탕이 됩니다${I.fullAuto ? ' · 조건을 채웠습니다' : ''}.</p>` : '';
    return `<div class="fut-sheet">${head}${kp}<div class="prog"><u style="width:${(futPct(p) * 100).toFixed(1)}%"></u></div>${plan}<p class="lbl">단계와 이득 · 경쟁사 ${p.rivalStage}/${p.of}단계${ib('term:먼저 끝낸 가산')}</p>${futStageTable(p)}${auto}${fast}</div>`;
  }
  /** 연구 화면의 미래 기술 구역(과제 목록 + 전용 연구소) */
  function futCard(wide: boolean): string {
    const s = game!.state, I = Q.futureInfo(s);
    if (!I.on) return '';
    if (futSel && !I.projects.some((p) => p.id === futSel)) futSel = null;
    const item = (p: FutP) => { const on = p.id === futSel; return `<div class="ms-wrap fut-wrap${on ? ' on' : ''}" role="listitem"><button class="ms-it fut-it${p.open || p.started ? '' : ' off'}" data-act="futSel" data-v="${p.id}" ${wide ? `aria-pressed="${on}"` : `aria-expanded="${on}"`}><span class="ms-n"><b>${esc(p.name)}</b><small>${esc(futSub(p))}</small>${p.started ? `<span class="prog"><u style="width:${(futPct(p) * 100).toFixed(1)}%"></u></span>` : ''}</span><span class="ms-w">${p.stage}/${p.of}${wide ? '' : `<i aria-hidden="true">${on ? '접기' : '열기'}</i>`}</span></button>${!wide && on ? `<div class="ms-in">${futHtml(p.id, true)}</div>` : ''}</div>`; };
    const L = I.labLevels, nx = L[I.lab], b = I.labBuild;
    const lab = `<div class="fut-lab"><p class="lbl">전용 연구소${ib('term:전용 연구소')} · ${I.lab ? `${I.lab}등급(속도 +${Math.round(L[I.lab - 1].speed * 100)}%, 투자하는 달 유지비 ${money(L[I.lab - 1].upkeep)})` : '없음'}</p>
      ${b ? `<p class="hint">${b.level}등급 공사 중 · ${Math.max(0, b.doneMonth - monthOf(s.week))}개월 남음</p>` : nx ? `<button class="btn fut-labbtn" data-act="futLab" ${I.labWhy ? 'disabled' : ''}>${I.lab ? '연구소 증설' : '연구소 건설'} · ${money(nx.cost)} <small>(${nx.months}개월, 속도 +${Math.round(nx.speed * 100)}%)</small></button>${I.labWhy ? `<small class="hint">${esc(I.labWhy)}</small>` : ''}` : '<p class="hint">최고 등급입니다.</p>'}</div>`;
    return `<div class="card r-fut"><p class="lbl">미래 기술 대형 과제${ib('term:미래 기술 과제')}</p><p class="hint fut-line">${I.delegated ? `연구소장에게 위임(연 투자 합 현금의 ${Math.round(I.autoShare * 100)}% 안) · ` : ''}올해 계획 연 ${money(I.annual)} · 누적 ${money(I.spent + I.labSpent)}</p>
      <div class="ms-items" role="list">${I.projects.map(item).join('')}</div>${lab}</div>`;
  }
  /** 기술 자세히(화면 안 창): 설명·효과·비용·선행·이유, [연구 시작]/[연구 취소] */
  /** 5.1.0 기술 자세히는 창 대신 연구 화면 오른쪽 칸(세로 화면은 그 기술 아래)에 */
  function showTech(id: string): void { techSel = techSel === id && !todayWide() ? null : id; sheet.hidden = true; if (screen !== 'research') go('research'); else { lastPanel = ''; render(); } }
  function techHtml(id: string): string {
    const s = game!.state, t = Q.researchInfo(s).fields.flatMap((f) => f.techs).find((x) => x.id === id);
    if (!t) return '';
    const y = yearOf(s.week), mt = multTag(t), ppw = Q.weeklyResearchPoints(s);
    const why = t.status === 'active' || t.status === 'done' ? null : t.reason;
    const costNote = mt.startsWith('일찍') ? `${t.year}년에 나올 기술을 ${t.year - y}년 일찍 연구해서 비용이 ${multWord(t.cost.mult)}${t.cost.mult >= 2 && Number.isInteger(+t.cost.mult.toFixed(2)) ? '입니다' : ' 듭니다'}. 먼저 완성하면 이 기술을 처음 쓰는 차가 "세계 최초"로 평론 점수를 1점씩 더 받습니다.` : mt.startsWith('따라잡기') ? `나온 지 ${config.research.lateYears}년이 지난 기술이라 비용이 절반입니다(따라잡기).` : mt ? '반복 연구할 때마다 비용이 늘어납니다.' : '';
    return `<div class="tech-sheet" data-tech="${t.id}"><div class="eyebrow"><i></i>연구 · ${esc(Q.FIELD_NAMES[t.field])} · ${t.year}년 기술</div><h2>${esc(t.name)} <span class="chip ${t.status === 'done' ? 'on' : ''}">${ST_BADGE[t.status]}</span></h2>
      ${t.status === 'hidden' ? '' : `<p class="tech-desc">${esc(t.desc)}</p><p class="hint tech-eff" style="margin-top:6px"><b>효과</b> · ${esc(t.effects)}</p>
      <div class="kpis" style="margin-top:12px">${t.status === 'done' ? '' : `${kpi(t.status === 'active' ? '남은 점수' : '비용', t.status === 'active' ? `${num(t.pointsLeft)}<span>점</span>` : money(t.cost.money))}${t.status === 'active' ? '' : kpi('연구 점수', `${num(t.cost.points)}<span>점</span>`)}${kpi('예상 기간', t.weeksLeft === null ? '점수 0' : `약 ${t.weeksLeft}<span>주</span>`)}`}</div>
      ${costNote && t.status !== 'done' && t.status !== 'active' ? `<p class="hint" style="margin-top:8px">${esc(costNote)}</p>` : ''}
      ${t.pre.length ? `<p class="lbl" style="margin-top:12px">먼저 할 연구</p><ul class="pre">${t.pre.map((p) => `<li class="${p.done ? 'ok' : ''}">${p.done ? '✓' : '✗'} ${esc(p.name)}</li>`).join('')}</ul>` : ''}`}
      ${t.requiredBy ? `<div class="warnbox tech-req" style="margin-top:12px">${esc(t.requiredBy.eventName)}: ${regTag(t.requiredBy)}. 이 기술이 없으면 시행 뒤에는 신차를 출시할 수 없습니다. 진행 중이면 자동으로 먼저 연구합니다.</div>` : ''}
      ${why ? `<div class="badbox tech-why" style="margin-top:12px">${esc(why)}</div>` : ''}
      ${t.status === 'active' ? `<p class="hint" style="margin-top:10px">지금 한 주에 ${pts1(ppw)}점씩 쌓이고 있습니다.</p>` : ''}
      <div class="row end" style="margin-top:14px"><button class="btn" data-act="techClose">닫기</button>${t.status === 'active' ? `<button class="btn danger" data-act="cancelResearch" data-v="${t.id}">연구 취소</button>` : t.status === 'done' ? '' : `<button class="go" data-act="startResearch" data-v="${t.id}" ${why ? 'disabled' : ''}>연구 시작</button>`}</div></div>`;
  }

  // ----- 기록 -----
  const LIN_KEY = 'car-company-lineage';
  const LIN_SORTS = [['launch', '출시 순'], ['sold', '많이 팔린 순'], ['profit', '이익 큰 순'], ['review', '평론 높은 순'], ['long', '판매 기간 긴 순']] as const;
  const linView = ((): { sort: typeof LIN_SORTS[number][0]; filter: '' | 'on' | 'off' } => {
    let o: Record<string, unknown> = {}; try { o = JSON.parse(localStorage.getItem(LIN_KEY) ?? '{}') ?? {}; } catch { /* 저장 불가 */ }
    return { sort: LIN_SORTS.some(([k]) => k === o.sort) ? o.sort as typeof LIN_SORTS[number][0] : 'launch', filter: o.filter === 'on' || o.filter === 'off' ? o.filter : '' };
  })();
  /** 3.5.0 시상식 이력(최근 해가 앞): 부문·수상 차·회사, 내 차와 내 자회사 차는 강조 */
  function awardsTab(): string {
    const s = game!.state, h = Q.awardHistory(s), mine = (s.rivalry?.awards ?? []).filter((a) => a.who === 'mine').length, sub = (s.rivalry?.awards ?? []).filter((a) => a.who === 'sub').length;
    if (!h.length) return `<div class="card"><h3>시상식${ib('term:시상식')}</h3><p class="hint">아직 시상식이 없었습니다. 해마다 12월 결산에 그해 나온 차 가운데 부문별로 한 대를 고릅니다.</p></div>`;
    const who = (a: (typeof h)[number]['list'][number]) => (a.who === 'mine' ? '<i class="aw-me">내 차</i>' : a.who === 'sub' ? '<i class="sub-own">내 자회사</i>' : '');
    return `<div class="card aw-card"><h3>시상식${ib('term:시상식')} <small class="hint">내 차 수상 ${mine}번 · 내 자회사 차 ${sub}번</small></h3>${h.map((y) => `<p class="lbl aw-y">${y.year}년</p><div class="tblwrap"><table class="tbl aw-t">${y.list.map((a) => `<tr class="${a.who === 'rival' ? '' : 'aw-own'}"><th>${esc(a.name)}</th><td><b>「${esc(a.car)}」</b> ${who(a)}<small class="hint"> ${esc(a.company)} · ${bodyById(a.body).name}</small></td></tr>`).join('')}</table></div>`).join('')}
      <p class="note">기록은 최근 ${config.rivalry.awards.keep}건까지 남습니다. 올해의 차와 차급 부문은 평론, 기술상은 성능·연비·품질 등급, 디자인상은 디자인 등급으로 겨룹니다(심사위원 취향에 따라 조금씩 흔들립니다).</p></div>`;
  }
  /** 1.0.0 명예의 전당: 우리 회사 역대 기록(누르면 그 차종 계보로). 불명예는 접어 둔다 */
  function hallTab(): string {
    const s = game!.state, h = Q.hallOfFame(s);
    if (h.empty) return startCard() + '<div class="card hall"><h3>명예의 전당</h3><p class="hint">아직 낸 차가 없습니다. 차를 출시하면 가장 많이 팔린 차, 가장 비싼 차 같은 기록이 여기 쌓입니다.</p></div>';
    const fmtV = (k: string, v: number, m?: number) => k === 'sold' || k === 'soldName' ? `${num(v)}대` : k === 'pricey' || k === 'cheap' ? `${num(v)}만원` : k === 'review' || k === 'worstReview' || k === 'grade' ? `${score(v)}점`
      : k === 'profit' || k === 'loss' ? money(v, true) : k === 'payback' ? `출시 ${v}개월째` : k === 'long' ? `${v}개월` : k === 'month' ? `${num(v)}대 · ${Q.monthLabel(m ?? 0)}` : String(v);
    const card = (x: Q.HallCar) => { const g = Q.generationById(s, x.genId), n = s.nameplates.find((y) => y.id === x.nameplateId);
      return g ? `<button class="hall-it" data-act="hallGo" data-v="${x.nameplateId}"><span class="g-th">${thumb(genLook(g), -0.65, 160, 100)}</span><span class="hall-t"><small>${esc(x.label)}</small><b>${esc(n?.name ?? '')}${x.key === 'soldName' ? '' : ` <em>${g.number}세대</em>`}</b><span>${x.key === 'soldName' ? `${n?.generations.length ?? 0}세대 합계` : `${genYear(g)}년 출시`}</span></span><span class="hall-v ${x.key === 'loss' ? 'neg' : x.key === 'profit' ? 'pos' : ''}">${fmtV(x.key, x.value, x.month)}</span></button>` : ''; };
    const co = h.company.map((r) => `<tr><td>${esc(r.label)}</td><td class="r">${r.key === 'yearRev' || r.key === 'yearProfit' ? money(r.value, r.key === 'yearProfit') : r.key === 'rep' ? Math.round(r.value) : r.key === 'totalSold' ? `${num(r.value)}대` : r.key === 'names' ? `${r.value}개` : r.key === 'staff' ? `${esc(r.text ?? '')} · ${Math.floor(r.value / 12) ? `${Math.floor(r.value / 12)}년 ` : ''}${r.value % 12}개월` : r.key === 'motorWins' ? `${r.value}회 <small class="hint">${esc(r.text ?? '')}</small>` : r.key === 'motorBest' ? `${esc(r.text ?? '')} ${r.value}위` : num(r.value)}${r.year ? ` <small class="hint">${r.year}년</small>` : ''}</td></tr>`).join('');
    return `${startCard()}<div class="card hall"><h3>명예의 전당 <small class="hint">누르면 그 차종 계보로 갑니다</small></h3><div class="hall-grid">${h.cars.map(card).join('')}</div>
      ${h.shame.length ? `<details class="hall-shame"><summary><span class="lbl">불명예 ${h.shame.length}</span></summary><div class="hall-grid">${h.shame.map(card).join('')}</div></details>` : ''}</div>
      <div class="card"><h3>회사 기록</h3><table class="tbl hall-co">${co}</table><p class="note">연 매출·이익은 연 기록과 장부로 셉니다. 최고 평판은 해마다의 평판 변화로 거꾸로 셈한 연말 값과 지금 값 중 가장 높은 값입니다.</p></div>`;
  }
  /** 1.5.0 이 판의 시작 선택(시작 연도·조건)과 도전 과제 진행. 기본 선택(1970년·보통·도전 없음)이면 비운다 */
  function startCard(): string {
    const s = game!.state, st = Q.startOf(s), ch = Q.challengeInfo(s);
    if (!s.start && !s.trait) return '';
    const cond = config.newGame.conditions[st.condition].name, sc = Q.scenInfo(s), tr = Q.traitInfo(s);
    return `<div class="card st-start"><p class="lbl">이 판의 시작</p><p><b>${st.year}년 시작</b> · ${esc(diffName(s.difficulty))} · ${esc(cond)}${sc ? ` · 시나리오 「${esc(sc.name)}」${sc.tier ? ` '${esc(sc.tierName)}' 달성` : ''}` : ''} · 성향 ${esc(tr.name)}</p>
      ${ch.length ? `<p class="lbl" style="margin-top:8px">도전 과제</p><ul class="ch-list">${ch.map((c) => `<li${c.failed ? ' class="failed"' : ''}><b>${esc(c.name)}</b> ${c.failed ? `<span class="chip bad">실패 · ${c.failed.year}년${ib('term:도전 과제 실패')}</span><small>${esc(c.failed.why)}. 실패는 되돌릴 수 없습니다(${c.years ? `${c.years}년째에` : '첫해에'} 실패).</small>` : `<span class="chip on">지켜지는 중 · ${c.years ? `${c.years}년째` : '첫해'}</span>`}<small>${esc(c.desc)}</small></li>`).join('')}</ul>` : '<p class="hint">도전 과제 없음</p>'}</div>`;
  }
  function statsTab(): string {
    const nm = <T extends { id: string; name: string }>(list: T[]) => (id: string) => list.find((x) => x.id === id)?.name ?? id;
    return V.statsMain(game!.state, statsRange, { pt: nm(POWERTRAINS), body: nm(BODIES) }, startCard());
  }
  /** 1.5.0 지난 판의 차(이 기기에 모아 둔 목록) */
  const pastRuns = () => { const id = game ? PN.runId(game.state) : ''; return PN.loadPast().filter((r) => r.id !== id); };
  const pastLine = (c: PN.PastCar) => `${esc(BODIES.find((b) => b.id === c.body)?.name ?? c.body)} · ${esc(segName(c.segment))} · ${c.year}년 출시 · ${num(c.sold)}대`;
  function pastTab(): string {
    const runs = pastRuns();
    return `<div class="card past-card"><h3>지난 판의 차 ${ib('term:지난 판의 차')} <small class="hint">${runs.length}판</small></h3>
      ${runs.length ? runs.map((r) => `<details class="past-run" open><summary><b>${esc(r.company)}</b> <small class="hint">${r.startYear}년 시작 · 차종 ${r.cars.length}개</small></summary><div class="tblwrap"><table class="tbl"><tr><th>이름</th><th>차체 · 고객층 · 출시 · 누적 판매</th></tr>${[...r.cars].sort((a, b) => b.sold - a.sold).map((c) => `<tr><td><b>${esc(c.name)}</b></td><td>${pastLine(c)}</td></tr>`).join('')}</table></div></details>`).join('')
        : '<p class="hint" style="margin-top:8px">아직 모아 둔 이름이 없습니다. 차를 출시한 판을 저장하면 그 판의 차 이름이 이 기기에 모입니다.</p>'}
      ${runs.length ? '<div class="row end" style="margin-top:10px"><button class="btn danger" data-act="pastClear">목록 비우기</button></div>' : ''}</div>`;
  }
  /** [지난 이름] 고르기 창: 판별로 묶음(최근 판 순) 또는 전부 많이 팔린 순. 지금 판에서 쓰는 이름은 흐리게(고를 수 없음) */
  function showPastPick(target: string): void {
    const s = game!.state, used = new Set([...s.nameplates.map((n) => n.name), ...s.projects.map((p) => p.name)]), runs = pastRuns();
    const item = (c: PN.PastCar, co = '') => { const u = used.has(c.name); return `<button class="past-it" data-act="pastPick" data-k="${esc(target)}" data-v="${esc(c.name)}" ${u ? 'disabled aria-disabled="true"' : ''}><b>${esc(c.name)}</b><small>${pastLine(c)}${co ? ` · ${esc(co)}` : ''}${u ? ' · 지금 판에서 쓰는 중' : ''}</small></button>`; };
    const body = !runs.length ? '<p class="hint">아직 모아 둔 이름이 없습니다.</p>' : pastSort === 'sold'
      ? `<div class="past-list">${runs.flatMap((r) => r.cars.map((c) => ({ c, co: r.company }))).sort((a, b) => b.c.sold - a.c.sold).map((x) => item(x.c, x.co)).join('')}</div>`
      : runs.map((r) => `<p class="lbl" style="margin-top:8px">${esc(r.company)} <small class="hint">${r.startYear}년 시작</small></p><div class="past-list">${r.cars.map((c) => item(c)).join('')}</div>`).join('');
    $('#pick-body').innerHTML = `<h3>지난 판의 차 이름 ${ib('term:지난 판의 차')}</h3><div class="seg" role="group" aria-label="정렬" style="margin:8px 0">${([['recent', '최근 판 순'], ['sold', '많이 팔린 순']] as const).map(([k, l]) => `<button data-act="pastSort" data-k="${esc(target)}" data-v="${k}" aria-pressed="${pastSort === k}">${l}</button>`).join('')}</div>
      <div class="past-scroll">${body}</div><div class="row end" style="margin-top:10px"><button class="btn" data-act="pastClose">닫기</button></div>`;
    $('#pick').hidden = false; renderTop();
  }
  const pastBtn = (target: string) => `<button class="btn past-btn" data-act="pastOpen" data-v="${target}">지난 이름</button>`;
  function recordsView(): string {
    return (recTab === 'combo' ? comboTab() : recTab === 'news' ? newsTab() : recTab === 'years' ? yearsTab() : recTab === 'hall' ? hallTab() : recTab === 'awards' ? awardsTab() : recTab === 'stats' ? statsTab() : recTab === 'past' ? pastTab() : carsTab());
  }
  /** 지난 연 보고서 목록(0.8.0): 누르면 그해 보고서 창 */
  function yearsTab(): string {
    const ys = Q.reportYears(game!.state);
    return `<div class="card years-card"><h3>연 보고서 <small class="hint">${ys.length}건</small></h3>${ys.length ? `<div class="yr-years">${ys.map((y) => { const m = Q.yearReport(game!.state, y).money; return `<button class="btn" data-act="yearOpen" data-v="${y}"><b>${y}년</b><small>${m ? `판매 ${num(m.sold)}대 · 이익 ${money(m.profit, true)}` : ''}</small></button>`; }).join('')}</div>` : '<p class="hint" style="margin-top:8px">첫 해가 끝나면(12월 결산 뒤) 연 보고서가 여기 쌓입니다.</p>'}</div>${I.decadeButtons(game!.state)}`;
  }
  /** 조합 노트(5.5): 차체(세로) × 고객층(가로). 출시해 본 칸만 궁합·차 이름·평론, 나머지는 "?" */
  function comboTab(): string {
    const s = game!.state, notes = Q.comboNotes(s), open = new Set(Q.bodiesAt(s).map((b) => b.id));
    const cell = (b: string, g: string) => { const n = notes.find((x) => x.body === b && x.segment === g); return n ? `<td class="cn k${'◎○△×'.indexOf(n.mark)}"><b>${n.mark}</b><small>${esc(n.carName)}</small><small>평론 ${score(n.reviewAvg)}</small></td>` : '<td class="cn q">?</td>'; };
    return `<div class="card combo-card"><h3>조합 노트${ib('term:궁합')} <small class="hint">알아낸 조합 ${notes.length} / ${BODIES.length * SEGMENTS.length}칸</small></h3>
      <p class="hint" style="margin:6px 0 10px">차체와 고객층의 궁합(◎ 잘 맞음 · ○ 무난 · △ 덜 맞음 · × 안 맞음)은 그 조합으로 차를 한 번 출시해 봐야 알 수 있습니다. 칸에는 처음 낸 차와 평론이 적힙니다.</p>
      <div class="tblwrap"><table class="combo"><tr><th></th>${SEGMENTS.map((g) => `<th>${esc(g.name)}</th>`).join('')}</tr>${BODIES.map((b) => `<tr class="${open.has(b.id) ? '' : 'off'}"><th>${esc(b.name)}${open.has(b.id) ? '' : '<small>연구 필요</small>'}</th>${SEGMENTS.map((g) => cell(b.id, g.id)).join('')}</tr>`).join('')}</table></div></div>`;
  }
  /** 뉴스 목록(최신이 위): 예고·시작·끝·규제·결정 결과 구분, 누르면 신문 한 장 */
  function newsTab(): string {
    const list = Q.newsLog(game!.state), up = Q.upcomingEvents(game!.state);
    return `<div class="card news-card"><h3>뉴스 <small class="hint">${list.length}건</small></h3>
      ${up.length ? `<div class="warnbox" style="margin:8px 0">다가오는 사건: ${up.map((x) => `${esc(x.warn)}(약 ${x.monthsLeft}개월 뒤)`).join(' / ')}</div>` : ''}
      ${list.length ? `<ul class="newslist">${list.map((n, i) => { const k = n.category; return `<li><button class="nl k-${k}" data-act="newsOpen" data-v="${i}"><span class="chip">${NEWS_KIND[k]}</span><small>${esc(n.date)}</small><span class="nt">${esc(newsLine(n.text))}</span></button></li>`; }).join('')}</ul>` : '<p class="hint" style="margin-top:8px">아직 뉴스가 없습니다. 시대 사건의 예고·시작·끝과 회사에 생긴 일이 여기 모입니다.</p>'}</div>`;
  }
  function carsTab(): string {
    const s = game!.state, gens = allGens(s);
    if (!gens.length) return `<div class="card"><div class="rec-co">${myLogo(36)}<b>${esc(s.companyName)}</b></div><h3>기록</h3><p class="hint">아직 낸 차가 없습니다. 차를 출시하면 그 순간의 사진과 평론, 판매 기록이 여기 남습니다.</p></div>`;
    const total = gens.reduce((a, g) => a + g.totalSold, 0);
    // 1.0.0 정렬·필터(기기에 기억): 출시 순(첫 세대)·많이 팔린 순·이익(개발비 뺀) 큰 순·평론(가장 좋은 세대) 높은 순·판매 기간 긴 순
    const onSale = (n: typeof s.nameplates[number]) => n.generations.some((g) => g.status !== 'discontinued');
    const val = (n: typeof s.nameplates[number]): number => linView.sort === 'sold' ? n.generations.reduce((a, g) => a + g.totalSold, 0) : linView.sort === 'profit' ? Q.nameplatePnL(s, n.id)?.net ?? 0
      : linView.sort === 'review' ? Math.max(...n.generations.map((g) => g.reviewAvg)) : linView.sort === 'long' ? n.generations.reduce((a, g) => a + g.sales.length, 0) : -n.generations[0].launchMonth;
    const nps0 = [...s.nameplates].filter((n) => n.generations.length && (linView.filter === '' || (linView.filter === 'on') === onSale(n))).sort((a, b) => val(b) - val(a) || a.id - b.id);
    const nps = nps0.flatMap((n) => n.baseOf !== undefined && nps0.some((x) => x.id === n.baseOf) ? [] : [n, ...(n.baseOf === undefined ? nps0.filter((x) => x.baseOf === n.id) : [])]); // 1.3.0 파생 차종은 바탕 차종 바로 아래
    const bar = `<div class="card lin-bar"><div class="seg lin-sort" role="group" aria-label="정렬">${LIN_SORTS.map(([k, l]) => `<button data-act="linSort" data-v="${k}" aria-pressed="${linView.sort === k}">${l}</button>`).join('')}</div>
      <div class="s-chips" role="group" aria-label="거르기">${([['', '전체'], ['on', '판매 중'], ['off', '단종']] as const).map(([k, l]) => `<button class="s-chip" data-act="linFilter" data-v="${k}" aria-pressed="${linView.filter === k}">${l}</button>`).join('')}</div></div>`;
    const genCard = (l: ReturnType<typeof Q.lineage>[number]) => {
      const g = Q.generationById(s, l.generationId)!, ph = ui.photos[g.id], lift = g.editions.find((e) => e.kind === 'facelift'), lph = lift ? ui.photos[`e${lift.id}`] : undefined;
      return `<article class="rec" data-gen="${g.id}"><div class="ph">${ph ? `<img src="${ph}" alt="${esc(nameOf(g))} ${g.number}세대 출시 사진">` : thumb(genLook(g, g.editions[0].id), -0.65, 320, 200)}
        ${lift ? `<div class="lift-ph" title="페이스리프트 뒤 모습">${lph ? `<img src="${lph}" alt="페이스리프트 뒤 사진">` : thumb(genLook(g, lift.id), -0.65, 160, 100)}<span>바뀐 얼굴</span></div>` : ''}</div>
        <div class="bd"><h3>${l.number}세대 <small class="hint">${bodyById(g.body).name}</small></h3>
        <div class="meta">${Q.monthLabel(l.launchMonth)} 출시 · 평론 ${score(l.reviewAvg)} · 누적 ${num(l.totalSold)}대<br>${esc(EQ.equipLine(edEquip(currentEdition(g))))}${lift ? `<br>페이스리프트 ${Q.monthLabel(monthOf(lift.launchWeek))}` : ''}</div>
        <div class="row">${g.opus ? '<span class="chip opus">수작</span>' : ''}${g.masterpiece ? '<span class="chip gold">명차</span>' : ''}<span class="chip ${l.status === 'onSale' ? 'on' : ''}">${esc(l.label)}</span>${lift ? '<span class="chip">페이스리프트</span>' : ''}${g.recalls ? `<span class="chip bad">리콜 ${g.recalls}번</span>` : ''}${l.variant ? `<span class="chip">${esc(Q.variantById(l.variant)?.name ?? '')}</span>` : ''}</div>
        ${l.fromGen !== null ? `<p class="hint rec-from">${esc(derivLine(g))}</p>` : ''}
        ${l.critiques.length ? `<details class="rec-crit"><summary>평론가 시승기 ${l.critiques.length}명</summary>${critiqueList(g.id)}</details>` : ''}${l.wins.length ? `<details class="rec-crit"><summary>직원 성과 ${l.wins.length}건</summary>${winsList(l.wins)}</details>` : ''}</div></article>`;
    };
    return `<div class="card"><div class="rec-co">${myLogo(36)}<b>${esc(s.companyName)}</b></div><h3>지금까지 낸 차 ${gens.length}대</h3><div class="kpis">${kpi('누적 판매', `${qty(total)}<span>대</span>`)}${kpi('차종', `${nps.length}<span>개</span>`)}${kpi('명차', `${gens.filter((g) => g.masterpiece).length}<span>대</span>`)}${gens.some((g) => g.opus) ? kpi('수작', `${gens.filter((g) => g.opus).length}<span>대</span>`) : ''}${kpi('평판', String(Math.round(s.reputation)))}</div></div>
      ${bar}${nps.length ? '' : '<div class="card"><p class="hint">조건에 맞는 차종이 없습니다.</p></div>'}${nps.map((n) => `<div class="card lineage-card${n.baseOf !== undefined ? ' deriv' : ''}" data-np="${n.id}" id="np-${n.id}"><p class="lbl">${n.baseOf !== undefined ? `↳ 「${esc(s.nameplates.find((x) => x.id === n.baseOf)?.name ?? '')}」의 파생 모델 · ${esc(Q.variantById(n.variant)?.name ?? '')}` : '차종 계보'}</p><h3>${esc(n.name)} <small class="hint">${n.generations.length}세대 · 누적 ${num(n.generations.reduce((a, g) => a + g.totalSold, 0))}대 · 이름값 ${EQ_WORD(Q.nameplateEquity(s, n.id))}</small></h3>
        ${I.nameplatePnlLine(s, n.id)}<div class="lineage">${Q.lineage(s, n.id).map(genCard).join('<span class="arrow" aria-hidden="true">→</span>')}</div></div>`).join('')}`;
  }

  // ----- 파산 -----
  function showGameOver(): void {
    gameOverShown = true; $('#toasts').innerHTML = '';
    const s = game!.state, months = Math.floor(s.week / config.time.weeksPerMonth), gens = allGens(s);
    title.className = 'cover over'; title.hidden = false;
    title.innerHTML = `<div class="inner"><div class="eyebrow"><i></i>${esc(s.companyName)} · ${esc(game!.dateLabel)}</div><div class="big">회사가 파산했습니다</div><p class="tag">현금이 ${diffOf(s).bankruptcyMonths}개월 넘게 마이너스였습니다.</p>
      <div class="kpis">${kpi('버틴 기간', `${Math.floor(months / 12)}<span>년</span> ${months % 12}<span>개월</span>`)}${kpi('낸 차', `${gens.length}<span>대</span>`)}${kpi('누적 판매', `${num(gens.reduce((a, g) => a + g.totalSold, 0))}<span>대</span>`)}</div>
      <button class="btn ${s.loan.bailoutUsed ? '' : 'ink'}" data-act="bailout" ${s.loan.bailoutUsed ? 'disabled' : ''}>${s.loan.bailoutUsed ? '구제 금융을 받을 수 없습니다' : `구제 금융 받고 계속하기(남은 ${bailInfo().left}번)`}</button>
      <p class="note">${bailInfo().line}. ${s.loan.bailoutUsed ? `${bailInfo().why} ` : `구제 금융을 받으면 현금이 0이 되고, 평판이 ${-config.bankruptcy.bailoutRep} 떨어지며, 대출 한도가 절반이 됩니다. `}이전 저장 칸을 불러와 다시 해 볼 수도 있습니다.</p>
      <div class="row"><button class="go" data-act="newGame" style="flex:1">새 게임</button><button class="btn" data-act="home" style="flex:1;min-height:56px">처음 화면(불러오기)</button></div></div><div class="ver">v${CAR_VERSION}</div>`;
    renderTop();
  }

  // ---------- 로고 만들기(새 게임 화면·메뉴) ----------
  /** 지금 꾸미는 로고: 새 게임 화면이면 초안, 게임 중이면 이 게임의 로고 */
  const logoTarget = (): LogoSpec => (!title.hidden && titleMode === 'new' ? logoDraft : ui.logo);
  function logoMaker(L: LogoSpec): string {
    const sw = (k: 'bg' | 'fg', list: string[]) => `<div class="lg-sw" role="group" aria-label="${k === 'bg' ? '바탕색' : '금속색'}">${list.map((c) => `<button class="lg-c" data-act="lg" data-k="${k}" data-v="${c}" aria-pressed="${L[k] === c}" aria-label="${c}"><i style="background:${c}"></i></button>`).join('')}</div>`;
    const shapes = (Object.keys(LOGO_SHAPES) as (keyof typeof LOGO_SHAPES)[]).map((k) => `<button class="lg-o" data-act="lg" data-k="shape" data-v="${k}" aria-pressed="${L.shape === k}" title="${LOGO_SHAPES[k]}">${logoSvg({ ...L, shape: k }, 34)}<small>${LOGO_SHAPES[k]}</small></button>`).join('');
    const marks = (Object.keys(LOGO_MARKS) as (keyof typeof LOGO_MARKS)[]).map((k) => `<button class="lg-o" data-act="lg" data-k="mark" data-v="${k}" aria-pressed="${L.mark === k}" title="${LOGO_MARKS[k]}">${logoSvg({ ...L, mark: k, text: k === 'text' && !L.text ? '가' : L.text }, 34)}<small>${LOGO_MARKS[k]}</small></button>`).join('');
    return `<div class="logo-maker"><div class="lg-head"><div class="lg-prev" aria-label="로고 미리 보기">${logoSvg(L, 72)}</div><div class="lg-side"><b>회사 로고</b><button class="btn" data-act="lgRand">무작위</button><label class="lg-bd"><input type="checkbox" id="lg-border" ${L.border ? 'checked' : ''}> 안쪽 테두리</label></div></div>
      <p class="lbl">엠블럼 틀</p><div class="lg-grid">${shapes}</div>
      <p class="lbl">바탕색</p>${sw('bg', LOGO_BG)}
      <p class="lbl">안쪽 문양</p><div class="lg-grid">${marks}</div>
      ${L.mark === 'text' ? `<label class="lbl" for="lg-text">이니셜(한두 글자, 한글·영문)</label><input class="namein lg-text" id="lg-text" type="text" maxlength="2" value="${esc(L.text)}" placeholder="가" autocomplete="off">` : ''}
      <p class="lbl">금속색(테두리·문양)</p>${sw('fg', LOGO_FG)}</div>`;
  }
  /** 로고를 바꾼 뒤: 만들기 칸만 다시 그리고(입력 중인 회사 이름은 그대로) 상단바도 바꾼다 */
  function logoChanged(light = false): void {
    const box = document.querySelector('.logo-maker'), L = logoTarget();
    if (box && light) { // 글자 입력 중: 입력 칸을 바꾸지 않는다(한글 조합이 끊기지 않게)
      box.querySelector('.lg-prev')!.innerHTML = logoSvg(L, 72);
      const tb = box.querySelector('[data-k="mark"][data-v="text"]'); if (tb) tb.innerHTML = `${logoSvg({ ...L, mark: 'text', text: L.text || '가' }, 34)}<small>${LOGO_MARKS.text}</small>`;
      for (const b of box.querySelectorAll<HTMLElement>('[data-k="shape"]')) { const k = b.dataset.v as LogoSpec['shape']; b.innerHTML = `${logoSvg({ ...L, shape: k }, 34)}<small>${LOGO_SHAPES[k]}</small>`; } // 틀 미리 보기에도 바꾼 이니셜
    } else if (box) box.outerHTML = logoMaker(L);
    const mini = document.querySelector('.lg-mini'); if (mini) mini.innerHTML = logoSvg(L, 30);
    if (game) renderTop();
  }
  function showLogoSheet(): void {
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>메뉴</div><h2>회사 로고 바꾸기</h2>${logoMaker(ui.logo)}<div class="row end" style="margin-top:12px"><button class="btn" data-act="settings">← 설정</button><button class="btn ink" data-act="closeSheet">완료</button></div>`;
    openSheet(true); renderTop();
  }

  // ---------- 1.5.0 새 게임 선택지(시작 연도·조건·도전 과제) ----------
  /** 고른 시작 연도·조건으로 시작할 때의 한 줄(시작 현금은 고른 난이도 기준). 6.2.0 시나리오면 시나리오의 연도·현금 배수·본사·빚 */
  const nsScenDef = () => (nsScen === 'free' ? null : config.scenario.list[nsScen] as { year: number; cash: number; hq?: number; debt?: number; rep?: number; crisis?: string });
  const nsYearNow = () => nsScenDef()?.year ?? nsYear;
  const nsLine = () => {
    const sd = nsScenDef(), y = nsYearNow(), Y = config.newGame.byYear[String(y) as keyof typeof config.newGame.byYear], base = config.difficulty[diffSel].cash * Y.cash, cash = base * config.newGame.conditions[nsCond].cash * (sd?.cash ?? 1);
    return `${y}년 1월 시작 · 시작 현금 ${money(cash)}${sd?.debt ? ` · 대출 ${money(base * sd.debt)}` : ''} · 본사 ${Math.max(Y.hq, sd?.hq ?? 0)}등급 · 공장 ${Y.factory}등급 · 직원 ${config.start.roles.length + Y.roles.length}명${sd?.rep !== undefined ? ` · 평판 ${sd.rep}` : ''}${y > config.time.startYear ? ` · ${y - config.newGame.techSlackYears}년까지 나온 기술은 연구를 마친 상태` : ''}`;
  };
  const nsCrisisNow = () => (nsScenDef()?.crisis as typeof nsCrisis | undefined) ?? nsCrisis;
  /** 6.2.0 아래 띠의 고른 것 한 줄 */
  const nsPicked = () => `${nsScen === 'free' ? '자유 판' : esc(config.scenario.list[nsScen].name)} · ${nsTrait === 'none' ? '성향 없음' : esc(config.trait.list[nsTrait].name)} · ${esc(config.difficulty[diffSel].name)} · ${nsYearNow()}년 · 위기 ${Q.CRISIS_MODE_NAME[nsCrisisNow()]}${nsNem ? '' : ' · 숙적 끔'}`;
  function newGameOpts(): string {
    const C = config.newGame, sd = nsScenDef();
    const yearLock = sd ? `<p class="hint ns-lock">시나리오 「${esc(config.scenario.list[nsScen as Exclude<ScenarioId, 'free'>].name)}」는 ${sd.year}년에 시작합니다.</p>` : '';
    const crisisLock = sd?.crisis ? `<p class="hint ns-lock">이 시나리오는 위기 사건이 ${Q.CRISIS_MODE_NAME[sd.crisis as 'often']}으로 고정됩니다.</p>` : '';
    return `<div id="ns-box"><p class="lbl" style="margin-top:6px">시작 연도</p><div class="seg ns-year" role="group" aria-label="시작 연도">${Q.START_YEARS.map((y) => `<button data-act="nsYear" data-v="${y}" aria-pressed="${nsYearNow() === y}" ${sd ? 'disabled' : ''}>${y}년${y === config.time.startYear ? '<small>기본</small>' : ''}</button>`).join('')}</div>${yearLock}
      <div class="ns-two"><div><p class="lbl">시작 조건</p><div class="seg ns-cond" role="group" aria-label="시작 조건">${Q.CONDITIONS.map((k) => `<button data-act="nsCond" data-v="${k}" aria-pressed="${nsCond === k}">${esc(C.conditions[k].name)}<small>현금 ×${C.conditions[k].cash}</small></button>`).join('')}</div>
</div><div><p class="lbl">위기 사건 ${ib('term:위기 사건')}</p><div class="seg ns-crisis" role="group" aria-label="위기 사건">${Q.CRISIS_MODES.map((k) => `<button data-act="nsCrisis" data-v="${k}" aria-pressed="${nsCrisisNow() === k}" ${sd?.crisis ? 'disabled' : ''}>${Q.CRISIS_MODE_NAME[k]}${k === 'normal' ? '<small>기본</small>' : ''}</button>`).join('')}</div>${crisisLock}</div></div>
      <div><p class="lbl">숙적 구도 ${ib('term:숙적 구도')}</p><div class="seg ns-nem" role="group" aria-label="숙적 구도">${[false, true].map((on) => `<button data-act="nsNem" data-v="${on ? 1 : 0}" aria-pressed="${nsNem === on}">${on ? '켬<small>기본</small>' : '끔'}</button>`).join('')}</div></div>
      <p class="hint ns-line" id="ns-line">${esc(nsLine())}</p>
      <details class="ns-chal"${nsChal.size ? ' open' : ''}><summary>도전 과제 <small>(선택, 여러 개 가능 · 보상 없이 기록에만 남습니다)</small></summary><div class="ns-cg">${Q.CHALLENGES.map((k) => { const c = C.challenges[k], off = !!c.minYear && nsYearNow() < c.minYear;
        return `<label class="chk ns-c${off ? ' off' : ''}"><input type="checkbox" data-ch="${k}" ${nsChal.has(k) && !off ? 'checked' : ''} ${off ? 'disabled' : ''}> <b>${esc(c.name)}</b><small>${esc(c.desc)}</small></label>`; }).join('')}</div></details>
      <details class="seed-det"><summary>시드(같은 시드면 같은 판)</summary><input class="namein" id="t-seed" type="text" inputmode="numeric" placeholder="비우면 무작위" autocomplete="off" value="${esc(nsSeed)}"></details></div>`;
  }
  /** 6.2.0 시나리오 고르기: 자유 판 + 시나리오 8종(시작·조건·목표·기한, 이 기기에 남은 달성 기록) */
  function nsScenList(): string {
    const best = PN.loadScenBest(), T = config.scenario.tierNames;
    const card = (id: ScenarioId, name: string, desc: string, rows: string[], rec: string) => `<button class="opt ns-sc" data-act="nsScen" data-v="${id}" aria-pressed="${nsScen === id}"><b>${esc(name)}${rec ? ` <span class="chip on">${esc(rec)}</span>` : ''}</b><small>${esc(desc)}</small>${rows.map((r) => `<small class="ns-r">${r}</small>`).join('')}</button>`;
    return `<p class="hint">조건이 걸린 판입니다. 목표는 세 단계(${T.join('·')})이고, 기한이 지나거나 목표에 못 닿아도 판은 그대로 이어집니다. 달성 기록은 이 기기에 남고 다음 판에 이득은 없습니다.</p>
      <div class="opts ns-scs">${card('free', '자유 판', '조건과 목표가 없는 기본 판입니다. 시작 연도·조건은 세부 설정에서 고릅니다.', [], '')}${Q.scenarioList().map((x) => card(x.id, x.name, x.desc,
        [`<b>시작</b> ${x.year}년`, `<b>조건</b> ${x.rules.length ? esc(x.rules.join(' · ')) : '없음'}`, `<b>목표</b> ${esc(x.goal)}`, `<b>기한</b> ${x.year + x.years - 1}년 말(${x.years}년)`],
        best[x.id] ? `기록: ${T[best[x.id] - 1]}` : '')).join('')}</div>`;
  }
  /** 6.2.0 회사 성향 고르기(장점만, 무엇을 골라도 손해 없음) */
  function nsTraitList(): string {
    const card = (id: TraitId) => {
      const d = id === 'none' ? null : Q.traitDef(id);
      return `<button class="opt ns-tr" data-act="nsTrait" data-v="${id}" aria-pressed="${nsTrait === id}"><b>${d ? esc(d.name) : '성향 없음'}</b><small>${d ? esc(d.desc) : '가산 없이 기본 그대로 시작합니다.'}</small>${d ? Q.traitLines(id as Exclude<TraitId, 'none'>).map((l) => `<small class="ns-r"><b>${esc(l.text)}</b> ${esc(l.label)}</small>`).join('') + `<small class="ns-r">칭호 ${d.miles.map((m) => `「${esc(m.title)}」`).join(' ')}</small>` : ''}</button>`;
    };
    return `<p class="hint">회사 성향은 장점만 있는 선택입니다. 판이 진행되며 성향마다 이정표 두 개가 열리고, 이루면 칭호와 평판 +${config.trait.milestoneRep}을 받습니다. 판 중간에 바꿀 수 없습니다. ${ib('term:회사 성향')}</p>
      <div class="opts ns-trs">${(['none', ...Q.TRAITS] as TraitId[]).map(card).join('')}</div>`;
  }
  /** 연도·조건을 바꾼 뒤: 입력 중인 회사 이름·시드는 그대로 두고 선택지 칸만 다시 그린다 */
  function nsChanged(): void {
    for (const k of Q.CHALLENGES) { const m = config.newGame.challenges[k].minYear; if (m && nsYearNow() < m) nsChal.delete(k); }
    nsSeed = (document.getElementById('t-seed') as HTMLInputElement | null)?.value ?? nsSeed;
    const box = document.getElementById('ns-box'), open = !!box?.querySelector<HTMLDetailsElement>('.ns-chal')?.open;
    if (box) box.outerHTML = newGameOpts();
    if (open) document.querySelector<HTMLDetailsElement>('.ns-chal')!.open = true; // 펼친 도전 과제는 펼친 채로
    const pk = document.getElementById('ns-picked'); if (pk) pk.innerHTML = nsPicked();
  }

  // ---------- 처음 화면 ----------
  async function showTitle(): Promise<void> {
    sheet.hidden = true;
    const saves = await S.list(), newest = saves.filter((x) => x.key !== 'backup').sort((a, b) => b.when.localeCompare(a.when))[0];
    const info = (x: S.SlotInfo) => `${esc(x.company)} · ${esc(diffName(x.difficulty))} · ${esc(Q.dateLabel(x.week))} · 차 ${x.cars}종`;
    const home = `<div class="row">${newest ? `<button class="go" data-act="continue" data-v="${newest.key}">이어 하기 <small style="font-weight:600;font-size:12px">${info(newest)}</small></button>` : ''}<button class="go ${newest ? 'dark' : ''}" data-act="titleNew">새 게임</button></div>
      ${saves.length ? `<p class="lbl" style="margin-top:8px">저장된 게임</p><div class="menu-slots">${saves.map((x) => `<div class="slot wl">${logoSvg(x.logo, 32)}<div><b>${slotName(x.key)}</b><small>${info(x)} · ${esc(x.when.slice(0, 16).replace('T', ' '))}</small></div><button class="btn" data-act="loadSlot" data-v="${x.key}">불러오기</button></div>`).join('')}</div>` : ''}
      <button class="btn" data-act="import" style="margin-top:4px">파일에서 불러오기</button>`;
    // 6.2.0 새 게임은 단계(회사·시나리오·성향·세부 설정)로 나누고, 아래 띠의 [회사 세우기]는 늘 보인다(기본값이면 바로 시작)
    const STEPS: [typeof nsStep, string][] = [['co', '회사'], ['scen', '시나리오'], ['trait', '성향'], ['more', '세부 설정']];
    const panel = (k: typeof nsStep, html: string) => `<div class="ns-panel" data-step="${k}"${nsStep === k ? '' : ' hidden'}>${html}</div>`;
    const form = `<div class="seg ns-steps" role="tablist" aria-label="새 게임 단계">${STEPS.map(([k, l], i) => `<button role="tab" data-act="nsStep" data-v="${k}" aria-selected="${nsStep === k}" aria-pressed="${nsStep === k}"><small>${i + 1}</small>${l}</button>`).join('')}</div>
      ${panel('co', `<div class="ns-cols"><div class="ns-col"><label for="t-co">회사 이름</label><input class="namein" id="t-co" type="text" maxlength="16" placeholder="새 회사" autocomplete="off">
      <details class="logo-det"><summary><span class="lg-mini">${logoSvg(logoDraft, 30)}</span>회사 로고 꾸미기 <small>(나중에 메뉴에서도 바꿀 수 있습니다)</small></summary>${logoMaker(logoDraft)}</details></div>
      <div class="ns-col"><p class="lbl">난이도</p><div class="opts diffs">${Q.difficultyInfo().map((d) => `<button class="opt diff" data-act="diff" data-v="${d.id}" aria-pressed="${diffSel === d.id}"><b>${esc(d.name)}${d.isDefault ? ' <small>(기본)</small>' : ''}</b><small>${esc(d.desc)}</small><small>시작 현금 ${money(d.cash)} · 대출 기본 한도 ${money(d.loanBase)} · 파산까지 ${d.bankruptcyMonths}개월 · 구제 금융 ${d.bailouts ? `${d.bailouts}번` : '없음'}</small></button>`).join('')}</div></div></div>`)}
      ${panel('scen', nsScenList())}${panel('trait', nsTraitList())}${panel('more', newGameOpts())}
      <p class="note">게임 이름은 가칭입니다. 경쟁사 이름과 로고는 실제 브랜드를 본뜬 가상의 것입니다.</p>
      <div class="ns-foot"><p class="ns-picked" id="ns-picked">${nsPicked()}</p><div class="row"><button class="btn" data-act="titleHome">돌아가기</button><button class="go" data-act="startNew">회사 세우기 <span aria-hidden="true">→</span></button></div></div>`;
    title.innerHTML = titleMode === 'new' ? `<div class="inner wide ns-new"><div class="gname ns-g">${logoSvg(DEFAULT_LOGO, 40)}새 회사 세우기</div>${form}</div><div class="ver">v${CAR_VERSION}</div>`
      : `<div class="inner"><div class="gname">${logoSvg(DEFAULT_LOGO, 64)}카 컴퍼니</div><p class="tag">1970년, 직원 4명의 작은 공장에서 시작합니다. 차를 기획·개발·출시해 판매하며 회사를 키웁니다.</p>${home}<p class="note">게임 이름은 가칭입니다. 경쟁사 이름과 로고는 실제 브랜드를 본뜬 가상의 것입니다.</p></div><div class="ver">v${CAR_VERSION}</div>`;
    title.className = titleMode === 'new' ? 'cover ns' : 'cover'; title.hidden = false; markMore(title);
    if (titleMode === 'new') $('#t-co').focus();
    renderTop();
    if (!syncChecked && sync?.id) { syncChecked = true; void syncCheck(false); } // 1.6.0 게임을 열 때 한 번
  }
  const slotName = (k: S.SlotKey) => (k === 'auto' ? '자동 저장' : k === 'backup' ? '연동 전 백업' : `저장 칸 ${k.slice(-1)}`);
  function adopt(g: Game, extra: S.UiExtra): void {
    game = g; ui = extra; screen = 'garage'; subView = null; garageSub = null; subSel = null; ordSet = null; // 3.1.0 운영 전환은 UI 상태(불러오면 본사 화면)
    draft = null; launch = null; lift = null; draftNote = '';
    restorePlan(extra.plan); garageId = -1; garageSum = true; cmpSel.clear(); gameOverShown = false; officeEvents.length = 0; thumbs.clear();
    coTab = 'sum'; recTab = 'cars'; staffSel = null; devSel = null; todaySel = null; devFrom = 'car'; mkLast = 'rivals'; techSel = null; rivalSel = null; pSec = 'staff'; allocWhy = ''; staffPick = new Set();
    roller.forget(); plArrow = ''; // 7.2.1 전 게임의 숫자에서 굴리지 않는다
    garagePrice.clear(); devLog.clear(); devPrev.clear(); lastPanel = ''; lastOv = ''; dirty = false; noteLog = []; noteSeen = noteId;
    logDev(); // 주간 기록은 화면 메모리에만 있어 불러오면 비므로, 지금 상태 한 줄로 시작한다
    candSeen.clear(); for (const c of g.state.candidates) candSeen.add(c.id); // 불러온 판에 이미 있던 후보는 알리지 않는다
    title.hidden = true; sheet.hidden = true; makeStage(); setSpeed(1);
    $('#toasts').innerHTML = ''; $('#toasts').classList.remove('open'); keyed.clear(); // 전 게임의 알림을 남기지 않는다
    render();
  }
  async function loadKey(k: S.SlotKey): Promise<void> {
    const d = await S.get(k);
    const r = d ? S.parse(d) : { ok: false as const, error: '빈 칸입니다' };
    if (!r.ok) return err(r.error);
    adopt(r.game, r.ui); { const n = slotName(k); toast(`${n}${josa(n, '을/를')} 불러왔습니다.`); }
  }
  function importFile(): void {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      const r = S.parseText(await f.text());
      if (!r.ok) return err(r.error);
      if (game && title.hidden && dirty && !(await ask('마지막 저장 뒤의 진행은 사라집니다. 파일을 불러올까요?', '불러오기'))) return;
      adopt(r.game, r.ui); toast('파일에서 불러왔습니다');
    };
    inp.click();
  }

  // ---------- 메뉴(저장·불러오기·내보내기·설정·되돌리기·처음 화면) ----------
  async function showMenu(): Promise<void> {
    if (!game) return;
    const saves = await S.list(), by = new Map(saves.map((x) => [x.key, x]));
    const line = (k: S.SlotKey) => { const x = by.get(k); return x ? `${esc(x.company)} · ${esc(diffName(x.difficulty))} · ${esc(Q.dateLabel(x.week))} · ${esc(x.when.slice(0, 16).replace('T', ' '))}` : '비어 있음'; };
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>메뉴</div><h2>저장과 불러오기</h2><p class="hint menu-diff" style="margin:-4px 0 10px">이 게임의 난이도: <b>${esc(diffName(game.state.difficulty))}</b> (게임 중에는 바꿀 수 없습니다)</p><div class="menu-slots">
      ${S.SLOT_KEYS.map((k, i) => `<div class="slot"><div><b>저장 칸 ${i + 1}</b><small>${line(k)}</small></div><div class="row"><button class="btn ink" data-act="saveSlot" data-v="${k}">저장</button><button class="btn" data-act="loadSlot" data-v="${k}" ${by.has(k) ? '' : 'disabled'}>불러오기</button></div></div>`).join('')}
      <div class="slot"><div><b>자동 저장</b><small>${esc(saveWhen())} · ${line('auto')}</small></div><button class="btn" data-act="loadSlot" data-v="auto" ${by.has('auto') ? '' : 'disabled'}>불러오기</button></div></div>
      <div class="row" style="margin-top:10px"><button class="btn" data-act="export">파일로 내보내기</button><button class="btn" data-act="import">파일에서 가져오기</button></div>
      <p class="note">브라우저 저장소는 지워질 수 있으니 파일로 내보내 두는 것이 안전합니다.</p>
      ${syncBox()}
      ${undoLine()}
      <button class="btn menu-set" data-act="settings" style="width:100%;margin-top:10px">설정 <small>시간·알림·소리·저장·화면</small></button>
      <p class="note help-line">이 게임의 역사 사건과 시장 수치는 게임에 맞게 어림한 것이라 실제와 다를 수 있습니다.</p>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="home">처음 화면으로</button><button class="btn ink" data-act="closeSheet">닫기</button></div>`;
    openSheet(); renderTop();
  }
  // ---------- 1.0.0 설정 화면: 시간(자동 멈춤)·알림(종류별)·소리·저장(자동 저장)·화면(로고·디버그). 값은 예전과 같은 기기 저장소 키 ----------
  const SET_TABS = [['time', '시간'], ['note', '알림'], ['decide', '결정'], ['sound', '소리'], ['save', '저장'], ['view', '화면'], ['cheat', '치트']] as const;
  type SetTab = typeof SET_TABS[number][0];
  let setTab: SetTab = 'time';
  const onOff = (act: string, v: string, label: string, on: boolean, sub = '', dis = false) => `<div class="toggle"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><button class="btn" data-act="${act}" data-v="${v}" aria-pressed="${on}" ${dis ? 'disabled' : ''}>${on ? '켜짐' : '꺼짐'}</button></div>`;
  const scrOff = (k: NoteCat, n: string, f: string) => `<div class="toggle"><span>${n}${f ? '<small>끌 수 없습니다</small>' : ''}</span><button class="btn" data-act="noteCat" data-v="${k}" aria-pressed="${noteOn(k)}" ${f ? 'disabled' : ''}>${noteOn(k) ? '화면에 띄움' : '기록함만'}</button></div>`; // 7.6.0
  const revealOn = () => { try { return localStorage.getItem(REVEAL_KEY) !== '0'; } catch { return true; } };
  function showSettings(t: SetTab = setTab): void {
    if (!game) return;
    setTab = t;
    const auto = lastAuto !== null ? Q.monthLabel(monthOf(lastAuto)) : '아직 없음';
    const body = t === 'time' ? `<p class="lbl">자동 멈춤</p><div class="set-list">${PAUSE_ITEMS.map(([k, n]) => onOff('autoPause', k, n, pauseOn[k])).join('')}</div>
        <p class="note">켜 둔 항목이 생기면 시간을 멈추고 알림을 띄웁니다. 끄면 알림만 띄우고 시간은 계속 흐릅니다. [다음 일까지]도 켜 둔 항목에서 멈춥니다.</p>`
      : t === 'note' ? `<p class="lbl">알림 종류<small class="hint"> · 화면에 띄움 / 기록함만</small></p><div class="set-list note-topics">${NOTE_CATS.slice(0, TOPIC_N).map(([k, n, f]) => scrOff(k, n, f)).join('')}</div>
        <p class="lbl">그 밖의 안내</p><div class="set-list">${NOTE_CATS.slice(TOPIC_N).filter(([k]) => k !== 'pauseStop').map(([k, n, f]) => scrOff(k, n, f)).join('')}${onOff('yearAuto', '', '연 보고서·10년 회고를 자동으로 열기', noteCfg.yearOpen, '12월 결산 뒤 창을 열고 [다음 일까지]를 멈춥니다. 끄면 "나왔습니다 · 보기" 알림만 띄웁니다')}</div>
        <p class="note">'기록함만'인 종류는 화면에 띄우지 않고 위쪽 [새 소식 n건]과 할 일 창의 알림 탭(지난 알림 기록)에 쌓입니다. 열면 읽음이 됩니다. 경고·결정 대기·시간을 멈춘 알림, 내가 방금 한 조작의 결과(되돌리기·할 수 없다는 안내 포함)는 늘 띄웁니다. 기본으로 기록함만인 일상 알림을 화면에 띄우면 짧게(${config.notify.dailyMs / 1000}초) 떠 있습니다. 같은 주에 같은 종류 알림이 2개 이상 오면 "경쟁사 신차·동향 3건"처럼 한 알림으로 묶고, [펼쳐 보기]를 누르면 그 종류의 지난 알림 기록이 열립니다. 시간 멈춤은 시간 설정의 자동 멈춤으로 따로 정합니다.</p>
        <p class="lbl">할 일에서 다시 알리지 않는 종류</p>${todoMute.size ? `<div class="set-list todo-muted">${[...todoMute].map((k) => `<div class="toggle"><span>${esc(TODO_KIND_NAME[k as Q.TodoKind] ?? k)}</span><button class="btn" data-act="todoUnmute" data-v="${esc(k)}">다시 알리기</button></div>`).join('')}</div>` : '<p class="hint">없습니다. 할 일 서랍의 [다시 알리지 않기]로 종류별로 끌 수 있습니다.</p>'}`
      : t === 'decide' ? decideSet()
      : t === 'cheat' ? `<p class="lbl">치트</p><div class="set-list">${onOff('cheatFit', '', '잘 맞는 차종·고객층 보기', cheatOn, '시장 탭의 궁합 표, 개발 화면·차 화면·라인업 로드맵에 판매 계산이 쓰는 궁합·손님 비중을 보여 줍니다. 보기만 바뀌고 게임 결과는 그대로입니다')}</div>`
      : t === 'sound' ? soundSet()
      : t === 'save' ? `<p class="lbl">자동 저장 <small class="hint auto-last">마지막 자동 저장: ${auto}</small></p>
        <div class="seg auto-every" role="group" aria-label="자동 저장 간격">${SAVE_EVERY.map(([k, n]) => `<button data-act="saveEvery" data-v="${k}" aria-pressed="${saveSet.every === k}">${n}</button>`).join('')}</div>
        <div class="set-list">${onOff('saveBig', '', '큰 결정 뒤 저장', saveSet.big, '출시·개발 시작·증설·승급·해고·채용·임원 임명')}</div>
        <p class="note">끄지 않았으면 탭을 숨기거나 닫을 때도 저장합니다. 이 기기에 저장됩니다. 저장 칸과 파일 내보내기는 메뉴에 있습니다.</p>`
      : `<p class="lbl">화면</p><div class="set-list"><button class="btn" data-act="logoSheet" style="width:100%">회사 로고 바꾸기</button>${onOff('reveal', '', '공개 장면', revealOn(), '출시할 때 무대의 공개 연출과 공개 행사 무대(건너뛸 수 있음). 끄면 평론 창으로 바로 갑니다')}${onOff('motion', '', '움직임 줄이기', still(), reduceMq.matches ? '기기 설정(동작 줄이기)이 켜져 있어 늘 줄입니다' : '탭 전환·펼치기·숫자·막대의 움직임 없이 바로 바꿉니다', reduceMq.matches)}${onOff('debug', '', '디버그 표시', debugOn, '화면 속도·주 번호·시드')}</div>`;
    sheetBody.innerHTML = `<div class="settings"><div class="eyebrow"><i></i>메뉴 · 설정</div><h2>설정</h2><div class="seg set-tabs" role="tablist" aria-label="설정 묶음">${SET_TABS.map(([k, n]) => `<button role="tab" data-act="setTab" data-v="${k}" aria-selected="${t === k}">${n}</button>`).join('')}</div>
      <div class="set-body" data-tab="${t}">${body}</div><p class="note">${t === 'decide' ? '결정 설정은 지금 판에 저장됩니다(판마다 따로). 나머지 설정은 이 기기에 저장되며 모든 게임에 함께 쓰입니다.' : '설정은 이 기기에 저장되며 모든 게임에 함께 쓰입니다.'}</p>
      <div class="row end" style="margin-top:12px"><button class="btn" data-act="menuBack">← 메뉴</button><button class="btn ink" data-act="closeSheet">닫기</button></div></div>`;
    openSheet(true); renderTop();
  }
  /** 3.7.0 최근 자동 승인 기록(뉴스에서). 없으면 빈 문자열 */
  const autoLogHtml = () => { const l = Q.autoLog(game!.state); return l.length ? `<ul class="auto-log">${l.map((x) => `<li><small class="nd">${esc(Q.dateLabel(x.week))}</small> ${esc(x.text.replace(/^자동 승인: /, ''))}</li>`).join('')}</ul>` : ''; };
  /** 3.7.0 설정 › 결정: 종류별 자동 승인, 모두 켜기·끄기, 안전선, 최근 기록 */
  function decideSet(): string {
    const s = game!.state, KINDS = Q.autoKinds(s), all = KINDS.every((k) => Q.autoOn(s, k.id)), none = !KINDS.some((k) => Q.autoOn(s, k.id)), pct = Math.round(config.autoDecide.guardShare * 100);
    const rule = (k: typeof Q.AUTO_KINDS[number]) => { // 3.7.1 지금 정한 답과 한 줄 효과
      const ans = Q.autoAnswer(s, k.id), init = ans === Q.autoInitial(k) ? '(기본 선택)' : '';
      if (ans === 'rule') return `임원 위임과 같은 규칙으로 고릅니다${init}${k.id === 'priceWar' ? ': 버틸 때 줄어드는 판매가 인하 폭보다 크면 따라 내림' : k.id.startsWith('crisis') ? `: 비용이 현금의 ${Math.round(config.crisis.delegate.cashShare * 100)}% 안이고 운영비 ${config.crisis.delegate.reserveMonths}개월 치가 남는 가장 적극적인 대응` : k.id === 'poach' ? ': 그 직원 능력이 같은 직무 평균 이상이면 붙잡음' : k.id.startsWith('nem') ? `: 현금 여유의 ${Math.round(config.nemesis.auto.share * 100)}% 안인 가장 높은 단계, 없으면 건너뛰기` : ''}`;
      const c = k.choices[ans]; return `「${c.label}」${josa(c.label, '을/를')} 고릅니다${init}: ${c.result}`;
    };
    const pick = (k: typeof Q.AUTO_KINDS[number]) => { const ans = Q.autoAnswer(s, k.id), init = Q.autoInitial(k);
      const opts: [number | 'rule', string][] = [...(k.rule === 'exec' ? [['rule', '규칙대로'] as [number | 'rule', string]] : []), ...k.choices.map((c, i) => [i, c.label] as [number, string])];
      return `<div class="seg auto-pick" role="group" aria-label="${esc(k.name)}: 자동으로 고를 답">${opts.map(([v, l]) => `<button data-act="autoPick" data-k="${esc(k.id)}" data-v="${v}" aria-pressed="${ans === v}">${esc(l)}${v === init ? '<small>기본 선택</small>' : ''}</button>`).join('')}</div>`; };
    const log = autoLogHtml();
    const CI = Q.crisisInfo(s);
    const CLv = Q.competeLevel(s); // 7.13.0 경쟁 세기
    return `<p class="lbl">경쟁 세기 ${ib('term:경쟁 세기')}</p><div class="seg cp-level" role="group" aria-label="경쟁 세기">${Q.COMPETE_LEVELS.map((k) => `<button data-act="cpLevel" data-v="${k}" aria-pressed="${CLv === k}">${Q.COMPETE_NAME[k]}</button>`).join('')}</div>
      <p class="note">${CLv === 'weak' ? '회사가 늘어도 경쟁 몫 합은 그대로입니다(7.12.0까지의 방식).' : `회사가 늘수록 경쟁 몫이 커지고, 경쟁사가 실적에 따라 세지거나 약해지며, 내가 장악한 차급에는 새 모델을 앞당겨 냅니다(1980년부터 서서히). ${CLv === 'strong' ? '강함은 이 효과가 더 큽니다.' : ''}`}</p>
      <p class="lbl">위기 사건 ${ib('term:위기 사건')}</p><div class="seg cr-mode" role="group" aria-label="위기 사건">${Q.CRISIS_MODES.map((k) => `<button data-act="crMode" data-v="${k}" aria-pressed="${CI.mode === k}">${Q.CRISIS_MODE_NAME[k]}</button>`).join('')}</div>
      <p class="note">${CI.mode === 'off' ? '내 회사의 위기와 경쟁사 사건이 일어나지 않습니다.' : `창립 뒤 ${config.crisis.quietYears}년이 지나면 가끔 위기가 생깁니다(한 번에 하나). 잠깐 판매·현금이 줄지만 파산까지 가지 않게 비용에 상한이 있고, 효과는 기간이 끝나면 돌아옵니다. 대비 수단은 그룹 › 본사에 있습니다. 지금까지 ${CI.count}건.`}</p>
      <p class="lbl">결정 자동 승인 ${ib('term:결정 자동 승인')}</p><div class="row auto-all"><button class="btn" data-act="autoAll" data-v="1" ${all ? 'disabled' : ''}>모두 켜기</button><button class="btn" data-act="autoAll" data-v="0" ${none ? 'disabled' : ''}>모두 끄기</button></div>
      <div class="set-list auto-kinds">${KINDS.map((k) => `<div class="auto-kind">${onOff('autoKind', k.id, k.name, Q.autoOn(s, k.id), esc(rule(k)))}${pick(k)}</div>`).join('')}</div>
      <p class="lbl">안전선</p><div class="set-list">${onOff('autoGuard', '', '큰돈이 드는 결정은 묻기', Q.autoGuardOn(s), `고른 선택지의 지출이 지금 현금의 ${pct}% 이상이거나 현금이 모자라면 자동으로 하지 않고 결정 창을 띄웁니다`)}</div>
      <p class="note">켠 종류의 결정은 창을 띄우지 않고 생기자마자 처리하며 시간도 멈추지 않습니다. 결과는 '자동 승인' 알림과 뉴스에 남습니다. 임원이 위임으로 처리하는 결정은 지금처럼 임원이 처리합니다.</p>
      <p class="lbl">최근 자동 승인</p>${log || '<p class="hint">아직 없습니다.</p>'}`;
  }
  const saveWhen = () => saveSet.every === 'off' ? '자동 저장 꺼짐' : `${SAVE_EVERY.find(([k]) => k === saveSet.every)![1]} 저장`;
  /** 메뉴의 되돌리기 한 줄(같은 주 안의 직전 조작) */
  const undoLine = () => { const u = Q.undoInfo(game!.state); return `<button class="btn undo-line" data-act="undo" ${u.available ? '' : 'disabled'} style="width:100%;margin-top:10px">직전 조작 되돌리기${u.available ? ` · ${esc(u.label)}` : ' · 없음(같은 주 안의 조작만)'}</button>`; };
  /** 메뉴의 소리 설정: 음량 슬라이더 3개, 음소거, 주 넘김 소리. 값은 sound.set()이 이 기기에 저장한다 */
  const SND_LEVELS = [['master', '전체 음량'], ['sfx', '효과음'], ['music', '배경 음악']] as const;
  function soundSet(): string {
    const st = sound.settings(), sw = (k: 'muted' | 'weekTick', n: string) => onOff('snd', k, n, st[k]);
    return `<p class="lbl">소리</p><div class="snd-set">${SND_LEVELS.map(([k, n]) => `<label class="snd-row"><span>${n}</span><input type="range" class="snd-r" data-k="${k}" min="0" max="100" step="5" value="${Math.round(st[k] * 100)}"><b>${Math.round(st[k] * 100)}%</b></label>`).join('')}
      ${sw('muted', '음소거')}${sw('weekTick', '주 넘김 소리(한 주가 지날 때마다 짧게)')}</div>
      <p class="note">이 기기에 저장됩니다. 상단바의 스피커 버튼으로도 소리를 끄고 켤 수 있습니다.</p>`;
  }
  // ---------- 개발자 메뉴(시험용): 상단바 로고를 두 번 톡 ----------
  const DEV_CHEATS = [['cash', '현금 +500억'], ['reputation', '평판 +10'], ['finishResearch', '진행 중 연구 즉시 완료'], ['finishDev', '진행 중 개발 즉시 완료'], ['restStaff', '직원 컨디션 회복']] as const;
  function showDevMenu(): void {
    if (!game || !title.hidden) return;
    reviewTimers.forEach(clearTimeout); reviewTimers = [];
    sheetBody.innerHTML = `<div class="eyebrow"><i></i>개발자 메뉴 (시험용)</div><h2>개발자 메뉴</h2><div class="menu-slots dev-menu">${DEV_CHEATS.map(([k, n]) => `<button class="btn" data-act="devCheat" data-v="${k}">${n}</button>`).join('')}<button class="btn" data-act="devYear">1년 건너뛰기(48주)</button></div>
      <div class="row end" style="margin-top:12px"><button class="btn ink" data-act="closeSheet">닫기</button></div>`;
    openSheet(); renderTop();
  }
  /** 내보내기 파일 이름: "카컴퍼니-한빛자동차-1973년04월.json"(파일 이름에 못 쓰는 글자는 뺀다) */
  const saveFileName = () => { const s = game!.state, y = yearOf(s.week), m = (monthOf(s.week) % 12) + 1; return `카컴퍼니-${s.companyName.replace(/[\\/:*?"<>|\s]+/g, '') || '회사'}-${y}년${String(m).padStart(2, '0')}월.json`; };
  function download(name: string, text: string): void {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- 조작 ----------
  /** 명령이 성공했을 때의 소리(누른 버튼의 data-act 기준). 실패는 err()가 error 소리 */
  const ACT_SFX: Record<string, Sfx> = { startDev: 'devStart', startLift: 'devStart', dvStart: 'devStart', doLaunch: 'launch', hire: 'hire', fire: 'fire', train: 'train', upgradeHQ: 'hqUpgrade', expandFactory: 'cashOut', borrow: 'cashIn', repay: 'cashOut', retrofit: 'cashOut' };
  let curAct = '';
  let dirty = false; // 마지막 저장·불러오기 뒤에 진행·변경이 있었나(불러오기 경고용)
  function run(r: CommandResult): boolean {
    if (!r.ok) { err(r.reason); return false; }
    if (ACT_SFX[curAct] && !(curAct === 'doLaunch' && revealWanted(stage)) && !(ACT_TOPIC[curAct] && !noteOn(ACT_TOPIC[curAct]))) sfx(ACT_SFX[curAct]); // 1.3.0 끈 유형의 조작 효과음은 내지 않는다 // 출시 공개 장면이 켜져 있으면 효과음은 장면이 불을 켤 때 낸다
    dirty = true;
    if (saveSet.big && BIG_ACTS.has(curAct)) autoSave(); // 0.8.0 큰 결정 뒤 자동 저장
    if (curAct !== 'doLaunch') for (const e of r.events ?? []) if (e.kind === 'reputation') onEvent(e); // 출시는 평론 창 배지가 평판 변화를 보여 준다
    return true;
  }
  async function act(a: string, el: HTMLElement): Promise<void> {
    const v = el.dataset.v ?? '', s = game?.state;
    switch (a) {
      case 'tab': if (v === 'garage') garageSum = true; if (v === 'dev' || v === 'garage') devFrom = 'car'; go(v === 'dev' ? devScreen() : v as Screen); return; // 기획 초안·출시 준비 값은 탭을 옮겨도 남긴다
      case 'plan': // 8.7: 차종이 있으면 먼저 어디서 시작할지 고른다. 기획 중인 초안이 있으면 그것을 이어서
        if (!s) return;
        if (draft || lift) { go(draft ? 'plan' : 'lift'); return; }
        { const b = busyReason(); if (b) return err(b); }
        if (Q.planEntries(s).nameplates.length) { startSel = null; go('start'); return; }
        draft = newDraft(); planTab = draft.mode === 'step' ? 'body' : 'sum'; go('plan'); return;
      case 'pickNew': if (!(await dropDraft())) return; draft = newDraft(); planTab = draft.mode === 'step' ? 'body' : 'sum'; go('plan'); return;
      case 'startSel': startSel = v as 'full' | 'lift'; render(); document.getElementById('np-list')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); return;
      case 'goFull': {
        if (!s) return; const id = Number(el.dataset.id), e = elig(Q.fullChangeEligibility(s, id));
        if (!e.ok) return err(e.reason ?? '');
        if (draft?.nameplateId === id) { go('plan'); return; }
        if (!(await dropDraft())) return;
        draft = newDraft(id); planTab = 'sum'; go('plan'); return; // 0.8.0 전작 값을 물려받은 요약에서 시작
      }
      case 'goLift': {
        if (!s) return; const id = Number(el.dataset.id), e = elig(Q.faceliftEligibility(s, id)), g = Q.generationById(s, id);
        if (!e.ok || !g) return err(e.reason ?? '');
        if (lift?.genId === id) { go('lift'); return; }
        if (!(await dropDraft())) return;
        const ed = currentEdition(g), opts = new Set(Q.optionsAt(s).map((o) => o.id));
        lift = { genId: id, faceSeed: LP.firstDistinct('face', liftCtx(g)), equip: Object.fromEntries(Object.entries(edEquip(ed)).filter(([o]) => opts.has(o))), options: ed.options.filter((o) => opts.has(o)), tier: ed.tier, team: Q.faceliftPreview(s, id, { options: ed.options, tier: ed.tier })?.recommendedTeam ?? idleDev().map((x) => x.id) }; // 기본은 추천 팀(디자이너·테스터)
        go('lift'); return;
      }
      // ---- 1.3.0 파생 모델 ----
      case 'goDerive': {
        if (!s) return; const b = busyReason(); if (b) return err(b);
        const id = Number(el.dataset.id); if (Q.generationById(s, id)?.status !== 'onSale') return err('판매 중인 세대만 바탕으로 쓸 수 있습니다.');
        if (v) { const o = Q.derivativeOptions(s, id).find((x) => x.id === v); if (!o?.ok) return err(o?.reason ?? '만들 수 없습니다.'); }
        openDerive(id, v || null); return;
      }
      case 'dvPick': if (derive) { pickDerive(v); render(); } return;
      case 'dvBattery': if (derive && Q.BATTERIES.includes(v as Battery)) { derive.battery = v as Battery; render(); } return;
      case 'dvCancel': { const id = derive?.genId; derive = null; garageAt(id); return; }
      case 'dvStart': {
        if (!game || !derive?.variant) return; const D = derive, g = Q.generationById(game.state, D.genId), o = Q.derivativeOptions(game.state, D.genId).find((x) => x.id === D.variant);
        if (!g || !o) return;
        let r: CommandResult = { ok: false, reason: '' };
        withMoved(D.team, () => (r = game!.command({ type: 'startDerivative', generationId: D.genId, variant: D.variant!, ...(o.into === null && D.name.trim() ? { name: D.name.trim() } : {}), ...(o.powertrain === 'ev' && D.battery ? { battery: D.battery } : {}), team: D.team })).ok);
        if (!run(r)) return;
        const p = game.state.projects[game.state.projects.length - 1];
        ui.colors[p.id] = currentEdition(g).color; devPrev.set(p.id, 0); derive = null; devSel = p.id;
        toast(`「${p.name}」(${o.name}) 개발을 시작했습니다. ${o.weeks}주쯤 걸립니다.`); go('dev'); return;
      }
      // ---- 1.3.0 세대교체 위임 ----
      case 'genAuto': case 'genAutoLaunch': {
        if (!game) return; const id = Number(el.dataset.np), c = gaCar(id); if (!c) return;
        const on = a === 'genAuto' ? v === '1' : true, launch = a === 'genAutoLaunch' ? v === '1' : c.launch;
        if (run(game.command({ type: 'setGenAuto', nameplateId: id, on, launch }))) { if (a === 'genAuto') toast(on ? `「${c.name}」 세대교체를 기획 임원에게 위임했습니다.${launch ? ' 개발이 끝나면 출시까지 합니다.' : ' 출시는 직접 합니다.'}` : `「${c.name}」 세대교체 위임을 껐습니다.`); render(); }
        return;
      }
      case 'genAutoAll': {
        if (!game) return; const on = v === '1'; let n = 0;
        for (const c of gaInfo().cars.filter((x) => x.on !== on)) if (run(game.command({ type: 'setGenAuto', nameplateId: c.nameplateId, on, launch: c.launch }, n > 0))) n++;
        if (n) toast(on ? `차종 ${n}개의 세대교체를 기획 임원에게 위임했습니다.` : `차종 ${n}개의 세대교체 위임을 껐습니다.`); render(); return;
      }
      case 'liftPick': if (lift) { (lift as unknown as Record<string, number>)[el.dataset.k!] = Number(v); render(); } return;
      case 'autoTeam': autoTeam(v); return;
      case 'eliteTeam': { // 4.1.0 쉬는 전담팀원 전원으로(일반 직원은 뺀다)
        const o = v === 'liftTeam' ? lift : v === 'dvTeam' ? derive : draft; if (!o || !game) return;
        o.team = game.state.staff.filter((x) => x.elite && x.projectId === null).map((x) => x.id); autoNote = null; render(); return;
      }
      case 'teamPick': case 'liftTeam': case 'dvTeam': { const o = a === 'teamPick' ? draft : a === 'dvTeam' ? derive : lift, id = Number(el.dataset.id); if (o) { o.team = o.team.includes(id) ? o.team.filter((x) => x !== id) : [...o.team, id]; render(); } return; }
      case 'startLift': {
        if (!game || !lift) return; const L = lift, g = Q.generationById(game.state, L.genId);
        let r: CommandResult = { ok: false, reason: '없는 차입니다.' };
        if (g) withMoved(L.team, () => (r = game!.command({ type: 'startFacelift', generationId: L.genId, options: L.options, tier: L.tier, faceSeed: L.faceSeed, team: L.team, ...{ equip: eqOf(L) } })).ok);
        if (!g || !run(r)) return;
        const p = game.state.projects[game.state.projects.length - 1];
        ui.colors[p.id] = currentEdition(g).color; devPrev.set(p.id, 0); lift = null; devSel = p.id;
        toast(`「${p.name}」 페이스리프트를 시작했습니다. 디자이너가 새 얼굴을 그립니다.`); go('dev'); return;
      }
      case 'ptab': draftNote = ''; planTab = v as PlanTab; lastPanel = ''; render(); panel.scrollTop = 0; return;
      // ---- 0.8.0 기획 편의 ----
      case 'planMode': if (!draft) return; draft.mode = v === 'step' ? 'step' : 'sum'; draftNote = ''; planTab = draft.mode === 'sum' ? 'sum' : planTabs(draft)[0][0]; lastPanel = ''; render(); panel.scrollTop = 0; return;
      case 'applyNew': {
        if (!draft) return; const nt = newTech(draft); if (!nt.items.length) return;
        { const e = { ...eqOf(draft) }; for (const o of nt.opts) e[o] ??= 'opt'; setEquip(draft, e, 'custom'); }
        toast(`새 기술을 반영했습니다: ${nt.items.join(' / ')}`); render(); return;
      }
      case 'presets': showPresets(); return;
      case 'presetSave': {
        if (!draft) return; const list = ui.presets ?? [], name = ($<HTMLInputElement>('#preset-name')?.value ?? '').trim() || `프리셋 ${list.length + 1}`, withBody = !!$<HTMLInputElement>('#preset-body')?.checked;
        const i = list.findIndex((x) => x.name === name);
        if (i < 0 && list.length >= S.PRESET_MAX) return err(`프리셋은 ${S.PRESET_MAX}개까지 저장할 수 있습니다. 하나를 지우고 저장하세요.`);
        const d = draft, ps: S.PlanPreset = { name, ...(withBody ? { body: d.body } : {}), segment: d.segment, powertrain: d.powertrain, tier: d.tier, options: [...d.options], direction: { ...d.direction }, designWeeks: d.designWeeks, budget: d.budget, ...{ equip: { ...eqOf(d) }, ...(d.battery ? { battery: d.battery } : {}) } as object }; // 1.1.0 장비 구성도 함께(옛 판은 options만 읽음)
        ui.presets = i < 0 ? [...list, ps] : list.map((x, k) => (k === i ? ps : x)); dirty = true;
        toast(`프리셋 「${name}」${josa(name, '을/를')} ${i < 0 ? '저장' : '덮어쓰기'}했습니다. 게임을 저장하면 저장 칸에 함께 남습니다.`); showPresets(); return;
      }
      case 'presetLoad': {
        const ps = ui.presets?.[Number(v)]; if (!draft || !ps) return;
        const dropped = applyPreset(draft, ps); sheet.hidden = true; if (draft.mode !== 'step') planTab = 'sum'; lastPanel = ''; render();
        toast(`프리셋 「${ps.name}」${josa(ps.name, '을/를')} 불러왔습니다.${dropped.length ? ` 지금 쓸 수 없어 뺀 것: ${dropped.join(', ')}.` : ''}`, dropped.length ? 'alert' : '', '', dropped.length ? 9000 : 4000); return;
      }
      case 'presetDel': {
        const ps = ui.presets?.[Number(v)]; if (!ps) return;
        if (!(await ask(`프리셋 「${ps.name}」${josa(ps.name, '을/를')} 지울까요?`, '지우기', true))) { showPresets(); return; }
        ui.presets = (ui.presets ?? []).filter((x) => x !== ps); dirty = true; showPresets(); return;
      }
      case 'bestPx': {
        if (!game) return; const s1 = game.state;
        if (el.dataset.id) { // 차고
          const id = Number(el.dataset.id), b = Q.bestPrice(s1, id); if (!b) return;
          garagePrice.set(id, b.price); bestNote = { key: `g${id}`, price: b.price, text: `이번 달 이익 기준 · 예상 월 이익 ${money(b.profit, true)}` };
        } else if (launch) {
          const p = Q.projectById(s1, launch.pid); if (!p) return;
          const b = p.kind === 'facelift' ? Q.bestPrice(s1, p.targetId ?? -1) : Q.bestLaunchPrice(s1, p.id, launch.marketing); if (!b) return;
          launch.price = b.price; bestNote = { key: `l${p.id}`, price: b.price, text: `${p.kind === 'facelift' ? '이번 달 이익 기준' : `출시 ${config.forecast.months}개월째 수요 기준`} · 예상 월 이익 ${money(b.profit, true)}` };
        }
        render(); return;
      }
      case 'pxPolicy': {
        if (!game) return; const id = Number(el.dataset.id), policy: PricePolicy | null = v === 'best' ? { kind: 'best' } : v.startsWith('base:') ? { kind: 'base', pct: Number(v.slice(5)) } : null;
        if (run(game.command({ type: 'setPricePolicy', generationId: id, policy }))) { garagePrice.delete(id); toast(policy ? `자동 가격을 켰습니다. ${policyText(policy)}` : '자동 가격을 껐습니다. 가격은 직접 바꿀 때만 바뀝니다.'); render(); }
        return;
      }
      case 'lookPage': LP.onPage(el.dataset.t as 'face' | 'chassis', v); render(); return; // 1.0.0 외관 후보 다음 묶음
      case 'lookWant': { // 1.0.0 직접 고르기: 조건에 맞는 시드를 찾아 바로 반영
        const t = el.dataset.t as 'face' | 'chassis', key = t === 'face' ? 'faceSeed' : 'chassisSeed';
        if (screen === 'lift' && lift) { const g = Q.generationById(game!.state, lift.genId); if (g) lift.faceSeed = LP.onWant('face', el.dataset.k!, v, liftCtx(g)); }
        else if (draft) { const base = lookOf({ body: draft.body, powertrain: draft.powertrain, tier: draft.tier, color: draft.color, wheels: 1, year: yearOf(game!.state.week), chassisSeed: draft.chassisSeed, faceSeed: draft.faceSeed }); draft[key] = LP.onWant(t, el.dataset.k!, v, planCtx(draft, t, base)); }
        render(); return;
      }
      case 'pick': {
        if (!draft) return; const k = el.dataset.k as keyof Draft;
        (draft as unknown as Record<string, unknown>)[k] = k === 'tier' || k === 'designWeeks' || k === 'chassisSeed' || k === 'faceSeed' ? Number(v) : v;
        if (k === 'segment2' && !v) delete draft.segment2; // 7.7.0 보조 겨냥 '없음'
        if (k === 'segment' && draft.segment2 === v) delete draft.segment2;
        if (k === 'powertrain') draft.tier = Math.min(draft.tier, powertrainById(v).tiers.length);
        render(); return;
      }
      // 1.1.0 장비: 단계 바꾸기·추천 구성·모두 빼기·전작 이후 기대 변화 반영(data-t: plan | lift)
      case 'eqSet': case 'eqRec': case 'eqNone': case 'eqApply': {
        if (!game) return; const o = el.dataset.t === 'lift' ? lift : el.dataset.t === 'proj' ? projEq : draft; if (!o) return;
        const g = lift && o === lift ? Q.generationById(game.state, lift.genId) : undefined, P = o === projEq ? Q.projectById(game.state, projEq!.pid) : undefined;
        const body = g?.body ?? P?.body ?? (o as Draft).body, seg = g?.segment ?? P?.segment ?? (o as Draft).segment, pt = g?.powertrain ?? P?.powertrain ?? (o as Draft).powertrain;
        const e = { ...eqOf(o) };
        if (a === 'eqSet') { const k = el.dataset.k!; if (v === 'opt' || v === 'std') e[k] = v; else delete e[k]; setEquip(o, e, 'custom'); }
        else if (a === 'eqRec') setEquip(o, EQ.recommendedEquip(game.state, body, seg, pt), 'rec');
        else if (a === 'eqNone') setEquip(o, {}, 'custom');
        else { for (const c of eqChanges(e, body, seg)) { if (c.to) e[c.id] = c.to; else delete e[c.id]; } setEquip(o, e, 'custom'); toast('기대가 바뀐 장비를 한 번에 반영했습니다.'); }
        if (o === projEq) showProjEquip(); else render(); return;
      }
      case 'projEquip': if (game) { const p = Q.projectById(game.state, Number(el.dataset.id)); if (p) { projEq = { pid: p.id, options: [...p.options], equip: edEquip(p) }; showProjEquip(); } } return;
      case 'projEquipApply': { // 1.1.0 설계 단계 프로젝트의 장비 다시 고르기(sim setProjectEquip, 비용 없음)
        if (!game || !projEq) return;
        if (run(game.command({ type: 'setProjectEquip', projectId: projEq.pid, equip: eqOf(projEq) }))) { projEq = null; sheet.hidden = true; toast('장비 구성을 바꿨습니다. 예상 등급과 원가에 반영됩니다.'); render(); }
        return;
      }
      case 'dir': { if (!draft) return; const k = el.dataset.k as Stat, n = draft.direction[k] + Number(v); if (n < 0 || n > config.dev.dirMax || (Number(v) > 0 && dirLeft(draft) <= 0)) return; draft.direction[k] = n; render(); return; }
      case 'cancelPlan': draft = null; lift = null; draftNote = ''; go('garage'); return;
      case 'startDev': {
        if (!game || !draft) return;
        // 점수가 남았으면 문제 단계(개발 방향)로 데려가서 이유를 보여 준다
        if (dirLeft(draft) > 0) { planTab = 'dir'; lastPanel = ''; render(); panel.scrollTop = 0; return err(`개발 방향 점수가 ${dirLeft(draft)}점 남았습니다. ${config.dev.dirTotal}점을 모두 나눠야 합니다.`); }
        const { color, nameplateId, team, year: _y, subId, equipMode: _e, mode: _m, ...spec0 } = draft; void _y; void _e; void _m;
        const { segment2: _s2, ...subSpec } = spec0, spec: typeof spec0 = subId !== undefined ? subSpec : spec0; void _s2; // 7.7.0 자회사 차는 보조 겨냥 없음(자회사 판매 계산은 한 고객층 궁합)
        if (subId !== undefined) { // 3.1.0 자회사 신차 기획
          const nm = spec.name.trim() || Q.subModelName(game.state, game.state.subs!.find((x) => x.id === subId)!, spec.body);
          if (!run(game.command({ type: 'subPlanModel', subId, ...spec, name: nm, ...(planPlat === 'own' && game.state.subs!.find((x) => x.id === subId)?.lux ? { platform: 'own' as const } : {}) }))) return;
          planPlat = 'hq';
          void color; draft = null; toast(`「${nm}」 개발을 지시했습니다. 개발비는 ${game.state.subs!.find((x) => x.id === subId)?.name ?? '자회사'} 자본에서 나갑니다.`); subView = subId; go('dev'); return;
        }
        let r: CommandResult = { ok: false, reason: '' };
        withMoved(team, () => { r = nameplateId ? game!.command({ type: 'startFullChange', nameplateId, body: spec.body, segment: spec.segment, ...(spec.segment2 ? { segment2: spec.segment2 } : {}), powertrain: spec.powertrain, tier: spec.tier, options: spec.options, direction: spec.direction, budget: spec.budget, designWeeks: spec.designWeeks, chassisSeed: spec.chassisSeed, faceSeed: spec.faceSeed, team , ...{ equip: spec.equip }, ...(spec.battery ? { battery: spec.battery } : {}) })
          : game!.command({ type: 'startProject', ...spec, name: spec.name.trim() || defaultName(), team }); return r.ok; });
        if (!run(r)) return;
        const p = game.state.projects[game.state.projects.length - 1] as Project;
        ui.colors[p.id] = color; devPrev.set(p.id, 0); draft = null; devSel = p.id;
        try { localStorage.setItem(PLANNED_KEY, '1'); } catch { /* 저장 불가 */ }
        toast(`「${p.name}」 개발을 시작했습니다. 위쪽 빠르기 버튼으로 시간을 진행합니다.`); go('dev'); return;
      }
      case 'cancelDev': {
        const p = s && curProj(); if (!p || !game) return;
        if (!(await ask(`「${p.name}」 개발을 취소할까요?\n지금까지 쓴 개발비 ${money(p.spent)}${josa(money(p.spent), '은/는')} 돌아오지 않습니다.`, '개발 취소', true))) return;
        if (run(game.command({ type: 'cancelProject', projectId: p.id }))) { delete ui.colors[p.id]; if (launch?.pid === p.id) launch = null; toast('개발을 취소했습니다'); go('dev'); }
        return;
      }
      case 'toLaunch': { const p = s && curProj(); if (p) openLaunch(p.id); return; }
      case 'lset': if (!launch) return; (launch as unknown as Record<string, unknown>)[el.dataset.k!] = el.dataset.k === 'color' || el.dataset.k === 'venue' ? v : Number(v); render(); return;
      case 'showLast': { if (!launch || !game) return; const pk = Q.unveilInfo(game.state, Q.projectById(game.state, launch.pid)!, launch.price, 0, monthOf(game.state.week)).lastPick; launch.show = pk.lv; launch.venue = pk.venue ?? 'hq'; render(); return; } // 7.0.0 지난번과 같게
      case 'doLaunch': {
        if (!game || !launch) return;
        const L = launch, p = Q.projectById(game.state, L.pid), adv = p && Q.defectAdvice(p, game.state);
        if (adv?.level === 'many' && !(await ask(`남은 결함이 약 ${p!.defectEst}개로 아직 많습니다.\n지금 출시하면 평론가 4명이 모두 ${config.critics.manyDefectsPenalty}점씩 깎고, 리콜 위험이 연 ${Math.round(adv.recallYear * 100)}%입니다. 몇 주 더 시험하면 결함이 줄어듭니다.`, '그래도 출시', true, '시험 더 하기'))) { launch = null; go('dev'); return; }
        if (launch !== L) return;
        const before = new Set(allGens(game.state).map((g) => g.id)), proj = p!, rep0 = game.state.reputation;
        stage?.setColor(L.color);
        const r: CommandResult = game.command({ type: 'launch', projectId: L.pid, price: L.price, marketing: L.marketing, color: L.color, wheels: L.wheels, ...(L.show && Q.unveilInfo(game.state, proj, L.price, 0, monthOf(game.state.week)).on && !Q.unveilInfo(game.state, proj, L.price, 0, 0).delegated ? { show: { lv: L.show, venue: L.venue ?? 'hq' } } : {}) }); // 7.0.0 공개 행사
        if (!run(r)) return;
        const lifted = proj.kind === 'facelift' ? Q.generationById(game.state, proj.targetId ?? -1) : undefined;
        const g = lifted ?? allGens(game.state).find((x) => !before.has(x.id)), ed = lifted ? currentEdition(lifted) : undefined;
        if (ed) snapPhoto(`e${ed.id}`); else if (g) snapPhoto(g.id);
        if (g) { const c = config.critics; officeEvents.push({ kind: 'say', mood: lifted ? 'launch' : g.reviewAvg >= c.masterpiece ? 'masterpiece' : g.reviewAvg <= c.flop ? 'badReview' : 'launch' }); }
        devLog.delete(L.pid); delete ui.colors[L.pid]; launch = null; screen = 'garage'; garageId = g?.id ?? -1; garageSum = false; lastPanel = '';
        render();
        const news = r.ok ? r.events?.find((e) => e.kind === 'news') : undefined;
        // M3 출시 공개 장면(설정 'car-company-reveal'). 끝나면 평론 창·신문. 1.3.0: 사용자가 닫을 때까지 떠 있다
        if (g && !lifted && g.show?.by === 'user') unveilScene(g, game.state.reputation - rep0); // 7.0.0 직접 공개 행사를 열었으면 공개 무대 화면(위임으로 정해진 행사는 평소 출시 장면)
        else if (g) launchScene(g, lifted ? ed : undefined, game.state.reputation - rep0, news?.text);
        return;
      }
      case 'unvSkip': if (unv && unv.phase !== 'done') { unv.timers.forEach(clearTimeout); unv.timers = []; stage?.setCover(false, true); stage?.setRevealLight('lit'); unvPhase('done'); } return; // 7.0.0 공개 무대
      case 'unvClose': { if (!unv || !game) return; const g = Q.generationById(game.state, unv.id), rep = unv.rep; endUnveil(); if (g) { garageAt(g.id); showReview(g, rep); } else go('garage'); return; }
      case 'unvPhoto': { if (!unv || !game) return; const id = unv.id; endUnveil(); garageAt(id); photo = { angle: 'front', bg: 'dark', cap: true, pair: false, bar: true }; photoUI(); render(); return; }
      case 'closeReview': reviewTimers.forEach(clearTimeout); sheet.hidden = true; if (screen === 'launch' || screen === 'dev' || screen === 'plan' || screen === 'lift') go('garage'); else { lastPanel = ''; render(); } return; // 5.5.1 출시 화면에서 본 평론은 차고로, 알림·기록에서 연 평론은 원래 자리로
      case 'goWeak': { const w = weakest(); if (w) garageAt(w.id); return; }
      case 'gprev': case 'gnext': { const L = garageList(), i = L.findIndex((g) => g.id === garageId); if (L.length) garageId = L[((i < 0 ? 0 : i) + (a === 'gnext' ? 1 : -1) + L.length) % L.length].id; lastPanel = ''; render(); return; }
      case 'gopen': garageAt(Number(el.dataset.id)); return;
      case 'gsum': garageSum = true; go('garage'); return;
      case 'gMore': { const id = Number(el.dataset.id); if (!gMore.delete(id)) gMore.add(id); lastPanel = ''; render(); return; }
      case 'gSort': { const k = v as GSort; if (gSort.k === k) gSort.desc = !gSort.desc; else { gSort.k = k; gSort.desc = k !== 'name' && k !== 'launch'; } render(); return; }
      case 'cmpPick': { const id = Number(el.dataset.id); if (!cmpSel.delete(id)) cmpSel.add(id); render(); return; }
      case 'cmpAll': if (game) { for (const g of garageList()) cmpSel.add(g.id); render(); } return;
      case 'bulkOpen': bulk = null; showBulk(); return;
      case 'bulkPick': bulk = bulk?.v === v ? null : { kind: el.dataset.k as 'policy' | 'mk', v }; showBulk(); return;
      case 'bulkApply': await applyBulk(); return; // 기다려야 [되돌리기] 알림이 붙는다
      case 'cmpClear': cmpSel.clear(); render(); return;
      case 'cmpOpen': if (cmpSel.size === 1) showRivalCompare([...cmpSel][0]); else showCompare(); return;
      case 'rivalOpen': showRivalLineup(v); return;
      // 5.6.0 모터스포츠
      case 'msSel': msSel = msSel === v && !todayWide() ? '' : v; lastPanel = ''; render(); return;
      case 'msStep': if (game && run(game.command({ type: 'setMotor', series: el.dataset.k ?? '', step: v === 'off' ? null : Number(v) }))) render(); return;
      case 'msCar': if (game && run(game.command({ type: 'setMotor', series: el.dataset.k ?? '', step: game.state.motor?.plan[el.dataset.k ?? '']?.step ?? 1, car: Number(el.dataset.id) }))) render(); return;
      case 'msElite': if (game && run(game.command({ type: 'setMotor', series: el.dataset.k ?? '', step: game.state.motor?.plan[el.dataset.k ?? '']?.step ?? 1, elite: v === '1' }))) render(); return;
      case 'msConfirm': if (game && run(game.command({ type: 'confirmMotor' }))) { toast('올해 모터스포츠 계획을 이대로 둡니다. 2월 결산에 확정됩니다.'); render(); } return;
      case 'msAck': if (game && run(game.command({ type: 'ackMotor' }))) render(); return;
      case 'msGo': mkLast = 'motor'; if (v) msSel = v; go('motor'); return;
      case 'nemPick': if (game && run(game.command({ type: 'setNemesis', rivalId: v }))) { toast(`${game.state.rivals.find((r) => r.id === v)?.name ?? ''}${josa(game.state.rivals.find((r) => r.id === v)?.name ?? '', '을/를')} 숙적으로 지목했습니다.`); showRivalLineup(v); } return;
      case 'allyRival': if (game && run(game.command({ type: 'allyRival', rivalId: v }))) { toast('기술 제휴를 맺었습니다. 연구 속도가 빨라지고, 이 회사의 앞선 기술을 사 올 수 있습니다.'); showRivalLineup(v); } return;
      case 'coopEng': if (game && run(game.command({ type: 'coopEngine', rivalId: v, pt: el.dataset.t ?? '', buy: el.dataset.b === '1' }))) { toast(el.dataset.b === '1' ? '엔진을 사 오기로 했습니다. 이 동력으로 개발할 수 있습니다.' : '엔진 공급 계약을 맺었습니다. 대금은 월 결산에 들어옵니다.'); showRivalLineup(v); } return;
      case 'coopDev': if (game && run(game.command({ type: 'coopDev', rivalId: v, projectId: Number(el.dataset.p) }))) { toast('공동 개발을 시작했습니다. 남은 개발비 일부를 상대가 냅니다.'); showRivalLineup(v); } return;
      case 'coopJoint': if (game && run(game.command({ type: 'coopJoint', rivalId: v, techId: el.dataset.t ?? '' }))) { toast('공동 연구를 시작했습니다. 환급은 이달 결산에 들어옵니다.'); showRivalLineup(v); } return;
      case 'coopLic': if (game && run(game.command({ type: 'coopLicense', rivalId: v, techId: el.dataset.t ?? '' }))) { toast('기술을 빌려주기로 했습니다. 사용료는 월 결산에 들어옵니다.'); showRivalLineup(v); } return;
      case 'coopEnd': if (game && run(game.command({ type: 'coopEnd', kind: (el.dataset.k ?? 'eng') as 'eng' | 'dev' | 'lic', rivalId: v, ...(el.dataset.t ? { pt: el.dataset.t } : {}), ...(el.dataset.p ? { projectId: Number(el.dataset.p) } : {}) }))) { toast('협력을 끝냈습니다.'); showRivalLineup(v); } return;
      case 'endAlly': if (game && await ask('제휴를 끝낼까요? 계약금은 돌아오지 않습니다.', '제휴 끝내기', true) && run(game.command({ type: 'endAlliance', rivalId: v }))) showRivalLineup(v); return;
      case 'buyTech': if (game && run(game.command({ type: 'buyRivalTech', rivalId: v, techId: el.dataset.t ?? '' }))) { toast('기술을 사 와 연구를 마친 것으로 처리했습니다.'); showRivalLineup(v); } return;
      case 'talentHire': { if (!game) return; const t = game.state.rivalry?.talent.find((x) => x.id === Number(el.dataset.id)), rid = t?.rivalId ?? ''; if (t && run(game.command({ type: 'hireRivalTalent', talentId: t.id }))) { toast(`${t.name}${josa(t.name, '을/를')} 영입했습니다. 직원 목록에 있습니다.`); showRivalLineup(rid); } return; }
      case 'acqOpen': showAcquire(v); return;
      case 'acqDo': { if (!game) return; const a = Q.acquireInfo(game.state, v); if (!a || !(await ask(`${a.name}${josa(a.name, '을/를')} ${money(a.price)}에 인수할까요?\n인수하면 경쟁사 목록에서 빠지고 자회사 「${a.newName}」가 됩니다.`, '인수하기'))) return;
        if (run(game.command({ type: 'acquireRival', rivalId: v }))) { sheet.hidden = true; toast(`${a.name}${josa(a.name, '을/를')} 인수했습니다. 회사 › 자회사에서 「${a.newName}」${josa(a.newName, '을/를')} 운영합니다.`, 'alert', '경쟁사 인수', 9000); subSel = game.state.subs?.at(-1)?.id ?? null; render(); } return; }
      case 'listSub': { if (!game) return; const sub = game.state.subs?.find((x) => x.id === Number(el.dataset.id)); if (!sub) return; const pct = Number(v), add = Math.round(Q.subValue(sub) * (pct / 100 - (sub.listed ?? 0)));
        if (!(await ask(`「${sub.name}」 지분을 ${pct}%까지 상장해 약 ${money(add)}을 받을까요?\n상장한 지분만큼 앞으로 배당과 매각 대금이 줄어듭니다.`, '상장하기'))) return;
        if (run(game.command({ type: 'listSub', subId: sub.id, pct }))) { toast(`「${sub.name}」 지분을 상장해 ${money(add)}을 받았습니다.`); render(); } return; }
      case 'rivalCmp': showRivalCompare(Number(el.dataset.id)); return;
      case 'setPrice': { if (!game) return; const id = Number(el.dataset.id), price = garagePrice.get(id), pol = Q.generationById(game.state, id)?.pricePolicy; if (price === undefined) return;
        if (pol && !(await ask(`가격을 직접 바꾸면 자동 가격(${policyName(pol)})이 꺼지고 수동으로 돌아갑니다.\n가격을 ${num(price)}만원으로 바꿀까요?`, '가격 바꾸기'))) return;
        if (run(game.command({ type: 'setPrice', generationId: id, price }))) { garagePrice.delete(id); toast(`가격을 ${num(price)}만원으로 바꿨습니다. 다음 결산부터 반영됩니다.`); render(); } return; }
      case 'renameOpen': if (game) showRename(Number(el.dataset.id)); return;
      case 'renameDo': { if (!game) return; const id = Number(el.dataset.id), name = ($<HTMLInputElement>('#rn-name')?.value ?? '').trim();
        if (run(game.command({ type: 'renameNameplate', nameplateId: id, name, withDerivatives: !!$<HTMLInputElement>('#rn-kids')?.checked }))) { sheet.hidden = true; toast(`이름을 「${name}」${josa(name, '으로/로')} 바꿨습니다.`); render(); } return; }
      case 'setMk': if (game && run(game.command({ type: 'setMarketing', generationId: Number(el.dataset.id), marketing: Number(v) }))) render(); return;
      case 'quickFix': case 'clearance': { // 0.10.0 실패한 차의 수습(확인 창에 예상 효과)
        const id = Number(el.dataset.id), kind = a as 'quickFix' | 'clearance';
        if (!game) return;
        void ask(I.rescueConfirm(game.state, id, kind), kind === 'quickFix' ? '긴급 개선 시작' : '가격 인하 판매 시작').then((yes) => {
          if (yes && game && run(game.command({ type: kind, generationId: id }))) { toast(kind === 'quickFix' ? `긴급 개선을 시작했습니다. ${config.rescue.fixWeeks}주 뒤 개선판이 나옵니다.` : `가격 인하 판매를 시작했습니다. ${config.rescue.clearMonths}개월 뒤 단종합니다.`); render(); }
        });
        return;
      }
      case 'retrofit': if (game && run(game.command({ type: 'retrofit', generationId: Number(el.dataset.id) }))) { toast('의무 장비를 넣었습니다. 대당 원가가 그만큼 오릅니다.'); render(); } return;
      case 'discCancel': discAsk = -1; lastPanel = ''; render(); return;
      case 'discontinue': {
        if (!game) return; const g = Q.generationById(game.state, Number(el.dataset.id)); if (!g) return;
        if (el.dataset.v !== undefined) { // 7.9.0 판매 중인 파생이 있는 바탕 차: 그 자리에서 고른 쪽으로(창 없음)
          const kids = Q.sellingDerivs(game.state, g.id).length, withD = el.dataset.v === '1'; discAsk = -1;
          if (run(game.command({ type: 'discontinue', generationId: g.id, derivatives: withD }))) { toast(`「${nameOf(g)}」${withD ? `와 파생 ${kids}종` : ''} 단종을 정했습니다. 이번 달 말에 생산을 마칩니다.${withD ? '' : ' 파생 모델은 계속 팝니다.'}`); lastPanel = ''; render(); }
          return;
        }
        if (Q.sellingDerivs(game.state, g.id).length) { discAsk = discAsk === g.id ? -1 : g.id; lastPanel = ''; render(); return; }
        if (!(await ask(`「${nameOf(g)}」${josa(nameOf(g), '을/를')} 단종할까요?\n이번 달 말까지만 팔고(마지막 달은 재고 처분이라 판매가 절반), 다음 달부터 생산 라인이 빕니다. 잘 팔리는 차를 단종하면 평판이 ${-config.discontinue.rep} 떨어집니다. 차 이름은 기록에 남습니다.`, '단종하기', true))) return;
        if (run(game.command({ type: 'discontinue', generationId: g.id }))) { toast(`「${nameOf(g)}」 단종을 정했습니다. 이번 달 말에 생산을 마칩니다.`); render(); }
        return;
      }
      // ---- 회사(9장) ----
      case 'techSel': futSel = null; showTech(v); return;
      // 5.9.0 특별한 차
      case 'musOpen': devFrom = 'car'; go('museum'); return; // 6.0.0 차 박물관
      case 'musSel': musSel = v; lastPanel = ''; render(); $('#main').scrollTo({ top: 0, behavior: 'smooth' }); return; // 고른 차가 무대에 보이게
      case 'musGroup': musGroup = v as typeof musGroup; musDec = null; lastPanel = ''; render(); return;
      case 'musDec': musDec = Number(v); lastPanel = ''; render(); return;
      case 'chrDec': chrDec = Number(v); lastPanel = ''; render(); return; // 6.0.0 연대기
      case 'phOpen': photo = { angle: 'front', bg: 'hall', cap: true, pair: false, bar: true }; photoUI(); render(); return; // 6.0.0 사진 모드
      case 'phAngle': if (photo) { photo.angle = v as PhAngle; photoUI(); } return;
      case 'phBg': if (photo) { photo.bg = v as 'hall' | 'white' | 'dark'; photoUI(); } return;
      case 'phCap': if (photo) { photo.cap = !photo.cap; photoUI(); } return;
      case 'phPair': if (photo) { photo.pair = !photo.pair; photoUI(); } return;
      case 'phHide': case 'phShow': if (photo) { photo.bar = a === 'phShow'; photoUI(); } return;
      case 'phSave': { const u = await savePhoto(); if (u) toast('사진을 PNG로 저장했습니다.'); else err('사진을 만들 수 없습니다(3D 무대를 쓸 수 없는 기기).'); return; }
      case 'phClose': photo = null; photoUI(); lastPanel = ''; render(); return;
      case 'stRegion': stRegion = v; stPick = null; street?.highlight(null); lastPanel = ''; lastOv = ''; render(); return; // 7.4.0 거리
      case 'stQ': stQ = v as Quality; try { localStorage.setItem(ST_Q_KEY, stQ); } catch { /* 저장 불가 */ } lastPanel = ''; render(); return;
      case 'stLegend': { const k = stView?.cars.filter((c) => c.owner === v).sort((a, b) => b.n - a.n)[0]?.key ?? null; if (!street?.highlight(k)) { stPick = null; toast('지금 이 거리에는 그 회사 차가 다니지 않습니다.'); } return; }
      case 'stClose': street?.highlight(null); return;
      case 'stSave': { const u = await saveStreet(); if (u) toast('거리 사진을 PNG로 저장했습니다.'); else err('사진을 만들 수 없습니다(3D 무대를 쓸 수 없는 기기).'); return; }
      case 'spOpen': spSel = null; devFrom = 'car'; go('special'); return;
      case 'spGo': sheet.hidden = true; closeDrawer(); if (v === 'halo') { spSel = null; spMake.kind = 'halo'; } else spSel = Number(v) || null; go('special'); return;
      case 'spSel': spSel = el.dataset.id ? Number(el.dataset.id) : null; lastPanel = ''; render(); $('#main').scrollTo({ top: 0, behavior: 'smooth' }); return; // 6.0.1 고른 차가 무대에 보이게(위쪽 카드 높이가 바뀌어 목록이 튀던 것도 함께)
      case 'spKind': spMake.kind = v === 'halo' ? 'halo' : 'concept'; spMake.step = v === 'halo' ? 0 : 1; if (v === 'halo' && game && !game.state.special?.haloSeen && !Q.haloOpenError(game.state)) game.command({ type: 'ackSpecial', id: 0 }); lastPanel = ''; render(); return;
      case 'spBody': spMake.body = v; lastPanel = ''; render(); return;
      case 'spTheme': spMake.theme = v as typeof spMake.theme; lastPanel = ''; render(); return;
      case 'spStep': spMake.step = Number(v); lastPanel = ''; render(); return;
      case 'spBrand': spMake.brand = v ? Number(v) : null; lastPanel = ''; render(); return;
      case 'spElite': spMake.elite = !spMake.elite; lastPanel = ''; render(); return;
      case 'spStart': {
        if (!game) return; spMake.name = panel.querySelector<HTMLInputElement>('.sp-name input')?.value ?? spMake.name; const nm = spMake.name.trim() || undefined;
        const r = spMake.kind === 'concept' ? game.command({ type: 'startConcept', body: spMake.body, theme: spMake.theme, step: spMake.step, brand: spMake.brand, name: nm }) : game.command({ type: 'startHalo', body: spMake.body, step: spMake.step, brand: spMake.brand, elite: spMake.elite, name: nm });
        if (run(r)) { const c = game.state.special!.cars.at(-1)!; spSel = c.id; spMake.name = ''; toast(`「${c.name}」 ${c.kind === 'concept' ? '제작' : '개발'}을 시작했습니다. ${c.done - c.start}개월 뒤 ${c.kind === 'concept' ? '모터쇼에서 공개합니다' : '완성됩니다'}.`); render(); }
        return;
      }
      case 'spAck': if (game && run(game.command({ type: 'ackSpecial', id: Number(el.dataset.id) }))) render(); return;
      case 'spShop': if (game && run(game.command({ type: 'buildSpecialShop' }))) { toast('맞춤 제작 부서 공사를 시작했습니다.'); render(); } return;
      // 5.8.0 미래 기술
      case 'futSel': futSel = futSel === v && !todayWide() ? null : v; techSel = null; lastPanel = ''; render(); return;
      case 'futGo': futSel = v || null; techSel = null; sheet.hidden = true; closeDrawer(); if (screen !== 'research') go('research'); else { lastPanel = ''; render(); } return;
      case 'futLv': { if (!game) return; const k = el.dataset.k ?? '', n = Q.futureInfo(game.state).projects.find((x) => x.id === k)?.name ?? ''; if (run(game.command({ type: 'setFuture', project: k, level: v === 'off' ? null : Number(v) }))) { toast(v === 'off' ? `「${n}」 투자를 멈췄습니다. 쌓인 진척은 그대로입니다.` : `「${n}」 투자 단계를 ${Q.futureInfo(game.state).levels[Number(v)]}으로 정했습니다. 다음 월 결산부터 반영됩니다.`); render(); } return; }
      case 'futJoint': if (game && run(game.command({ type: 'setFutureJoint', project: v, on: el.dataset.k === '1' }))) render(); return;
      case 'futElite': if (game && run(game.command({ type: 'setFutureElite', project: v || null }))) render(); return;
      case 'futLab': if (game && run(game.command({ type: 'buildFutureLab' }))) { toast('전용 연구소 공사를 시작했습니다.'); render(); } return;
      case 'futAck': if (game && run(game.command({ type: 'ackFuture', project: v }))) render(); return;
      // 6.3.0 모빌리티: data-k = 사업:권역
      case 'mobPick': mobPick[el.dataset.k!] = Number(v); render(); return;
      case 'mobOpen': case 'mobSize': case 'mobCar': {
        if (!game) return;
        const [biz, region] = el.dataset.k!.split(':');
        if (run(game.command(a === 'mobCar' ? { type: 'mobSet', biz, region, car: v === 'auto' ? null : Number(v) } : { type: 'mobSet', biz, region, size: v === 'quit' ? null : Number(v) }))) render();
        return;
      }
      case 'mobAck': if (game && run(game.command({ type: 'ackMob' }))) render(); return;
      case 'landReg': landReg[el.dataset.k!] = v; render(); return; // 6.4.0 랜드마크
      case 'landBuild': { if (!game) return; const id = el.dataset.k!, nm = Q.landInfo(game.state).rows.find((x) => x.id === id)?.name ?? ''; if (run(game.command({ type: 'landBuild', id, ...(v ? { region: v } : {}) }))) { toast(`「${nm}」 공사를 시작했습니다. 건설비는 다음 월 결산부터 나눠 냅니다.`); render(); } return; }
      case 'rivalClose': rivalSel = null; lastPanel = ''; render(); return;
      case 'rvMode': rvMode = v === 'region' || v === 'body' ? v : 'co'; lastPanel = ''; render(); return; // 7.12.0
      case 'techClose': techSel = null; lastPanel = ''; render(); return;
      case 'priRes': if (game && run(game.command({ type: 'prioritizeResearch', techId: v }))) { toast(`이 연구가 주간 연구 점수의 ${Math.round(config.research.priorityShare * 100)}%를 받습니다. 나머지는 다른 연구가 나눠 받습니다.`); render(); } return;
      case 'resolveEv': {
        if (!game) return; const cb = el.closest('.choice-sheet')?.querySelector<HTMLInputElement>('.auto-chk input'), ad = cb && (cb.checked || autoChk.has(Number(el.dataset.id))) ? cb.dataset.ad : undefined; autoChk.delete(Number(el.dataset.id)); // 3.7.1 체크한 채 고르면 그 답으로 자동 승인
        const r = game.command({ type: 'resolveEvent', eventId: Number(el.dataset.id), choice: Number(v) });
        if (!r.ok) return err(r.reason);
        const n = r.events?.find((e) => e.kind === 'news'); if (n) toast(newsLine(n.text), 'alert', '결정 결과', 9000);
        if (ad && game.command({ type: 'setAutoDecide', kind: ad, on: true, choice: Number(v) }).ok) { const k = Q.AUTO_KINDS.find((x) => x.id === ad)!, l = k.choices[Number(v)].label;
          toast(`「${k.name}」 결정은 앞으로 「${l}」${josa(l, '으로/로')} 자동 승인합니다. 설정 › 결정에서 바꿀 수 있습니다.`, '', '자동 승인', 6000); }
        todaySel = null; if (Q.pendingChoices(game.state).length) showChoice(); else { sheet.hidden = true; render(); }
        return;
      }
      case 'later': { sheet.hidden = true; if (screen === 'today') { const L = todayList(), i = L.findIndex((x) => x.key === (todaySel ?? L[0]?.key)); todaySel = L[i + 1]?.key ?? ''; lastPanel = ''; } render(); return; } // 오늘 탭: 다음 일로
      // ---- 5.0.0 주 메뉴·오늘 탭·차 탭 ----
      case 'psec': pSec = v as typeof pSec; coTab = 'staff'; screen = 'company'; lastPanel = ''; render(); panel.scrollTop = 0; return;
      case 'sec': if (v === 'office') { devFrom = 'people'; devSel = null; go('dev'); } else if (v === 'rivals') { mkLast = 'rivals'; go('rivals'); } else if (v === 'motor') { mkLast = 'motor'; go('motor'); } else if (v === 'street') { mkLast = 'street'; go('street'); } else if (v === 'pt') { mkLast = 'pt'; go('pt'); } else if (v === 'fit') go('fit'); else if (v === 'records') { if (recTab === 'awards') recTab = 'cars'; go('records'); } else go('fin'); return;
      case 'tdSel': { const L = todayList(), cur = todaySel === null ? L[0]?.key ?? '' : todaySel, k = el.dataset.k ?? ''; todaySel = !todayWide() && cur === k ? '' : k; lastPanel = ''; render(); return; }
      case 'tdReports': showTodo('reports'); return;
      case 'alertGo': $('#alertbar').hidden = true; showChoice(); return;
      case 'alertClose': $('#alertbar').hidden = true; return;
      case 'skipGo': startSkip(); return;
      case 'carOpen': devFrom = 'car'; garageAt(Number(el.dataset.id)); return;
      case 'carDev': devFrom = 'car'; devSel = Number(el.dataset.id); go('dev'); return;
      case 'devTab': devFrom = 'car'; if (!draft && !lift) devSel = null; go(devScreen()); return;
      case 'showFull': return act('goFull', el); // 무대 단추(아래 패널의 같은 단추와 이름을 나눔)
      case 'showCmp': return act('rivalCmp', el);
      case 'carJump': { // 무대 아래 칸으로 내려가기(가격·광고 / 판매 분석)
        if (v === 'fac') { foldOpen.add('fac'); lastPanel = ''; render(); }
        const t = document.querySelector<HTMLElement>(v === 'fac' ? '#panel details.fold[data-fold="fac"]' : v === 'next' ? '#panel .next-step' : '#panel .price-card') ?? panel;
        t.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return;
      }
      case 'newsOpen': if (s) { const n = Q.newsLog(s)[Number(v)]; if (n) showNewsItem(n.text, n.week, n.category); } return;
      case 'finRange': if (V.FIN_RANGES.some(([k]) => k === v)) { finRange = v as V.FinRange; render(); } return;
      case 'linSort': if (LIN_SORTS.some(([k]) => k === v)) { linView.sort = v as typeof LIN_SORTS[number][0]; keep(LIN_KEY, linView); render(); } return;
      case 'linFilter': if (v === '' || v === 'on' || v === 'off') { linView.filter = v; keep(LIN_KEY, linView); render(); } return;
      case 'hallGo': recTab = 'cars'; linView.filter = ''; lastPanel = ''; render(); document.getElementById(`np-${v}`)?.scrollIntoView({ block: 'start' }); return;
      case 'rectab': recTab = v as RecTab; if (v === 'awards') mkLast = 'awards'; screen = 'records'; lastPanel = ''; render(); panel.scrollTop = 0; return;
      case 'ptRegion': ptRegion = v; lastPanel = ''; render(); return; // 7.8.0
      case 'statsRange': statsRange = v as Q.StatsRange; lastPanel = ''; render(); return;
      case 'pastOpen': showPastPick(v); return;
      case 'pastSort': pastSort = v === 'sold' ? 'sold' : 'recent'; showPastPick(el.dataset.k ?? ''); return;
      case 'pastClose': $('#pick').hidden = true; renderTop(); return;
      case 'pastPick': { const inp = document.getElementById(el.dataset.k ?? '') as HTMLInputElement | null; $('#pick').hidden = true; renderTop();
        if (inp) { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); } return; }
      case 'pastClear': if (await ask('이 기기에 모아 둔 지난 판의 차 이름을 모두 지울까요? 게임 저장은 그대로입니다.', '지우기', true)) { PN.clearPast(); lastPanel = ''; render(); } return;
      case 'goResearch': go('research'); if (v) showTech(v); return;
      case 'backPlan': go(draft ? 'plan' : lift ? 'lift' : 'garage'); return;
      case 'startResearch': {
        if (!game) return; const t = Q.researchInfo(game.state).fields.flatMap((f) => f.techs).find((x) => x.id === v); if (!t) return;
        if (!(await ask(`「${t.name}」 연구를 시작할까요?\n${money(t.cost.money)}${josa(money(t.cost.money), '이/가')} 바로 나가고, 연구 점수 ${num(t.cost.points)}점이 쌓이면 완성됩니다${t.weeksLeft === null ? '' : `(지금 점수로 약 ${t.weeksLeft}주)`}.`, '연구 시작'))) return;
        if (run(game.command({ type: 'startResearch', techId: v }))) { sheet.hidden = true; toast(`「${t.name}」 연구를 시작했습니다.`); render(); }
        return;
      }
      case 'cancelResearch': {
        if (!game) return; const t = Q.researchInfo(game.state).active.find((x) => x.techId === v); if (!t) return;
        if (!(await ask(`「${t.name}」 연구를 취소할까요?\n이미 낸 돈은 돌아오지 않고, 쌓은 점수도 사라집니다.`, '연구 취소', true))) return;
        if (run(game.command({ type: 'cancelResearch', techId: v }))) { sheet.hidden = true; toast(`「${t.name}」 연구를 취소했습니다.`); render(); }
        return;
      }
      case 'cotab': coTab = v as CoTab; if (v === 'world') mkLast = 'world'; screen = 'company'; lastPanel = ''; render(); panel.scrollTop = 0; return;
      // ---- 4.0.0 세계 시장 ----
      case 'wSel': worldSel = v; lastPanel = ''; render(); return;
      case 'goWorld': worldSel = v || worldSel; goCo('world'); return;
      case 'wOpen': showWorldOpen(v); return;
      case 'wOpenDo': if (game && run(game.command({ type: 'openRegion', region: v }))) { sheet.hidden = true; worldSel = v; toast(`${WD.regionName(v)}에 진출했습니다. 다음 월 결산부터 자동 수출 목록의 차가 팔립니다.`); lastPanel = ''; render(); } return;
      case 'wOffice': showOfficeInvest(v); return;
      case 'wJV': if (game && run(game.command({ type: 'formJV', region: v }))) { worldSel = v; toast(`${WD.regionName(v)}에 합작 법인을 세웠습니다. 다음 월 결산부터 상대 공장에서 만들어 팝니다.`); lastPanel = ''; render(); } return; // 7.11.0
      case 'wJVBuy': if (game && run(game.command({ type: 'buyoutJV', region: v }))) { toast(`${WD.regionName(v)} 합작 법인의 상대 지분을 샀습니다. 이제 단독 법인입니다.`); lastPanel = ''; render(); } return;
      case 'wLab': if (game && run(game.command({ type: 'investLab', region: v }))) { toast(`${WD.regionName(v)} 현지 연구소 ${WD.regionOf(game.state, v)?.lab}등급을 세웠습니다.`); lastPanel = ''; render(); } return;
      case 'wLM': if (game && run(game.command({ type: 'startLocalModel', generationId: Number(el.dataset.id), region: el.dataset.k ?? '' }))) { toast(`${WD.regionName(el.dataset.k ?? '')} 전략형 개발을 시작했습니다.`); lastPanel = ''; render(); } return;
      case 'wPlant': showPlantBuild(v); return; // 5.5.0 현지 공장
      case 'wPlantDo': if (game && run(game.command({ type: 'buildPlant', region: v }))) { sheet.hidden = true; const b = WD.regionOf(game.state, v)?.plant?.build; toast(`${WD.regionName(v)} 현지 공장 ${b?.level ?? ''}등급을 짓기 시작했습니다. ${b ? `${b.doneMonth - monthOf(game.state.week)}개월 뒤 완공됩니다.` : ''}`); lastPanel = ''; render(); } return;
      case 'wLoc': { if (!game) return; const rid = el.dataset.k ?? '', id = Number(el.dataset.id), cur = WD.regionCars(game.state, rid).filter((c) => c.on && c.local).map((c) => c.id), next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        if (run(game.command({ type: 'setPlantCars', region: rid, cars: next }))) { lastPanel = ''; render(); } return; }
      case 'wLocAuto': if (game && run(game.command({ type: 'setPlantCars', region: v, cars: null }))) { lastPanel = ''; render(); } return;
      case 'wOfficeDo': if (game && run(game.command({ type: 'investOffice', region: v }))) { sheet.hidden = true; toast(`${WD.regionName(v)} 판매 법인 ${WD.regionOf(game.state, v)?.office}등급에 투자했습니다.`); lastPanel = ''; render(); } return;
      case 'wAuto': if (game && run(game.command({ type: 'setRegionAuto', region: v, on: (el as HTMLInputElement).checked }))) { lastPanel = ''; render(); } return;
      case 'wExp': if (game && run(game.command({ type: 'setExport', generationId: Number(el.dataset.id), region: el.dataset.k ?? '', on: v === 'on' }))) { lastPanel = ''; render(); } return;
      case 'wPrice': showRegionPrice(Number(el.dataset.id), el.dataset.k ?? ''); return;
      case 'wDomFirst': if (game) run(game.command({ type: 'setDomFirst', generationId: Number(el.dataset.id), on: (el as HTMLInputElement).checked })); return;
      case 'wPriceAuto': case 'wPriceDo': { if (!game || !wPriceSet) return; const w = wPriceSet, price = a === 'wPriceAuto' ? null : Number($<HTMLInputElement>('#w-price')?.value);
        if (run(game.command({ type: 'setRegionPrice', generationId: w.gen, region: w.rid, price }))) { sheet.hidden = true; wPriceSet = null; toast(price === null ? '권역 가격을 자동으로 돌렸습니다. 다음 월 결산에 다시 셉니다.' : `권역 가격을 ${money(price)}으로 정했습니다.`); lastPanel = ''; render(); } return; }
      // ---- 3.0.0 자회사 ----
      case 'subSel': subSel = Number(el.dataset.id); subPick = ''; lastPanel = ''; render(); panel.scrollTop = 0; return;
      case 'subBack': subSel = null; subPick = ''; lastPanel = ''; render(); panel.scrollTop = 0; return;
      // ---- 3.1.0 운영 전환·직접 운영 ----
      case 'subOpen': sheet.hidden = true; openSub(Number(el.dataset.id), (v || 'company') as Screen); return;
      case 'subCarSel': subCar = el.dataset.k ?? ''; go('garage'); return;
      case 'gsubOpen': garageSub = { id: Number(el.dataset.id), body: el.dataset.k ?? '' }; if (screen !== 'garage') { go('garage'); return; } lastPanel = ''; render(); panel.scrollTop = 0; return;
      case 'gsubBack': garageSub = null; garageSum = true; lastPanel = ''; render(); return;
      case 'subMode': { if (!game) return; const id = Number(el.dataset.id), d = Q.subDetail(game.state, id); if (!d || d.mode === v) return;
        if (v === 'delegate' && !(await ask(`「${d.name}」${josa(d.name, '을/를')} 전반 위임으로 돌릴까요?\n정한 모델 가격은 풀리고, 앞으로는 전략이 모델을 늘리거나 줄입니다. 개발 중인 차는 그대로 출시합니다.`, '전반 위임으로'))) return;
        if (run(game.command({ type: 'setSubMode', subId: id, mode: v as 'direct' | 'delegate' }))) { toast(v === 'direct' ? `「${d.name}」${josa(d.name, '을/를')} 직접 운영합니다. 개발 탭에서 신차를 기획할 수 있습니다.` : `「${d.name}」${josa(d.name, '을/를')} 전반 위임으로 돌렸습니다.`); render(); } return; }
      case 'luxSet': { if (!game) return; const k = el.dataset.k as 'cap' | 'flag' | 'ident' | 'price' | 'disc' | 'look' | 'naming' | 'ladder' | 'prod' | 'mkt0', val = v === 'null' ? null : k === 'flag' || k === 'ident' || k === 'naming' || k === 'prod' ? v : Number(v); // 5.7.0
        if (run(game.command({ type: 'setLux', subId: Number(el.dataset.id), key: k, value: val }))) { lastPanel = ''; render(); } return; }
      case 'luxTab': luxTab = v as typeof luxTab; lastPanel = ''; render(); return; // 5.7.5
      case 'luxLook': { if (!game) return; const id = Number(el.dataset.id), sub = game.state.subs?.find((x) => x.id === id), cur = sub ? Q.subDetail(game.state, id)?.lux?.look : null; if (!cur) return;
        if (run(game.command({ type: 'setLux', subId: id, key: 'look', value: { ...cur, [el.dataset.k as 'lamp' | 'grille' | 'color']: v } }))) { lastPanel = ''; render(); } return; }
      case 'luxRung': if (game && run(game.command({ type: 'setLuxRung', subId: Number(el.dataset.id), body: el.dataset.k ?? '', rung: Number(v) as 0 | 1 | 2 }))) { lastPanel = ''; render(); } return;
      case 'luxOrg': if (game && run(game.command({ type: 'luxOrg', subId: Number(el.dataset.id), org: v as 'studio' | 'center' }))) { toast(`${config.lux.org.names[v as 'studio' | 'center']}${josa(config.lux.org.names[v as 'studio' | 'center'], '을/를')} 세웠습니다.`); lastPanel = ''; render(); } return;
      case 'luxChief': if (game && run(game.command({ type: 'luxChief', subId: Number(el.dataset.id), staffId: v === 'null' ? null : Number(v) }))) { toast(v === 'null' ? '수석 디자이너가 본사로 돌아왔습니다.' : '수석 디자이너를 보냈습니다.'); lastPanel = ''; render(); } return;
      case 'luxSpecial': if (game && run(game.command({ type: 'luxSpecial', subId: Number(el.dataset.id), body: el.dataset.k ?? '' }))) { lastPanel = ''; render(); } return;
      case 'luxYear': if (game && run(game.command({ type: 'luxYear', subId: Number(el.dataset.id), body: el.dataset.k ?? '' }))) { toast('연식 변경을 지시했습니다.'); lastPanel = ''; render(); } return;
      case 'luxSlogan': if (game && run(game.command({ type: 'setLux', subId: Number(el.dataset.id), key: 'slogan', value: $<HTMLInputElement>('#lux-slogan')?.value ?? '' }))) { toast('슬로건을 저장했습니다.'); lastPanel = ''; render(); } return;
      case 'luxPlat': if (game && run(game.command({ type: 'setLuxPlatform', subId: Number(el.dataset.id), body: el.dataset.k ?? '', platform: v as 'own' | 'hq' }))) { toast(v === 'own' ? '다음 세대부터 브랜드 전용 플랫폼을 씁니다.' : '다음 세대부터 본사 플랫폼을 함께 씁니다.'); lastPanel = ''; render(); } return;
      case 'planPlat': planPlat = v === 'own' ? 'own' : 'hq'; render(); return;
      case 'subReg': if (game && run(game.command({ type: 'setSubRegion', subId: Number(el.dataset.id), region: el.dataset.k ?? '', on: v === 'auto' ? null : v === 'on' }))) { lastPanel = ''; render(); } return; // 5.5.0
      case 'subPrice': if (game && run(game.command({ type: 'setSubModelPrice', subId: Number(el.dataset.id), body: el.dataset.k ?? '', pct: v === '' ? null : Number(v) }))) render(); return;
      case 'subPlanNew': { if (!game) return; const id = Number(el.dataset.id), d = Q.subDetail(game.state, id); if (!d) return;
        if (d.mode !== 'direct') return err('신차를 직접 기획하려면 먼저 직접 운영으로 바꾸세요.');
        if (draft?.subId === id) { subView = id; go('plan'); return; }
        if (!(await dropDraft())) return;
        const nd = newSubDraft(id); if (!nd) return;
        draft = nd; planTab = 'sum'; subView = id; go('plan'); return; }
      case 'subOrderOpen': { if (!game) return; const id = Number(el.dataset.id), x = game.state.subs?.find((y) => y.id === id); if (!x) return;
        ordSet = { id, body: '', character: x.kind === 'premium' ? 'luxury' : 'value', band: 'mid', plat: 'hq' }; showSubOrder(); return; }
      case 'ordPick': if (ordSet) { (ordSet as Record<string, unknown>)[el.dataset.k ?? ''] = v; showSubOrder(); } return;
      case 'subOrderDo': { if (!game || !ordSet) return; const o = ordSet, name = ($<HTMLInputElement>('#ord-name')?.value ?? '').trim();
        if (run(game.command({ type: 'subOrderModel', subId: o.id, body: o.body, character: o.character, priceBand: o.band, ...(name ? { name } : {}), ...(o.plat === 'own' ? { platform: 'own' as const } : {}) }))) { sheet.hidden = true; ordSet = null; const od = Q.subDetail(game.state, o.id)!.orders.at(-1); toast(`${bodyById(o.body).name} 제작을 지시했습니다. ${od ? `${od.monthsLeft}개월 뒤 출시합니다.` : ''}`); render(); } return; }
      case 'subBadgeOpen': showSubBadge(Number(el.dataset.id)); return;
      case 'subBadgeDo': { if (!game) return; const id = Number(el.dataset.id), g = Q.generationById(game.state, Number(v)); if (!g) return;
        if (run(game.command({ type: 'subBadgeModel', subId: id, modelId: g.id }))) { sheet.hidden = true; const od = Q.subDetail(game.state, id)!.orders.at(-1); toast(`「${nameOf(g)}」${josa(nameOf(g), '을/를')} 배지 모델로 내기로 했습니다. ${od ? `${od.monthsLeft}개월 뒤 출시합니다.` : ''}`); render(); } return; }
      case 'subCancelOrd': { if (!game) return; const id = Number(el.dataset.id), o = Q.subDetail(game.state, id)?.orders.find((x) => x.id === Number(v)); if (!o) return;
        if (!(await ask(`${o.name ? `「${o.name}」` : `${o.bodyName} 신차`} 개발을 취소할까요?\n이미 낸 개발비 ${money(o.cost)}${josa(money(o.cost), '은/는')} 돌아오지 않습니다.`, '개발 취소', true))) return;
        if (run(game.command({ type: 'subCancelOrder', subId: id, orderId: o.id }))) { toast('개발을 취소했습니다.'); render(); } return; }
      case 'tgtKind': tgtKind = v === 'profit' ? 'profit' : 'sold'; lastPanel = ''; render(); return;
      case 'tgtSet': { if (!game) return; const val = Math.round(Number($<HTMLInputElement>('#sub-tgt')?.value ?? ''));
        if (run(game.command({ type: 'setSubTarget', subId: Number(el.dataset.id), target: { kind: v === 'profit' ? 'profit' : 'sold', value: val } }))) { toast(`올해 목표를 ${v === 'profit' ? `이익 ${money(val)}` : `판매 ${num(val)}대`}${josa(v === 'profit' ? money(val) : '대', '으로/로')} 정했습니다.`); lastPanel = ''; render(); } return; }
      case 'tgtClear': if (game && run(game.command({ type: 'setSubTarget', subId: Number(el.dataset.id), target: null }))) { toast('목표를 지웠습니다.'); lastPanel = ''; render(); } return;
      case 'subFoundOpen': { if (!s) return; const f = Q.subsInfo(s).found; foundKind = (f.find((x) => x.ok) ?? f[0]).kind; foundColor = ''; showSubFound(); return; }
      case 'subFoundKind': if (Q.SUB_KINDS.includes(v as SubKind)) { foundKind = v as SubKind; foundColor = ''; showSubFound(); } return;
      case 'subColor': foundColor = v; for (const b of sheetBody.querySelectorAll<HTMLElement>('[data-act="subColor"]')) b.setAttribute('aria-pressed', String(b.dataset.v === v)); return;
      case 'subFoundDo': {
        if (!game) return; const f = Q.subsInfo(game.state).found.find((x) => x.kind === foundKind); if (!f) return;
        const name = ($<HTMLInputElement>('#sub-name')?.value ?? '').trim() || f.defaultName, brand = f.kind === 'premium' || f.kind === 'value';
        if (!(await ask(`${f.name} 「${name}」${josa(name, '을/를')} 세울까요?\n설립비 ${money(f.cost)}${josa(money(f.cost), '이/가')} 현금에서 바로 나갑니다. 설립비는 자회사 자본이 되어 본사 현금으로 돌아오지 않습니다(매각하면 자본의 ${Math.round(SUBS.sellShare * 100)}%).`, '설립하기'))) { showSubFound(); return; }
        if (run(game.command({ type: 'foundSubsidiary', kind: f.kind, name, ...(brand ? { color: foundColor || f.color } : {}) }))) { sheet.hidden = true; subSel = game.state.subs!.at(-1)!.id; coTab = 'sub'; toast(`${f.name} 「${name}」${josa(name, '을/를')} 세웠습니다.${brand ? ' 첫 모델은 이번 달 말에 나옵니다.' : ''}`); go('company'); }
        else showSubFound();
        return;
      }
      case 'subStrat': { if (!game) return; const id = Number(el.dataset.id), k = v as SubStrategy;
        if (run(game.command({ type: 'setSubStrategy', subId: id, strategy: k }))) { toast(`${Q.subDetail(game.state, id)!.strategyName} 전략을 지시했습니다. ${SUBS.switchMonths}개월에 걸쳐 효과가 바뀝니다.`); render(); } return; }
      case 'subRival': if (game && run(game.command({ type: 'setSubStrategy', subId: Number(el.dataset.id), strategy: 'rival', rivalId: v || null }))) render(); return;
      case 'subBody': { if (!game) return; const id = Number(el.dataset.id), d = Q.subDetail(game.state, id); if (!d) return;
        const bodies = d.bodies.includes(v) ? d.bodies.filter((b) => b !== v) : [...d.bodies, v];
        if (run(game.command({ type: 'setSubArea', subId: id, bodies, segment: d.segment }))) render(); return; }
      case 'subSeg': { if (!game) return; const id = Number(el.dataset.id), d = Q.subDetail(game.state, id); if (d && run(game.command({ type: 'setSubArea', subId: id, bodies: [...d.bodies], segment: v }))) render(); return; }
      case 'subDivi': if (game && run(game.command({ type: 'setSubDividend', subId: Number(el.dataset.id), pct: Number(v) }))) render(); return;
      case 'subInvest': { if (!game) return; const id = Number(el.dataset.id), amt = Number(v), d = Q.subDetail(game.state, id); if (!d) return;
        if (!(await ask(`「${d.name}」에 ${money(amt)}${josa(money(amt), '을/를')} 투자할까요?\n현금에서 바로 나가고 자회사 자본이 됩니다.`, '투자하기'))) return;
        if (run(game.command({ type: 'investSub', subId: id, amount: amt }))) { toast(`「${d.name}」에 ${money(amt)}${josa(money(amt), '을/를')} 투자했습니다.`); render(); } return; }
      case 'subShare': if (game && run(game.command({ type: 'setSubShare', subId: Number(el.dataset.id), share: Number(v) as 0 | 1 | 2 }))) render(); return;
      case 'subPresPick': subPick = subPick === 'pres' ? '' : 'pres'; render(); return;
      case 'subAddPick': subPick = subPick === 'add' ? '' : 'add'; render(); return;
      case 'subPresSet': { if (!game) return; const id = Number(el.dataset.id), x = v ? game.state.staff.find((y) => y.id === Number(v)) : null;
        if (run(game.command({ type: 'setSubPresident', subId: id, staffId: x ? x.id : null }))) { subPick = ''; toast(x ? `${x.name}${josa(x.name, '을/를')} 사장으로 임명했습니다. 본사 직원 목록에서 빠집니다.` : '사장을 해임했습니다. 원래 직무로 돌아옵니다.'); render(); } return; }
      case 'subAdd': if (game && run(game.command({ type: 'subAddModel', subId: Number(el.dataset.id), body: v }))) { subPick = ''; toast(`${bodyById(v).name} 모델을 냈습니다.`); render(); } return;
      case 'subRenameOpen': if (game) showSubRename(Number(el.dataset.id), el.dataset.k ?? ''); return;
      case 'subRenameDo': { if (!game) return; const name = ($<HTMLInputElement>('#sub-rn')?.value ?? '').trim();
        if (run(game.command({ type: 'renameSubModel', subId: Number(el.dataset.id), body: el.dataset.k ?? '', name }))) { sheet.hidden = true; toast(`이름을 「${name}」${josa(name, '으로/로')} 바꿨습니다.`); render(); } return; }
      case 'subDrop': { if (!game) return; const id = Number(el.dataset.id), m = Q.subDetail(game.state, id)?.models.find((x) => x.body === el.dataset.k); if (!m) return;
        if (!(await ask(`「${m.name}」${josa(m.name, '을/를')} 단종할까요?\n이 차급에는 전략이 다시 모델을 내지 않습니다. 다시 내려면 모델 추가를 지시하세요.`, '단종하기', true))) return;
        if (run(game.command({ type: 'subDropModel', subId: id, body: m.body }))) { toast(`「${m.name}」${josa(m.name, '을/를')} 단종했습니다.`); render(); } return; }
      case 'subSell': { if (!game) return; const id = Number(el.dataset.id), d = Q.subDetail(game.state, id); if (!d) return;
        if (!(await ask(`「${d.name}」${josa(d.name, '을/를')} ${money(d.sellPrice)}에 매각할까요?\n매각은 같은 주 안의 되돌리기 말고는 되돌릴 수 없습니다. 모델과 실적 기록이 사라지고, 사장은 본사 직원으로 돌아옵니다.${d.from ? ' 인수한 회사는 다시 독립 경쟁사가 됩니다.' : ''}`, '매각하기', true))) return;
        if (run(game.command({ type: 'sellSubsidiary', subId: id }))) { subSel = null; if (subView === id) { subView = null; screen = 'company'; } toast(`「${d.name}」${josa(d.name, '을/를')} 매각했습니다. ${money(d.sellPrice)}${josa(money(d.sellPrice), '이/가')} 들어왔습니다.`); lastPanel = ''; render(); } return; }
      // ---- 임원(0.7.0) ----
      case 'execPick': execPick = execPick === v ? null : v as ExecRole; render(); return;
      case 'execAppoint': { if (!game) return; const x = game.state.staff.find((y) => y.id === Number(el.dataset.id)), role = el.dataset.role as ExecRole; if (x && run(game.command({ type: 'appointExec', role, staffId: x.id }))) { execPick = null; toast(`${x.name}${josa(x.name, '을/를')} ${Q.EXEC_TITLE[role]}${josa(Q.EXEC_TITLE[role], '으로/로')} 임명했습니다.`); render(); } return; }
      case 'execPost': if (game && run(game.command({ type: 'postExecJob', role: el.dataset.role as ExecRole }))) { toast('임원 공고를 냈습니다. 후보 3명이 왔습니다.'); render(); } return;
      case 'execHire': { if (!game) return; const role = el.dataset.role as ExecRole, c = game.state.execs?.candidates.find((x) => x.id === Number(el.dataset.id)); if (c && run(game.command({ type: 'hireExec', role, candidateId: c.id }))) { toast(`${c.name}${josa(c.name, '을/를')} ${Q.EXEC_TITLE[role]}${josa(Q.EXEC_TITLE[role], '으로/로')} 뽑았습니다.`); render(); } return; }
      case 'execDeleg': if (game && run(game.command({ type: 'setDelegation', role: el.dataset.role as ExecRole, key: el.dataset.k!, on: v === '1' }))) render(); return;
      case 'execDismiss': {
        if (!game) return; const role = el.dataset.role as ExecRole, h = Q.execInfo(game.state).roles.find((r) => r.role === role)?.holder; if (!h) return;
        if (!(await ask(`${h.name}${josa(h.name, '을/를')} ${Q.EXEC_TITLE[role]}에서 해임할까요?\n${h.hired ? `외부 임원이라 회사를 떠납니다. 퇴직금 ${money(h.pay * config.staff.severanceMonths)}이 나갑니다.` : `원래 직무(${ROLE_NAME[h.staffRole]})로 돌아갑니다.`} 위임한 일은 모두 꺼집니다.`, '해임', true))) return;
        if (run(game.command({ type: 'dismissExec', role }))) { toast(`${h.name}${josa(h.name, '을/를')} 해임했습니다.`); render(); }
        return;
      }
      case 'goCo': goCo(v); return;
      case 'devSel': devSel = Number(el.dataset.id); go('dev'); return;
      case 'devStep': if (s && s.projects.length) { const P = s.projects, i = Math.max(0, P.findIndex((p) => p.id === curProj()?.id)); devSel = P[(i + Number(v) + P.length) % P.length].id; lastPanel = ''; render(); } return;
      case 'devHome': devFrom = 'car'; go('dev'); return; // 기획 중이어도 개발 화면(사무실)으로
      case 'resumePlan': go(draft ? 'plan' : lift ? 'lift' : 'dev'); return;
      case 'staffSel': { const id = Number(el.dataset.id); staffSel = staffSel === id ? null : id; render(); if (staffSel !== null) document.getElementById('staff-card')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      case 'hireRole': hireRole = v as Role; render(); return;
      case 'postJob': if (game && run(game.command({ type: 'postJob', role: hireRole, tier: Number(v) as 1 | 2 | 3 }))) { if (!game.state.candidates.length) toast(`${ROLE_NAME[hireRole]} 공고를 냈습니다.`); render(); } return; // 후보가 오면 watchCands가 알린다
      case 'hire': {
        if (!game) return; const c = game.state.candidates.find((x) => x.id === Number(el.dataset.id));
        if (c && run(game.command({ type: 'hire', candidateId: c.id }))) { toast(`${c.name}${josa(c.name, '을/를')} ${ROLE_NAME[c.role]}${josa(ROLE_NAME[c.role], '으로/로')} 채용했습니다.`); render(); }
        return;
      }
      case 'dismissCands': if (game && (await ask('후보를 모두 돌려보낼까요?\n공고에 쓴 돈은 돌아오지 않습니다.', '돌려보내기', true)) && run(game.command({ type: 'dismissCandidates' }))) { toast('후보를 모두 돌려보냈습니다'); render(); } return;
      case 'train': {
        if (!game) return; const x = game.state.staff.find((y) => y.id === Number(el.dataset.id)); if (!x) return; const a0 = x.ability;
        if (run(game.command({ type: 'train', staffId: x.id }))) { toast(`${x.name} 교육을 보냈습니다. 능력 ${a0} → ${x.ability}. ${x.elite ? config.elite.train.weeks : config.staff.train.weeks}주 동안 일하지 않습니다.`); render(); }
        return;
      }
      case 'rest': { if (!game) return; const x = game.state.staff.find((y) => y.id === Number(el.dataset.id)); if (x && run(game.command({ type: 'rest', staffId: x.id, weeks: Number(v) }))) { toast(`${x.name}에게 ${v}주 휴식을 줬습니다.`); render(); } return; }
      case 'staffPick': { const id = Number(el.dataset.id); if (!staffPick.delete(id)) staffPick.add(id); render(); return; }
      case 'pickNone': staffPick.clear(); render(); return;
      case 'pickVisible': if (game) { staffPick = new Set(visibleStaff().map((x) => x.id)); render(); } return; // 필터로 보이는 사람만
      case 'staffSort': { // 같은 머리글을 다시 누르면 역순. 처음 누를 때 능력·성장·월급은 큰 것부터
        const k = v as StaffSort; if (!STAFF_SORTS.includes(k)) return;
        if (staffView.sort === k) staffView.desc = !staffView.desc; else { staffView.sort = k; staffView.desc = k === 'abil' || k === 'grow' || k === 'pay'; }
        keep(STAFF_VIEW_KEY, staffView); render(); return;
      }
      case 'staffFilter': if (STAFF_FILTERS.some(([k]) => k === v)) { staffView.filter = v as StaffFilter; keep(STAFF_VIEW_KEY, staffView); render(); } return;
      case 'trainPicked': { // 기존 train 명령을 ID 순으로 차례로. 현금은 앞사람 교육비를 빼며 따진다
        if (!game) return; const T = config.staff.train, rows = Q.staffInfo(game.state).filter((x) => staffPick.has(x.id));
        let cash = game.state.cash; const ok: Q.StaffRow[] = [], no: string[] = [];
        for (const x of rows) { const why = x.trainReason ?? (cash < x.trainCost ? '현금이 모자랍니다.' : null); if (why) no.push(`${x.name}: ${why}`); else { ok.push(x); cash -= x.trainCost; } }
        const noText = no.length ? `\n\n교육할 수 없는 ${no.length}명(보내지 않음)\n${no.join('\n')}` : '';
        if (!ok.length) return err(`고른 직원 중 교육을 보낼 수 있는 사람이 없습니다. ${no.join(' / ')}`);
        const busy = ok.filter((x) => x.status === 'working').length, cost = ok.reduce((a, x) => a + x.trainCost, 0);
        if (!(await ask(`${ok.length}명을 교육 보낼까요?\n총 비용 ${money(cost)}, ${T.weeks}주 동안 일하지 않습니다(능력 +${T.gainMin}~${T.gainMax}).${busy ? `\n개발 중인 직원 ${busy}명이 교육받는 동안 그 개발이 느려집니다.` : ''}${noText}`, '교육 보내기'))) return;
        let n = 0; for (const x of ok) if (run(game.command({ type: 'train', staffId: x.id }, n > 0))) n++; // 한 번에 되돌린다
        staffPick.clear(); toast(`${n}명을 교육 보냈습니다. ${T.weeks}주 동안 일하지 않습니다.`); render(); return;
      }
      case 'restPicked': { // 기존 rest 명령(2주)을 차례로. 교육 중인 직원은 쉴 수 없다
        if (!game) return; const rows = Q.staffInfo(game.state).filter((x) => staffPick.has(x.id)), skip = rows.filter((x) => x.status === 'training');
        let n = 0; for (const x of rows) if (x.status !== 'training' && run(game.command({ type: 'rest', staffId: x.id, weeks: 2 }, n > 0))) n++;
        staffPick.clear(); if (n) toast(`${n}명에게 2주 휴식을 줬습니다.${skip.length ? ` 교육 중인 ${skip.length}명은 쉴 수 없어 뺐습니다.` : ''}`); else err('교육 중인 직원은 쉴 수 없습니다.'); render(); return;
      }
      case 'eliteIn': case 'eliteOut': { // 4.1.0
        if (!game) return; const x = game.state.staff.find((y) => y.id === Number(el.dataset.id)); if (!x) return;
        if (run(game.command({ type: 'setElite', staffId: x.id, on: a === 'eliteIn' }))) { toast(a === 'eliteIn' ? `${x.name}${josa(x.name, '을/를')} 직속 전담팀으로 옮겼습니다. 월급 ${money(Q.staffInfo(game.state).find((y) => y.id === x.id)!.salary)}.` : `${x.name}${josa(x.name, '을/를')} 전담팀에서 뺐습니다.`); render(); }
        return;
      }
      case 'hireElite': {
        if (!game) return; const c = Q.eliteInfo(game.state).cands.find((y) => y.key === v); if (!c) return;
        if (!(await ask(`${c.name}(${ROLE_NAME[c.role]}, 능력 ${c.ability})${josa(c.name, '을/를')} 직속 전담팀으로 영입할까요?\n영입비 ${money(c.fee)}이 바로 나가고, 월급은 ${money(c.pay)}입니다.`, '영입'))) return;
        if (run(game.command({ type: 'hireElite', key: c.key }))) { toast(`${c.name}${josa(c.name, '을/를')} 직속 전담팀으로 영입했습니다.`); render(); }
        return;
      }
      case 'rehire': {
        if (!game) return; const f = Q.hiringInfo(game.state).former.find((y) => y.id === Number(el.dataset.id)); if (!f) return;
        if (run(game.command({ type: 'rehire', staffId: f.id }))) { toast(`${f.name}${josa(f.name, '을/를')} 다시 채용했습니다. 채용비 ${money(f.fee)}.`); render(); }
        return;
      }
      case 'assign': if (game && run(game.command({ type: 'assign', staffId: Number(el.dataset.id), projectId: v === '' ? null : v === 'lab' ? 'lab' : Number(v) }))) render(); return;
      case 'fire': {
        if (!game) return; const x = Q.staffInfo(game.state).find((y) => y.id === Number(el.dataset.id)); if (!x) return;
        if (!(await ask(`${x.name}(${ROLE_NAME[x.role]}, 능력 ${x.ability})${josa(x.name, '을/를')} 해고할까요?\n퇴직금 ${money(x.severance)}이 바로 나갑니다. ${config.former.months}개월 동안은 채용 화면의 전 직원 목록에서 다시 채용할 수 있습니다(채용비 월급 ${config.former.feeMonths}개월 치).`, '해고', true))) return;
        if (run(game.command({ type: 'fire', staffId: x.id }))) { staffSel = null; toast(`${x.name}${josa(x.name, '을/를')} 해고했습니다. 퇴직금 ${money(x.severance)}`); render(); }
        return;
      }
      case 'upgradeHQ': {
        if (!game) return; const h = Q.hqInfo(game.state); if (!h.next) return;
        if (!(await ask(`본사를 ${h.next.level}등급 「${h.next.name}」${josa(h.next.name, '으로/로')} 키울까요?\n비용 ${money(h.next.cost)}이 바로 나가고, 매달 유지비가 ${money((h.current.upkeep))}에서 ${money((h.next.upkeep))}${josa(money((h.next.upkeep)), '으로/로')} 늘어납니다.`, '본사 키우기'))) return;
        if (run(game.command({ type: 'upgradeHQ' }))) { toast(`본사가 「${h.next.name}」${josa(h.next.name, '으로/로')} 커졌습니다. 정원 ${h.next.staffCap}명, 동시에 개발할 수 있는 차 ${h.next.teams}대.`, 'alert', '본사'); render(); }
        return;
      }
      case 'expandFactory': {
        if (!game) return; const f = Q.factoryInfo(game.state); if (!f.next) return;
        if (!(await ask(`공장을 ${f.next.level}등급으로 증설할까요?\n건설비 ${money(f.next.cost)}${josa(money(f.next.cost), '이/가')} 바로 나갑니다. 공사는 ${f.next.buildMonths}개월 걸리고, 그동안은 지금 공장으로 생산합니다. 다 지으면 공장 유지비가 매달 ${money((f.current.upkeep))}에서 ${money((f.next.upkeep))}${josa(money((f.next.upkeep)), '으로/로')} 늘어납니다.`, '증설하기'))) return;
        if (run(game.command({ type: 'expandFactory' }))) { toast(`공장 증설 공사를 시작했습니다. ${f.next.buildMonths}개월 뒤 끝납니다.`, 'alert', '공장'); render(); }
        return;
      }
      case 'buildBatteryPlant': { // 1.2.0
        if (!game) return; const B = Q.batteryPlantInfo(game.state), n = B.next; if (!n) return;
        if (!(await ask(`배터리 공장을 ${n.level}등급으로 ${B.level ? '증설' : '건설'}할까요?\n건설비 ${money(n.cost)}${josa(money(n.cost), '이/가')} 바로 나갑니다. 공사는 ${n.buildMonths}개월 걸리고, 다 지으면 전기차 대당 원가가 ${Math.round(n.cut * 100)}% 줄고 유지비가 매달 ${money(n.upkeep)} 듭니다.`, B.level ? '증설하기' : '건설하기'))) return;
        if (run(game.command({ type: 'buildBatteryPlant' }))) { toast(`배터리 공장 공사를 시작했습니다. ${n.buildMonths}개월 뒤 끝납니다.`, 'alert', '배터리 공장'); render(); }
        return;
      }
      case 'allocAuto': if (game && run(game.command({ type: 'setAllocation', generationId: Number(el.dataset.id), share: null }))) { allocWhy = ''; render(); } return;
      case 'allocManual': {
        if (!game) return; const f = Q.factoryInfo(game.state), id = Number(el.dataset.id), c = f.cars.find((x) => x.generationId === id); if (!c || c.manual !== null) return;
        const others = f.cars.reduce((a, x) => a + (x.generationId === id ? 0 : x.manual ?? 0), 0);
        const share = Math.max(0, Math.min(1 - others, Math.round((c.share || 1 / f.cars.length) * 20) / 20)); // 지난달 몫에서 시작(5% 단위)
        const r = game.command({ type: 'setAllocation', generationId: id, share });
        allocWhy = r.ok ? '' : r.reason; run(r); render(); return;
      }
      case 'borrow': if (game && run(game.command({ type: 'borrow', amount: Number(v) }))) { toast(`${money(Number(v))}${josa(money(Number(v)), '을/를')} 빌렸습니다.`); render(); } return;
      case 'repay': if (game && (v !== 'all' || (await ask(`대출 ${money(game.state.loan.balance)}${josa(money(game.state.loan.balance), '을/를')} 모두 갚을까요?\n현금이 ${money(game.state.cash)}에서 ${money(game.state.cash - game.state.loan.balance)}${josa(money(game.state.cash - game.state.loan.balance), '으로/로')} 줄어듭니다.`, '모두 갚기'))) && run(game.command({ type: 'repay', amount: v === 'all' ? game.state.loan.balance : Number(v) }))) { toast('대출을 갚았습니다'); render(); } return;
      case 'bailout': {
        if (!game) return;
        if (!(await ask(`구제 금융을 받을까요? (${bailInfo().line}, 남은 ${bailInfo().left}번)\n현금이 0이 되고, 평판이 ${-config.bankruptcy.bailoutRep} 떨어지며, 대출 한도가 절반이 됩니다.`, '받기', true))) return;
        const r = game.command({ type: 'bailout' });
        if (!r.ok) return err(r.reason);
        if (gameOverShown) { gameOverShown = false; title.hidden = true; title.className = 'cover'; screen = 'garage'; lastPanel = ''; lastOv = ''; }
        toast('구제 금융을 받았습니다. 현금이 0이 되었습니다.', 'alert'); render(); return;
      }
      case 'titleNew': titleMode = 'new'; logoDraft = { ...DEFAULT_LOGO }; diffSel = Q.difficultyInfo().find((d) => d.isDefault)?.id ?? 'easy'; nsYear = config.time.startYear; nsCond = 'normal'; nsChal.clear(); nsCrisis = 'normal'; nsNem = true; nsStep = 'co'; nsScen = 'free'; nsTrait = 'none'; nsSeed = ''; void showTitle(); return;
      case 'titleHome': titleMode = 'home'; void showTitle(); return;
      case 'newGame': titleMode = 'new'; logoDraft = { ...DEFAULT_LOGO }; nsStep = 'co'; void showTitle(); return;
      case 'nsStep': { nsStep = v as typeof nsStep; for (const b of document.querySelectorAll<HTMLElement>('[data-act="nsStep"]')) { b.setAttribute('aria-pressed', String(b.dataset.v === v)); b.setAttribute('aria-selected', String(b.dataset.v === v)); } for (const x of document.querySelectorAll<HTMLElement>('.ns-panel')) x.hidden = x.dataset.step !== v; title.scrollTop = 0; markMore(title); return; } // 6.2.0
      case 'nsScen': case 'nsTrait': { if (a === 'nsScen') nsScen = v as ScenarioId; else nsTrait = v as TraitId; for (const b of document.querySelectorAll<HTMLElement>(`[data-act="${a}"]`)) b.setAttribute('aria-pressed', String(b.dataset.v === v)); nsChanged(); return; }
      case 'home': if (game && game.state.status === 'playing' && dirty && !(await ask('처음 화면으로 갈까요? 저장하지 않은 진행은 마지막 자동 저장까지만 남습니다.', '처음 화면'))) return; titleMode = 'home'; sheet.hidden = true; void showTitle(); return;
      case 'startNew': {
        const co = $<HTMLInputElement>('#t-co').value.trim(), sd = ($<HTMLInputElement>('#t-seed').value || '').trim();
        const seed = /^\d+$/.test(sd) ? Number(sd) % 4294967296 : Math.floor(Math.random() * 1e9);
        adopt(Game.create({ seed, companyName: co, difficulty: diffSel, startYear: nsYear, condition: nsCond, challenges: Q.CHALLENGES.filter((k) => nsChal.has(k) && !(config.newGame.challenges[k].minYear > nsYearNow())), crisis: nsCrisis, scenario: nsScen, trait: nsTrait, nemesis: nsNem }), { photos: {}, colors: {}, logo: cleanLogo(logoDraft) }); go('today'); /* 5.0.0 새 판의 첫 화면은 오늘 탭 */ toast(`「${game!.state.companyName}」${josa(game!.state.companyName, '을/를')} 세웠습니다(${nsYearNow()}년${nsScen === 'free' ? '' : ` · 시나리오 「${config.scenario.list[nsScen].name}」`}). 첫 차를 기획할 차례입니다.`); return;
      }
      case 'continue': case 'loadSlot': {
        if (a === 'loadSlot' && game && title.hidden && dirty && !(await ask('마지막 저장 뒤의 진행은 사라집니다. 불러올까요?', '불러오기'))) return;
        await loadKey(v as S.SlotKey); return;
      }
      case 'saveSlot': {
        if (!game) return;
        const has = (await S.list()).some((x) => x.key === v);
        if (has && !(await ask(`저장 칸 ${v.slice(-1)}${josa(v.slice(-1), '을/를')} 덮어쓸까요?`, '덮어쓰기'))) return;
        notePast(game);
        if (await S.put(v as S.SlotKey, S.makeSave(game, uiSnap()))) dirty = false, toast(`저장 칸 ${v.slice(-1)}에 저장했습니다`); else err('저장하지 못했습니다(브라우저 저장 공간 부족)');
        void showMenu(); return;
      }
      case 'export': if (game) { download(saveFileName(), JSON.stringify(S.makeSave(game, uiSnap()))); dirty = false; toast('파일로 내보냈습니다'); } return;
      case 'import': importFile(); return;
      case 'syncOn': { // 1.6.0 연동 켜기: 보관함을 찾거나 만들고, 서버에 저장이 있으면 불러올지 묻는다. 없으면 지금 판을 올린다
        const token = $<HTMLInputElement>('#sy-token').value.trim(), device = $<HTMLInputElement>('#sy-dev').value.trim() || guessDevice();
        if (!token || /\s/.test(token)) return err('GitHub에서 만든 토큰을 붙여 넣으세요.');
        syncBusy = true; syncShow();
        try { const id = await CL.findBox(net, token); sync = { token, device, id }; syncConflict = null; CL.saveCfg(sync); toast('기기 연동을 켰습니다.', '', '기기 연동', 4000, 'sync'); }
        catch (e) { syncBusy = false; syncShow(); toast(`연동을 켜지 못했습니다: ${CL.failText(e)}.`, 'bad', '기기 연동', 9000, 'sync'); return; }
        syncBusy = false; syncShow();
        const m = await CL.peek(net, sync).catch(() => null);
        if (m && m.rev > 0) await syncCheck(false); else if (game && game.state.status === 'playing') { await saveAuto(); await syncUp(); }
        return;
      }
      case 'syncUp': if (game && game.state.status === 'playing') { clearTimeout(saveTimer); saveTimer = 0; await saveAuto(); } await syncUp(); return; // 지금 판을 먼저 자동 저장 칸에
      case 'syncForce': if (await ask('서버의 저장을 이 기기의 자동 저장으로 덮어쓸까요?\n다른 기기에서 한 진행은 서버에서 사라집니다.', '덮어쓰기', true)) await syncUp(true); return;
      case 'syncDown': await syncCheck(true); return;
      case 'syncOff': if (await ask('이 기기의 기기 연동을 끌까요?\n이 기기에 넣은 토큰을 지웁니다. 서버의 보관함과 이 기기의 저장은 그대로 남습니다.', '연동 끄기')) { CL.clearCfg(); sync = null; syncConflict = null; syncShow(); toast('기기 연동을 껐습니다.', '', '기기 연동'); } return;
      case 'debug': debugOn = !debugOn; try { localStorage.setItem(DEBUG_KEY, debugOn ? '1' : '0'); } catch { /* 저장 불가 */ } renderDebug(); showSettings(); return;
      case 'saveEvery': if (SAVE_EVERY.some(([k]) => k === v)) { saveSet.every = v as SaveEvery; keep(SAVE_SET_KEY, saveSet); showSettings(); } return;
      case 'saveBig': saveSet.big = !saveSet.big; keep(SAVE_SET_KEY, saveSet); showSettings(); return;
      case 'undo': doUndo(); return;
      case 'yearOpen': showYearReport(Number(v)); return;
      case 'monthOpen': showMonth(Number(v)); return;
      case 'decadeOpen': showDecade(Number(v)); return;
      case 'autoPause': { const k = v as PauseKey; if (!(k in pauseOn)) return; pauseOn[k] = !pauseOn[k]; try { localStorage.setItem(PAUSE_KEY, JSON.stringify(pauseOn)); } catch { /* 저장 불가 */ } showSettings(); return; }
      case 'noteCat': { const k = v as NoteCat; if (!NOTE_CATS.some(([c]) => c === k) || noteFixed(k)) return; noteSet[k] = !noteOn(k); keep(NT.NOTE_KEY, noteCfg); showSettings(); return; }
      case 'yearAuto': noteCfg.yearOpen = !noteCfg.yearOpen; keep(NT.NOTE_KEY, noteCfg); showSettings(); return; // 7.6.0
      case 'settings': showSettings(); return;
      case 'autoSettings': closeDrawer(); showSettings('decide'); return;
      case 'motion': motionPref = motionPref === '0' ? '1' : '0'; try { localStorage.setItem(MOTION_KEY, motionPref); } catch { /* 저장 불가 */ } applyMotion(); showSettings(); return; // 7.2.1
      case 'reveal': try { localStorage.setItem(REVEAL_KEY, revealOn() ? '0' : '1'); } catch { /* 저장 불가 */ } showSettings(); return;
      case 'autoKind': case 'autoAll': { // 3.7.0 결정 자동 승인(판 상태에 저장)
        if (!game) return; const kind = a === 'autoAll' ? 'all' : v, on = a === 'autoAll' ? v === '1' : !Q.autoOn(game.state, v);
        if (run(game.command({ type: 'setAutoDecide', kind, on }))) showSettings(); return;
      }
      case 'autoPick': { // 3.7.1 자동으로 고를 답(켜기·끄기는 그대로)
        const k = el.dataset.k; if (!game || !k) return;
        if (run(game.command({ type: 'setAutoDecide', kind: k, on: Q.autoOn(game.state, k), choice: v === 'rule' ? 'rule' : Number(v) }))) showSettings(); return;
      }
      case 'crMode': if (game && Q.CRISIS_MODES.includes(v as never) && run(game.command({ type: 'setCrisisMode', mode: v as 'off' }))) { showSettings(); toast(`위기 사건: ${Q.CRISIS_MODE_NAME[v as 'off']}`); } return; // 6.1.0
      case 'crAck': if (game && run(game.command({ type: 'ackCrisis' }))) render(); return;
      case 'cpAck': if (game && run(game.command({ type: 'ackCompete' }))) render(); return; // 7.13.0
      case 'cpLevel': if (game && Q.COMPETE_LEVELS.includes(v as never) && run(game.command({ type: 'setCompete', level: v as 'weak' }))) { showSettings(); toast(`경쟁 세기: ${Q.COMPETE_NAME[v as 'weak']}`); } return;
      case 'trAck': if (game && run(game.command({ type: 'ackTrait' }))) render(); return; // 6.2.0
      case 'scGo': goCo('hq'); return;
      case 'trPick': { if (!game) return; const nm = v === 'none' ? '성향 없음' : config.trait.list[v as Exclude<TraitId, 'none'>].name; if (!(await ask(`회사 성향을 「${nm}」${josa(nm, '으로/로')} 정할까요? 정한 뒤에는 바꿀 수 없습니다.`, '정하기'))) return; if (run(game.command({ type: 'pickTrait', trait: v as TraitId }))) { toast(`회사 성향: ${nm}`); render(); } return; }
      case 'crPrep': if (game && run(game.command({ type: 'setCrisisPrep', prep: v as 'quality', on: !Q.crisisInfo(game.state).prep.find((x) => x.id === v)?.on }))) render(); return;
      case 'nsCrisis': nsCrisis = v as 'off'; nsChanged(); return;
      case 'nsNem': nsNem = v === '1'; nsChanged(); return;
      case 'autoGuard': if (game && run(game.command({ type: 'setAutoDecideGuard', on: !Q.autoGuardOn(game.state) }))) showSettings(); return;
      case 'setTab': if (SET_TABS.some(([k]) => k === v)) showSettings(v as SetTab); return;
      // ----- 7.2.0 라인업 로드맵 -----
      case 'rmOpen': devFrom = 'car'; go('roadmap'); return;
      case 'rmKind': rmForm.kind = v as RoadmapItem['kind']; if (v !== 'new') rmForm.sub = ''; render(); return;
      case 'rmSub': rmForm.sub = v; render(); return;
      case 'rmCancel': rmForm = rmBlank(); lastPanel = ''; render(); return;
      case 'rmSave': {
        if (!game) return; const f = rmFields(), id = rmForm.id;
        if (run(game.command(id === null ? { type: 'roadmapAdd', ...f } : { type: 'roadmapEdit', id, ...f }))) { toast(id === null ? '로드맵에 계획을 넣었습니다.' : '계획을 고쳤습니다.'); rmForm = rmBlank(); lastPanel = ''; render(); }
        return;
      }
      case 'rmEdit': {
        const it = s?.roadmap?.items.find((x) => x.id === Number(el.dataset.id)); if (!it) return;
        rmForm = { id: it.id, kind: it.kind, name: it.name, np: it.np !== undefined ? String(it.np) : '', body: it.body ?? '', year: it.year !== undefined ? String(it.year) : '', memo: it.memo ?? '', sub: it.sub !== undefined ? String(it.sub) : '', mute: !!it.mute };
        lastPanel = ''; render(); document.querySelector('.rm-form')?.scrollIntoView({ block: 'nearest' }); return;
      }
      case 'rmDel': {
        if (!game || !s) return; const it = s.roadmap?.items.find((x) => x.id === Number(el.dataset.id)); if (!it) return;
        if (!(await ask(`「${rmName(s, it)}」${it.kind === 'next' ? ' 다음 세대' : ''} 계획을 지울까요?`, '지우기', true))) return;
        if (run(game.command({ type: 'roadmapDel', id: it.id }))) { if (rmForm.id === it.id) rmForm = rmBlank(); lastPanel = ''; render(); }
        return;
      }
      case 'rmMove': if (game && run(game.command({ type: 'roadmapMove', id: Number(el.dataset.id), dir: v === '-1' ? -1 : 1 }))) { lastPanel = ''; render(); } return;
      case 'rmSort': if (game && run(game.command({ type: 'roadmapSort' }))) { lastPanel = ''; render(); } return;
      case 'rmPick': case 'rmGo': {
        if (!game || !s) return; const it = s.roadmap?.items.find((x) => x.id === Number(el.dataset.id)); if (!it) return;
        const fill = () => { if (!draft) return; draft.name = it.name; if (it.body && it.body !== draft.body && Q.bodiesAt(s).some((b) => b.id === it.body) && (draft.subId !== undefined || !Q.lockReason(s, 'body', it.body))) { draft.body = it.body; if (draft.subId === undefined) { draft.segment = Q.planPreview(s, draft).bestSegment; setEquip(draft, EQ.recommendedEquip(s, draft.body, draft.segment, draft.powertrain), 'rec'); } } };
        if (a === 'rmPick') { fill(); lastPanel = ''; render(); return; }
        if (it.sub !== undefined) { if (s.subs?.some((x) => x.id === it.sub)) openSub(it.sub, 'dev'); return; }
        if (it.kind === 'next') { const b = document.createElement('i'); b.dataset.id = String(it.np); await act('goFull', b); return; }
        if (it.kind === 'deriv') {
          const g = s.nameplates.find((n) => n.id === it.np)?.generations.at(-1);
          if (!g || g.status !== 'onSale') return err('바탕 차종을 정하지 않았거나 바탕 차가 판매 중이 아닙니다. 판매 중인 차 화면의 [파생 모델]에서 시작하세요.');
          const b = document.createElement('i'); b.dataset.id = String(g.id); await act('goDerive', b); if (derive) { derive.name = it.name; lastPanel = ''; render(); } return;
        }
        { const b = busyReason(); if (b) return err(b); }
        if (!(await dropDraft())) return;
        draft = newDraft(); fill(); planTab = draft.mode === 'step' ? 'body' : 'sum'; devFrom = 'car'; go('plan'); return;
      }
      case 'npOpen': npOpen = !npOpen; lastPanel = ''; render(); return; // 7.6.0 이름 묶음
      case 'npTheme': npTheme = v; lastPanel = ''; render(); return;
      case 'npLetter': npLetter = v; lastPanel = ''; render(); return;
      case 'npName': { const t = el.dataset.t; if (t === 'rm') rmForm.name = v; else if (t === 'plan' && draft) draft.name = v; else if (t === 'deriv' && derive) derive.name = v; lastPanel = ''; render(); return; }
      case 'rmDPick': { const it = s?.roadmap?.items.find((x) => x.id === Number(el.dataset.id)); if (derive && it) { derive.name = it.name; lastPanel = ''; render(); } return; }
      case 'fitRegion': fitRegion = v; lastPanel = ''; render(); return;
      case 'cheatFit': cheatOn = !cheatOn; try { localStorage.setItem(CHEAT_KEY, cheatOn ? '1' : '0'); } catch { /* 저장 불가 */ } if (!cheatOn && screen === 'fit') screen = 'rivals'; showSettings('cheat'); lastPanel = ''; render(); return;
      case 'menuBack': void showMenu(); return;
      case 'snd': { const k = v as 'muted' | 'weekTick'; if (k !== 'muted' && k !== 'weekTick') return; sound.set({ [k]: !sound.settings()[k] }); renderMute(); showSettings(); return; }
      case 'closeSheet': sheet.hidden = true; todoTab = 'todo'; render(); return;
      case 'todoTab': showTodo(v as 'todo' | 'reports' | 'notes'); return;
      case 'noteTopic': noteTopic = NOTE_CATS.some(([k]) => k === v) ? v as NoteCat : ''; showTodo('notes'); return;
      case 'noteSettings': closeDrawer(); showSettings('note'); return;
      case 'drawerClose': closeDrawer(); return;
      case 'todoLater': if (game) { todoSnooze.set(v || el.dataset.k!, monthOf(game.state.week)); if (el.closest('#drawer')) showTodo('todo'); else { todaySel = null; lastPanel = ''; render(); } } return; // 이번 달 동안 숨김(다음 달에 다시)
      case 'todoMute': todoMute.add(v); keep(TODO_MUTE_KEY, [...todoMute]); if (el.closest('#drawer')) showTodo('todo'); else { todaySel = null; lastPanel = ''; render(); } toast(`'${TODO_KIND_NAME[v as Q.TodoKind] ?? v}' 항목을 더는 알리지 않습니다. 메뉴 → 설정 → 알림에서 되돌릴 수 있습니다.`); return;
      case 'todoUnmute': todoMute.delete(v); keep(TODO_MUTE_KEY, [...todoMute]); showSettings('note'); return;
      case 'todoUnsnooze': todoSnooze.clear(); showTodo('todo'); return;
      case 'noteGo': { const x = noteLog.find((y) => y.id === Number(v)); if (x?.open) { sheet.hidden = true; closeDrawer(); x.open.fn(); } return; }
      case 'todoGo': { const t = game && todos().find((x) => x.key === el.dataset.k); if (t) goTarget(t.goto); else if (game) showTodo('todo'); return; }
      case 'todoGoCo': goTarget({ tab: 'company', sub: v }); return;
      case 'repRole': repRole = v as ExecReport['role'] | ''; showTodo('reports'); return;
      case 'repGo': { const r = game && execReports(game.state).find((x) => x.id === Number(el.dataset.id)); if (r?.goto) goTarget(r.goto); return; }
      case 'repClose': case 'repOk': case 'repNo': case 'repCancel': {
        if (!game) return;
        const type: 'dismissReport' | 'approveReplacement' | 'rejectReplacement' | 'cancelReplacement' = a === 'repClose' ? 'dismissReport' : a === 'repOk' ? 'approveReplacement' : a === 'repNo' ? 'rejectReplacement' : 'cancelReplacement';
        if (a === 'repCancel' && !(await ask('교체 고용 예약을 취소할까요?', '예약 취소', true))) return;
        if (run(game.command({ type, id: Number(el.dataset.id) }))) { if (a === 'repOk') toast('교체 고용을 승인했습니다. 조건이 맞으면 진행합니다.'); showTodo('reports'); }
        return;
      }
      case 'logoSheet': showLogoSheet(); return;
      case 'devCheat': {
        if (!game) return; const r = game.devCheat(v as typeof DEV_CHEATS[number][0]);
        if (!r.ok) return err(r.reason);
        for (const e of r.events ?? []) onEvent(e); // 연구 완료 소식 등
        toast(`${DEV_CHEATS.find((x) => x[0] === v)?.[1] ?? v} 적용`, '', '개발자 메뉴', 2500); lastPanel = ''; render(); return;
      }
      case 'devYear': { // 화면 갱신 없이 48주. 사건 창·자동 멈춤 없이
        if (!game) return; quietChoice = skipPause = skipping = true;
        try { batched(() => { for (let i = 0; i < 48 && game!.state.status === 'playing'; i++) tickOnce(); }); } finally { quietChoice = skipPause = skipping = false; }
        toast('48주를 건너뛰었습니다.', '', '개발자 메뉴', 2500); lastPanel = ''; render(); return;
      }
      case 'diff': diffSel = v as Difficulty; for (const b of document.querySelectorAll<HTMLElement>('[data-act="diff"]')) b.setAttribute('aria-pressed', String(b.dataset.v === v)); { const l = document.getElementById('ns-line'); if (l) l.textContent = nsLine(); } return;
      case 'nsYear': nsYear = Number(v); nsChanged(); return;
      case 'nsCond': nsCond = v as StartCondition; nsChanged(); return;
      case 'lg': { const L = logoTarget(), k = el.dataset.k as 'shape' | 'mark' | 'bg' | 'fg'; (L as unknown as Record<string, string>)[k] = v; if (k === 'mark' && v === 'text' && !L.text) L.text = [...(game?.state.companyName || ($<HTMLInputElement>('#t-co')?.value ?? '')).trim()][0] ?? '가'; logoChanged(); return; }
      case 'lgRand': {
        const L = logoTarget(), pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]; // 화면 전용 무작위(sim과 무관)
        L.shape = pick(Object.keys(LOGO_SHAPES) as LogoSpec['shape'][]); L.mark = pick(Object.keys(LOGO_MARKS).filter((k) => k !== 'text') as LogoSpec['mark'][]);
        L.bg = pick(LOGO_BG); do L.fg = pick(LOGO_FG); while (L.fg === L.bg); L.border = Math.random() < 0.4; logoChanged(); return;
      }
    }
  }

  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!b || b.hasAttribute('disabled')) return;
    curAct = b.dataset.act!; actHist = game?.state.history.length ?? -1; undoShown = false;
    void act(curAct, b).finally(() => { // 0.8.0 되돌릴 수 있는 조작인데 알림이 없었으면 [되돌리기] 한 줄
      if (game && game.state.history.length > actHist && !Q.undoInfo(game.state).available) dropUndoBtns(); // 되돌릴 수 없는 조작을 했으면 이전 버튼도 무효
      if (undoFresh()) toast(Q.undoInfo(game!.state).label, '', '조작함', 8000, 'undo', undefined, 'act');
      actHist = -1;
    });
  });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'lg-text') { logoTarget().text = [...t.value.trim()].slice(0, 2).join(''); logoChanged(true); return; }
    if (t.id === 'lg-border') { logoTarget().border = t.checked; logoChanged(); return; }
    if (t.id === 'sy-dev') { const d = t.value.trim(); if (sync) { sync.device = d || guessDevice(); CL.saveCfg(sync); } else syncDev = d; return; } // 1.6.0 기기 이름
    if (t.dataset.ch) { const k = t.dataset.ch as Challenge; if (t.checked) nsChal.add(k); else nsChal.delete(k); return; } // 1.5.0 새 게임 도전 과제
    if (t.id === 'dname' && derive) { derive.name = t.value; const o = document.getElementById('dname-ov'); if (o) o.textContent = t.value.trim() || (t.placeholder ?? ''); return; } // 1.3.0 파생 모델 이름
    if (t.id === 'rm-name') { rmForm.name = t.value; return; } // 7.2.0
    if (t.id === 'rm-memo') { rmForm.memo = t.value; return; }
    if (t.id === 'pname' && draft) { draft.name = t.value; const o = document.getElementById('pname-ov'); if (o) o.textContent = t.value.trim() || defaultName(); }
    else if (t.id === 'lprice' && launch) { launch.price = Number(t.value); render(); }
    else if (t.id === 'gprice') { garagePrice.set(Number(t.dataset.gen), Number(t.value)); render(); }
    else if (t.classList.contains('alloc-r')) { const o = t.parentElement?.querySelector('.alloc-v'); if (o) o.textContent = `${t.value}%`; sfx('sliderTick'); }
    else if (t.classList.contains('snd-r')) { sound.set({ [t.dataset.k!]: Number(t.value) / 100 }); const o = t.parentElement?.querySelector('b'); if (o) o.textContent = `${t.value}%`; sfx('sliderTick'); }
  });
  // 가격 슬라이더: 손가락 위치를 직접 값으로 바꾼다(브라우저 기본 슬라이더는 작은 손잡이만 잡히고, 패널 스크롤·다시 그리기와 다퉈 놓치기 쉬웠다).
  // −/+ 버튼은 한 번에 한 단계, 길게 누르면 연속. 키보드는 기본 슬라이더 그대로
  let pxMove = false, pxRep = 0;
  const setPx = (r: HTMLInputElement, v: number) => {
    const min = Number(r.min), max = Number(r.max), st = Number(r.step) || 1, x = Math.max(min, Math.min(max, min + Math.round((v - min) / st) * st));
    if (String(x) !== r.value) { r.value = String(x); r.dispatchEvent(new Event('input', { bubbles: true })); sfx('sliderTick'); }
  };
  const pxAt = (r: HTMLInputElement, x: number) => { const b = r.getBoundingClientRect(), k = Math.max(0, Math.min(1, (x - b.left - 22) / Math.max(1, b.width - 44))); return Number(r.min) + k * (Number(r.max) - Number(r.min)); }; // 22: 손잡이 반지름(CSS 44px)
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Element, tr = t.closest<HTMLElement>('.px-track'), stp = t.closest<HTMLElement>('.px-step');
    const r = (tr ?? stp?.parentElement)?.querySelector<HTMLInputElement>('.px-r');
    if (!r || e.button !== 0) return;
    e.preventDefault(); pxHold = r;
    if (tr) { tr.setPointerCapture(e.pointerId); pxMove = true; setPx(r, pxAt(r, e.clientX)); return; }
    const d = Number(stp!.dataset.step) * (Number(r.step) || 1), once = () => setPx(r, Number(r.value) + d);
    once(); pxRep = window.setTimeout(function rep() { once(); pxRep = window.setTimeout(rep, 70); }, 420);
  });
  document.addEventListener('pointermove', (e) => { if (pxMove && pxHold) setPx(pxHold, pxAt(pxHold, e.clientX)); });
  const pxEnd = () => { if (!pxHold) return; const r = pxHold; pxHold = null; pxMove = false; clearTimeout(pxRep); r.dispatchEvent(new Event('change', { bubbles: true })); };
  document.addEventListener('pointerup', pxEnd); document.addEventListener('pointercancel', pxEnd);
  document.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('.px-step'); if (b && e.detail === 0) { const r = b.parentElement?.querySelector<HTMLInputElement>('.px-r'); if (r) setPx(r, Number(r.value) + Number(b.dataset.step) * (Number(r.step) || 1)); } }); // 키보드(Enter·Space)로 누른 −/+
  // 두 번 톡·핀치로 게임 화면 전체가 확대되지 않게(CSS touch-action·viewport와 함께. 사무실은 자체 핀치를 쓴다)
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => { if (!(e.target as Element).closest?.('#office')) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && !(e.target as Element).closest('#office')) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerdown', () => { dragging = true; });
  document.addEventListener('pointerup', () => { dragging = false; });
  document.addEventListener('pointercancel', () => { dragging = false; });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.rm) { const k = t.dataset.rm as 'np' | 'body' | 'year' | 'mute'; if (k === 'mute') rmForm.mute = t.checked; else rmForm[k] = t.value; return; } // 7.2.0 로드맵 칸(다시 그리지 않아도 값을 기억)
    if (t.matches('.choice-sheet .auto-chk input')) { const id = Number(t.closest<HTMLElement>('.choice-sheet')?.dataset.id); if (t.checked) autoChk.add(id); else autoChk.delete(id); return; }
    if (t.dataset.etrain && game) { if (run(game.command({ type: 'setEliteTrain', on: t.checked }))) toast(t.checked ? '전담팀 자동 교육을 켰습니다.' : '전담팀 자동 교육을 껐습니다.'); render(); return; } // 4.1.0
    if (t.dataset.topt === 'keepEng' || t.dataset.topt === 'busy') { teamOpt[t.dataset.topt] = t.checked; lastPanel = ''; render(); return; } // 1.0.0 자동 배치 선택
    if (t.classList.contains('px-r')) render(); // 놓으면 패널 전체를 다시 그린다(예상 평론 등)
    else if (t.classList.contains('alloc-r') && game) { // 직접 배분: 놓을 때 적용. 합이 100%를 넘으면 sim의 이유를 그대로 보여 준다
      const id = Number(t.dataset.gen), others = Q.factoryInfo(game.state).cars.reduce((a, x) => a + (x.generationId === id ? 0 : x.manual ?? 0), 0), room = Math.floor((1 - others) * 100 + 1e-6);
      const want = Number(t.value), r = game.command({ type: 'setAllocation', generationId: id, share: Math.min(want, room) / 100 }); // 5.6.1 다른 차 몫 때문에 넘치면 오류 대신 남은 만큼으로 맞춘다
      allocWhy = !r.ok ? r.reason : want > room ? `다른 차에 직접 정한 몫이 ${100 - room}%라 이 차는 ${room}%로 맞췄습니다.` : ''; if (!r.ok) err(r.reason); dragging = false; lastPanel = ''; render();
    }
  });
  for (const b of document.querySelectorAll<HTMLElement>('#speeds button')) b.addEventListener('click', () => setSpeed(Number(b.dataset.speed)));
  $('#hqback').addEventListener('click', () => { if (game && subView !== null) closeSub(); }); // 3.1.0 운영 전환에서 본사로
  for (const b of document.querySelectorAll<HTMLElement>('#tabs button')) b.addEventListener('click', () => goTab(b.dataset.tab ?? ''));
  // 5.0.0 위쪽 줄의 [메뉴]: 회사 이름·평판·시대 사건·결정 대기·할 일·소리·저장·설정을 한 곳에
  const topMenu = $('#topmenu'), setTopMenu = (on: boolean) => { topMenu.hidden = !on; $('#menubtn').setAttribute('aria-expanded', String(on)); };
  $('#menubtn').addEventListener('click', () => setTopMenu(!!topMenu.hidden));
  $('#menusave').addEventListener('click', () => { setTopMenu(false); void showMenu(); });
  topMenu.addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b && b.id !== 'mutebtn' && b.id !== 'mylogo') setTopMenu(false); });
  document.addEventListener('pointerdown', (e) => { const t = e.target as Element; if (!topMenu.hidden && !t.closest('#topmenu, #menubtn, #tip')) setTopMenu(false); }, true);
  $('#decbtn').addEventListener('click', () => { if (game) { todaySel = null; go('today'); } });
  $('#newsbtn').addEventListener('click', () => { if (game) { noteTopic = ''; showTodo('notes'); } }); // 7.6.0 새 소식 → 기록함(열면 읽음)
  addEventListener('resize', () => { if (game && screen === 'today') { lastPanel = ''; render(); } else setVar($('#main'), '--mainh', `${$('#main').clientHeight}px`); });
  $('#mutebtn').addEventListener('click', () => { sound.set({ muted: !sound.settings().muted }); renderMute(); });
  { let lastTap = -1e9; $('#mylogo').addEventListener('click', (e) => { if (e.timeStamp - lastTap < 550) { lastTap = -1e9; showDevMenu(); } else lastTap = e.timeStamp; }); } // 두 번 톡(확대 막기는 dblclick 기본 동작만 막으므로 click 두 번은 그대로 온다)
  $('#evchip').addEventListener('click', () => { if (game) showEvents(); });
  $('#plchip').addEventListener('click', () => { if (game) { sheet.hidden = true; go('fin'); } });
  $('#pend').addEventListener('click', () => { if (game) showChoice(); });
  void showChoiceSheet;
  $('#todobtn').addEventListener('click', () => { if (!game) return; if (skip) setSpeed(0); showTodo(execUnread(game.state) && !todoCount().length ? 'reports' : 'todo'); });
  $('#skipbtn').addEventListener('click', () => startSkip());
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#topmenu').hidden) { $('#topmenu').hidden = true; $('#menubtn').setAttribute('aria-expanded', 'false'); $('#menubtn').focus(); return; }
    if (!$('#ask').hidden) $('#ask-no').click();
    else if (sheet.hidden && !drawer.hidden) closeDrawer();
    else if (!sheet.hidden) { const close = sheetBody.querySelector<HTMLElement>('[data-act="closeReview"],[data-act="closeSheet"],[data-act="later"]'); close?.click(); }
  });
  // 1.0.0 창 바깥(어두운 영역)을 누르면 닫기: 누르기 시작과 뗀 곳이 모두 바깥일 때만(창 안에서 시작한 끌기·스크롤은 닫지 않음).
  // 확인 창은 [아니요](취소)와 같게. 결정할 사건 창·출시 공개 장면·내용이 있는 입력 칸이 있는 창은 닫지 않는다. 닫기는 창의 닫기 버튼을 누른 것과 같은 경로
  let downOn: EventTarget | null = null;
  document.addEventListener('pointerdown', (e) => { downOn = e.target; }, true);
  for (const box of [sheet, $('#ask')]) box.addEventListener('click', (e) => {
    if (e.target !== box || downOn !== box) return;
    if (box !== sheet) { $('#ask-no').click(); return; }
    if (!$('#ask').hidden || sheet.classList.contains('rvl-on') || sheetBody.querySelector('.choice-sheet')) return;
    if ([...sheetBody.querySelectorAll<HTMLInputElement>('input[type=text]')].some((x) => x.value.trim())) return;
    sheetBody.querySelector<HTMLElement>('[data-act="closeReview"],[data-act="closeSheet"],[data-act="later"]')?.click();
  });
  panel.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.dataset.mus === 'body') { musBody = t.value; musDec = null; lastPanel = ''; render(); } }); // 6.0.0 박물관 차급 거르기
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && photo) { photo = null; photoUI(); lastPanel = ''; render(); } }); // 6.0.0 사진 모드 닫기
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const t = e.target as HTMLElement;
    if (t.id === 't-co') $('[data-act="startNew"]').click();
    else if (!e.isComposing && t.matches('.rename-sheet input.namein')) { e.preventDefault(); t.closest('.rename-sheet')?.querySelector<HTMLElement>('.btn.ink')?.click(); } // 3.1.1 이름 변경 창(본사 차·자회사 모델): Enter로 [이름 바꾸기]. 한글 조합 중 Enter는 조합만 끝낸다
  });

  // 스모크 테스트·디버그용
  (window as unknown as { __car: unknown }).__car = {
    get game() { return game; }, get screen() { return screen; }, get ui() { return ui; }, get speed() { return speed; }, get stage() { return stage; },
    tick(n = 1, popups = false) { quietChoice = !popups; try { for (let i = 0; i < n && game && game.state.status === 'playing'; i++) tickOnce(); } finally { quietChoice = false; } render(); },
    get look() { return lookKey; },
    events: (list: GameEvent[], frames = 1) => { for (let k = 0; k < frames; k++) batched(() => list.forEach(onEvent)); }, // 3.6.0 알림 묶기 점검: 한 화면 갱신에 온 이벤트처럼(frames번 되풀이)
    get draft() { return draft; }, get lift() { return lift; }, get launch() { return launch; }, get planTab() { return planTab; },
    genLook: (id: number) => { const g = game && Q.generationById(game.state, id); return g ? genLook(g) : null; },
    get tip() { return tip.hidden ? null : { key: tip.dataset.key, hover: tipHover, text: tip.innerText }; },
    setSpeed, render, held: isHeld, toast, get sound() { return sound.settings(); },
    get office() { return { on: officeOn, view: officeLast, scores: officeScores }; },
    get skip() { return !!skip; }, todos: () => (game ? todos() : []), Q,
    get garageId() { return garageId; }, get coTab() { return coTab; }, get recTab() { return recTab; }, get mainTab() { return mainTab(); }, get todaySel() { return todaySel; }, get garageSum() { return garageSum; }, goTarget, showMonth, goCo, showYearReport, showSettings, showReview: (id: number) => { const g = game && Q.generationById(game.state, id); if (g) showReview(g); }, // goCo(4.0.0 점검용), 5.5.1 탭 안 전체 구역 점검용
    get noteSet() { return noteSet; }, get photo() { return photo; }, savePhoto, // 6.0.0 점검용
    get noteLog() { return noteLog; }, get noteCfg() { return noteCfg; }, // 7.6.0 점검용
    get motion() { return { off: still(), rolling: roller.busy }; }, // 7.2.1 점검용
    get street() { return { on: !!street, view: stView, pick: stPick, stats: streetStats, q: stQ, region: stRegion, scene: street }; }, saveStreet, // 7.4.0 점검용
    // 1.3.0 점검용: 알림 유형 켜고 끄기(기기 저장소에는 쓰지 않음)
  };

  makeStage();
  void showTitle();
}
