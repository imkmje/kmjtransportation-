// 균형 점검 봇(설계서 16장): 방치·신중·서툰 플레이·리프트 안 함·새 이름만·가격 올리기·확장 안 함·연구 안 함
import { config } from '../config';
import { COMPAT, MARKET, RANDOM_EVENTS, REGIONS, SEGMENTS, TECHS, bodyById } from '../data';
import { entryCost, highTariff, isLocal, jvCost, jvError, jvPrice, jvTake12, labCost, localLabError, labGain, labLevel, lmCost, lmError, lmGain, officeBest, officeError, officePay, openError, plantCapOf, plantCost, plantError, plantLevel, plantSaveEstimate, plantUpkeep, regionCap, regionOf } from './world';
import { bodiesAt, optionsAt, powertrainsAt, unitCost } from './cars';
import { eraTimeline, optionTech } from './events';
import { levelForTier, platformReady, ptCostAdd, researchCost, researchError } from './research';
import { EV, batteryChoices } from './ev';
import { equipOf, recommendedEquip, stdOf } from './equip';
import { specError, withRequired } from './dev';
import { loanLimit } from './finance';
import { hash01 } from './rng';
import { capacityOf, costMultOf, devTeams, factoryExpandError, hqUpgradeError, isAway, isDevRole, linesOf, regularStaff, staffCap, staffCount, teamsUsed, trainCost, trainError } from './company';
import { eliteBusy, eliteCands, eliteMembers, eliteOpen, eliteSeats } from './elite';
import { Game, allGens, linesUsed, sellingGens } from './game';
import { REGION, carBasePrice, genBasePrice, optionValue, cellMonthly, currentEdition, monthlyDemand, toSaleCar } from './market';
import { planPreview } from './queries';
import { rescueOptions } from './insight';
import { DELEGATIONS, execSkill, monthlyFixed, seatsOf } from './execs';
import { compareToPrev, latestGen, launchAvgGrade } from './lifecycle';
import { buyableTechs, listError, rivalRelations } from './rivalry';
import { coopPlan } from './coop';
import { autoKinds } from './autodecide';
import { nemChoiceError, nemRoom } from './nemesis';
import { SUB_KINDS, autoSpec, badgeCost, foundError, isDirect, newModelName, slotError, subFunds, subPlanPreview, areaBodies } from './subs';
import { monthOf, monthTime, yearOf } from './time';
import { SERIES, budgetOf, carChoices, motorState, seriesError } from './motor';
import { competeLine } from './compete';
import { FUTURE, eta, futureOpenError, labError } from './future';
import { conceptCost, conceptError, eliteHaloError, haloCost, haloError, shopError } from './special';
import { autoIdent as Q_autoIdent, luxCritic as Q_luxCritic } from './lux';
import { lockReason } from './start';
import { MOB, carsFor, entryOf, mobRegions, regionError, targetOf } from './mobility';
import { LAND, landBuilding, landOpenError, landRegions } from './landmark';
import { bestPick, unveilFor } from './unveil';
const genPrice = (s: CarState, id: number): number => currentEdition(allGens(s).find((g) => g.id === id)!).price;
import type { Battery, Budget, CarState, Equip, Difficulty, ExecRole, Generation, PendingChoice, Role, Staff } from './types';

export interface Bot { name: string; step(g: Game): void }

/** 방치: 아무것도 하지 않는다(고정비만 나간다) */
export const idle: Bot = { name: 'idle', step() { /* 아무것도 안 함 */ } };

export interface SteadyOptions {
  budget: Budget; designWeeks: number; marketing: number; launchDefects: number; maxTestWeeks: number;
  faceliftMonths: number; // 세대 나이가 이 개월이 되면 페이스리프트(Infinity면 안 함)
  changeMonths: number; // 세대 나이가 이 개월이 되면 후속 차를 출시(그 5개월 전에 개발 시작)
  successor: 'fullchange' | 'newName'; // 후속: 같은 이름 풀체인지 / 매번 새 차종(전 세대 단종 뒤 출시)
  manage: boolean; // 직원 채용·교육(9.1)
  expand: boolean; // 본사 승급·공장 증설(9.2·9.3)
  gouge: boolean; // 주문이 밀리면 매달 가격 +5%, 남으면 −5%(기준가 아래로는 안 내림)
  research: boolean; // 연구(10장): 그해까지 등장한 기술 중 차체 해금 → 가솔린 단계 → 규제 옵션·옵션 → 나머지, 같은 순위면 싼 것
  // 서툰 플레이(novice, 0.4.1)용 손잡이. 기본값은 신중과 같다
  sloppy: boolean; // 개발 방향을 한쪽으로 몰거나 균등하게 대충(시드 해시), 직전 차보다 못해도 기간·예산을 올리지 않음, 연구는 값싼 것만
  faceliftShare: number; // 페이스리프트를 하는 세대의 비율(세대 ID 해시)
  manageEvery: number; // 채용·교육·연구를 몇 개월마다 하는가
  expandRatio: number; // 공장 증설: 지난달 주문이 한도의 이 배수 이상
  borrowShare: number; // 현금이 음수가 되면 대출 한도의 이 비율까지 빌린다(0이면 안 빌림)
  priceMult: number; // 출시 가격 = 기준가 × 이 값
  best: boolean; // 0.10.0: 판매 중인 차마다 자동 가격 '최고 이익 매달'을 켠다
  rescue: boolean; // 0.10.0: 수습 대상(혹평·판매 부진)인 차에 긴급 개선, 후속 풀체인지를 개발 중인 혹평 차는 가격 인하 판매
  ptPick: 'auto' | 'gasoline' | 'newest';
  optPick: 'fit' | 'none' | 'misfit';
  lux?: 'none' | 'rare' | 'mass'; // 5.7.0 측정용(subs와 함께): none = 고급 브랜드를 세우지 않음, rare = 귀하게 팔기(해마다 1월: 연 상한 = 지난해 수요의 75%, 정체성 고정, 가격 수준 105%(격 상한 안), 할인 없음, 공유 범위 넓게면 보통으로, 모든 모델 다음 세대부터 전용 플랫폼), mass = 많이 팔기(상한 없음, 상시 할인, 공유 범위 넓게). 생략하면 위임
  lux575?: boolean; // 5.7.5 측정용(lux rare·mass와 함께): 2부 요소를 모두 직접(디자인 언어·이름 규칙·라인업 자리·마케팅·전용 조직·수석 디자이너·특별판·연식 변경 직접 지시)
  subDirect?: boolean; // 3.1.0: 브랜드 자회사를 직접 운영(빈 차급에 본사 차 배지 또는 직접 기획, subs와 함께)
  crisis?: 'delegate' | 'active' | 'passive'; // 6.1.0 측정용(위기 사건이 켜진 판): delegate = 재무 임원 '위기 자동 대응' 위임(steadyExec, 재무 자리는 이 위임만 켬), active = 대비 수단을 모두 켜고 늘 가장 적극적인 대응, passive = 늘 가장 소극적인 대응. 생략하면 기본 선택(가운데)
  autoDecide?: boolean; // 3.7.0: 결정 자동 승인을 모두 켜고 결정 창에 답하지 않는다(안전선에 걸린 것은 4주 뒤 기본 선택)
  jv?: 'keep' | 'buy'; // 7.12.0 측정용: keep = 합작 지분을 끝까지 사지 않는다, buy = 살 수 있으면(현금 여유) 바로 산다. 빼면 7.11.0 기준(값이 상대 몫 botYears년 치 이하)
  respond?: boolean; // 7.13.0 측정용(잘 대응하는 봇): 몫을 뺏기는 차(competeLine.losing)는 24개월부터 페이스리프트(풀체인지를 앞당기는 것은 측정에서 손해라 넣지 않음)
  coop?: 'direct' | 'delegate'; // 7.12.0 측정용: direct = 달마다 coopPlan대로 경쟁사 협력을 맺는다, delegate = 기획 임원 '경쟁사 협력 자동 운영' 위임(steadyExec). 빼면 쓰지 않는다
  rivalry?: boolean; // 3.5.0: 경쟁사 인재 영입·기술 제휴(기술 구매)·자회사 상장·경쟁사 인수를 쓴다(선택, 기존 균형 봇은 쓰지 않는다)
  future?: 'low' | 'full' | 'delegate' | 'boost'; // 5.8.0 측정용: 열린 미래 기술 과제를 달마다 낮음 / 전력으로, delegate = 연구소장 '미래 기술 투자 자동 조정' 위임(steadyExec), boost = 전력 + 전용 연구소(현금이 건설비 + 운영비 12개월 치 이상이면 다음 등급) + 직속 전담팀 배치(elite와 함께, 남은 진척이 가장 큰 과제) + 공동 개발(기술 제휴가 있으면, rivalry와 함께)
  special?: 'concept' | 'all' | 'delegate'; // 5.9.0 측정용: concept = 콘셉트카만(24개월마다, 현금의 10% 안 가장 큰 단계), all = + 초고급차(8년마다, 현금의 15% 안, 고급 브랜드 이름·전담팀)·맞춤 제작 부서(현금의 20% 안이면 다음 등급), delegate = 기획 임원 '콘셉트카·특별 주문 자동 처리' 위임 + 부서는 all처럼(steadyExec)
  mobility?: 'big' | 'small' | 'delegate'; // 6.3.0 측정용: big = 열린 사업마다 국내·판매 법인 권역에 '크게'로 진출(진출비 + 운영비 24개월 치가 남을 때, 투입 차 자동), small = 국내만 '작게', delegate = 기획 임원 '모빌리티 사업 자동 운영' 위임(steadyExec)
  corpMax?: number; // 7.5.0 측정용: 판매 법인을 이 등급까지 키운다(조건·현금 기준은 다른 등급과 같다). 빼면 3등급에서 멈춘다(7.4.0과 같은 투자)
  noNew780?: boolean; // 7.8.0 측정용: 7.8.0에 더한 차체 6종을 내지 않는다(연구는 그대로)
  facMax?: number; // 7.3.0 측정용: 국내 공장을 이 등급까지 키운다(8 이상이면 현지 공장도 4등급까지, 조건·현금 기준은 다른 등급과 같다). 빼면 7등급·현지 3등급에서 멈춘다(7.2.1과 같은 증설)
  hq8?: boolean; // 6.4.0 측정용: 본사를 8등급까지 키운다(현금이 승급비 × bots.hq8CashMult + 여유분 이상일 때). 빼면 7등급에서 멈춘다(6.3.1과 같은 결과)
  unveil?: 'max' | 'delegate' | 'seat'; // 7.0.0 측정용: max = 새 차종·풀체인지·파생 모델을 낼 때마다 열 수 있는 가장 큰 공개 행사(장소는 사전 계약이 가장 많이 붙는 곳), delegate = 기획 임원 '신차 공개 행사 자동 결정' 위임(steadyExec), seat = 기획 임원 자리만 채우고 위임은 끔(위임 봇의 비교 기준). 빼면 조용히 출시(6.4.0과 같은 결과)
  nemesis?: 'active' | 'delegate'; // 7.1.0 측정용(숙적 구도를 켠 판): active = 영입 경쟁·인수 다툼마다 현금 여유(nemRoom)의 절반 안인 가장 높은 단계, delegate = 기획 임원 '숙적 영입·입찰 자동 결정' 위임(steadyExec). 빼면 늘 건너뛴다(기본 선택)
  land?: 'build' | 'delegate'; // 6.4.0 측정용: build = 공사 중인 곳이 없으면 지을 수 있는 랜드마크 가운데 싼 것부터(건설비 + 운영비 24개월 치가 남을 때, 플래그십은 지난달 판매가 가장 많은 권역), delegate = 기획 임원 '랜드마크 자동 건설' 위임(steadyExec)
  motorElite?: boolean; // 5.6.1: motor와 함께. 직속 전담팀을 나가는 급 중 가장 비싼 급에 배치(elite와 함께 써야 전담팀이 있다)
  motor?: 'touring' | 'all' | 'allWarn' | 'delegate'; // 5.6.1 delegate: 시장 조사 임원을 두고 '모터스포츠 예산 자동 조정' 위임(steadyExec) // 5.6.0: 해마다 1월에 모터스포츠 계획(투어링만 / 나갈 수 있는 모든 급 / 모든 급이되 연 예산 합이 경고선(현금의 warnShare) 안)을 전력 단계로(allWarn은 넘으면 비싼 급부터 낮춤), 출전 차는 평론이 가장 높은 차. 우승 기념 한정판은 자동 승인(규칙대로)
  world2?: boolean; // 5.5.0: world와 함께. 현지 공장(지난달 수출이 다음 등급 생산의 60% 이상이고 아끼는 관세·운송비가 유지비보다 클 때), 해외 담당 임원(steadyExec), 무역 협정 자동 승인(규칙대로)
  world?: boolean; // 4.0.0: 조건이 되면 해외 권역에 진출(싼 곳부터, 자동 수출·자동 가격 그대로)하고, 판매가 상한에 가까우면 판매 법인에 투자(선택, 기존 균형 봇은 쓰지 않는다)
  elite?: boolean; // 4.1.0: 직속 전담팀을 채우고(지난 1년 흑자·현금 여유) 쉬는 전담팀으로 풀체인지·새 차종을 만든다(선택, 기존 균형 봇은 쓰지 않는다)
  seg2?: boolean; // 7.7.0 측정용: 새 차종·풀체인지에 보조 겨냥 고객층을 둔다(이 차급에서 궁합 × 손님 비중이 겨냥 고객층 다음으로 큰 층). 빼면 보조 없음(7.6.0과 같은 결과)
  subs?: boolean; // 3.0.0: 돈이 남으면 자회사를 세우고 투자(선택, 기존 균형 봇은 쓰지 않는다) // 1.0.0 옵션: 고객층에 맞는 것 / 넣지 않음 / 안 맞는 것(측정용) // 1.0.0 동력: 어림 이익이 큰 것 / 늘 가솔린(전환이 늦은 경우) / 쓸 수 있는 가장 새 동력(너무 이른 경우)
}
const STEADY: SteadyOptions = {
  budget: 'normal', designWeeks: config.dev.designWeeks[1], marketing: 1, launchDefects: 5, maxTestWeeks: 28, // 0.4.2: 시험 속도가 약 2.3배 느려져 12 → 28주
   faceliftMonths: 36, changeMonths: 78, successor: 'fullchange', // 0.4.2: 3년 리프트, 6.5년 풀체인지(8.4 의도한 흐름, 개발이 약 1년이 되어 30·60 → 36·78)
  manage: true, expand: true, gouge: false, research: true,
  sloppy: false, faceliftShare: 1, manageEvery: 1, expandRatio: config.bots.expandRatio, borrowShare: 0, priceMult: 1, best: false, rescue: false, ptPick: 'auto', optPick: 'fit',
};
const B = config.bots;

/** 신중(8.4 의도한 흐름): 보통 예산·중간 설계 기간, 36개월 페이스리프트, 78개월 풀체인지. 경영: 정원까지 채용·쉬는 직원 교육, 여유 현금으로 본사 승급,
 *  주문이 한도의 1.3배를 3개월 넘으면 공장 증설, 생산 라인이 늘면 차종을 늘린다(쓸 수 있는 차체 수까지) */
export function steady(opts: Partial<SteadyOptions> = {}): Bot {
  const o = { ...STEADY, ...opts };
  return { // 봇은 기억을 두지 않는다(저장 → 불러오기 뒤 새 봇으로 이어도 같은 결과)
    name: 'steady',
    step(g) {
      if (o.borrowShare > 0 && g.state.cash < 0) { const room = loanLimit(g.state) * o.borrowShare - g.state.loan.balance; if (room >= 1) g.command({ type: 'borrow', amount: Math.floor(Math.min(room, -g.state.cash + fixedCost(g.state) * 2)) }); }
      if (o.autoDecide) { if ((g.state.autoDecide?.on.length ?? 0) < autoKinds(g.state).length) g.command({ type: 'setAutoDecide', kind: 'all', on: true }); }
      else for (const pc of [...g.state.events.pending]) g.command({ type: 'resolveEvent', eventId: pc.id, choice: pc.nm && o.nemesis === 'active' ? nemActive(g.state, pc) : pc.cr && o.crisis === 'active' ? 0 : pc.cr && o.crisis === 'passive' ? pc.cr.costs.length - 1 : RANDOM_DEFAULT(pc.eventId) }); // 사건은 기본 선택으로 바로 답한다(6.1.0 위기는 봇 성향대로)
      if (o.crisis === 'active' && g.state.crisis && g.state.crisis.mode !== 'off' && (g.state.crisis.prep?.length ?? 0) < 3) for (const prep of ['quality', 'supply', 'team'] as const) g.command({ type: 'setCrisisPrep', prep, on: true });
      researchRequired(g); // 0.4.2: 규제 예고가 나오면 의무 장비 기술부터(연구를 안 하는 봇도, 안 하면 개발이 막힌다)
      launchReady(g, o);
      if (o.elite) startElite(g, o); // 4.1.0
      startProjects(g, o);
      const turn = monthOf(g.state.week) % o.manageEvery === 0; // 서툰 플레이는 가끔만 챙긴다
      if (turn) hireBest(g);
      if (o.research && turn) research(g, o.sloppy);
      if (o.rescue) rescue(g);
      if (o.subs && g.state.week % config.time.weeksPerMonth === 0) { manageSubs(g, o.lux === 'none'); if (o.lux === 'rare' || o.lux === 'mass') manageLux(g, o.lux); if (o.lux575 && (o.lux === 'rare' || o.lux === 'mass')) manageLux575(g, o.lux); if (o.subDirect) manageSubsDirect(g); }
      if (o.rivalry && g.state.week % config.time.weeksPerMonth === 0) manageRivalry(g);
      if (o.coop === 'direct' && g.state.week % config.time.weeksPerMonth === 0) for (const c of coopPlan(g.state)) g.command(c); // 7.12.0
      if (o.world && g.state.week % config.time.weeksPerMonth === 0) { manageWorld(g, o.corpMax ?? 3); if (o.world2) manageWorld2(g, (o.facMax ?? 7) >= 8, o.jv); }
      if (o.elite && g.state.week % config.time.weeksPerMonth === 0) manageElite(g);
      if (o.motor && g.state.week % config.time.weeksPerMonth === 0) manageMotor(g, o.motor, !!o.motorElite);
      if (o.future && o.future !== 'delegate' && g.state.week % config.time.weeksPerMonth === 0) manageFuture(g, o.future);
      if (o.special && g.state.week % config.time.weeksPerMonth === 0) manageSpecial(g, o.special);
      if (o.mobility && o.mobility !== 'delegate' && g.state.week % config.time.weeksPerMonth === 0) manageMobility(g, o.mobility);
      if (o.land === 'build' && g.state.week % config.time.weeksPerMonth === 0) manageLand(g);
      if (g.state.week % config.time.weeksPerMonth === 0) monthly(g, o); // 달 첫 주(전달 결산을 본 뒤, 개발 배치 다음에: 쉬는 직원만 교육)
    },
  };
}
/** 서툰 플레이(0.4.1, 처음 하는 사람 흉내): 방향 대충, 화면 결함 10개쯤에서 출시, 가격 기준가·광고 1, 페이스리프트는 절반만, 풀체인지 7~8년,
 *  채용·교육·연구(값싼 것)는 6개월에 한 번, 공장 증설은 주문이 한도의 2배를 넘은 뒤, 현금이 음수면 대출 한도의 절반까지 빌린다 */
export const novice = (opts: Partial<SteadyOptions> = {}): Bot => ({
  ...steady({ sloppy: true, launchDefects: B.novice.launchDefects, faceliftShare: 0.5, changeMonths: B.novice.changeMonths, manageEvery: B.novice.manageEvery, expandRatio: B.novice.expandRatio, borrowShare: 0.5, ...opts }), name: 'novice',
});
/** 더 서툰 플레이(0.4.1, 쉬움 난이도 점검용): 시험 5주만 하고 출시(결함이 많이 남음, 0.4.2 시간 척도 전의 2주와 같은 양), 가격은 기준가의 110%, 광고 0,
 *  페이스리프트·연구·채용·교육·본사·공장 투자 안 함, 풀체인지는 10년에 한 번, 현금이 음수면 대출 한도 끝까지 빌린다 */
export const clumsy = (opts: Partial<SteadyOptions> = {}): Bot => ({
  ...steady({ sloppy: true, launchDefects: Infinity, maxTestWeeks: B.clumsy.testWeeks, priceMult: B.clumsy.priceMult, marketing: 0, faceliftMonths: Infinity, changeMonths: B.clumsy.changeMonths, research: false, manage: false, borrowShare: 1, ...opts }), name: 'clumsy',
});
/** 리프트 안 함(16장): 신중과 같은 주기, 페이스리프트만 없다 */
export const noFacelift = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ faceliftMonths: Infinity, changeMonths: STEADY.changeMonths, ...opts }), name: 'noFacelift' });
/** 새 이름만: 페이스리프트·풀체인지 없이 신중과 같은 주기로 매번 새 차종(전 세대를 단종하고 라인이 비면 출시) */
export const newNameOnly = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ faceliftMonths: Infinity, changeMonths: STEADY.changeMonths, successor: 'newName', ...opts }), name: 'newNameOnly' });
/** 가격 올리기: 신중과 같되 주문이 밀리면 매달 가격 +5%, 남으면 −5% */
export const gouger = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ gouge: true, ...opts }), name: 'gouger' });
/** 확장 안 함: 신중과 같되 본사·공장을 키우지 않는다 */
export const noExpand = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ expand: false, ...opts }), name: 'noExpand' });
/** 연구 안 함: 신중과 같되 연구를 전혀 하지 않는다(소형 세단·가솔린 3단계·옵션 없음으로만) */
export const noResearch = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ research: false, ...opts }), name: 'noResearch' });

/** 임원을 쓰는 신중(0.7.0 균형 점검): 신중과 같고, 달 첫 주마다 위임이 있는 빈 임원 자리(인사·생산·연구소장)를 채운다(위임을 켤 수 있는 직원이 있으면 임명, 없으면 공고를 내 가장 나은 후보를 채용),
 *  켤 수 있는 위임을 모두 켜고, 교체 고용 제안은 승인한다. 그 밖의 제안(보고)은 읽기만 한다 */
export const steadyExec = (opts: Partial<SteadyOptions> = {}): Bot => {
  const base = steady(opts), order: ExecRole[] = [...EXEC_ORDER, ...(opts.world2 ? ['world' as const] : []), ...(opts.motor === 'delegate' ? ['market' as const] : []), ...(opts.special === 'delegate' || opts.mobility === 'delegate' || opts.land === 'delegate' || opts.unveil === 'delegate' || opts.unveil === 'seat' || opts.nemesis === 'delegate' || opts.coop === 'delegate' ? ['product' as const] : []), ...(opts.crisis === 'delegate' ? ['finance' as const] : [])]; // 6.1.0 위기 자동 대응 // 5.5.0 2부 봇은 해외 담당도 채운다
  return { name: 'steadyExec', step(g) { base.step(g); if (g.state.week % config.time.weeksPerMonth === 0) manageExecs(g, order, opts.future === 'delegate', opts.special === 'delegate', opts.mobility === 'delegate', opts.land === 'delegate', opts.unveil === 'delegate', opts.nemesis === 'delegate', opts.coop === 'delegate'); } }; // 5.8.0 미래 기술 위임은 future: 'delegate'일 때만 켠다(기존 봇 결과 그대로)
};
const EXEC_ORDER: ExecRole[] = ['hr', 'production', 'research']; // 봇은 제안을 읽지 않으므로 위임이 있는 자리만 채운다
function manageExecs(g: Game, order = EXEC_ORDER, future = false, special = true, mobility = false, land = false, unveil = false, nem = false, coop = false): void {
  const s = g.state, X = config.exec;
  for (const role of order) {
    const yearProfit = s.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.profit, 0);
    if (Object.keys(s.execs?.seats ?? {}).length >= seatsOf(s) || s.cash < fixedCost(s) * B.execCashMonths || yearProfit <= 0) break; // 지난 1년 흑자이고 현금에 여유가 있을 때만(창업 초기에 가장 나은 직원을 개발에서 빼 무너지지 않게)
    if (s.execs?.seats[role]) continue;
    const inside = regularStaff(s).filter((x) => x.projectId === null && execSkill(role, x) >= X.delegateSkill).sort((a, b) => execSkill(role, b) - execSkill(role, a) || a.id - b.id)[0];
    if (inside) { g.command({ type: 'appointExec', role, staffId: inside.id }); continue; }
    if (s.cash < X.postCost + fixedCost(s) * B.reserveMonths || !g.command({ type: 'postExecJob', role }).ok) break;
    const best = (s.execs?.candidates ?? []).filter((c) => c.role === role).sort((a, b) => b.skill - a.skill || a.id - b.id)[0];
    if (best) g.command({ type: 'hireExec', role, candidateId: best.id });
  }
  for (const role of order) if (s.execs?.seats[role]) for (const d of DELEGATIONS[role]) if ((future || d.key !== 'autoFuture') && (special || d.key !== 'autoSpecial') && (mobility || d.key !== 'autoMobility') && (land || d.key !== 'autoLandmark') && (unveil || d.key !== 'autoUnveil') && (nem || d.key !== 'autoNemesis') && (coop || d.key !== 'autoCoop') && (role !== 'finance' || d.key === 'autoCrisis') && !s.execs.delegations[role]?.includes(d.key)) g.command({ type: 'setDelegation', role, key: d.key, on: true });
  for (const r of s.execs?.replacements ?? []) if (r.status === 'proposed') g.command({ type: 'approveReplacement', id: r.id });
}

/** 최고 이익 가격 정책을 쓰는 신중(0.10.0 균형 기준선 측정용) */
export const steadyBest = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ best: true, ...opts }), name: 'steadyBest' });
/** 최고 이익 가격 + 임원을 쓰는 신중(0.10.0 균형 기준선 측정용) */
export const steadyBestExec = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steadyExec({ best: true, ...opts }), name: 'steadyBestExec' });
/** 수습 수단을 쓰는 신중(0.10.0 균형 점검) */
export const steadyRescue = (opts: Partial<SteadyOptions> = {}): Bot => ({ ...steady({ rescue: true, ...opts }), name: 'steadyRescue' });
/** 수습: 평론이 혹평 쪽(rescue.reviewMax 이하)인 차에 긴급 개선(현금이 비용 + 여유분 이상, 개발팀이 비어 있을 때). 혹평 차의 후속 풀체인지를 개발 중이면 가격 인하 판매 */
function rescue(g: Game): void {
  const s = g.state, reserve = fixedCost(s) * B.reserveMonths;
  for (const x of sellingGens(s).filter((y) => y.status === 'onSale')) {
    const r = rescueOptions(s, x.id);
    if (!r || r.target || x.reviewAvg > config.rescue.reviewMax) continue; // 혹평(평론 reviewMax 이하) 차에만
    if (r.fix.ok && s.cash >= r.fix.cost + reserve) { g.command({ type: 'quickFix', generationId: x.id }); continue; }
    const np = s.nameplates.find((n) => n.generations.includes(x))!;
    if (r.clearance.ok && x.reviewAvg <= config.rescue.reviewMax && s.projects.some((p) => p.kind === 'fullchange' && p.targetId === np.id)) g.command({ type: 'clearance', generationId: x.id });
  }
}

/** 3.0.0 자회사(선택): 지난 1년 흑자이고 설립비 + 고정비 cashMonths개월 치가 있으면 고급 → 보급형 → 부품 → 금융 순으로 한 달에 하나 세운다(전략은 기본값: 브랜드 성장·사업 안정).
 *  해마다 1월에 남는 현금(keepCash와 고정비 cashMonths개월 치를 넘는 몫)의 investShare를 본사 투자가 가장 적은(설립비 대비) 브랜드 자회사에 넣는다 */
function manageSubs(g: Game, noPremium = false): void {
  const s = g.state, BS = B.subs, floor = fixedCost(s) * BS.cashMonths;
  if (s.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.profit, 0) <= 0) return;
  for (const kind of SUB_KINDS) if (!(noPremium && kind === 'premium') && !foundError(s, kind) && s.cash >= config.subs.kinds[kind].cost + floor) { g.command({ type: 'foundSubsidiary', kind }); break; }
  const spare = Math.floor((s.cash - Math.max(BS.keepCash, floor)) * BS.investShare);
  if (spare <= 0 || monthOf(s.week) % config.time.monthsPerYear !== 0) return;
  const to = (s.subs ?? []).filter((x) => x.kind === 'premium' || x.kind === 'value').sort((a, b) => a.total.invested / config.subs.kinds[a.kind].cost - b.total.invested / config.subs.kinds[b.kind].cost || a.id - b.id)[0];
  if (to) g.command({ type: 'investSub', subId: to.id, amount: spare });
}
/** 5.7.0 고급 브랜드 봇(측정용, 해마다 1월): rare 귀하게 팔기, mass 많이 팔기 */
function manageLux(g: Game, how: 'rare' | 'mass'): void {
  const s = g.state;
  if (monthOf(s.week) % config.time.monthsPerYear !== 0) return;
  for (const sub of [...(s.subs ?? [])].filter((x) => x.lux).sort((a, b) => a.id - b.id)) {
    const x = sub.lux!, dem = sub.months.slice(-12).reduce((a, y) => a + y.demand, 0);
    if (how === 'mass') {
      if (x.disc !== 2) g.command({ type: 'setLux', subId: sub.id, key: 'disc', value: 2 });
      if (sub.share !== 2) g.command({ type: 'setSubShare', subId: sub.id, share: 2 });
      continue;
    }
    if (sub.share === 2) g.command({ type: 'setSubShare', subId: sub.id, share: 1 });
    if (!x.ident && sub.models.length) { const id = Q_autoIdent(sub); if (id) g.command({ type: 'setLux', subId: sub.id, key: 'ident', value: id }); }
    if (dem > 0) g.command({ type: 'setLux', subId: sub.id, key: 'cap', value: Math.max(config.lux.auto.capStep, Math.round(dem * 0.75 / 100) * 100) });
    g.command({ type: 'setLux', subId: sub.id, key: 'price', value: Math.min(105, config.lux.priceMax[x.tier]) });
    for (const md of sub.models) if ((md.platNext ?? md.plat ?? 'hq') !== 'own' && md.car?.how !== 'badge') g.command({ type: 'setLuxPlatform', subId: sub.id, body: md.body, platform: 'own' });
  }
}
/** 5.7.5 2부 요소를 모두 직접 쓰는 봇(측정용, 달마다): 처음에 디자인 언어(목록 첫 전조등·그릴·첫 색)·글자 + 숫자 이름·라인업 자리(기함 = 평론 최고, 입문 = 가장 싼 차급, 나머지 주력)·마케팅(rare 1·3·2·1, mass 2·2·1·2).
 *  전용 조직은 본사 현금이 건설비 + 고정비 reserveMonths개월 치 이상이고 지난 1년 흑자면 스튜디오 → 개발 센터 순으로 한 달에 한 등급. 수석 디자이너는 개발 중이 아닌 디자이너 중 능력이 가운데인 사람.
 *  특별판·연식 변경은 직접 지시(기함에 특별판이 되면, 세대 나이가 주기의 절반·3/4이면 연식 변경) */
function manageLux575(g: Game, how: 'rare' | 'mass'): void {
  const s = g.state, L = config.lux, m = monthOf(s.week);
  for (const sub of [...(s.subs ?? [])].filter((x) => x.lux).sort((a, b) => a.id - b.id)) {
    const x = sub.lux!;
    if (!x.look) g.command({ type: 'setLux', subId: sub.id, key: 'look', value: { lamp: L.look.lamps[0], grille: L.look.grilles[0], color: L.look.colors[0][1] } });
    if (x.naming !== 'alnum') g.command({ type: 'setLux', subId: sub.id, key: 'naming', value: 'alnum' });
    if (x.prod !== 'manual') g.command({ type: 'setLux', subId: sub.id, key: 'prod', value: 'manual' });
    (how === 'rare' ? [1, 3, 2, 1] : [2, 2, 1, 2]).forEach((v, i) => { if (x.mkt[i] !== v) g.command({ type: 'setLux', subId: sub.id, key: `mkt${i}` as 'mkt0', value: v }); });
    if (sub.models.length >= 3) {
      const byCritic = [...sub.models].sort((a, b) => Q_luxCritic(b) - Q_luxCritic(a) || (a.body < b.body ? -1 : 1)), flag = byCritic[0];
      const cheap = sub.models.filter((md) => md !== flag).sort((a, b) => bodyById(a.body).basePrice - bodyById(b.body).basePrice || (a.body < b.body ? -1 : 1))[0];
      if (x.flag !== flag.body) g.command({ type: 'setLuxRung', subId: sub.id, body: flag.body, rung: 2 });
      for (const md of sub.models) if (md !== flag) { const r = md === cheap ? 0 : 1; if (x.rung[md.body] !== r) g.command({ type: 'setLuxRung', subId: sub.id, body: md.body, rung: r }); }
    }
    const yp = s.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.profit, 0), room = s.cash - fixedCost(s) * B.reserveMonths;
    const next = (['studio', 'center'] as const).find((k) => x.org[k] < L.org.cost.length && room >= L.org.cost[x.org[k]]);
    if (yp > 0 && next) g.command({ type: 'luxOrg', subId: sub.id, org: next });
    if (x.org.studio && !x.chief) { const ds = s.staff.filter((y) => y.role === 'designer' && y.projectId === null).sort((a, b) => b.ability - a.ability || a.id - b.id), d = ds[Math.floor(ds.length / 2)]; if (d) g.command({ type: 'luxChief', subId: sub.id, staffId: d.id }); } // 쉬는 디자이너 중 가운데 능력(본사 최고 인력은 남긴다)
    const f = sub.models.find((md) => md.body === x.flag);
    if (f) g.command({ type: 'luxSpecial', subId: sub.id, body: f.body });
    for (const md of sub.models) { const k = md.myN ?? 0; if (k < L.year.max && m - md.start >= md.cycle * L.year.at[k]) g.command({ type: 'luxYear', subId: sub.id, body: md.body }); }
  }
}
/** 3.5.0 경쟁 2부 봇(선택, 달 첫 주): 지난 1년 흑자일 때만. 경쟁사 인재는 같은 직무 최고 능력보다 높으면 영입, 기술 제휴는 사 올 기술이 가장 많은 곳과 맺고 가장 싼 기술을 한 달에 하나 산다,
 *  브랜드 자회사는 상장할 수 있으면 다음 단계 지분까지 판다, 인수는 가장 싼 경쟁사를 값 + 고정비 acquireMonths개월 치가 있을 때. 여유 현금 기준은 config.bots.rivalry */
/** 4.0.0 수출 봇: 진출비가 싼 권역부터, 현금이 진출비 + 고정비 reserveMonths개월 치를 넘으면 진출. 진출한 권역의 지난달 판매가 판매 상한의 worldFill 이상이고
 *  지난달 권역 이익이 흑자면 판매 법인 다음 등급에 투자(같은 현금 기준). 수출 목록·권역 가격은 자동에 맡긴다 */
function manageWorld(g: Game, corpMax: number): void {
  const s = g.state, reserve = fixedCost(s) * B.reserveMonths, m = monthOf(s.week);
  for (const r of [...REGIONS].sort((a, b) => a.entry - b.entry || (a.id < b.id ? -1 : 1))) {
    const open = regionOf(s, r.id), x2 = config.world.p2.on, high = x2 && highTariff(s, r.id);
    if (!open) { // 7.11.0 관세가 높은 권역은 합작 법인으로 들어간다
      if (high) { if (!jvError(s, r.id) && s.cash >= jvCost(s, r.id) + reserve) g.command({ type: 'formJV', region: r.id }); continue; }
      if (!openError(s, r.id) && s.cash >= entryCost(s, r.id) + reserve) g.command({ type: 'openRegion', region: r.id }); continue;
    }
    if (high && !isLocal(open) && !open.plant?.build && open.office < 2 && !jvError(s, r.id) && s.cash >= jvCost(s, r.id) + reserve) { g.command({ type: 'formJV', region: r.id }); continue; } // 7.11.0 수출로 남지 않던 권역을 합작으로
    if (open.office < corpMax && !officeError(s, r.id) && s.cash >= officePay(s, r.id, open.office + 1) + reserve && open.profit > 0 && open.sold >= regionCap(s, open, m) * B.worldFill && (!x2 || open.office < 1 || officeBest(s, r.id) > open.office)) g.command({ type: 'investOffice', region: r.id }); // 7.11.0 이득인 등급까지만
  }
}
/** 5.5.0 2부 봇: 무역 협정은 자동 승인(규칙대로: 아끼는 관세가 로비 비용보다 크면 로비), 현지 공장은 다음 등급이 지난달 수출의 60% 이상을 맡고 아끼는 관세·운송비가 유지비보다 크면 짓는다 */
function manageWorld2(g: Game, fac8: boolean, jv?: 'keep' | 'buy'): void {
  const s = g.state, reserve = fixedCost(s) * B.reserveMonths;
  if (s.world && !s.autoDecide?.on.includes('tradeDeal')) g.command({ type: 'setAutoDecide', kind: 'tradeDeal', on: true });
  for (const r of [...(s.world?.regions ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const lv = plantLevel(r) + 1;
    if (lv >= 4 && !fac8) continue;
    if (plantError(s, r.id) || s.cash < plantCost(r.id, lv) + reserve || r.sold - (r.plant?.made ?? 0) < plantCapOf(lv) * 0.6) continue;
    if (plantSaveEstimate(s, r.id, lv) > plantUpkeep(r.id, lv)) g.command({ type: 'buildPlant', region: r.id });
  }
  if (config.world.p2.on) manageWorld3(g, reserve, jv);
}
/** 7.11.0 봇: 합작 지분 인수(값이 최근 12개월 상대 몫 × botYears 이하), 현지 연구소(늘어나는 이익 × payback개월이 투자비보다 클 때, 운영비를 두 배로 남기고), 현지 전략 모델(늘어나는 이익 × 48개월이 개발비의 2배 이상, 한 달 한 대) */
function manageWorld3(g: Game, reserve: number, jv?: 'keep' | 'buy'): void {
  const s = g.state, X = config.world.p2;
  for (const r of [...(s.world?.regions ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (r.jv && jv !== 'keep') { const p = jvPrice(s, r); if (s.cash >= p + reserve && (jv === 'buy' || p <= jvTake12(s, r.id) * X.jv.botYears)) g.command({ type: 'buyoutJV', region: r.id }); } // 7.12.0 측정: keep = 끝까지 합작, buy = 살 수 있으면 바로
    const lv = labLevel(r) + 1;
    if (lv <= X.lab.cost.length && !localLabError(s, r.id) && s.cash >= labCost(r.id, lv) + reserve * 2 && labGain(s, r) * X.payback > labCost(r.id, lv)) g.command({ type: 'investLab', region: r.id });
  }
  const cands = (s.world?.regions ?? []).flatMap((r) => s.nameplates.flatMap((n) => n.generations).filter((x) => x.world?.[r.id]?.on && !lmError(s, x, r.id)).map((x) => ({ x, r, v: lmGain(s, x, r.id) * 48 - lmCost(x) * 2 })))
    .filter((c) => c.v > 0 && s.cash >= lmCost(c.x) + reserve).sort((a, b) => b.v - a.v || a.x.id - b.x.id || (a.r.id < b.r.id ? -1 : 1));
  if (cands.length) g.command({ type: 'startLocalModel', generationId: cands[0].x.id, region: cands[0].r.id });
}
/** 5.6.0 모터스포츠 봇: 1월마다 나갈 수 있는 급(touring: 투어링만)을 전력 단계로. 출전 차는 평론이 가장 높은 차(motorSeriesError·carChoices 기준) */
function manageMotor(g: Game, which: 'touring' | 'all' | 'allWarn' | 'delegate', elite: boolean): void {
  const s = g.state, MS = config.motorsport;
  if (!s.autoDecide?.on.includes('motorLimited') && s.motor) g.command({ type: 'setAutoDecide', kind: 'motorLimited', on: true });
  if (which === 'delegate') { if (!s.motor && s.execs?.seats.market) motorState(s); return; } // 위임은 2월 결산에 임원이 정한다(motor 상태가 있어야 한정판 자동 승인을 켠다)
  if (monthOf(s.week) % config.time.monthsPerYear !== 0) return;
  const steps: Record<string, number> = {};
  for (const x of SERIES) if ((which !== 'touring' || x.id === 'touring') && !seriesError(s, x.id)) steps[x.id] = MS.stepPts.length - 1;
  const total = () => Object.entries(steps).reduce((a, [id, k]) => a + budgetOf(s, SERIES.find((x) => x.id === id)!, k), 0);
  while (which === 'allWarn' && Object.keys(steps).length && total() > Math.max(0, s.cash) * MS.warnShare) { // 경고선 안으로: 가장 비싼 급부터 한 단계씩, 0단계로도 넘으면 그 급은 쉰다
    const id = Object.keys(steps).sort((a, b) => budgetOf(s, SERIES.find((x) => x.id === b)!, steps[b]) - budgetOf(s, SERIES.find((x) => x.id === a)!, steps[a]))[0];
    if (steps[id] > 0) steps[id]--; else delete steps[id];
  }
  for (const x of SERIES) {
    if (steps[x.id] === undefined) { if (s.motor?.plan[x.id]) g.command({ type: 'setMotor', series: x.id, step: null }); continue; }
    const c = carChoices(s, x.id)[0];
    g.command({ type: 'setMotor', series: x.id, step: steps[x.id], ...(c ? { car: c.nameplate } : {}) });
  }
  const top = Object.keys(steps).sort((a, b) => budgetOf(s, SERIES.find((x) => x.id === b)!, steps[b]) - budgetOf(s, SERIES.find((x) => x.id === a)!, steps[a]))[0];
  if (elite && top && eliteMembers(s).length) g.command({ type: 'setMotor', series: top, step: steps[top], elite: true });
}
/** 5.8.0 미래 기술 봇: 열린 과제를 low = 낮음, full·boost = 전력으로(현금 보호가 낮추면 다음 달 다시 올린다). boost는 연구소·전담팀·공동 개발도 */
function manageFuture(g: Game, mode: 'low' | 'full' | 'boost'): void {
  const s = g.state, F = config.future, want = mode === 'low' ? 0 : F.levels.length - 1;
  const open = FUTURE.filter((d) => !futureOpenError(s, d.id) && (s.future?.p[d.id]?.stage ?? 0) < d.stages.length);
  for (const d of open) if (s.future?.p[d.id]?.lv !== want) g.command({ type: 'setFuture', project: d.id, level: want });
  if (mode !== 'boost' || !open.length) return;
  for (const d of open) if (s.rivalry?.alliances.length && !s.future?.p[d.id]?.joint) g.command({ type: 'setFutureJoint', project: d.id, on: true });
  const L = F.lab.levels[s.future?.lab ?? 0];
  if (L && !labError(s) && s.cash >= L.cost + fixedCost(s) * 12) g.command({ type: 'buildFutureLab' });
  if (!s.future?.elite && eliteMembers(s).length && !eliteBusy(s)) { const big = [...open].sort((a, b) => eta(s, b.id, 0).left - eta(s, a.id, 0).left)[0]; g.command({ type: 'setFutureElite', project: big.id }); }
}
/** 5.9.0 특별한 차 봇(측정용) */
function manageSpecial(g: Game, mode: 'concept' | 'all' | 'delegate'): void {
  const s = g.state, m = monthOf(s.week), sp = s.special;
  if (mode !== 'delegate') {
    const gens = sellingGens(s).filter((x) => x.status === 'onSale').sort((a, b) => a.launchMonth - b.launchMonth || a.id - b.id), body = gens[0]?.body ?? 'sedanS';
    const theme = Object.values(s.future?.p ?? {}).some((p) => p.stage > 0) ? 'tech' as const : (['future', 'brand', 'tech'] as const)[(sp?.cars.filter((c) => c.kind === 'concept').length ?? 0) % 3];
    const lastC = Math.max(-Infinity, ...(sp?.cars ?? []).filter((c) => c.kind === 'concept').map((c) => c.start));
    if (m - lastC >= 24) for (let i = 2; i >= 0; i--) if (conceptCost(s, i) <= s.cash * 0.1 && !conceptError(s, { body, theme, step: i })) { g.command({ type: 'startConcept', body, theme, step: i }); break; }
  }
  if (mode === 'concept') return;
  const brand = (s.subs ?? []).find((x) => x.lux)?.id ?? null, last = Math.max(-Infinity, ...(sp?.cars ?? []).filter((c) => c.kind === 'halo').map((c) => c.start));
  if (mode === 'all' && m - last >= 96) {
    const body = ['sports', 'coupe', 'sedanL', 'suvL'].find((b) => !haloError(s, { body: b, step: 0 }));
    if (body) for (let i = 2; i >= 0; i--) if (haloCost(s, i) <= s.cash * 0.15 && !haloError(s, { body, step: i, brand })) { g.command({ type: 'startHalo', body, step: i, brand, elite: !eliteHaloError(s) }); break; }
  }
  const L = config.special.shop.levels[sp?.shop.lv ?? 0];
  if (L && !shopError(s) && L.cost <= s.cash * 0.2) g.command({ type: 'buildSpecialShop' });
}
/** 6.3.0 모빌리티 봇: 열린 사업마다 big = 국내·판매 법인 권역에 '크게', small = 국내만 '작게'로 진출(진출비 + 운영비 24개월 치가 남을 때). 투입 차는 자동 */
function manageMobility(g: Game, mode: 'big' | 'small'): void {
  const s = g.state;
  for (const d of MOB) for (const r of mode === 'big' ? mobRegions(s) : [REGION]) {
    const c = carsFor(s, d)[0], lv = mode === 'big' ? config.mobility.sizes.length - 1 : 0;
    if (s.mob?.u[d.id]?.[r] || regionError(s, d.id, r) || !c || s.cash < entryOf(d, r) + targetOf(d, r, lv) / 2 * genPrice(s, c.gen) + fixedCost(s) * 24) continue; // 진출비 + 첫해 차 구입 어림(목표의 절반) + 운영비 24개월 치
    g.command({ type: 'mobSet', biz: d.id, region: r, size: lv });
  }
}
/** 6.4.0 랜드마크 봇: 공사 중인 곳이 없으면 지을 수 있는 것 가운데 싼 것부터, 건설비 + 운영비 24개월 치가 남을 때 */
function manageLand(g: Game): void {
  const s = g.state;
  if (landBuilding(s)) return;
  const d = [...LAND].filter((x) => !landOpenError(s, x.id)).sort((a, b) => a.cost - b.cost)[0];
  if (!d || s.cash < d.cost + fixedCost(s) * 24) return;
  const region = d.region ? landRegions(s).map((id) => s.world!.regions.find((r) => r.id === id)!).sort((a, b) => b.sold - a.sold)[0].id : undefined;
  g.command({ type: 'landBuild', id: d.id, ...(region ? { region } : {}) });
}
function manageRivalry(g: Game): void {
  const s = g.state, BR = B.rivalry, floor = fixedCost(s) * BR.cashMonths;
  if (s.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.profit, 0) <= 0) return;
  const rel = rivalRelations(s).filter((r) => !r.out);
  for (const t of rel.flatMap((r) => r.talent)) if (!t.reason && s.cash >= t.fee + floor && t.ability > Math.max(0, ...s.staff.filter((x) => x.role === t.role).map((x) => x.ability))) { g.command({ type: 'hireRivalTalent', talentId: t.id }); break; }
  const ally = rel.filter((r) => !r.alliance && !r.allianceError && s.cash >= r.allianceFee + floor).sort((a, b) => buyableTechs(s, b.id).length - buyableTechs(s, a.id).length || (a.id < b.id ? -1 : 1))[0];
  if (ally && buyableTechs(s, ally.id).length) g.command({ type: 'allyRival', rivalId: ally.id });
  const buy = rivalRelations(s).filter((r) => r.alliance).flatMap((r) => r.buyable.map((t) => ({ r: r.id, t }))).sort((a, b) => a.t.cost - b.t.cost || (a.t.id < b.t.id ? -1 : 1))[0];
  if (buy && s.cash >= buy.t.cost + floor) g.command({ type: 'buyRivalTech', rivalId: buy.r, techId: buy.t.id });
  for (const sub of [...(s.subs ?? [])].sort((a, b) => a.id - b.id)) { const step = config.rivalry.ipo.steps.find((p) => !listError(s, sub, p)); if (step !== undefined) g.command({ type: 'listSub', subId: sub.id, pct: step }); }
  const buyCo = rel.filter((r) => !r.acquire.reason && s.cash >= r.acquire.price + fixedCost(s) * BR.acquireMonths).sort((a, b) => a.acquire.price - b.acquire.price)[0];
  if (buyCo) g.command({ type: 'acquireRival', rivalId: buyCo.id });
}
/** 3.1.0 직접 운영 봇: 브랜드 자회사를 직접 운영으로 바꾸고, 달마다 자회사마다 한 대까지 빈 차급(영역 안, 상한 안)에 차를 낸다.
 *  본사가 그 차급에 판매 중인 차가 있으면 배지, 없으면 직접 기획(고객층 가중치 순으로 개발 방향 4·3·2·1·0, 고급은 가격대 높게). 개발비는 자본의 절반까지만 */
function manageSubsDirect(g: Game): void {
  const s = g.state;
  for (const sub of [...(s.subs ?? [])].filter((x) => x.kind === 'premium' || x.kind === 'value').sort((a, b) => a.id - b.id)) {
    if (!isDirect(sub)) g.command({ type: 'setSubMode', subId: sub.id, mode: 'direct' });
    const body = areaBodies(s, sub).find((b) => !slotError(s, sub, b) && !sub.models.some((x) => x.body === b));
    if (!body) continue;
    const hq = sellingGens(s).filter((x) => x.status === 'onSale' && x.body === body).sort((a, b) => b.reviewAvg - a.reviewAvg || a.id - b.id)[0];
    if (hq && badgeCost(hq).cost <= subFunds(sub) / 2) { g.command({ type: 'subBadgeModel', subId: sub.id, modelId: hq.id }); continue; }
    const seg = SEGMENTS.find((x) => x.id === (sub.segment ?? ''))!, order = [...STATS_ORDER].sort((a, b) => (seg?.w[b] ?? 0) - (seg?.w[a] ?? 0));
    const dirs = [Object.fromEntries(order.map((k, i) => [k, 4 - i])), ...Object.values(config.subs.character).map((c) => c.dir), { P: 2, E: 2, U: 2, D: 2, Q: 2 }] as Record<typeof STATS_ORDER[number], number>[];
    const base = autoSpec(s, sub, body, 'value', sub.kind === 'premium' ? 'high' : 'mid', newModelName(s, sub, body));
    let best: { spec: typeof base; critic: number; cost: number } | null = null; // 평론 기대값이 가장 높은 기획(같으면 싼 것), 개발비는 자본의 절반까지
    for (const direction of dirs) for (const budget of ['normal', 'high'] as const) for (const designWeeks of config.dev.designWeeks.slice(1)) {
      const spec = { ...base, direction: { ...direction }, budget, designWeeks }, p = subPlanPreview(s, sub, spec);
      if (!p.error && p.cost <= subFunds(sub) / 2 && (!best || p.critic > best.critic + 1e-9 || (Math.abs(p.critic - best.critic) < 1e-9 && p.cost < best.cost))) best = { spec, critic: p.critic, cost: p.cost };
    }
    if (best) g.command({ type: 'subPlanModel', subId: sub.id, ...best.spec });
  }
}
const STATS_ORDER = ['P', 'E', 'U', 'D', 'Q'] as const;

/** 7.1.0 적극 봇: 현금 여유의 절반 안인 가장 높은 단계, 없으면 건너뛰기 */
const nemActive = (s: CarState, pc: PendingChoice): number => { const x = pc.nm!; for (let i = x.costs.length - 1; i >= 0; i--) if (x.costs[i] <= Math.max(0, nemRoom(s)) * 0.5 && !nemChoiceError(s, pc, i)) return i; return x.costs.length; };
const RANDOM_DEFAULT = (eventId: string): number => RANDOM_EVENTS_BY_ID.get(eventId)!.defaultChoice;
const RANDOM_EVENTS_BY_ID = new Map(RANDOM_EVENTS.map((d) => [d.id, d]));

/** 연구 순위: 차체 해금·규제 옵션(과 그 선행) 0 → 가솔린 단계 1 → 옵션 2 → 나머지 3(값싼 것 먼저). 등장 연도 전에는 하지 않는다(할증) */
const techRank = (s: CarState, id: string): number => {
  const e = TECHS.find((t) => t.id === id)!.effects, req = regulatedOptions(s, true);
  const leadsToReq = TECHS.some((t) => t.pre.includes(id) && t.effects.some((x) => x.type === 'option' && req.includes(x.id)));
  return e.some((x) => x.type === 'body' || (x.type === 'option' && req.includes(x.id))) || leadsToReq ? 0 : e.some((x) => x.type === 'ptLevel' || x.type === 'powertrain' || x.type === 'evCostCut') ? 1 : e.some((x) => x.type === 'option') ? 2 : 3; // 1.0.0: 동력 단계·하이브리드·전기·배터리도 가솔린 단계와 같은 순위(전에는 가솔린만)
};
/** 예고·시행된 규제의 의무 장비를 여는 기술(과 선행)을 현금이 되는 대로 시작한다 */
function researchRequired(g: Game): void {
  const s = g.state, need = new Set<string>();
  const add = (id: string) => { if (need.has(id) || s.research.done.includes(id)) return; need.add(id); for (const q of TECHS.find((t) => t.id === id)!.pre) add(q); };
  for (const o of regulatedOptions(s, true)) { const t = optionTech(o); if (t) add(t.id); }
  for (const t of TECHS.filter((x) => need.has(x.id) && !researchError(s, x.id))) g.command({ type: 'startResearch', techId: t.id });
}
function research(g: Game, cheapOnly = false): void {
  const s = g.state, y = yearOf(s.week), reserve = fixedCost(s) * B.reserveMonths;
  const cands = TECHS.filter((t) => t.year <= y && !researchError(s, t.id) && s.cash >= researchCost(s, t).money + reserve && (!cheapOnly || researchCost(s, t).money <= s.cash * B.novice.cheapShare))
    .sort((a, b) => (cheapOnly ? 0 : techRank(s, a.id) - techRank(s, b.id)) || researchCost(s, a).money - researchCost(s, b).money || (a.id < b.id ? -1 : 1));
  if (cands.length) g.command({ type: 'startResearch', techId: cands[0].id });
}
/** 규제 옵션(발표된 국내 규제, 유예 중 포함). early: 예고 뉴스가 나온 것까지 */
const regulatedOptions = (s: CarState, early = false): string[] => {
  const m = monthOf(s.week) + (early ? config.events.warnMonths : 0);
  const X = config.world.p2, reg = X.on ? (s.world?.regions ?? []).flatMap((r) => (X.reg.list[r.id] ?? []).filter((x) => (x.year - config.time.startYear) * config.time.monthsPerYear + x.month - 1 - X.reg.notice * config.time.monthsPerYear <= m).flatMap((x) => x.options ?? [])) : []; // 7.11.0 진출한 권역의 예고된 규제 장비
  return [...eraTimeline(s.seed).filter((sp) => m >= sp.start).flatMap((sp) => sp.def.effects.flatMap((e) => (e.type === 'regulation' && e.region === REGION ? e.options ?? [] : []))), ...reg];
};
/** 장비 고르기(1.1.0): fit은 추천 구성(recommendedEquip), none은 넣지 않음, misfit은 값이 원가보다 작은(안 맞는) 장비를 기본 장비로(측정용).
 *  어느 쪽이든 예고·시행된 규제 장비는 기본 장비. keep을 주면(페이스리프트, fit이 아닐 때) 그 구성에 규제 장비만 더한다 */
function pickEquip(s: CarState, body: string, segment: string, powertrain: string, pick: SteadyOptions['optPick'], keep?: Equip): Equip {
  const have = new Set(optionsAt(s).map((o) => o.id)), out: Equip = pick === 'fit' ? recommendedEquip(s, body, segment, powertrain) : keep ? { ...keep } : {};
  if (pick === 'misfit' && !keep) for (const o of optionsAt(s)) if (optionValue(o.id, segment) <= o.cost) out[o.id] = 'std';
  for (const o of regulatedOptions(s)) if (have.has(o)) out[o] = 'std';
  return out;
}

const fixedCost = (s: CarState) => monthlyFixed(s); // 직원·임원 월급 + 유지비(임원이 없으면 0.7.0 전과 같다)

/** 달마다: 가격(gouge), 공장 증설, 본사 승급, 채용, 교육 */
function monthly(g: Game, o: SteadyOptions): void {
  const s = g.state, reserve = fixedCost(s) * B.reserveMonths;
  const gens = sellingGens(s).filter((x) => x.status === 'onSale');
  if (o.best) for (const x of gens) if (!x.pricePolicy && !x.clearance) g.command({ type: 'setPricePolicy', generationId: x.id, policy: { kind: 'best' } });
  if (o.gouge) for (const x of gens) {
    const ed = currentEdition(x), base = genBasePrice(s, x);
    const price = x.lostSales >= 1 ? Math.min(base * config.price.max, ed.price * (1 + B.gougeStep)) : Math.max(base, ed.price * (1 - B.gougeStep));
    if (Math.round(price) !== ed.price) g.command({ type: 'setPrice', generationId: x.id, price: Math.round(price) });
  }
  if (!o.manage || monthOf(s.week) % o.manageEvery !== 0) return;
  // 주문이 밀린 지 3개월: 지난 3개월 모두 한도까지 팔았고(장부 판매 ≥ 한도의 97%), 지난달 주문이 한도의 1.3배 이상
  // 1.0.0: 최고 이익 가격을 쓰면 값을 올려 주문을 한도에 맞추므로, 증설 판단은 기준가에 팔 때의 주문으로 한다(전에는 값을 올린 뒤의 주문이라 공장을 늦게 키워 기준가 판매 봇보다 뒤졌다)
  const m = monthOf(s.week), cars = gens.map((x) => toSaleCar(x, m));
  const cap = capacityOf(s), demand = gens.reduce((a, x, i) => a + (o.best && x.pricePolicy ? monthlyDemand(s, { ...cars[i], price: genBasePrice(s, x) }, cars.filter((_, j) => j !== i), monthTime(m)) + Object.values(x.world ?? {}).reduce((b, w) => b + (w.on ? w.demand - (w.loc ?? 0) : 0), 0) : x.lastDemand), 0), last = s.ledger.slice(-B.expandMonths);
  // 5.5.0 수출 봇: 국내 공장이 만든 수출도 센다(장부 sold는 국내 판매만이라, 수출이 많으면 한도까지 만들어도 '밀림'으로 보지 않아 증설이 막혔다). 현지 공장 몫은 뺀다
  const madeOf = (e: (typeof last)[number]) => e.sold + (o.world ? Object.values(e.world ?? {}).reduce((a, x) => a + x.sold, 0) - (s.world?.regions ?? []).reduce((a, r) => a + (r.plant?.made ?? 0), 0) : 0);
  const backlogged = demand >= cap * o.expandRatio && last.length === B.expandMonths && last.every((e) => madeOf(e) >= cap * B.boundShare);
  if (o.expand) {
    const nf = s.factory.level >= (o.facMax ?? 7) ? undefined : config.factory.levels[s.factory.level];
    const top = s.factory.level + 1 >= B.fillFrom; // 1.0.0: 5등급부터(전에는 마지막 등급만). 0.4.2: 마지막 등급(월 유지비 240억)은 그 한도의 75%를 채울 주문이 있을 때만(봇이 증설 뒤 유지비에 무너졌다)
    const want = backlogged && nf && (!top || demand >= nf.capacity * B.expandFill) && !factoryExpandError(s);
    // 1.0.0: 모자라는 건설비는 대출 한도의 expandLoan까지 빌린다(주문이 밀린 채 몇 년씩 현금을 모으지 않게). 남는 현금으로 갚는다
    const room = Math.max(0, loanLimit(s) * B.expandLoan - s.loan.balance);
    if (want && s.cash < nf.cost + reserve && s.cash + room >= nf.cost + reserve) g.command({ type: 'borrow', amount: Math.ceil(nf.cost + reserve - s.cash) });
    if (want && s.cash >= nf.cost + reserve) g.command({ type: 'expandFactory' });
    else if (s.loan.balance > 0 && o.borrowShare === 0 && s.cash > reserve * 2 + debtKeep(s)) g.command({ type: 'repay', amount: Math.floor(Math.min(s.loan.balance, s.cash - reserve * 2 - debtKeep(s))) });
    const nh = config.hq.levels[s.hqLevel], h8 = s.hqLevel + 1 >= 8; // 6.4.0 8등급은 hq8 봇만
    if (nh && (!h8 || o.hq8) && !backlogged && !hqUpgradeError(s) && s.cash >= nh.cost * (h8 ? B.hq8CashMult : B.hqCashMult) + reserve) g.command({ type: 'upgradeHQ' }); // 0.4.2: 주문이 밀리면 공장 증설이 먼저(평판이 올라 본사 승급이 가능해지자 증설 자금을 본사에 썼다)
  }
  // 채용 공고: 정원이 남으면 모자란 직무로(후보는 다음 주에 hireBest가 고른다)
  if (!s.candidates.length && staffCount(s) < staffCap(s)) {
    const tier = s.cash >= B.tier3Cash && s.reputation >= config.staff.hire.tier3Rep ? 3 : s.cash >= B.tier2Cash ? 2 : 1, cost = config.staff.hire.postCost[tier - 1];
    if (s.cash >= cost + reserve) g.command({ type: 'postJob', role: neededRole(s), tier });
  }
  // 교육: 쉬고 있는 직원부터(ID 순), 여유 현금이 있을 때
  for (const x of regularStaff(s).sort((a, b) => a.id - b.id))
    if (x.projectId === null && !trainError(s, x) && s.cash >= trainCost(x.ability) + reserve) g.command({ type: 'train', staffId: x.id });
}

/** 후보가 있으면 가장 능력 높은 사람을 채용하고 나머지는 돌려보낸다 */
function hireBest(g: Game): void {
  const s = g.state;
  if (!s.candidates.length) return;
  const best = [...s.candidates].sort((a, b) => b.ability - a.ability || a.id - b.id)[0];
  if (staffCount(s) < staffCap(s)) g.command({ type: 'hire', candidateId: best.id });
  if (s.candidates.length) g.command({ type: 'dismissCandidates' });
}

/** 정원에 맞춘 목표 구성(디자이너 1 : 엔지니어 2 : 테스터 1, 영업은 정원의 1/5)과 비교해 가장 모자란 직무 */
function neededRole(s: CarState): Role {
  const cap = staffCap(s), sales = Math.floor(cap * B.salesShare), dev = cap - sales;
  const want: Record<Role, number> = { designer: dev / 4, engineer: dev / 2, tester: dev / 4, sales };
  const have = (r: Role) => regularStaff(s).filter((x) => x.role === r).length;
  return (['designer', 'engineer', 'tester', 'sales'] as Role[]).sort((a, b) => (have(a) - want[a]) - (have(b) - want[b]))[0];
}

/** 약한 차(지난달 수요가 라인 하나 몫 생산량의 weakShare 미만)는 풀체인지 가능 시점(36개월)에 바로 교체한다 */
const changeAt = (s: CarState, o: SteadyOptions, x: Generation): number =>
  x.lastDemand < (capacityOf(s) / Math.max(1, sellingGens(s).length)) * B.weakShare ? Math.min(o.changeMonths, config.lifecycle.fullChange.afterMonths) : o.changeMonths;

/** 새 프로젝트 팀: 개발팀이 하나면 쉬는 개발 직원 전원, 여럿이면 개발 직원 수 ÷ 팀 수만큼 직무를 고르게 */
function pickTeam(s: CarState): number[] {
  const idle = regularStaff(s).filter((x) => x.projectId === null && isDevRole(x.role) && !isAway(x, s.week)).sort((a, b) => a.id - b.id);
  const teams = devTeams(s);
  if (teams <= 1) return idle.map((x) => x.id);
  const size = Math.ceil(regularStaff(s).filter((x) => isDevRole(x.role)).length / teams), byRole = new Map<string, Staff[]>();
  for (const x of idle) byRole.set(x.role, [...(byRole.get(x.role) ?? []), x]);
  const out: number[] = [];
  for (let i = 0; out.length < Math.min(size, idle.length); i++)
    for (const r of ['engineer', 'designer', 'tester', 'engineer']) { const x = byRole.get(r)?.shift(); if (x && out.length < size) out.push(x.id); }
  return out.sort((a, b) => a - b);
}

/** 시험이 충분히 된 프로젝트를 출시(ID 순) */
function launchReady(g: Game, o: SteadyOptions): void {
  const s = g.state, m = monthOf(s.week);
  for (const p of [...s.projects].sort((a, b) => a.id - b.id)) {
    if (p.kind === 'fix') continue; // 긴급 개선은 저절로 끝난다
    if (!(p.phase === 'test' && p.testWeeks >= config.dev.minTestWeeks && (p.defectEst <= o.launchDefects || p.testWeeks >= o.maxTestWeeks))) continue;
    const launch = (price: number) => g.command({ type: 'launch', projectId: p.id, price, marketing: o.marketing, color: '#c8102e', wheels: 0, ...(o.unveil === 'max' && unveilFor(p) ? { show: bestPick(s, price) } : {}) }); // 7.0.0
    if (p.kind === 'facelift') { // 가격은 그대로(기준가보다 비싸면 가격 매력이 빠르게 떨어진다). 의무 장비로 시장 기준가가 올랐으면 거기까지 올린다(0.4.2)
      const gen = allGens(s).find((x) => x.id === p.targetId);
      if (!gen || gen.status !== 'onSale') { g.command({ type: 'cancelProject', projectId: p.id }); continue; }
      launch(Math.max(currentEdition(gen).price, Math.round(carBasePrice(s, { ...gen, options: withRequired(s, p.options) }))));
      continue;
    }
    if (p.kind === 'fullchange') { launch(Math.round(carBasePrice(s, { ...p, options: withRequired(s, p.options) }) * o.priceMult)); continue; } // 같은 생산 라인을 이어받는다. 가격은 시장 기준가(의무 장비 원가 포함) 기준
    if (linesUsed(s) < linesOf(s)) { launch(Math.round(carBasePrice(s, { ...p, options: withRequired(s, p.options) }) * o.priceMult)); continue; }
    // 라인이 없으면 교체 시기가 된 가장 오래된 차를 단종(그달 말 라인이 빈다)
    const old = sellingGens(s).filter((x) => x.status === 'onSale' && m - x.launchMonth >= changeAt(s, o, x)).sort((a, b) => a.launchMonth - b.launchMonth || a.id - b.id)[0];
    if (old && !sellingGens(s).some((x) => x.status === 'ending')) g.command({ type: 'discontinue', generationId: old.id });
  }
}

/** 빈 개발팀이 있으면: 페이스리프트 → 후속(풀체인지) → 새 차종(생산 라인 수, 쓸 수 있는 차체 수까지) 순서로 하나 시작 */
function startProjects(g: Game, o: SteadyOptions): void {
  const s = g.state, m = monthOf(s.week);
  if (teamsUsed(s) >= devTeams(s) || !pickTeam(s).length) return;
  const onSale = sellingGens(s).filter((x) => x.status === 'onSale');
  const age = (x: Generation) => m - x.launchMonth;
  const targeted = (id: number | null) => s.projects.some((p) => p.targetId === id);
  const npOf = (x: Generation) => s.nameplates.find((n) => n.generations.includes(x))!;
  for (const x of onSale) {
    if (o.faceliftMonths !== Infinity && hash01(s.seed, 61, x.id) < o.faceliftShare && !x.editions.some((e) => e.kind === 'facelift') && age(x) >= (o.respond && competeLine(s, x).losing ? B.respondFacelift : o.faceliftMonths) && (changeAt(s, o, x) === o.changeMonths || (o.respond && age(x) < config.lifecycle.fullChange.afterMonths)) && age(x) < o.changeMonths - B.leadMonths && !targeted(x.id)) { // 약한 차는 리프트 없이 교체, 생산 한도에 묶인 차는 리프트를 미룬다(늘어난 주문을 팔 수 없으므로)
      const equip = pickEquip(s, x.body, x.segment, x.powertrain, o.optPick, equipOf(currentEdition(x)));
      g.command({ type: 'startFacelift', generationId: x.id, options: stdOf(equip), equip, team: pickTeam(s) }); // 1.1.0: 추천 구성으로 갱신(기대가 바뀐 장비), 아니면 그대로에 규제 장비만
      return;
    }
  }
  if (o.successor === 'fullchange') for (const x of onSale) {
    const np = npOf(x);
    if (age(x) >= changeAt(s, o, x) - B.leadMonths && latestGen(np) === x && !targeted(np.id)) { start(g, o, np.id, x); return; }
  }
  const aged = o.successor === 'newName' ? onSale.filter((x) => age(x) >= changeAt(s, o, x) - B.leadMonths).length : 0;
  const newProjects = s.projects.filter((p) => p.kind === 'new').length;
  const want = Math.min(linesOf(s), bodiesAt(s).filter((b) => !(o.noNew780 && config.rivals.bodies780.includes(b.id))).length * B.modelsPerBody);
  if (onSale.length - aged + newProjects < Math.max(1, want)) start(g, o, null, undefined);
}

/** 4.1.0 전담팀 봇: 쉬는 전담팀(디자이너·엔지니어·테스터가 다 있음)으로 때가 된 풀체인지, 없으면 빈 생산 라인에 새 차종 */
function startElite(g: Game, o: SteadyOptions): void {
  const s = g.state, m = monthOf(s.week);
  if (eliteBusy(s)) return;
  const team = eliteMembers(s).filter((x) => x.projectId === null && !isAway(x, s.week));
  if (!(['designer', 'engineer', 'tester'] as Role[]).every((r) => team.some((x) => x.role === r))) return;
  const ids = team.map((x) => x.id), onSale = sellingGens(s).filter((x) => x.status === 'onSale');
  const due = onSale.filter((x) => { const np = s.nameplates.find((n) => n.generations.includes(x))!; return np.baseOf === undefined && latestGen(np) === x && m - x.launchMonth >= changeAt(s, o, x) - B.leadMonths && !s.projects.some((p) => p.targetId === np.id); })
    .sort((a, b) => a.launchMonth - b.launchMonth || a.id - b.id)[0];
  if (due) { start(g, o, s.nameplates.find((n) => n.generations.includes(due))!.id, due, ids); return; }
  if (onSale.length + s.projects.filter((p) => p.kind === 'new').length < linesOf(s)) start(g, o, null, undefined, ids);
}
/** 4.1.0 전담팀 채우기: 지난 1년 흑자이고 영입비를 내고도 운영비 eliteCashMonths개월 치가 남으면, 빠진 직무부터 가장 능력 높은 후보 한 명씩 */
function manageElite(g: Game): void {
  const s = g.state;
  if (!eliteOpen(s) || eliteMembers(s).length >= eliteSeats(s) || s.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.profit, 0) <= 0) return;
  const have = new Set(eliteMembers(s).map((x) => x.role)), c = eliteCands(s).sort((a, b) => Number(have.has(a.role)) - Number(have.has(b.role)) || b.ability - a.ability || (a.key < b.key ? -1 : 1))[0];
  if (c && s.cash >= c.fee + fixedCost(s) * B.eliteCashMonths) g.command({ type: 'hireElite', key: c.key });
}
/** 새 차종(nameplateId null) 또는 풀체인지 시작. 차체: 아직 안 쓰는 것 중 (칸 규모 × 대당 이익)이 큰 것, 고객층: 그 차체에서 안 쓰는 것 중 궁합 × 비중이 큰 것 */
function start(g: Game, o: SteadyOptions, nameplateId: number | null, prev: Generation | undefined, elite?: number[]): void {
  const s = g.state, year = yearOf(s.week), team = elite ?? pickTeam(s);
  const others = sellingGens(s).filter((x) => x !== prev && x.status === 'onSale');
  const body = bestBody(s, year, others, o.noNew780);
  const mix = MARKET[REGION].mix[body], used = new Set(others.filter((x) => x.body === body).map((x) => x.segment));
  const segment = [...SEGMENTS].sort((a, b) => Number(used.has(a.id)) - Number(used.has(b.id)) || COMPAT[body][b.id] * mix[b.id] - COMPAT[body][a.id] * mix[a.id])[0].id;
  const options = stdOf(pickEquip(s, body, segment, 'gasoline', o.optPick)), powertrain = o.ptPick === 'gasoline' ? 'gasoline' : o.ptPick === 'newest' ? powertrainsAt(s).filter((x) => !specError(s, { name: '', body, segment, powertrain: x.id, tier: 2, options, direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal', designWeeks: config.dev.designWeeks[1] })).at(-1)!.id : bestPowertrain(s, body, segment, options, others, team);
  const equip = pickEquip(s, body, segment, powertrain, o.optPick);
  const seg2 = o.seg2 ? [...SEGMENTS].filter((x) => x.id !== segment).sort((a, b) => COMPAT[body][b.id] * (mix[b.id] ?? 0) - COMPAT[body][a.id] * (mix[a.id] ?? 0) || (a.id < b.id ? -1 : 1))[0].id : undefined;
  const spec = {
    body, segment, ...(seg2 ? { segment2: seg2 } : {}), powertrain, tier: 2, options: stdOf(equip), equip, ...(powertrain === EV ? { battery: pickBattery(s, body, segment, stdOf(equip)) } : {}),
    direction: o.sloppy ? SLOPPY_DIRS[Math.floor(hash01(s.seed, 62, s.nextId) * SLOPPY_DIRS.length)] : { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: o.budget, designWeeks: o.designWeeks,
  };
  // 직전 차보다 못한 차를 내지 않으려고, 예상 등급이 직전 세대 출시 당시보다 낮으면 기간·예산을 올린다
  const last = prev ?? (s.nameplates.length ? latestGen(s.nameplates[s.nameplates.length - 1]) : undefined);
  const long = config.dev.designWeeks[2], tries = [spec, { ...spec, designWeeks: long }, { ...spec, designWeeks: long, budget: 'high' as Budget }];
  // 0.4.2: 풀체인지는 미리보기의 전작 비교(원점수)가 '못하다'가 아니게(모자라면 쉬는 개발 직원 전원을 넣는다), 새 차종은 직전 차의 출시 등급 이상이 되게
  const all = elite ?? regularStaff(s).filter((x) => x.projectId === null && isDevRole(x.role) && !isAway(x, s.week) && !x.lab).map((x) => x.id);
  const cands = [...tries.map((t) => ({ t, team })), ...(prev && all.length > team.length ? tries.map((t) => ({ t, team: all })) : [])];
  const okTry = (c: (typeof cands)[number]) => { const pv = planPreview(s, { ...c.t, name: '' }, s.staff.filter((x) => c.team.includes(x.id))); return prev ? compareToPrev(prev, pv.stats, c.t.body) !== 'worse' : pv.avg >= launchAvgGrade(last!); };
  const pick = o.sloppy ? cands[0] : (last && cands.find(okTry)) || cands[last ? tries.length - 1 : 0];
  if (nameplateId !== null) g.command({ type: 'startFullChange', nameplateId, ...pick.t, team: pick.team });
  else g.command({ type: 'startProject', name: '', ...pick.t, team: pick.team });
}

/** 6.2.0 시나리오 '재건'(빚을 안고 시작): 갚기 전에 최근 12개월 지출(첫해는 12개월 어림 = 첫 달 지출 × 12)만큼 남긴다. 다른 판은 0(기존 봇 그대로) */
const debtKeep = (s: CarState): number => { if (s.start?.scen?.id !== 'rebuild') return 0; const L = s.ledger.slice(-config.time.monthsPerYear); return L.length ? L.reduce((a, e) => a + e.revenue - e.profit, 0) / L.length * config.time.monthsPerYear : Infinity; };
/** 1.0.0 동력 고르기: 쓸 수 있는 동력마다 이 팀이 만들 차(미리보기 능력치)를 시장 기준가에 팔 때 출시 약 2년 뒤의 월 이익(수요 × 대당 이익, 생산 한도 ÷ 차종 수까지)을 어림해 가장 큰 것.
 *  같으면 자료 순서(가솔린 먼저). 전에는 늘 가솔린이라 2020년 무렵부터 이익이 줄었다 */
function bestPowertrain(s: CarState, body: string, segment: string, options: string[], others: Generation[], team: number[]): string {
  const m = monthOf(s.week), t = monthTime(m) + B.ptLookYears, staff = s.staff.filter((x) => team.includes(x.id)), cap = capacityOf(s) / Math.max(1, others.length + 1);
  const cars = others.map((x) => toSaleCar(x, m));
  let best = powertrainsAt(s).find((x) => !lockReason(s, 'powertrain', x.id))?.id ?? 'gasoline', bestV = -Infinity; // 6.2.0 판 조건(전기차만)
  for (const pt of powertrainsAt(s).filter((x) => !lockReason(s, 'powertrain', x.id))) {
    const spec = { name: '', body, segment, powertrain: pt.id, tier: 2, options, direction: { P: 2, E: 2, U: 2, D: 2, Q: 2 }, budget: 'normal' as Budget, designWeeks: config.dev.designWeeks[1] };
    if (specError(s, spec)) continue;
    const price = carBasePrice(s, { body, segment, powertrain: pt.id, options: withRequired(s, options) }), stats = planPreview(s, spec, staff).stats;
    const v = Math.min(cap, monthlyDemand(s, { body, segment, stats, price, awareness: B.ptAwareness, life: 1, powertrain: pt.id }, cars, t)) * (price - unitCost(body, pt.id, 2, withRequired(s, options), costMultOf(s), ptCostAdd(s, pt.id)));
    if (v > bestV + 1e-9) { best = pt.id; bestV = v; }
  }
  return best;
}

/** 1.2.0 전기차 배터리: (매력 배수)^점유율 지수 × (시장 기준가 − 원가, 표준 대비 값·원가 차이 반영)가 가장 큰 용량. 같으면 표준 */
function pickBattery(s: CarState, body: string, segment: string, options: string[]): Battery {
  const opts = withRequired(s, options), margin = carBasePrice(s, { body, segment, powertrain: EV, options: opts }) - unitCost(body, EV, 2, opts, costMultOf(s, EV), ptCostAdd(s, EV, 'std', platformReady(s)));
  let best: Battery = 'std', bestV = -Infinity;
  for (const c of batteryChoices(s, { body, level: levelForTier(s, EV, 2) })) { const v = c.appeal ** config.market.shareExp * (margin + c.priceDelta - c.costDelta); if (v > bestV + 1e-9 || (c.id === 'std' && v >= bestV - 1e-9)) { best = c.id; bestV = v; } }
  return best;
}

/** 서툰 개발 방향: 균등하거나 한쪽(성능·디자인 / 실용·연비 / 품질)으로 몰기 */
const SLOPPY_DIRS = [{ P: 2, E: 2, U: 2, D: 2, Q: 2 }, { P: 4, E: 1, U: 1, D: 4, Q: 0 }, { P: 1, E: 4, U: 4, D: 1, Q: 0 }, { P: 1, E: 1, U: 2, D: 2, Q: 4 }];

/** 쓸 수 있는 차체 중 (칸 규모 × 기준가 대당 이익)이 가장 큰 것. 이미 파는 차체는 (1 + 그 차 수)^bodySpread로 나눠 본다(새 차체 활용) */
const bestBody = (s: CarState, year: number, selling: Generation[], noNew = false): string =>
  bodiesAt(s).filter((b) => !lockReason(s, 'body', b.id) && !(noNew && config.rivals.bodies780.includes(b.id))).map((b) => ({ id: b.id, v: (cellMonthly(b.id, year) * (b.basePrice - unitCost(b.id, 'gasoline', 2, []))) / (1 + selling.filter((x) => x.body === b.id).length) ** B.bodySpread }))
    .sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1))[0].id;

export interface RunResult {
  seed: number; survived: boolean; months: number; cash: number;
  firstReview: number | null; // 첫 차 평론 평균
  firstPayback: number | null; // 첫 차가 개발비를 회수한 개월 수(출시 달 = 0개월 뒤 1)
  cars: number; bailout: boolean;
  hqLevel: number; factoryLevel: number; staff: number;
  orderRatio: number; // 마지막 달 주문(수요 합) ÷ 생산 한도
}

/** 봇 한 판: years년 돌리고 요약 */
/** difficulty: 생략하면 'normal'(균형 측정의 기준) */
export function runBot(bot: Bot, seed: number, years: number, difficulty: Difficulty = 'normal'): RunResult {
  const g = Game.create({ seed, companyName: bot.name, difficulty });
  const weeks = years * config.time.monthsPerYear * config.time.weeksPerMonth;
  let first: Generation | undefined, payback: number | null = null;
  for (let w = 0; w < weeks && g.state.status === 'playing'; w++) {
    bot.step(g);
    g.tick();
    first ??= allGens(g.state)[0];
    if (first && payback === null && first.profit >= first.devCost) payback = first.sales.length;
  }
  const s = g.state;
  return {
    seed, survived: s.status === 'playing', months: monthOf(s.week), cash: s.cash,
    firstReview: first ? first.reviewAvg : null, firstPayback: payback, cars: allGens(s).length, bailout: s.loan.bailoutUsed,
    hqLevel: s.hqLevel, factoryLevel: s.factory.level, staff: s.staff.length,
    orderRatio: sellingGens(s).reduce((a, x) => a + x.lastDemand, 0) / capacityOf(s),
  };
}
