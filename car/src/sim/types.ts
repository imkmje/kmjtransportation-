// 카 컴퍼니 sim의 자료 구조. 금액 단위는 만원, 시간 단위는 주(week, 0부터).

/** 능력치 5개: 성능·연비·실용·디자인·품질 */
export type Stat = 'P' | 'E' | 'U' | 'D' | 'Q';
export const STATS: Stat[] = ['P', 'E', 'U', 'D', 'Q'];
export type Stats = Record<Stat, number>;

// ---------- 자료(JSON) ----------
export interface BodyDef { id: string; name: string; info: string; year: number; cost: number; basePrice: number; mult: Stats }
/** startLevel: 해금 때의 동력 단계(5.3, 연구로 오른다). minCostAdd: 연구로 줄일 수 있는 원가 가산의 바닥(전기) */
export interface PowertrainDef { id: string; name: string; info: string; year: number; split: { P: number; E: number }; costAdd: number; startLevel: number; minCostAdd?: number; premium?: { years: number[]; values: number[] }; levelWith?: string[]; segs?: Record<string, number>; tiers: { name: string; costAdd: number }[] }
export interface OptionDef { id: string; name: string; info: string; year: number; U: number; D: number; Q: number; cost: number; expect?: Record<'big' | 'mid' | 'small', [number, number]> } // expect(1.1.0): 차급별 [흔해지는 해, 기대되는 해](9999 = 그런 때가 오지 않음)
export type EquipLevel = 'opt' | 'std'; // 1.1.0 선택 사양 / 기본 장비(없으면 안 넣음)
export type Equip = Record<string, EquipLevel>;
export interface SegmentDef { id: string; name: string; info: string; w: Stats; eps: number }
export interface RegionMarket { name: string; years: number[]; annual: number[]; bodyShare: Record<string, number[]>; mix: Record<string, Record<string, number>>; trend?: Record<string, number[]> } // trend: 차체·동력의 연대별 유행 계수(없으면 1)
/** 4.0.0 해외 권역(regions.json, 게임용 가정): 시장 규모·차체 비중(market.json과 같은 꼴), 능력치 가중치 배수 w, 가격 민감도 배수 eps, 시장 가격 수준 priceMult, 동력 수요 배수(연도 표),
 *  관세율(연도 표, 대당 원가에 곱함)과 차체별 예외, 운송비(만원/대), 기타 현지 업체 몫(local, 경쟁 차 기본 A 몇 대 분), 규제 앞섬(regLead년, 국내 의무 장비가 이만큼 먼저), 진출 평판 조건·진출비, 판매 법인 비용 배수 */
export interface RegionDef { id: string; name: string; taste: string; years: number[]; annual: number[]; bodyShare: Record<string, number[]>; w: Stats; eps: number; priceMult: number; pt: Record<string, number[]>; tariff: number[]; tariffBody: Record<string, number>; ship: number; local: number; regLead: number; rep: number; entry: number; officeMult: number; plantMult: number; makers: LocalMaker[]; from?: number; infra?: number[]; lateMult?: number }
/** 7.11.0 권역 규제(config.world.p2.reg.list): year년 month월부터 options가 없거나 powertrains인 차는 그 권역에서 팔 수 없다 */
export interface RegionReg { name: string; year: number; month: number; options?: string[]; powertrains?: string[] } // from·infra·lateMult(7.10.0): 진출할 수 있는 첫해(없으면 처음부터), 충전 인프라 배수(연도 표, 전국 보급률에 곱하고 1에서 자른다. 없으면 1), 판매 법인 2등급부터와 현지 공장의 비용·유지비에 더 곱하는 배수(없으면 1). plantMult·makers(5.5.0): 현지 공장 비용 배수, 그 권역에서만 강한 현지 경쟁사
/** 5.5.0 현지 경쟁사(regions.json makers, 그 권역에서만 판다): 기타 현지 업체 몫(local)의 share를 차급별 강약(cells, (1 + 강약)^지수 가중)으로 나눠 가진다. 국내에는 등장하지 않고 인수·제휴 대상이 아니다 */
export interface LocalMaker { id: string; name: string; trait: string; desc: string; color: string; share: number; cells: Record<string, number>; models: Record<string, string> }
export interface RivalDef { id: string; name: string; trait: string; cells: Record<string, number>; desc: string; shape: Stats; models: Record<string, string>; color: string; field: TechField; segment: string; legacy?: string[]; regions: Record<string, number>; from?: number; noise?: number; ev?: true; premium?: number; home?: string; since?: number; reach?: Record<string, number>; cycle?: [number, number]; power?: { years: number[]; vals: number[] } } // 7.12.0: home 본거지 권역('domestic' = 국내), since 본거지에서 활동을 시작한 해(from보다 이르면 그때까지 본거지의 현지 경쟁사로 보인다), reach 권역별 진출 연도(없으면 from), cycle 세대교체 주기 범위(개월, 없으면 config), power 연대별 세력 곡선(없으면 1). 4.0.0: models 차체 → 모델 이름(실제 대표 차 이름을 비튼 것), legacy 3.7.1까지의 이름 목록(저장 변환용, 있으면 처음부터 있던 3곳), regions 권역별 세기 배수, from 등장 연도(없으면 처음부터), noise 강약 난수 폭(없으면 config), ev 전기차 전문(충전 인프라만큼 세진다), premium 표시 가격 웃돈 // color·field·segment(3.5.0): 로고 색, 앞선 연구 분야(기술 제휴), 인수 브랜드의 기본 고객층 // desc·shape·models(2.0.0): 한 줄 성격, 능력치 모양(등급 가감), 모델 이름 목록(차체 수 이상)
/** 1.3.0 파생 모델(variants.json): 쓸 수 있는 차체, 기본 고객층, 능력치 배수, 시장 기준가·원가 배수, 개발비(바탕 세대 개발비의 몫)·설계 주, powertrain(전기차판), rep(출시 평판 가점) */
export interface VariantDef { id: string; name: string; suffix: string; info: string; bodies: string[]; segment?: string; powertrain?: string; mult: Stats; price: number; cost: number; devShare: number; designWeeks: number; rep?: number; segs?: Record<string, number> } // segs(7.7.0): 고객층별 궁합 배수(차체 궁합에 곱한다, 없으면 1)
/** 1.3.0 평론가(critics.json): config.critics.list와 같은 id·순서 */
export interface CriticDef { id: string; name: string; outlet: string; focus: Stat[]; open: Record<'high' | 'mid' | 'low', string[]> }
/** 1.3.0 알림 유형(notify.json). locked: 끌 수 없음(경고) */
export type NotifyTopic = 'training' | 'hiring' | 'research' | 'dev' | 'launch' | 'exec' | 'finance' | 'market' | 'rival' | 'factory' | 'warning' | 'sub' | 'auto' | 'world'; // auto(3.7.0): 결정 자동 승인 // rival(2.0.0): 경쟁사 신차, sub(3.0.0): 자회사
export interface NotifyDef { id: NotifyTopic; name: string; locked: boolean; screen: boolean } // screen(7.6.0): 기본으로 화면에 띄우는가(아니면 기록함만)

/** 연구 분야 5개(10장) */
export type TechField = 'powertrain' | 'body' | 'electronics' | 'production' | 'eco';
/** 기술 효과: 해금(차체·옵션·동력 종류), 동력 단계 +amount, 비율 효과(원가·결함·공장 유지비 인하, 개발 속도, 전기 원가 가산 인하) */
export type TechEffect =
  | { type: 'body' | 'option' | 'powertrain'; id: string }
  | { type: 'ptLevel'; id: string; amount: number }
  | { type: 'costCut' | 'defectCut' | 'upkeepCut' | 'devSpeed' | 'evCostCut'; value: number }
  | { type: 'evCharge' | 'evPlatform' }; // 1.2.0 전기차 충전 속도 한 단계 / 전기차 전용 플랫폼(이후 새로 개발하는 전기차 세대)
/** info: 설명 창(ⓘ)용 사전식 풀이(자료 5종 모두에 있다) */
export interface TechDef {
  id: string; name: string; desc: string; info: string; field: TechField; year: number; pre: string[]; effects: TechEffect[];
  cost: { money: number; points: number }; repeatable?: boolean; // repeatable: 2035년 이후 반복 연구(할 때마다 비용 증가)
}
/** 시대 사건 효과(11장). months가 null인 사건은 영구 */
export type EraEffect =
  | { type: 'statWeight'; stat: Stat; mult: number } // 모든 고객층의 그 능력치 가중치 배수(가중치 합 1로 다시 맞춘다)
  | { type: 'bodyDemand'; bodies: string[]; mult: number } // 차체 칸 수요 배수
  | { type: 'ptDemand'; powertrain: string; mult: number } // 그 동력 차의 수요 배수
  | { type: 'segDemand'; segment: string; mult: number } // 고객층 비중 배수
  | { type: 'marketSize'; region: string; mult: number } // 지역 시장 규모 배수('all' = 전 지역)
  | { type: 'trend'; id: string; add: number; perYear?: number } // 유행 가산(perYear: 시작부터 해마다 더하는 값)
  | { type: 'loanRate'; mult: number }
  | { type: 'production'; mult: number } // 전 공장 생산 배수
  | { type: 'regulation'; region: string; options?: string[]; powertrains?: string[]; graceMonths: number } // 유예 뒤 옵션이 없거나 그 동력이면 신규 출시 불가
  | { type: 'charging' } // 충전 인프라가 이 사건부터 쌓인다
  | { type: 'exportEase'; mult: number }; // 수출 지역 해금 조건 완화(5단계 수출 전까지 효과 없음)
export interface EraEventDef { id: string; name: string; year: number; month: number; months: number | null; warn: string; start: string; end: string; effects: EraEffect[] }
/** 무작위 사건 선택지 효과 */
export type ChoiceEffect =
  | { type: 'cash'; base: number; revenue?: number; salaries?: number } // 돈 = base + 최근 월평균 매출 × revenue + 월급 합 × salaries (음수면 지출)
  | { type: 'rep'; value: number }
  | { type: 'awareness'; value: number; target: 'car' | 'all' } // 인지도 가산
  | { type: 'awarenessMult'; value: number } // 대상 차 인지도 배수
  | { type: 'condition'; value: number } // 전 직원 컨디션 가산
  | { type: 'fixDefects'; costShare: number } // 대상 차 결함 수리(누적 판매 × 리콜 대당 비용 × costShare), 리콜 위험 0
  | { type: 'mod'; mod: 'production' | 'cost'; value: number; months: number } // 기간 배수(생산·원가). value 0이면 사건이 정한 값(환율)
  | { type: 'hire'; abilityMin: number; abilityMax: number } // 인재 영입(정원 안에서)
  | { type: 'warFollow' } // 3.5.0 가격 전쟁: 그 기간 그 차급 내 차 가격을 따라 내린다(PendingChoice.rv)
  | { type: 'retain' } // 3.5.0 이직 제안: 연봉을 올려 붙잡는다(PendingChoice.rv)
  | { type: 'tradeLobby' } // 5.5.0 무역 협정 로비: 비용(PendingChoice.tr.cost)을 내고 협정을 앞당긴다
  | { type: 'motorLimited' } // 5.6.0 우승 기념 한정판: 비용(PendingChoice.ms.cost)을 내고 한정판을 낸다
  | { type: 'specialOrder' } // 5.9.0 맞춤 제작 특별 주문을 받는다(PendingChoice.so, 돈은 그달 결산에 들어온다)
  | { type: 'crisis' } | { type: 'nemesis' }; // 7.1.0 숙적 영입 경쟁·인수 다툼(PendingChoice.nm, 효과는 nemesis.ts). 6.1.0 위기 사건 대응(PendingChoice.cr: 선택지별 비용·결과, 효과는 crisis.ts) // 5.9.0 맞춤 제작 특별 주문을 받는다(PendingChoice.so, 돈은 그달 결산에 들어온다)
export interface RandomEventDef {
  id: string; name: string; text: string; // text의 {car}는 대상 차 이름
  needs: 'none' | 'carOnSale' | 'defectCar' | 'staffRoom' | 'rivalCell' | 'rivalry' | 'world' | 'motorsport' | 'special' | 'crisis' | 'nemesis'; // nemesis(7.1.0): 숙적 구도가 직접 띄우는 결정(추첨에서 빠진다). crisis(6.1.0): 위기 사건이 직접 띄우는 결정(추첨에서 빠진다) // special(5.9.0): 맞춤 제작 부서가 직접 띄우는 결정(추첨에서 빠진다) // motorsport(5.6.0): 우승이 직접 띄우는 결정(추첨에서 빠진다) // world(5.5.0): 무역 사건이 직접 띄우는 결정(추첨에서 빠진다) // rivalry(3.5.0): 경쟁 2부가 직접 띄우는 결정 창(무작위 사건 추첨에서 빠진다)
  choices: { label: string; result: string; effects: ChoiceEffect[] }[];
  defaultChoice: number;
  onFire?: { type: 'rivalHit'; add: number; months: number } | { type: 'fxRoll'; good: number; bad: number; goodShare: number }; // 사건이 뜰 때 바로 생기는 일
}

// ---------- 상태 ----------
export type Role = 'designer' | 'engineer' | 'tester' | 'sales';
/** 개발 직무(프로젝트에 배치할 수 있는 직무). 영업은 배치하지 않는다 */
export type DevRole = Exclude<Role, 'sales'>;
export interface Staff {
  id: number; name: string; role: Role; ability: number;
  potential: number; // 개인별 능력 상한(9.1)
  condition: number; // 0~1
  projectId: number | null;
  trainings: number[]; // 교육을 시작한 주(연 2회 제한·교육 중 판정). 마지막 값 + 4주 전까지 교육 중
  restUntil: number | null; // 이 주 전까지 강제 휴식(산출 0, 회복)
  lab: boolean; // 전담 연구원(10장, 본사 4등급부터): 프로젝트에 배치되지 않고 연구 점수 ×1.5
  hist?: StaffHist; // 0.10.0 성장 기록(없으면 예전 저장: 다음 월 결산부터 쌓는다)
  pay?: number; // 3.5.0 월급 가산(만원, 이직 제안을 붙잡은 인상분·경쟁사 인재의 웃돈). 없으면 0
  from?: string; // 3.5.0 경쟁사에서 영입한 직원이면 그 경쟁사 ID
  elite?: true; // 4.1.0 직속 전담팀원(정원 밖, 위임·자동 처리가 쓰지 않는다)
}
/** 4.1.0 직속 전담팀: 자동 교육(끄면 false), 팀 호흡(chem)과 마지막으로 차를 완성한 전담팀원(crew), 이번 갱신 주기에 데려간 전용 후보 키(taken: "주기:번호") */
export interface EliteState { train: boolean; chem: number; crew: number[]; taken: string[]; cars: number }
/** 4.1.0 전 직원(해고 뒤 다시 채용할 수 있는 사람): 나간 주, 그때의 직원 기록 그대로 */
export interface FormerStaff { left: number; staff: Staff }
/** 1.3.0 개발 중 직원 성과(항상 이득, 자동 적용). kind: 'stat:P' 같은 능력치 배수(출시 때) / defects 결함 감소(바로) / time 설계 한 주 단축(바로) / cost 대당 원가 인하(세대) / acclaim 출시 인지도 가산 */
export type WinKind = 'stat:P' | 'stat:E' | 'stat:U' | 'stat:D' | 'stat:Q' | 'defects' | 'time' | 'cost' | 'acclaim';
export interface StaffWin { week: number; staffId: number; name: string; role: Role; kind: WinKind; value: number; text: string; project?: string }
/** 1.3.0 평론가별 시승기(출시 때, 평론가 id·점수·글) */
export interface Critique { critic: string; score: number; text: string }
/** 직원 성장 기록(0.10.0). join·joinAbility: 입사 주·입사 때 능력(예전 저장은 null, since부터 기록), years: 연도 → 그해 12월 결산 때 능력,
 *  cars: 참여해 출시한 차(세대 ID, 프로젝트 종류), execs: 임원 경력(to null = 지금 임원) */
export interface StaffHist { join: number | null; joinAbility: number | null; since: number; years: Record<string, number>; cars: { gen: number; kind: ProjectKind }[]; execs: { role: ExecRole; from: number; to: number | null }[]; wins?: StaffWin[] } // wins(1.3.0): 개발 중 성과
/** 채용 후보(공고 1회에 3명, 4주 뒤 사라짐). salary = 요구 월급(= 250 + 능력 × 12) */
export interface Candidate { id: number; name: string; role: Role; ability: number; potential: number; salary: number; expiresWeek: number }

export type Budget = 'low' | 'normal' | 'high';
/** 1.2.0 전기차 배터리 용량(없으면 표준) */
export type Battery = 'small' | 'std' | 'large';
/** 신차 기획(6.1): 기획 단계에서 정하는 것 전부 */
export interface ProjectSpec {
  name: string; body: string; segment: string; powertrain: string;
  segment2?: string; // 7.7.0 보조 겨냥 고객층(없으면 겨냥 고객층 하나). 그 층 인지도 가산(config.market.secondaryBoost)
  tier: number; // 동력 등급 1~3(보급형/표준/고급) = 연구한 최신 단계에서 −2/−1/0 단계(4단계부터)
  options: string[]; direction: Stats; budget: Budget; designWeeks: number;
  equip?: Equip; // 1.1.0 장비 구성(안 넣음/선택 사양/기본 장비). 주면 options는 기본 장비 목록으로 맞춰진다(없으면 options가 모두 기본 장비)
  battery?: Battery; // 1.2.0 전기차 배터리 용량(없으면 표준, 전기차가 아니면 무시)
}
/** 프로젝트 종류(8장): 새 차종 / 페이스리프트 / 풀체인지 */
export type ProjectKind = 'new' | 'facelift' | 'fullchange' | 'fix' | 'derivative'; // derivative(1.3.0): 파생 모델(targetId = 바탕 세대 ID). fix: 0.10.0 긴급 개선(targetId = 세대 ID, 설계 없이 시험만, 끝나면 저절로 반영)
export interface Project extends ProjectSpec {
  id: number; startWeek: number;
  level: number; // 실제 동력 단계(개발을 시작할 때 tier와 연구 단계로 정해 고정)
  kind: ProjectKind;
  coop?: string; // 7.12.0 차 공동 개발 상대 경쟁사 ID(개발비 일부를 상대가 낸다)
  targetId: number | null; // facelift: 세대 ID, fullchange: 차종 ID, new: null
  chassisSeed: number; faceSeed: number; // 3D 모양 시드(sim은 숫자만 보관)
  phase: 'design' | 'test';
  weeksDone: number; // 설계 주 수
  testWeeks: number;
  points: Stats; // 개발로 쌓은 원점수(차체 배수 적용 전)
  defects: number; // 실제 결함(화면에는 defectEst만)
  defectEst: number; // 화면용 "약 N개"(±15% 오차, 매주 다시 뽑음)
  spent: number; // 지금까지 쓴 개발비
  waiting?: boolean; // 출시 대기(0.4.1): 시험 중 실제 결함이 0이 되고 최소 시험 주를 채우면 true. 그 뒤로는 주간 개발비 0, 직원은 풀려난다(없으면 false)
  crew?: number[]; // 출시 대기가 될 때 풀려난 직원 ID(출시 때 경험을 받는다)
  variant?: string; // 1.3.0 파생 모델 종류(파생 개발·파생 차의 페이스리프트)
  into?: number; // 1.3.0 파생의 다음 세대: 이어 갈 파생 차종 ID(없으면 새 파생 차종)
  wins?: StaffWin[]; // 1.3.0 개발 중 직원 성과
  auto?: true; // 1.3.0 세대교체 위임으로 기획 임원이 시작한 개발(위임 옵션에 따라 출시도 자동)
  elite?: true; // 4.1.0 직속 전담팀원이 들어간 개발(전담팀 자리를 쓴다)
}

/** 판: 초기형 / 페이스리프트(2단계). 가격·옵션·능력치는 판마다 다를 수 있다 */
export interface Edition {
  id: number; kind: 'initial' | 'facelift'; launchWeek: number;
  tier: number; level: number; options: string[]; stats: Stats; equip?: Equip; equipLegacy?: boolean; // equipLegacy(1.1.0): 형식 4에서 올라온 출시된 판. 시대의 기대 감점·가점을 받지 않는다. options: 기본 장비(의무 장비 포함), equip(1.1.0): 선택 사양까지 든 구성(없으면 options가 모두 기본 장비)
  // tier: 동력 등급 1~3, level: 실제 동력 단계. stats: 출시 시 확정된 원점수(결함 감점 포함)
  defects: number; // 출시 때 남은 결함(리콜 확률), 리콜 뒤 0
  price: number; color: string; wheels: 0 | 1 | 2;
  faceSeed: number; // 얼굴(전조등·그릴 등) 3D 시드
  headline: string | null; // 출시 기사 한 줄(페이스리프트·전작 비교·부활), 없으면 null
  battery?: Battery; // 1.2.0 전기차 배터리 용량(없으면 표준)
}
/** 세대: 차체·동력 종류·고객층이 같은 한 묶음 */
/** 4.0.0 세대의 권역 수출: on 수출 목록에 있음, price 수동 권역 가격(없으면 자동), ap·apAt·apEd 자동 가격과 셈한 달·판 수, sold·demand 지난달 판매·주문, total·profit 누적 판매·이익(관세·운송비 뺀 값), no 자동 수출이 적자로 뺀 차(다시 넣지 않음) */
export interface GenWorld { on: boolean; price?: number; ap?: number; apAt?: number; apEd?: number; sold: number; demand: number; total: number; rev: number; profit: number; no?: true; nl?: true; ls?: number; loc?: number; lm?: number } // ls: 연속 적자 개월, loc(5.5.0): 지난달 판매 중 현지 공장에서 만든 대수, lm(7.11.0): 현지 전략 모델이 나오는 달(그 전은 개발 중)
/** 4.0.0 진출한 권역: since 진출 달, aw 브랜드 인지도(0~1, 차 인지도에 곱한다), rep 권역 평판, office 판매 법인 등급(0~4, 7.5.0 4등급), auto 자동 수출, 지난달 sold·rev·profit·share(권역 시장 점유), 누적 total·totalProfit, blocked 규제로 못 판 차 수 */
export interface WorldRegion { id: string; since: number; aw: number; rep: number; office: number; auto: boolean; sold: number; rev: number; profit: number; share: number; total: number; totalProfit: number; tariff: number; ship: number; plant?: LocalPlant; rh?: number[]; jv?: JointVenture; lab?: number } // jv·lab(7.11.0): 합작 법인, 현지 연구소·디자인 센터 등급. rh(7.6.0): 지난 12개월 권역 평판 성장(판매로 오른 몫, 화면 '지난 12개월')
/** 7.11.0 합작 법인: share 상대 지분(권역 손익을 그만큼 가져간다), since 설립 달, basis 쌓인 투자 가치(양쪽 몫 합, 지분 인수 값의 바닥) */
export interface JointVenture { share: number; since: number; basis: number }
/** 5.5.0 현지 공장(판매 법인 2등급부터, 1~3등급): build 공사 중인 다음 등급, cars 현지 생산 차종(없으면 자동: 관세·운송비가 큰 차부터), made 지난달 만든 대수, saved 누적 손익(현지 생산 차의 이익 − 건설비 − 유지비), total 누적 생산, since 첫 완공 달 */
export interface LocalPlant { level: number; build: { level: number; doneMonth: number } | null; cars?: number[]; made: number; saved: number; total: number; since?: number }
/** 5.5.0 무역 사건의 기간 효과: 관세 인상(add, 관세율에 더함)·인하(mult)·환율(mult, 권역 판매가로 받는 돈)·수입 규제(mult, 현지 공장이 없으면 판매 상한). until: 이 달부터 효과 없음 */
export interface TradeMod { kind: 'tariffUp' | 'tariffDown' | 'fxUp' | 'fxDown' | 'quota'; region: string; value: number; until: number }
/** 5.5.0 무역 협정: at 달부터 그 권역 관세 × (1 − cut)(영구) */
export interface TradeDeal { region: string; at: number; cut: number; lobby: boolean }
export interface WorldState { regions: WorldRegion[]; trade?: TradeMod[]; deals?: TradeDeal[]; lastTrade?: Record<string, number>; regFrom?: number } // 진출 순. regFrom(7.11.0): 형식 28에서 옮긴 판을 연 달(권역 자료 규제는 그 뒤 3년부터). trade·deals·lastTrade(5.5.0): 무역 사건(lastTrade: 권역별 마지막 사건이 끝나는 달)
/** 장부의 권역 한 줄(4.0.0) */
export interface LedgerWorld { sold: number; revenue: number; cogs: number; tariff: number; ship: number; upkeep: number; profit: number; jv?: number } // jv(7.11.0): 합작 상대 몫(profit은 뺀 뒤)
export interface Generation {
  id: number; number: number; body: string; segment: string; powertrain: string;
  launchWeek: number; launchMonth: number; // launchMonth: 월 번호(0 = 1970년 1월)
  lifeMonth: number; // 수명 나이의 기준 달(수명 나이 = 지금 달 − lifeMonth). 출시 때 launchMonth, 페이스리프트가 되돌린다(소수 가능)
  chassisSeed: number; // 차대(차 전체 모양) 3D 시드
  points: Stats; // 개발로 쌓은 원점수(차체 배수 적용 전). 페이스리프트가 다시 계산할 때 쓴다
  equity: number; // 출시 때 이어받은 차종 자산(인지도 가산, 0~0.3)
  rebuy: number; // 기존 고객 재구매: 첫 12개월 동안 매달 더해지는 수요(대)
  marketing: number; // 0~3
  awareness: number; // 인지도 0~1
  status: 'onSale' | 'ending' | 'discontinued';
  endMonth: number | null; // 단종한 달(월 번호)
  editions: Edition[];
  reviews: number[]; reviewAvg: number; masterpiece: boolean;
  sales: number[]; // 출시 달부터 월별 판매 대수
  totalSold: number;
  lastDemand: number; // 지난달 수요(생산 상한 적용 전, 조언용)
  lostSales: number; // 지난달 생산 한도 때문에 못 판 대수(= 수요 − 판매, 0 이상)
  allocShare: number | null; // 생산 배분 수동 몫(0~1, 공장 한도 대비). null = 수요 비례 자동
  devCost: number; // 이 세대 개발에 쓴 돈
  profit: number; // 누적 이익(판매가 − 원가 − 마케팅 − 리콜)
  recalls: number;
  pricePolicy?: PricePolicy | null; // 0.8.0 자동 가격(없거나 null = 수동)
  plan?: GenPlan; // 0.8.0 출시 때의 기획 값(풀체인지가 물려받는다). 예전 저장에는 없다
  pnl?: GenPnl; // 0.10.0 손익 누적(없으면 예전 저장: 다음 결산 때 판매 기록으로 추정해 만든다)
  fixed?: { week: number; cost: number }; // 0.10.0 긴급 개선을 마친 주와 든 돈(세대당 1회)
  clearance?: { startMonth: number; lastMonth: number; price: number }; // 0.10.0 가격 인하 판매: lastMonth 결산 뒤 자동 단종
  evPlatform?: true; // 1.2.0 전기차 전용 플랫폼으로 개발한 세대(출시 때 연구가 끝나 있으면). 페이스리프트는 이어받는다
  variant?: string; fromGen?: number; // 1.3.0 파생 모델 종류와 바탕 세대 ID
  costCut?: number; // 1.3.0 직원 성과로 줄어든 대당 원가 비율
  wins?: StaffWin[]; // 1.3.0 이 세대(판 포함) 개발 중 직원 성과 기록
  critiques?: Critique[]; // 1.3.0 출시 때 평론가별 시승기(reviews와 같은 순서·점수)
  awards?: string[]; // 3.5.0 수상 이력("1995년 올해의 차")
  awardUntil?: number; // 3.5.0 수상 판매 보너스가 끝나는 달(이 달 전까지)
  world?: Record<string, GenWorld>; // 4.0.0 권역 수출(없으면 국내만)
  domFirst?: true; // 4.0.0 생산이 모자라면 국내 먼저(없으면 대당 이익이 큰 곳 먼저)
  elite?: true; opus?: true; // 4.1.0 직속 전담팀이 만든 세대, 수작(전담팀 차 중 평론 9.5 이상)
  show?: GenShow; // 7.0.0 공개 행사(조용히 출시면 없다)
  segment2?: string; // 7.7.0 보조 겨냥 고객층
  segSold?: GenBuy; // 7.7.0 고객층별 국내 판매(형식 27부터 쌓는다)
  devFrom?: number; // 7.7.0 개발을 시작한 주(손익 이력 꺾은선의 시작, 형식 27부터)
}
/** 7.7.0 고객층별 국내 판매: last 지난달(대, 소수), tot 누적, since 기록을 시작한 달. 그달 판매를 고객층 수요 몫으로 나눈 값(합 = 그달 국내 판매) */
export interface GenBuy { last: Record<string, number>; tot: Record<string, number>; since: number }
/** 7.0.0 공개 행사 기록: lv 규모(1~3), venue 장소 ID, region 해외 전시관 권역, cost 행사비, pre 사전 계약 대수, left 아직 인도하지 않은 몫, got 인도한 몫, tz 예고된 차(콘셉트카), by 고른 쪽,
 *  star 첫 시승 기사 별점(1~5, 0.5 단위), out 매체, art 기사 글, am 기사 달 */
export interface GenShow { lv: number; venue: string; region?: string; cost: number; pre: number; left: number; got: number; tz?: true; by: 'user' | 'auto'; star?: number; out?: string; art?: string; am?: number }
/** 7.0.0 공개 행사 고르기(규모 0~3, 장소 ID, 해외 전시관이면 권역) */
export interface UnveilPick { lv: number; venue?: string }
/** 7.0.0 last 지난번 고른 행사(지난번과 같게), n 연 횟수, spent 누적 행사비, inv 이번 달 행사비(oneOff에 들어 있음, 장부의 unveil 칸용) */
export interface UnveilState { last?: UnveilPick; n: number; spent: number; inv?: number }
/** 세대 손익 누적(0.10.0): 매출·원가·광고비·리콜비, 개발비(처음·페이스리프트·의무 장비·긴급 개선), 월별 이익(sales와 같은 길이). est: 예전 저장에서 추정한 값이 섞임 */
export interface GenPnl { rev: number; cogs: number; mk: number; recall: number; dev: { base: number; lift: number; retro: number; fix: number }; months: number[]; est?: true }
/** 자동 가격(0.8.0): 시장 기준가의 pct% 유지 / 매달 최고 이익 가격. 월 결산 직전에 적용 */
export type PricePolicy = { kind: 'base'; pct: number } | { kind: 'best' };
/** 세대 기획 값(0.8.0): 개발 방향·예산·설계 기간, 출시 때 쓸 수 있던 옵션(풀체인지에서 "새로 가능" 판단용) */
export interface GenPlan { direction: Stats; budget: Budget; designWeeks: number; opts: string[] }
/** 차종: 이름이 같은 세대들의 묶음 */
export interface Nameplate { id: number; name: string; generations: Generation[]; baseOf?: number; variant?: string } // baseOf·variant(1.3.0): 파생 모델이면 바탕 차종 ID와 종류

/** 경쟁 차 한 대(칸 하나): n번째 모델, start 달에 출시, cycle개월 뒤 교체, base = 새 차일 때의 기본 A */
export interface RivalModel { n: number; start: number; cycle: number; base: number }
export interface RivalState { id: string; name: string; cells: Record<string, number>; models: Record<string, RivalModel>; sis?: Record<string, number>; form?: number; f?: number; gone?: string[] } // form(7.13.0): 실적으로 오르내리는 기세(A 배수, 없으면 1), f: 판매 계산 배수(기세 × 몫 다툼 × 전기차 신흥, 경쟁 세기가 약함이면 없음), gone: 철수한 차급
/** 7.13.0 경쟁 세기와 기록 */
export type CompeteLevel = 'weak' | 'normal' | 'strong';
export interface CompeteState { level?: CompeteLevel; notice?: boolean; hist?: Record<string, Record<string, number>>; acc?: Record<string, number> } // level: 고른 세기(없으면 난이도에서), notice: 옛 저장 안내 한 줄, hist: 해마다 1월에 적는 지난해 내 차급 몫, acc: 차급별 마지막 세대교체 앞당김 달 // sis(7.12.0): 공동 개발 자매 모델이 있는 차체 → 끝나는 달 // cells: 칸(차체)별 지금 점유 점수 A

export interface LedgerEntry {
  month: number; year: number; monthOfYear: number;
  revenue: number; cogs: number; salaries: number; upkeep: number; dev: number; marketing: number; interest: number; recall: number;
  upkeepHq?: number; // 0.5.1: upkeep 중 본사 몫(공장 몫 = upkeep − upkeepHq). 예전 장부에는 없다
  crisis?: number; // 6.1.0 위기 대비 유지비(profit에서 뺌). 대응 비용은 oneOff
  oneOff: number; // 일회성 지출(채용 공고·교육·퇴직금·본사 승급·공장 건설). 명령 때 현금에서 바로 나가고, 장부에는 그달 지출로 적는다
  profit: number; cash: number; sold: number;
  world?: Record<string, LedgerWorld>; tariff?: number; ship?: number; worldUpkeep?: number; worldInv?: number; jv?: number; // jv(7.11.0): 합작 상대가 가져간 몫(profit에서 뺌, 적자면 음수). // 4.0.0 권역별 몫(revenue·cogs에 들어 있음), 관세·운송비·판매 법인 유지비(profit에서 뺌), 진출비·법인 투자(oneOff에 들어 있음). 해외가 없던 달에는 없다
  subDiv?: number; subInv?: number; // 3.0.0 자회사 배당(profit에 더한다)·자회사 설립·투자(oneOff에 들어 있음). 자회사가 없던 달에는 없다
  coop?: number; // 7.12.0 경쟁사 협력 수입(엔진 공급 대금·기술 사용료, profit에 더함). 없던 달에는 없다
  future?: number; // 5.8.0 미래 기술 과제 투자 + 연구소 유지비(profit에서 뺌). 쓰지 않은 달에는 없다
  land?: number; // 6.4.0 랜드마크 공사비(달마다 나눠 냄) + 유지비(profit에서 뺌). 쓰지 않은 달에는 없다
  unveil?: number; // 7.0.0 신차 공개 행사비(oneOff에 들어 있음). 연 달에만 있다
  mob?: number; mobRev?: number; mobUnits?: number; mobInv?: number; // 6.3.0 모빌리티 사업 지출(운영비·사업장 유지비·차 구입, profit에서 뺌)·수입(이용료·중고차 매각, profit에 더함)·사업부가 사 간 내 차 대수(sold에 들어 있음, 차 값은 revenue에)·진출비(oneOff에 들어 있음). 쓰지 않은 달에는 없다
  special?: number; specialRev?: number; // 5.9.0 특별한 차 지출(착수비·부서 공사비·유지비·초고급차 생산 원가, profit에서 뺌)·수입(초고급차 판매·맞춤 제작 웃돈·특별 주문, profit에 더함). 쓰지 않은 달에는 없다
  motor?: number; motorRev?: number; // 5.6.0 모터스포츠 예산(profit에서 뺌)·우승 기념 한정판 판매(profit에 더함). 모터스포츠를 쓰지 않은 달에는 없다
  cars?: LedgerCar[]; execPay?: number; research?: number; // 0.9.0 월 결산 창용(예전 장부에는 없다): 차종별 한 줄, salaries 중 임원 몫, oneOff 중 연구 시작 비용
}
/** 0.9.0 장부의 차종별 한 줄(세대 ID). 이익 = 매출 − 원가 − 광고 − 리콜 */
export interface LedgerCar { id: number; sold: number; revenue: number; cogs: number; marketing: number; recall: number; fleet?: number; pre?: number; // pre(7.0.0): 이번 달 인도한 사전 계약(sold에 들어 있음)
  exp?: { sold: number; revenue: number; landed: number } } // exp(4.0.0): 수출 몫(sold·revenue·원가는 위 칸에 들어 있음), landed 관세 + 운송비(이익에서 뺀다)

/** 연구 상태(10장). done: 완료한 기술 ID(반복 기술은 여러 번), active: 진행 중(시작 순), early: 등장 연도보다 먼저 완료해 "세계 최초"를 아직 쓰지 않은 기술 */
export interface ResearchState {
  done: string[];
  active: { techId: string; points: number; need: number; startWeek: number }[];
  early: string[];
  priority?: string; // 0.5.1 우선 연구(맨 앞, 주간 점수의 50%). 없으면 고르게 나눈다
}
/** 무작위 사건의 답을 기다리는 선택(4주 뒤 기본 선택) */
export interface PendingChoice { id: number; eventId: string; text: string; week: number; deadline: number; genId: number | null; fx: number | null; rv?: RivalChoice; tr?: TradeChoice; ms?: MotorChoice; so?: SpecialOrderChoice; cr?: CrisisChoice; nm?: NemChoice } // nm(7.1.0): 숙적과의 인재 영입 경쟁·인수 다툼 // cr(6.1.0): 위기 사건 대응 // rv(3.5.0): 경쟁 2부 결정 창의 대상, tr(5.5.0): 무역 협정, ms(5.6.0): 우승 기념 한정판
/** 5.6.0 우승 기념 한정판 결정: 급, 바탕 세대, 이름, 대수·값·대당 원가, 비용(결정 때), 선택지별 결과 문장 */
export interface MotorChoice { series: string; gen: number; name: string; units: number; price: number; unit: number; cost: number; rep: number; results: string[] }
/** 5.5.0 무역 협정 결정: 권역, 로비 비용, 앞당기면 아끼는 관세 어림, 선택지별 결과 문장 */
export interface TradeChoice { region: string; cost: number; save: number; results: string[] }
/** 3.7.1 결정 자동 승인의 답: 선택지 번호 또는 'rule'(임원 위임과 같은 규칙, 가격 전쟁·이직 제안만) */
export type AutoAnswer = number | 'rule';
/** 3.5.0 경쟁 2부 결정 창의 대상: 가격 전쟁(war ID) 또는 이직 제안(직원 ID·인상 월급), 선택지별 결과 문장 */
export interface RivalChoice { rivalId: string; war?: number; staffId?: number; raise?: number; results: string[] }
/** 무작위 사건이 남긴 기간 효과(생산·원가 배수, 경쟁 차 히트작) */
export interface EventMod { kind: 'production' | 'cost' | 'rivalHit'; value: number; untilMonth: number; body?: string; rivalId?: string; label: string }
/** 뉴스 종류: 예고 / 사건 시작 / 사건 끝 / 규제 시행 / 선택 사건(답 기다림) / 선택 결과 / 연구 / 그 밖(출시 기사 등) */
export type NewsCategory = 'preview' | 'start' | 'end' | 'regulation' | 'choice' | 'result' | 'research' | 'rival' | 'sub' | 'world' | 'other'; // rival(2.0.0): 경쟁 모델 세대교체, sub(3.0.0): 자회사
export interface NewsItem { week: number; text: string; category?: NewsCategory; topic?: NotifyTopic } // topic(1.3.0): 알림 유형(없으면 notify.ts의 newsTopic이 정한다) // category가 없는 예전 항목은 'other'로 본다
export interface EventsState { pending: PendingChoice[]; mods: EventMod[]; news: NewsItem[] }

// ---------- 임원(0.7.0) ----------
/** 임원 6자리: 인사·기획·재무·생산·연구소장·시장 조사 */
export type ExecRole = 'hr' | 'product' | 'finance' | 'production' | 'research' | 'market' | 'world'; // world(5.5.0): 해외 담당(해외 권역에 진출하면 자리가 하나 늘어난다)
/** 임원 자리: 임명한 직원(직원 목록에서 빠져 여기 있다) 또는 외부에서 뽑은 사람(hired) */
export interface ExecSeat { staff: Staff; hired: boolean; since: number }
export interface ExecCandidate { id: number; name: string; role: ExecRole; skill: number; pay: number; expiresWeek: number }
/** 이동할 화면(tab: 회사·차고 등, sub: 회사 탭 안쪽, id: 직원·세대 ID 등) */
export interface ExecGoto { tab: string; sub?: string; id?: number }
/** 보고 한 건. key: 제안 대상(직원·차·기술 ID 등, 재발행 금지에 쓴다). auto: 위임·교체 고용이 실행한 일의 기록 */
export interface ExecReport { id: number; week: number; role: ExecRole; execName: string; kind: string; key: string; text: string; facts: string[]; goto: ExecGoto | null; unread: boolean; auto: boolean; replacementId: number | null }
/** 교체 고용(인사): 제안 → 승인(예약) → 대상이 개발 중이면 대기 → 실행(완료·실패) / 취소 */
export interface Replacement {
  id: number; staffId: number; staffName: string; staffRole: Role; ability: number; minAbility: number;
  status: 'proposed' | 'approved' | 'waiting' | 'done' | 'cancelled' | 'failed';
  tries: number; nextWeek: number; waitingFor: string | null; held: boolean;
}
export interface ExecState {
  seats: Partial<Record<ExecRole, ExecSeat>>;
  delegations: Partial<Record<ExecRole, string[]>>; // 켠 위임 키
  candidates: ExecCandidate[];
  reports: ExecReport[]; // 오래된 것이 앞
  cooldown: Record<string, number>; // "자리:종류:대상" → 다시 제안할 수 있는 주
  replacements: Replacement[];
  rejected: Record<string, number>; // 직원 ID → 교체를 다시 제안할 수 있는 주
  genAuto?: Record<string, GenAuto>; // 1.3.0 세대교체 위임(차종 ID → 설정). 없으면 모두 꺼짐
}
/** 1.3.0 차종별 세대교체 위임: launch = 개발이 끝나면 출시까지 자동, waitSince = 조건이 안 돼 기다리기 시작한 주, told = 기다림을 보고했음 */
export interface GenAuto { launch: boolean; waitSince: number | null; told: boolean }

/** 난이도(0.4.1). 새 게임 기본 easy, 필드가 없는 예전 저장은 normal */
export type Difficulty = 'easy' | 'normal' | 'hard';
export type StartCondition = 'normal' | 'rich' | 'lean'; // 1.5.0 시작 조건
export type Challenge = 'evOnly' | 'names3' | 'noLoan' | 'noExec'; // 1.5.0 도전 과제
/** 6.2.0 회사 성향(none = 성향 없음)·시나리오 판 조건·시나리오 */
export type TraitId = 'none' | 'tech' | 'design' | 'mass' | 'quality' | 'motor' | 'lux' | 'export' | 'talent';
export type ScenarioRule = 'evOnly' | 'names3' | 'bigOnly' | 'hqMax' | 'noExport' | 'crisisFixed';
export type ScenarioId = 'free' | 'late' | 'rebuild' | 'evOnly' | 'bigOnly' | 'small' | 'domestic' | 'motor' | 'crisis';
/** 6.2.0 시나리오 진행: tier = 달성한 가장 높은 단계(0 = 아직), at = 단계별 달성 주, over = 기한을 넘겨 결과가 정해짐 */
export interface ScenarioRun { id: Exclude<ScenarioId, 'free'>; tier: number; at: number[]; over?: true }
// ---------- 자회사(3.0.0, 설계서 9.9) ----------
/** 브랜드 자회사(고급·보급형)와 사업 자회사(부품·금융) */
export type SubKind = 'premium' | 'value' | 'parts' | 'finance' | 'acquired'; // acquired(3.5.0): 인수한 경쟁사(인수 브랜드, 종류마다 한 곳 제한의 예외)
/** 자회사 전략 9가지(사업 자회사는 growth·profit·stable만) */
export type SubStrategy = 'growth' | 'share' | 'profit' | 'rival' | 'tech' | 'stable' | 'niche' | 'prestige' | 'ev';
/** 자회사 모델 한 대(차급 하나): 경쟁 모델(RivalModel)과 같은 n·start·cycle·base에 이름·동력·이번 달 점유 점수(a, 본사 판매의 제 살 깎기에 쓴다)·지난달 판매 */
export interface SubModel extends RivalModel { body: string; name: string; ev?: true; keep?: true; a: number; sold: number; car?: SubCar; price?: number; awardUntil?: number; awards?: string[]; plat?: 'own'; platNext?: 'own' | 'hq'; dl?: LuxLook; my?: number; myN?: number; spN?: number } // dl·my·myN·spN(5.7.5): 출시 때의 디자인 언어(얼굴·색), 연식 변경으로 되돌린 노후 개월·횟수, 이 세대 특별판 횟수(새 세대에서 지운다) // plat·platNext(5.7.0): 브랜드 전용 플랫폼(없으면 본사 공유), 다음 세대부터 쓸 플랫폼 // awardUntil·awards(3.5.0): 수상 판매 보너스가 끝나는 달, 수상 이력 // car(3.1.0): 실제 사양(없으면 추정 방식), price(3.1.0): 직접 운영에서 정한 가격 배수(없으면 전략) // keep: 플레이어가 추가를 지시한 모델(전략이 줄이지 않는다)
// ---------- 3.1.0 자회사 직접 운영(설계서 9.9) ----------
/** 제작 지시의 성격·가격대 */
export type SubCharacter = 'luxury' | 'sport' | 'value';
export type PriceBand = 'low' | 'mid' | 'high';
/** 실제 사양이 있는 자회사 모델(직접 기획 plan·제작 지시 order·본사 차 배지 badge). 평론은 본사와 같은 계산, 세기(base)는 평론에서 정한다 */
export interface SubCar {
  how: 'plan' | 'order' | 'badge';
  spec: ProjectSpec; level: number; stats: Stats; reviews: number[]; critic: number; // critic: 평론 평균(배지는 감점 뒤)
  chassisSeed: number; faceSeed: number;
  character?: SubCharacter; band?: PriceBand; fromGen?: number; // fromGen: 배지의 본사 원본 세대 ID
}
/** 개발 중인 자회사 차(직접 기획·제작 지시·배지). doneMonth 월말에 출시. 같은 차급에 모델이 있으면 그 다음 세대가 된다 */
export interface SubOrder { id: number; body: string; how: SubCar['how']; start: number; doneMonth: number; cost: number; name?: string; spec?: ProjectSpec; character?: SubCharacter; band?: PriceBand; fromGen?: number; chassisSeed?: number; faceSeed?: number; plat?: 'own' }
/** 연간 목표(판매 대수 또는 이익, 만원) */
export interface SubTarget { kind: 'sold' | 'profit'; value: number }
/** 자회사 월 기록(최근 24개월) */
export interface SubMonth { month: number; sold: number; demand: number; revenue: number; profit: number; dividend: number } // demand: 생산 한도 적용 전 수요
export interface Subsidiary {
  id: number; kind: SubKind; name: string; color: string; founded: number; // founded: 설립 달
  strategy: SubStrategy; rivalId: string | null; // rivalId: 경쟁사 대응의 상대(null = 가장 큰 경쟁사)
  mix: Partial<Record<SubStrategy, number>>; switchMonth: number; // 전략 전환: 바꾸던 때의 전략 비중(mix)에서 지금 전략으로 switchMonth부터 config.subs.switchMonths개월에 걸쳐 옮겨 간다
  bodies: string[]; segment: string | null; dropped: string[]; // 맡을 영역: 차급(차체)과 고객층(브랜드 자회사). dropped: 단종을 지시한 차급(전략이 다시 내지 않는다)
  dividend: number; share: 0 | 1 | 2; // 배당 비율(%), 기술·차대 공유 범위(좁게·보통·넓게)
  president: Staff | null; // 사장(직원 목록에서 빠져 여기 있다)
  capital: number; rep: number; effect: number; // 자본(설립비 + 투자 + 재투자), 브랜드 평판, 사업 자회사의 본사 효과(부품: 원가 절감 비율, 금융: 판매 가산 비율)
  models: SubModel[];
  months: SubMonth[];
  total: { invested: number; profit: number; dividend: number; sold: number; hqRep: number }; // hqRep: 본사 평판에 더한 합
  reports: { week: number; text: string }[];
  lastPrice: number; // 지난 분기 보고 때의 가격 배수(가격을 바꿨다는 보고용)
  mode?: 'direct'; // 3.1.0 직접 운영(없으면 전반 위임)
  orders?: SubOrder[]; // 3.1.0 개발 중인 차
  devDue?: number; // 3.1.0 이번 달에 낼 개발비(직접 기획·지시·배지, 월말 결산의 비용)
  target?: SubTarget | null; // 3.1.0 연간 목표
  listed?: number; // 3.5.0 상장으로 판 지분(0~0.49). 본사 배당·매각 대금이 이만큼 줄어든다
  listedMonth?: number; // 3.5.0 처음 상장한 달
  from?: string; // 3.5.0 인수 브랜드: 인수한 경쟁사 ID(이름·모양·강약을 물려받는다)
  cost?: number; // 3.5.0 인수 브랜드의 투자 기준(인수 때 자본, 없으면 종류의 설립비)
  regions?: Record<string, boolean>; // 5.5.0 해외 판매 켜기·끄기(권역 → 값). 없는 권역: 전반 위임은 자동(대당 이익이 남는 모델만), 직접 운영은 끔
  abroad?: Record<string, { sold: number; revenue: number; profit: number }>; // 5.5.0 지난달 권역별 판매·매출·이익(관세·운송비 뺀 값)
  lux?: LuxBrand; // 5.7.0 고급 브랜드 운영(고급 브랜드와 고급 성격 인수 브랜드만)
}
// ---------- 5.7.0 고급 브랜드 운영(설계서 9.9, 계산은 sim/lux.ts) ----------
export type LuxIdent = 'sport' | 'comfort' | 'tech' | 'craft';
/** 유산 연표 한 줄 */
export interface LuxHeritage { m: number; kind: 'award' | 'motor' | 'opus' | 'long' | 'origin' | 'special' | 'concept' | 'halo' | 'order'; text: string; pts: number }
/** 고급 브랜드 운영 상태. null인 칸은 사장에게 위임(사장이 정한 값을 쓴다) */
export interface LuxBrand {
  pts: number; tier: number; // 격 점수(0~100), 격(0 대중 고급 ~ 3 초고급)
  cap: number | null; backlog: number; wait: number; // 연 생산 상한(대), 주문 대기(대), 지난달 대기 개월
  flag: string | null; // 기함 차급
  ident: LuxIdent | null; identAt: number; slogan: string; // 정체성, 정한 달(효과가 ramp개월에 걸쳐 돌아온다), 슬로건(표시용)
  price: number | null; disc: 0 | 1 | 2 | null; // 가격 수준(%), 할인 정책
  her: number; hist: LuxHeritage[]; // 유산 점수, 연표(최근 histMax건)
  parts?: { key: string; label: string; value: number }[]; target?: number; // 지난달 목표 점수 구성(화면용)
  // ---------- 5.7.5 고급 브랜드 운영 2부(null = 위임) ----------
  look: LuxLook | null; // 디자인 언어(위임: 사장이 고른 얼굴, 효과 config.lux.look.auto)
  rung: Record<string, 0 | 1>; naming: 'alnum' | 'word' | null; // 라인업 자리를 직접 정한 모델(차급 → 입문 0·주력 1, 기함급은 flag), 이름 규칙
  mkt: (number | null)[]; // 마케팅 갈래별 예산 단계 0~3(모터쇼·후원·홍보대사·오너 행사)
  org: { studio: number; center: number }; chief: Staff | null; // 전용 조직 등급(0 = 없음), 수석 디자이너(본사 직원 목록에서 빠져 여기 있다)
  prod: 'manual' | null; // 특별판·연식 변경: null = 위임(사장이 때가 되면 낸다), manual = 직접 지시할 때만
  sp: LuxSpecial | null; spAt: number; // 판매 중인 특별판, 마지막 특별판을 낸 달
  spent: { mkt: number; org: number; my: number }; // 누적 지출(마케팅, 조직 건설비 + 유지비 + 수석 디자이너 월급, 연식 변경)
}
/** 5.7.5 디자인 언어: 기존 얼굴 부품(render/shapes LampKind·GrilleKind의 이름)과 대표 색 */
export interface LuxLook { lamp: string; grille: string; color: string }
/** 5.7.5 특별판: 남은 대수를 끝나는 달까지 나눠 판다 */
export interface LuxSpecial { body: string; name: string; units: number; left: number; price: number; uc: number; until: number }
// ---------- 3.5.0 경쟁 2부(설계서 7.4) ----------
/** 대응 신차: 플레이어가 점유율 상위인 차급에 경쟁사가 맞불 모델을 예고하고 launch 달에 낸다 */
export interface Counter { id: number; rivalId: string; body: string; announced: number; launch: number; target: string; quiet?: true } // target: 예고 때 그 차급의 내 차 이름. quiet(3.6.0): 같은 차를 겨냥한 예고가 전에 있어 알림 없이 뉴스로만 낸 것(출시도 뉴스로만)
/** 가격 전쟁: rivalId가 body 차급에서 from~until(이 달 전까지) cut만큼 가격을 내린다. follow: 내가 따라 내렸는가(null = 아직 답 없음) */
export interface PriceWar { id: number; rivalId: string; body: string; from: number; until: number; cut: number; follow: boolean | null }
/** 경쟁사 인재(영입 후보) */
export interface RivalTalent { id: number; rivalId: string; name: string; role: Role; ability: number; potential: number; pay: number; fee: number; until: number } // pay: 월급 가산(웃돈), fee: 영입비, until: 이 달 전까지 후보
/** 기술 제휴 */
export interface Alliance { rivalId: string; from: number; until: number; fee: number; joint?: string } // joint(7.12.0): 이 제휴로 공동 연구한 기술
/** 시상식 수상 한 건 */
export interface Award { year: number; cat: string; name: string; who: 'mine' | 'sub' | 'rival'; company: string; car: string; body: string; score: number; genId?: number; subId?: number }
export interface RivalryState {
  counters: Counter[]; // 예고된(출시 전) 대응 신차
  counterCool: Record<string, number>; // 차급 → 다시 대응 신차를 예고할 수 있는 달
  wars: PriceWar[]; // 진행 중·예정 가격 전쟁(끝나면 지운다)
  lastWar: number; // 마지막 가격 전쟁이 시작한 달(−∞ = 없음)
  lastPoach: number; // 마지막 이직 제안 달
  talent: RivalTalent[]; talentMonth: number; // 경쟁사 인재 후보와 마지막 갱신 달
  weak: Record<string, number>; // 경쟁사 → 인재를 빼앗겨 약해진 몫(0~)
  alliances: Alliance[];
  out: string[]; // 인수해 경쟁사 목록에서 빠진 회사
  awards: Award[]; // 시상식 이력(오래된 것이 앞)
  log: { week: number; text: string }[]; // 경쟁사 관계 기록(최근 것이 뒤)
  told?: string[]; // 3.6.0 대응 신차 예고를 알림으로 띄운 내 차 이름(같은 차를 겨냥한 다음 예고부터는 뉴스로만. 없으면 빈 목록)
}

// ---------- 5.6.0 모터스포츠(설계서 9.11) ----------
/** 다음(또는 올해, 2월 확정 전) 시즌 계획 한 급: 예산 단계(0~3), 출전 차종(차종 ID, 포뮬러는 없음), 직속 전담팀 배치 */
export interface MotorPlan { step: number; car?: number; elite?: true }
/** 시즌 중인 한 급: 확정한 예산·출전 세대·전담팀, 전력(나머지 부분 parts, 예산 부분은 낸 비율로 줄어든다), 낼 예산·낸 예산, 출전 팀(내 팀 'me')과 전력, 누적 점수, 치른 경기 수, 지난 경기 순서 */
export interface MotorEntry { series: string; step: number; budget: number; car: number | null; carName: string; elite: boolean; parts: { budget: number; research: number; car: number; elite: number; exp: number }; due: number; paid: number; field: { id: string; power: number }[]; pts: Record<string, number>; races: number; last: string[] }
/** 지난 시즌 한 급의 기록 */
export interface MotorRecord { year: number; series: string; rank: number; of: number; pts: number; budget: number; paid: number; car: string; elite: boolean }
/** 보상의 기간 효과: 판매(차급 bodies, 고성능판 포함)·전 차종 판매(brand)·권역 인지도 목표(aw)·관련 분야 연구 속도(research, fields). until: 이 달부터 효과 없음 */
export interface MotorBoost { kind: 'sales' | 'brand' | 'aw' | 'research'; series: string; value: number; until: number; bodies?: string[]; fields?: string[] }
/** 팔고 있는 우승 기념 한정판: 남은 대수, 대당 값, 한 달 판매 대수 */
export interface MotorLimited { name: string; series: string; year: number; units: number; left: number; price: number; per: number; rev: number }
export interface MotorState { plan: Record<string, MotorPlan>; planned?: number; seen?: number; season: { year: number; entries: MotorEntry[] } | null; exp: Record<string, number>; history: MotorRecord[]; boosts: MotorBoost[]; limited: MotorLimited[]; spent: number; earned: number }

// ---------- 5.8.0 미래 기술 대형 과제(설계서 10.5) ----------
/** 과제 하나: lv 투자 단계(0~3, null = 멈춤·시작 전), stage 끝낸 단계 수, prog 지금 단계의 쌓인 진척(만원), spent 낸 돈, doneAt 단계별 완료 달, first 단계별 경쟁사보다 먼저 끝냈는가(공동 개발이면 false),
 *  joint 공동 개발(기술 제휴), ack 플레이어가 본 단계 수(열림 = 0), cut 현금 보호로 단계를 낮춘 마지막 달 */
export interface FutureProj { lv: number | null; stage: number; prog: number; spent: number; doneAt: number[]; first: boolean[]; joint?: true; ack?: number; cut?: number; want?: number; stop?: true } // want(5.8.1): 고른 투자 단계(현금 보호로 낮춘 lv가 현금이 회복되면 돌아갈 곳, 없으면 lv), stop(5.8.1): 직접 멈춤(위임이어도 다음 1월까지 그대로)
/** lab 전용 연구소 등급(0 = 없음), labBuild 공사, elite 직속 전담팀을 배치한 과제, spent 과제 투자 합, labSpent 연구소 건설비 + 유지비 */
export interface FutureState { p: Record<string, FutureProj>; lab: number; labBuild: { level: number; doneMonth: number } | null; elite: string | null; spent: number; labSpent: number }

// ---------- 5.9.0 특별한 차(설계서 9.12) ----------
export type SpecialTheme = 'future' | 'tech' | 'brand';
/** 콘셉트카·초고급차 한 대(박물관에 들어갈 기록이라 지우지 않는다). brand: 이름을 빌린 고급 브랜드 자회사 ID(null = 본사), brandName: 그때 이름.
 *  start 착수 달, done 공개(콘셉트카)·완성(초고급차) 달, cost 착수비. 결과 칸은 공개·완성 때 채운다: rep 평판, demand·demandUntil 수요 가산과 끝 달, critic·criticUntil 양산 반영(같은 차급 본사 신차 평론 가산)과 끝 달,
 *  her 유산, designers 경험을 얻은 디자이너, review 평론, units 만든 대수, left 남은 대수, price·uc 대당 값·원가, per 한 달 판매, sold 판 대수, rev 판매액, pts·ptsUntil 브랜드 격 목표 가산과 끝 달 */
export interface SpecialCar {
  id: number; kind: 'concept' | 'halo'; name: string; body: string; step: number; theme?: SpecialTheme; brand: number | null; brandName: string;
  start: number; done: number; cost: number; status: 'build' | 'shown' | 'onSale' | 'sold'; chassisSeed: number; faceSeed: number; color: string; elite?: true; ack?: true;
  rep?: number; demand?: number; demandUntil?: number; critic?: number; criticUntil?: number; her?: number; designers?: string[];
  review?: number; units?: number; left?: number; price?: number; uc?: number; per?: number; sold?: number; rev?: number; pts?: number; ptsUntil?: number;
}
/** due: 이번 달 결산에서 낼 착수비·공사비, orderDue: 이번 달 결산에 들어올 특별 주문 대금, shop: 맞춤 제작 부서 등급(0 = 없음)과 공사, autoAt: 위임이 마지막으로 콘셉트카를 시작(또는 보류를 알린) 달, haloSeen: 초고급차 제안을 봤다 */
export interface SpecialState {
  cars: SpecialCar[]; due: number; orderDue: number; shop: { lv: number; build: { level: number; doneMonth: number } | null };
  spent: { concept: number; halo: number; shop: number }; earned: { halo: number; bespoke: number; order: number }; orders: number; autoAt?: number; haloSeen?: true; lastBespoke?: number; // lastBespoke: 지난 결산의 맞춤 제작 웃돈(화면용)
}
/** 5.9.0 특별 주문 결정: 의뢰 이름, 받으면 들어올 돈, 유산(브랜드)·평판(본사), 대상 브랜드, 선택지별 결과 문장 */
export interface SpecialOrderChoice { name: string; gain: number; her: number; rep: number; brand: number | null; results: string[] }

export interface CarState {
  saveVersion: 31;
  difficulty?: Difficulty;
  seed: number; rng: number;
  week: number;
  companyName: string;
  reputation: number;
  cash: number;
  loan: { balance: number; limitMult: number; bailoutUsed: boolean; bailouts?: number }; // bailoutUsed: 구제 금융을 더 받을 수 없음(난이도의 횟수를 다 씀, 어려움은 처음부터 true), bailouts: 받은 횟수(없으면 bailoutUsed로 0/1)
  negMonths: number; // 현금 음수로 끝난 연속 달 수
  status: 'playing' | 'gameOver';
  staff: Staff[];
  candidates: Candidate[]; // 채용 후보(공고를 내면 3명)
  hqLevel: number; // 본사 등급 1~8(9.2, 3.0.0에 6·7등급, 6.4.0에 8등급)
  factory: { level: number; build: { level: number; doneMonth: number } | null }; // 공장 등급 1~10(7.3.0), 증설 공사(doneMonth 달 초부터 새 등급)
  batteryPlant: { level: number; build: { level: number; doneMonth: number } | null }; // 1.2.0 배터리 자체 생산 등급(0 = 없음), 건설 공사(공장과 같은 방식)
  projects: Project[];
  nameplates: Nameplate[];
  rivals: RivalState[];
  ledger: LedgerEntry[]; // 최근 24개월
  pendingDev: number; // 이번 달에 쌓인 개발비(월말 정산)
  pendingOneOff: number; // 이번 달 일회성 지출(이미 현금에서 나감, 장부 기록용)
  pendingResearch?: number; // 0.9.0 이번 달 연구 시작 비용(pendingOneOff에 들어 있음, 장부의 research 칸용)
  nextId: number;
  research: ResearchState; // 10장
  events: EventsState; // 11장 무작위 사건·뉴스(고정 사건은 시드와 날짜로 계산)
  knownCombos: string[]; // 5.5 조합 노트: 출시해 본 "차체:고객층"
  history: { week: number; cmd: Command }[]; // 성공한 명령 기록
  execs?: ExecState; // 0.7.0 임원(처음 임원 명령을 쓸 때 생긴다. 없으면 임원 없음, 저장 형식은 그대로 4)
  devUsed?: true; // 개발자 메뉴를 한 번이라도 쓴 게임(업적 제외용). 없으면 안 씀
  start?: { year: number; condition: StartCondition; challenges: Challenge[]; failed?: { id: Challenge; week: number; why: string }[]; scen?: ScenarioRun }; // 6.2.0 scen: 시나리오(없으면 자유 판) // 4.1.0 failed: 실패한 도전 과제(되돌릴 수 없다). 1.5.0 새 게임 선택지(형식 8). 없으면 1970년·보통·도전 없음
  subs?: Subsidiary[]; // 3.0.0 자회사(형식 9). 없으면 자회사 없음
  rivalry?: RivalryState; // 3.5.0 경쟁 2부(형식 10). 없으면 다음 월 결산에 빈 상태로 시작한다
  autoDecide?: { on: string[]; guard?: false; pick?: Record<string, AutoAnswer> }; // 3.7.0 결정 자동 승인(형식 10의 생략 가능한 칸): 켠 결정 종류(사건 ID), guard false = 안전선 끔. 없으면 모두 끔. 3.7.1 pick: 종류별 자동 답(없으면 처음 값)
  world?: WorldState; // 4.0.0 세계 시장(형식 11). 없으면 해외 진출 전
  elite?: EliteState; // 4.1.0 직속 전담팀(형식 12). 없으면 아직 쓰지 않음
  former?: FormerStaff[]; // 4.1.0 전 직원(형식 12). 없으면 없음
  special?: SpecialState; // 5.9.0 특별한 차(형식 18). 없으면 아직 쓰지 않음(결과가 5.8.1과 같다)
  future?: FutureState; // 5.8.0 미래 기술 대형 과제(형식 17). 없으면 아직 쓰지 않음(결과가 5.7.5와 같다)
  trait?: { id: Exclude<TraitId, 'none'>; since: number; got: string[] }; // 6.2.0 회사 성향(형식 21). since: 적용 시작 주, got: 이룬 성향 이정표. 없으면 성향 없음
  traitPick?: { notice?: true }; // 6.2.0 옛 판(형식 20 이하): 성향을 한 번 고를 수 있음(notice: 오늘 탭 안내 한 줄)
  roadmap?: RoadmapState; // 7.2.0 라인업 로드맵(형식 26). 없으면 빈 로드맵. 판매·현금·평판 계산은 읽지 않는다
  compete?: CompeteState; // 7.13.0 경쟁 세기(형식 31). 없으면 난이도에서 정한다
  coop?: CoopState; // 7.12.0 경쟁사와의 협력(형식 30). 없으면 협력 없음
  nemesis?: NemesisState; // 7.1.0 숙적 구도(형식 25). 없으면 끔(결과가 7.0.0과 같다). 새 게임 화면의 기본은 켬, 옛 저장은 켬으로 연다
  unveil?: UnveilState; // 7.0.0 신차 공개 행사(형식 24). 없으면 아직 연 적 없음(결과가 6.4.0과 같다)
  land?: LandState; // 6.4.0 랜드마크(형식 23). 없으면 아직 짓지 않음(결과가 6.3.1과 같다)
  mob?: MobState; // 6.3.0 모빌리티 신사업(형식 22). 없으면 아직 쓰지 않음(결과가 6.2.0과 같다)
  crisis?: CrisisState; // 6.1.0 위기 사건·경쟁사 사건(형식 20). 없으면 꺼짐(6.0.1과 같다). 새 게임 화면의 기본은 보통
  archive?: ArchiveState; // 6.0.1 박물관·연대기용 짧은 기록(형식 19). 없으면 아직 남길 일이 없었음. 판매·현금·평판 계산은 읽지 않는다
  motor?: MotorState; // 5.6.0 모터스포츠(형식 14). 없으면 아직 쓰지 않음(결과가 5.5.1과 같다)
  pendingWorldInv?: number; // 4.0.0 이번 달 진출비·판매 법인 투자(pendingOneOff에 들어 있음)
  pendingSubInv?: number; // 3.0.0 이번 달 자회사 설립·투자(pendingOneOff에 들어 있음, 장부의 subInv 칸용)
  years?: Record<string, YearLog>; // 0.8.0 연 보고서용 해마다의 기록(연도 → 기록). 없으면(예전 저장) 장부·차 기록으로 계산할 수 있는 것만 보인다. 저장 형식은 그대로 4
}
/** 7.2.0 라인업 로드맵 항목. kind: new 새 차종 · next 기존 차종(np)의 다음 세대(이름은 차종 이름 그대로) · deriv 파생 모델(np = 바탕 차종, 선택).
 *  sub: 이름을 직접 짓는 브랜드 자회사 ID(없으면 본사). made: 계획한 해. pid: 연결된 개발(본사), gen: 출시한 세대(본사). mute: 목표 연도 알림 끔 */
export interface RoadmapItem { id: number; kind: 'new' | 'next' | 'deriv'; name: string; np?: number; body?: string; year?: number; memo?: string; sub?: number; mute?: true; made: number; pid?: number; gen?: number }
/** next: 항목 ID 순번(게임의 nextId와 따로, 로드맵을 써도 다른 ID가 밀리지 않게). manual: 직접 정한 순서(없으면 목표 연도순) */
export interface RoadmapState { items: RoadmapItem[]; next: number; manual?: true }
export type RoadmapFields = Pick<RoadmapItem, 'kind' | 'name' | 'np' | 'body' | 'year' | 'memo' | 'sub' | 'mute'>;
/** 한 해의 기록(0.8.0): 평판 이유별 합, 세대 ID별 이익, 연구 완료, 월 결산 합계(months개월), 연말(12월 결산) 현금·직원 수·임원 */
export interface YearLog { rep: Record<string, number>; cars: Record<string, number>; research: string[]; revenue: number; profit: number; sold: number; months: number; cash?: number; staff?: number; execs?: string[]; repEnd?: number; world?: Record<string, { sold: number; revenue: number; profit: number }>; future?: number; special?: { spent: number; rev: number }; mob?: { spent: number; rev: number; units: number }; land?: number; ptw?: Record<string, Record<string, number>> } // ptw(7.8.0): 해외 권역별 동력별 판매(권역 → 동력 → 대, 7.8.0부터 쌓는다) // land(6.4.0): 랜드마크 공사비·유지비 합 // mob(6.3.0): 모빌리티 지출·수입·사업부가 사 간 대수 // special(5.9.0): 특별한 차 지출·수입 합 // future(5.8.0): 미래 기술 지출 합(과제 투자 + 연구소 유지비) // world(4.0.0): 권역별 합 // repEnd(1.5.0): 12월 결산 뒤 평판

// ---------- 명령 ----------
export type Command =
  // team: 배치할 직원 ID(생략하면 쉬고 있는 개발 직무 전원). 시드를 빼면 lookCandidates의 첫 후보
  | ({ type: 'startProject'; chassisSeed?: number; faceSeed?: number; team?: number[] } & ProjectSpec)
  | { type: 'setProjectEquip'; projectId: number; equip: Equip } // 1.1.0 설계 단계 프로젝트의 장비 구성 바꾸기(비용 없음)
  | { type: 'startFacelift'; generationId: number; options: string[]; equip?: Equip; tier?: number; faceSeed?: number; team?: number[] }
  | ({ type: 'startFullChange'; nameplateId: number; chassisSeed?: number; faceSeed?: number; team?: number[] } & Omit<ProjectSpec, 'name'>)
  | { type: 'cancelProject'; projectId: number }
  | { type: 'startDerivative'; generationId: number; variant: string; name?: string; segment?: string; segment2?: string | null; battery?: Battery; team?: number[] } // 1.3.0 파생 모델(판매 중인 세대 바탕). 같은 종류의 파생 차종이 있으면 그 다음 세대가 된다
  | { type: 'renameNameplate'; nameplateId: number; name: string; withDerivatives?: boolean } // 1.5.0 출시한 차종 이름 바꾸기. withDerivatives: 「바탕이름 접미사」 꼴인 파생 차종 이름도 함께
  | { type: 'setGenAuto'; nameplateId: number; on: boolean; launch?: boolean } // 1.3.0 세대교체 위임(기획 임원). launch 생략 = 출시도 자동
  | { type: 'coopEngine'; rivalId: string; pt: string; buy: boolean } // 7.12.0 엔진 공급: buy = 사 오기, 아니면 팔기
  | { type: 'coopDev'; rivalId: string; projectId: number } // 7.12.0 차 공동 개발
  | { type: 'coopJoint'; rivalId: string; techId: string } // 7.12.0 공동 연구(제휴 중)
  | { type: 'coopLicense'; rivalId: string; techId: string } // 7.12.0 기술 빌려주기(제휴 중)
  | { type: 'coopEnd'; kind: 'eng' | 'dev' | 'lic'; rivalId: string; pt?: string; projectId?: number } // 7.12.0 협력 끝내기(벌칙 없음)
  | { type: 'setNemesis'; rivalId: string } // 7.1.0 숙적 직접 지목·바꾸기(config.nemesis.pickYears년에 한 번)
  | { type: 'launch'; projectId: number; price: number; marketing: number; color: string; wheels: 0 | 1 | 2; show?: UnveilPick } // show(7.0.0): 공개 행사. 빼면 조용히 출시(기획 임원 위임이면 임원이 정한다)
  | { type: 'discontinue'; generationId: number; derivatives?: boolean } // derivatives(7.9.0): 바탕 차를 단종할 때 판매 중인 파생 모델도 함께 단종(없으면 함께, false면 파생은 계속 판매)
  | { type: 'setPrice'; generationId: number; price: number } // 다음 월말 정산부터 반영
  | { type: 'setMarketing'; generationId: number; marketing: number }
  | { type: 'setPricePolicy'; generationId: number; policy: PricePolicy | null } // 0.8.0 자동 가격(수동 setPrice는 정책을 끈다)
  | { type: 'quickFix'; generationId: number; team?: number[] } // 0.10.0 긴급 개선(테스터·엔지니어, 생략하면 쉬는 테스터·엔지니어 전원)
  | { type: 'clearance'; generationId: number } // 0.10.0 가격 인하 판매(정한 기간 뒤 자동 단종)
  | { type: 'retrofit'; generationId: number } // 0.4.2: 판매 중인 차에 지금 의무 장비를 추가(일시 비용 + 원가 상승, 바로 반영)
  | { type: 'borrow'; amount: number }
  | { type: 'repay'; amount: number }
  | { type: 'bailout' }
  // ---------- 회사(9장) ----------
  | { type: 'postJob'; role: Role; tier: 1 | 2 | 3 }
  | { type: 'hire'; candidateId: number }
  | { type: 'dismissCandidates' }
  | { type: 'fire'; staffId: number }
  | { type: 'train'; staffId: number }
  | { type: 'rest'; staffId: number; weeks: number }
  | { type: 'assign'; staffId: number; projectId: number | null | 'lab' } // 'lab': 전담 연구원(본사 4등급부터, 엔지니어만)
  | { type: 'upgradeHQ' }
  | { type: 'expandFactory' }
  | { type: 'buildBatteryPlant' } // 1.2.0 배터리 공장 건설·증설(다음 등급)
  | { type: 'setAllocation'; generationId: number; share: number | null }
  // ---------- 연구(10장)·사건(11장) ----------
  | { type: 'startResearch'; techId: string }
  | { type: 'cancelResearch'; techId: string } // 쓴 돈은 돌아오지 않는다
  | { type: 'prioritizeResearch'; techId: string } // 0.5.1: 그 연구를 맨 앞으로(주간 점수의 50%를 받는다)
  | { type: 'resolveEvent'; eventId: number; choice: number }
  | { type: 'setAutoDecide'; kind: string; on: boolean; choice?: AutoAnswer } // 3.7.0 결정 자동 승인(kind 'all'이면 모든 종류). 3.7.1 choice: 자동 답(한 종류만)
  | { type: 'setAutoDecideGuard'; on: boolean } // 3.7.0 큰돈이 드는 결정은 묻기
  | { type: 'setCrisisMode'; mode: CrisisMode } | { type: 'setCrisisPrep'; prep: CrisisPrep; on: boolean } | { type: 'ackCrisis' } | { type: 'setCompete'; level: CompeteLevel } | { type: 'ackCompete' } // 6.1.0 위기 사건 설정·대비 수단·옛 저장 안내 확인
  | { type: 'pickTrait'; trait: TraitId } | { type: 'ackTrait' } // 6.2.0 옛 판에서 성향 한 번 고르기, 안내 확인
  // ---------- 임원(0.7.0) ----------
  | { type: 'appointExec'; role: ExecRole; staffId: number }
  | { type: 'dismissExec'; role: ExecRole }
  | { type: 'postExecJob'; role: ExecRole }
  | { type: 'hireExec'; role: ExecRole; candidateId: number }
  | { type: 'setDelegation'; role: ExecRole; key: string; on: boolean }
  | { type: 'dismissReport'; id: number }
  | { type: 'markReportsRead' }
  | { type: 'approveReplacement'; id: number }
  | { type: 'rejectReplacement'; id: number }
  | { type: 'cancelReplacement'; id: number }
  // ---------- 자회사(3.0.0) ----------
  | { type: 'foundSubsidiary'; kind: SubKind; name?: string; color?: string }
  | { type: 'setSubStrategy'; subId: number; strategy: SubStrategy; rivalId?: string | null }
  | { type: 'setSubArea'; subId: number; bodies: string[]; segment?: string | null }
  | { type: 'setSubDividend'; subId: number; pct: number }
  | { type: 'investSub'; subId: number; amount: number }
  | { type: 'setSubPresident'; subId: number; staffId: number | null }
  | { type: 'setSubShare'; subId: number; share: 0 | 1 | 2 }
  | { type: 'subAddModel'; subId: number; body: string }
  | { type: 'subDropModel'; subId: number; body: string }
  | { type: 'renameSubModel'; subId: number; body: string; name: string }
  | { type: 'sellSubsidiary'; subId: number }
  // ---------- 3.1.0 자회사 직접 운영 ----------
  | { type: 'setSubMode'; subId: number; mode: 'delegate' | 'direct' }
  | ({ type: 'subPlanModel'; subId: number; chassisSeed?: number; faceSeed?: number; platform?: 'own' | 'hq' } & ProjectSpec)
  | { type: 'subOrderModel'; subId: number; body: string; character: SubCharacter; priceBand: PriceBand; name?: string; platform?: 'own' | 'hq' }
  | { type: 'subBadgeModel'; subId: number; modelId: number } // modelId: 본사 판매 중인 세대 ID
  | { type: 'subCancelOrder'; subId: number; orderId: number }
  | { type: 'setSubModelPrice'; subId: number; body: string; pct: number | null } // pct: 브랜드 기준 가격의 %(null = 전략대로)
  | { type: 'setSubTarget'; subId: number; target: SubTarget | null }
  // ---------- 5.7.0 고급 브랜드 운영 ----------
  | { type: 'setLux'; subId: number; key: 'cap' | 'flag' | 'ident' | 'price' | 'disc' | 'slogan' | 'look' | 'naming' | 'ladder' | 'prod' | 'mkt0' | 'mkt1' | 'mkt2' | 'mkt3'; value: number | string | LuxLook | null } // null = 사장에게 위임(슬로건은 빈 글자). 5.7.5: look·naming·ladder(null만, 라인업 전부 위임)·prod·mkt0~3
  | { type: 'setLuxRung'; subId: number; body: string; rung: 0 | 1 | 2 | null } // 5.7.5 라인업 자리(2 = 기함급 = 기함, null = 위임)
  | { type: 'luxOrg'; subId: number; org: 'studio' | 'center' } // 5.7.5 전용 조직 다음 등급 건설(본사 현금)
  | { type: 'luxChief'; subId: number; staffId: number | null } // 5.7.5 수석 디자이너 보내기·되돌리기
  | { type: 'luxSpecial'; subId: number; body: string } // 5.7.5 특별판
  | { type: 'luxYear'; subId: number; body: string } // 5.7.5 연식 변경
  | { type: 'setLuxPlatform'; subId: number; body: string; platform: 'own' | 'hq' } // 다음 세대부터
  // ---------- 3.5.0 경쟁 2부 ----------
  | { type: 'hireRivalTalent'; talentId: number }
  | { type: 'allyRival'; rivalId: string }
  | { type: 'endAlliance'; rivalId: string }
  | { type: 'buyRivalTech'; rivalId: string; techId: string }
  | { type: 'listSub'; subId: number; pct: number } // pct: 상장 뒤 판 지분 합(%)
  | { type: 'acquireRival'; rivalId: string }
  // ---------- 4.0.0 세계 시장 ----------
  | { type: 'openRegion'; region: string }
  | { type: 'buildPlant'; region: string } // 5.5.0 현지 공장 다음 등급
  | { type: 'setPlantCars'; region: string; cars: number[] | null } // 5.5.0 현지 생산 차종(null = 자동)
  | { type: 'setSubRegion'; subId: number; region: string; on: boolean | null } // 5.5.0 자회사 해외 판매(null = 자동, 전반 위임만)
  | { type: 'setExport'; generationId: number; region: string; on: boolean }
  | { type: 'setRegionPrice'; generationId: number; region: string; price: number | null } // null = 자동
  | { type: 'investOffice'; region: string } // 판매 법인 다음 등급
  | { type: 'setRegionAuto'; region: string; on: boolean }
  | { type: 'setDomFirst'; generationId: number; on: boolean }
  | { type: 'formJV'; region: string } // 7.11.0 합작 법인 설립
  | { type: 'buyoutJV'; region: string } // 7.11.0 합작 상대 지분 인수
  | { type: 'investLab'; region: string } // 7.11.0 현지 연구소·디자인 센터 다음 등급
  | { type: 'startLocalModel'; generationId: number; region: string } // 7.11.0 현지 전략 모델 개발
  // ---------- 4.1.0 직속 전담팀·전 직원 ----------
  | { type: 'hireElite'; key: string } // 전용 후보 영입(key: eliteCands의 키)
  | { type: 'setElite'; staffId: number; on: boolean } // 기존 직원을 전담팀으로 옮기기(on)·빼기
  | { type: 'setEliteTrain'; on: boolean } // 자동 교육 켜기·끄기
  | { type: 'rehire'; staffId: number } // 전 직원 다시 채용
  // ---------- 5.6.0 모터스포츠 ----------
  | { type: 'setMotor'; series: string; step: number | null; car?: number | null; elite?: boolean } // 다음 확정 시즌 계획(step null = 불참). car·elite를 빼면 그대로
  | { type: 'confirmMotor' } // 지금 계획대로 확정(오늘 탭의 정할 일을 닫는다)
  | { type: 'ackMotor' } // 지난 시즌 결과를 봤다
  // ---------- 5.8.0 미래 기술 대형 과제 ----------
  | { type: 'setFuture'; project: string; level: number | null } // 투자 단계(0~3, null = 멈춤)
  | { type: 'setFutureJoint'; project: string; on: boolean } // 공동 개발(기술 제휴가 있을 때)
  | { type: 'setFutureElite'; project: string | null } // 직속 전담팀 배치(null = 빼기)
  | { type: 'buildFutureLab' } // 전용 연구소 다음 등급
  | { type: 'ackFuture'; project: string } // 열림·단계 완료를 봤다
  // ---------- 6.3.0 모빌리티 신사업 ----------
  | { type: 'mobSet'; biz: string; region: string; size?: number | null; car?: number | null } // 진출·규모(0~2, null = 철수)·투입 차(차종 ID, null = 자동). size·car를 빼면 그대로
  | { type: 'ackMob' } // 새로 열린 사업을 봤다
  // ---------- 6.4.0 랜드마크 ----------
  | { type: 'landBuild'; id: string; region?: string } // 착공(region: 해외 플래그십 전시관의 권역)
  // ---------- 5.9.0 특별한 차 ----------
  | { type: 'startConcept'; body: string; theme: SpecialTheme; step: number; brand?: number | null; name?: string } // brand: 고급 브랜드 자회사 ID(생략·null = 본사)
  | { type: 'startHalo'; body: string; step: number; brand?: number | null; elite?: boolean; name?: string }
  | { type: 'buildSpecialShop' } // 맞춤 제작 부서 다음 등급
  | { type: 'ackSpecial'; id: number } // 공개·완성을 봤다(id = 특별한 차 ID, 0 = 초고급차 제안)
  // ---------- 7.2.0 라인업 로드맵(계획만, 돈·수요·평판과 무관) ----------
  | ({ type: 'roadmapAdd' } & RoadmapFields)
  | ({ type: 'roadmapEdit'; id: number } & RoadmapFields)
  | { type: 'roadmapDel'; id: number }
  | { type: 'roadmapMove'; id: number; dir: -1 | 1 } // 보이는 순서에서 한 칸 위·아래(직접 정한 순서가 된다)
  | { type: 'roadmapSort' } // 목표 연도순으로 되돌리기
  | { type: 'devCheat'; kind: DevCheatKind }; // 개발자 메뉴(개발 단계용). 쓰면 상태에 devUsed가 선다
/** 개발자 메뉴: 현금 추가 / 평판 추가 / 진행 중 연구 완료 / 진행 중 개발을 결함 0·출시 대기로 / 전 직원 컨디션 최대 */
export type DevCheatKind = 'cash' | 'reputation' | 'finishResearch' | 'finishDev' | 'restStaff';
/** 성공하면 events에 그 명령이 낸 소식(출시 기사 등)이 올 수 있다 */
export type CommandResult = { ok: true; events?: GameEvent[] } | { ok: false; reason: string };

// unlock: 연구 완료, news: 시대 사건 예고·시작·끝, choice: 답을 기다리는 무작위 사건(id = 선택 ID)
export type EventKind = 'designDone' | 'monthEnd' | 'recall' | 'discontinued' | 'unlock' | 'cashWarning' | 'gameOver' | 'news' | 'advice' | 'company' | 'choice';
export interface BasicEvent { kind: EventKind; text: string; id?: number; category?: NewsCategory; topic?: NotifyTopic } // topic(1.3.0): 알림 유형(없으면 notify.ts의 eventTopic이 종류로 정한다) // category: news·choice·unlock의 뉴스 종류
/** 주간 개발 기록(사무실 화면용): 직원별로 그 주에 실제로 쌓은 점수와 결함 증감 */
export interface DevWeekEvent {
  kind: 'devWeek'; text: string; id: number; projectId: number;
  staff: { id: number; stats: Stats }[]; defectsAdded: number; defectsRemoved: number;
}
/** 평판 변화(0.5.1, 화면 알림용): delta 실제 변화량(상한·하한 적용 뒤), reason 이유 한 줄, text = "평판 +2(이유)" */
export interface ReputationEvent { kind: 'reputation'; text: string; delta: number; reason: string }
/** 임원(0.7.0): 월 결산 때 새 보고 수, 교체 고용 실행 결과 */
export interface ExecReportEvent { kind: 'execReport'; text: string; count: number }
export interface ReplacementEvent { kind: 'replacement'; text: string }
export type GameEvent = BasicEvent | DevWeekEvent | ReputationEvent | ExecReportEvent | ReplacementEvent;

// ---------- 6.0.1 박물관·연대기용 짧은 기록(설계서 9.13) ----------
/** 차 모습을 되살릴 값: 동력, 등급, 색, 차대·얼굴 시드, 디자인 언어 얼굴(등·그릴) */
export interface ArchLook { pt: string; tier: number; c: string; cs: number; fs: number; f?: [string, string] }
/** 자회사 모델의 끝난 세대: 자회사 ID·그때 이름, 모델 이름, 차급, 세대 번호, 시작·끝 달, 누적 판매(6.0.1 전부터 팔던 세대는 null), 평론, 그 세대의 상, 모습 */
export interface ArchGen { sid: number; mk: string; nm: string; bd: string; no: number; f: number; t: number; sold: number | null; cr: number; aw?: string[]; lk: ArchLook }
/** 한정판(motor 우승 기념 · lux 고급 브랜드 특별판): 이름, 낸 달, 대수, 바탕 차 이름, 만든 곳, 차급, 바탕 본사 세대 ID(motor) 또는 모습(lux) */
export interface ArchLimited { k: 'motor' | 'lux'; nm: string; m: number; u: number; base: string; mk: string; bd: string; gid?: number; lk?: ArchLook }
/** 연대기 한 줄: 고급 브랜드 격 변화(t 새 격, up 올랐나), 자회사 매각 */
export interface ArchLog { m: number; k: 'lux' | 'sell' | 'crisis' | 'rival' | 'mob' | 'land'; nm: string; t?: number; up?: boolean } // crisis·rival(6.1.0): nm에 연대기 문장
/** since: 이 달부터 기록이 남는다(6.0.1 전 저장을 변환한 판만), run: 자회사 모델(자회사 ID:차급)의 이번 세대 누적 판매 */
export interface ArchiveState { since?: number; gens: ArchGen[]; ltd: ArchLimited[]; log: ArchLog[]; run: Record<string, number> }

// ---------- 6.3.0 모빌리티 신사업(설계서 9.16) ----------
/** 권역 하나의 사업: lv 규모(0~2), want 고른 규모(현금 보호로 낮춘 동안), np 투입 차종(null = 자동), n 운영 중인 차 대수, val 그 차들의 장부 값(만원), since 진출 달,
 *  by 'auto' 위임이 정함(사용자가 손대면 'user'), cut 현금 보호로 낮춘 마지막 달, rev·cost 누적 수입·지출, units 누적 구입 대수 */
export interface MobUnit { lv: number; want: number; np: number | null; n: number; val: number; since: number; by: 'user' | 'auto'; cut?: number; rev: number; cost: number; units: number; last?: MobMonth }
/** 지난달 한 줄(화면용): 구입 대수, 이용률, 수입, 지출, 투입 차 세대 ID */
export interface MobMonth { buy: number; util: number; rev: number; cost: number; gen: number | null }
/** biz → 권역 → 사업. seen: 오늘 탭에서 본 열린 사업, spent·earned 누적, units 누적 구입 대수 */
export interface MobState { u: Record<string, Record<string, MobUnit>>; seen: string[]; spent: number; earned: number; units: number; inv?: number; rep?: number } // inv: 이번 달 진출비(oneOff에 들어 있음, 장부의 mobInv 칸용), rep: 이번 달 진출 평판(결산에서 더함)

// ---------- 6.4.0 랜드마크(설계서 9.17) ----------
/** 랜드마크 하나: since 착공 달, left 남은 공사 달(0 = 완공), paid 낸 공사비, done 완공 달, region 해외 권역(flagship), by 'auto' 위임이 지음, hold 현금 보호로 공사를 쉬는 중 */
export interface Landmark { since: number; left: number; paid: number; done?: number; region?: string; by: 'user' | 'auto'; hold?: true }
/** b: 지은(짓는) 랜드마크, spent: 누적 공사비·유지비 */
export interface LandState { b: Record<string, Landmark>; spent: number }

// ---------- 6.1.0 위기 사건·경쟁사 사건(설계서 9.14) ----------
export type CrisisMode = 'off' | 'normal' | 'often';
export type CrisisPrep = 'quality' | 'supply' | 'team';
/** 결정 창의 위기: 종류, 선택지별 비용(만원, 결정 때 다시 현금 상한을 적용)·결과 문장 */
export interface CrisisChoice { k: string; costs: number[]; results: string[] }
/** 진행 중인 내 위기(한 번에 하나). pick: 고른 선택지(null = 답을 기다림), from~until: 효과 기간(달), scale: 규모(현금이 적으면 줄어듦),
 *  dom: 대상 차 판매 배수, all: 모든 차 판매 배수, cap: 생산 한도 배수, exp: 해외 판매 배수, hit: 기간 동안 빠진 평판(끝나면 돌려준다), bonus: 끝날 때 더하는 평판 */
export interface CrisisNow { id: number; k: string; gen: number | null; pt: string | null; what: string; at: number; pick: number | null; from: number; until: number; scale: number; dom: number; all: number; cap: number; exp: number; hit: number; bonus: number }
/** 경쟁사 사건: 종류, 대상 회사, 기간, 칸 세기 배수, 신기술(tech), 인수 값 할인(disc) */
export interface RivalEvt { id: number; k: string; ids: string[]; from: number; until: number; mult: number; tech?: string; disc?: number }
/** mode: 끔·보통·잦음, prep: 켠 대비 수단, cur: 진행 중인 위기, last: 마지막 위기가 끝난 달, rv: 진행 중인 경쟁사 사건, rvLast: 마지막 경쟁사 사건 달, n: 지금까지 위기 수,
 *  notice: 옛 저장(형식 19 이하)을 처음 열어 안내 한 줄을 보여 줄 차례 */
export interface CrisisState { mode: CrisisMode; prep?: CrisisPrep[]; cur?: CrisisNow; last?: number; rv?: RivalEvt[]; rvLast?: number; n?: number; notice?: true }

// ---------- 7.1.0 숙적 구도(설계서 9.19) ----------
/** 갈래별 [승, 패, 무]: art 비교 기사, year 연간 판매 대결, talent 인재 영입 경쟁, bid 인수 다툼(건너뛴 경쟁은 세지 않는다) */
export type NemRec = Record<'art' | 'year' | 'talent' | 'bid', [number, number, number]>;
/** 비교 기사: m 달, gen 내 세대 ID, car·rcar 차 이름(세대 포함), rival 숙적 ID, out 매체, rows 항목(k 능력치 키, a 내 점수, b 숙적 점수, w 1 이김·−1 짐·0 비김), win 종합, text 기사 글 */
export interface NemArticle { m: number; gen: number; car: string; rival: string; rcar: string; out: string; rows: { k: string; a: number; b: number; w: -1 | 0 | 1 }[]; win: -1 | 0 | 1; text: string }
/** 연간 판매 대결: y 해, id 숙적, me 내 국내 판매, them 숙적 국내 판매 어림, win, rep·aw 받은 가산(지면 0), streak 그때 연승 */
export interface NemYear { y: number; id: string; me: number; them: number; win: -1 | 0 | 1; rep: number; aw: number; streak: number }
/** 지난 숙적: from~to 달, rec 그동안의 전적, why 끝난 이유 */
export interface NemPast { id: string; name: string; from: number; to: number; rec: NemRec; why: string }
/** 숙적 상태. id 지금 숙적(없으면 아직 없음), since 시작 달, by 정한 쪽, pick 마지막 직접 지목 달, lead 연말 자동 기준 1위와 연속 햇수, again 이 달 결산에 자동 기준을 다시 본다(경쟁사 사건과 겹쳐 미룸),
 *  streak 연간 대결 연승, cur 올해 판매 대결 누적(n 달 수), bonus 연간 대결 승리 가산(until 달 전까지), boost 비교 기사 승리 수요 가산, grow 경쟁사별 경쟁력 가산(영입·인수, 상한 growMax),
 *  taken 숙적이 인수한 회사(by 숙적 ID), arts 최근 비교 기사, done 비교 기사가 난 내 세대 ID, yrs 연간 대결, past 지난 숙적, lastT·lastB 마지막 영입 경쟁·인수 다툼 달, log 연대기 기록 */
export interface NemesisState {
  id?: string; since?: number; by?: 'auto' | 'user'; pick?: number; lead?: { id: string; n: number }; again?: number;
  rec: NemRec; streak: number; cur?: { y: number; id: string; me: number; them: number; n: number }; bonus?: { aw: number; until: number };
  boost: { body: string; until: number; v: number }[]; grow: Record<string, number>; taken: { id: string; by: string; m: number }[];
  arts: NemArticle[]; done: number[]; yrs: NemYear[]; past: NemPast[]; lastT: number; lastB: number; log: { m: number; k: string; text: string }[];
}
/** 숙적과 겨루는 결정: k talent 인재 영입 경쟁(name·role·ability·potential 후보, pay 단계별 월급 가산) · bid 인수 다툼(target 매물 회사). rival 숙적, costs 단계별 계약금·입찰가(이길 때만 낸다), p 단계별 이길 확률, results 선택지 글(건너뛰기 포함) */
export interface NemChoice { k: 'talent' | 'bid'; rival: string; target?: string; name?: string; role?: Role; ability?: number; potential?: number; pay?: number[]; costs: number[]; p: number[]; results: string[] }

/** 7.12.0 경쟁사와의 협력. eng: 엔진 공급(buy = 사 오기, until은 팔기만), lic: 기술 빌려주기, sum: 누적 수입·절감(만원, 화면·측정용) */
export interface CoopState {
  eng: { rivalId: string; pt: string; buy: boolean; from: number; until?: number; fee?: number }[];
  lic: { rivalId: string; techId: string; from: number; until: number; fee: number }[];
  sum: { eng: number; lic: number; dev: number; joint: number };
  n: { eng: number; buy: number; dev: number; joint: number; lic: number }; // 맺은 건수(측정용)
  back?: number; // 이달 결산에 돌려받을 공동 연구 환급
}
