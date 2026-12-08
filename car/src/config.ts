/** 카 컴퍼니의 모든 튜닝 수치(설계서 docs/car/design.md의 초기 후보값, 봇 측정으로 조정). 금액 단위는 만원 */
import type { RegionReg } from './sim/types';
export const config = {
  time: { startYear: 1970, weeksPerMonth: 4, monthsPerYear: 12 }, // 4장: 1 tick = 1주, 4주 = 1개월, 48주 = 1년
  start: { cash: 300000, reputation: 10, roles: ['designer', 'engineer', 'engineer', 'tester'] as const, abilityMin: 25, abilityMax: 35, potentialMin: 50, potentialMax: 75 }, // 현금 30억(설계자 결정 2026-11-20, 9.4의 15억에서 변경), 평판 10, 직원 4명(능력 25~35)
  reputation: { // 9.5
    min: 0, // 1.0.0: 위쪽 상한(100) 없앰(사용자 지시). 효과는 soft를 넘으면 로그로 완만해진다(repEffect: soft × (1 + softStep × log2(평판 / soft)), 100 → 200의 추가 효과가 0 → 100의 1/3)
    soft: 100, softStep: 1 / 3,
    // 0.4.2: 평판을 올릴 길이 명차(+4)뿐이라 리콜(−5)에 깎여 30년 뒤 중앙값이 0이었다(본사 3등급 조건 30에 닿지 못함). 두 가지를 더한다(시상식은 아직 없음)
    launchBase: 5, launchPer: 1, // 신차·풀체인지 출시: 평론 평균이 5 넘으면 평판 += (평균 − 5) × 1, 5 미만은 0(0.5.1, 혹평만 감점. 명차·혹평 가감과 별도)
    yearSoldDiv: 3000, yearMax: 3, // 12월 결산: 평판 += min(3, 그해 판매 대수 / 3,000). 0.5.1: 상한 2 → 3
    yearGoodReview: 6, yearGoodRep: 1, // 12월 결산: 판매 중인 차의 평론 평균이 6 이상이면 +1(0.5.1)
    milestones: [1000, 5000, 10000, 50000, 100000, 500000, 1000000], milestoneRep: [2, 2, 3, 3, 3, 3, 3], // 회사 누적 판매가 이 대수를 넘을 때마다 평판 +2~3(0.5.1)
    recallPer: 5000, recallMin: 0.5, // 리콜 평판 감점 = 누적 판매 / 5,000(0.5~3, 최대는 recall.rep), × 난이도 감점 배수(0.5.1: −5 고정에서 바꿈)
  },
  grade: { base: 100, max: 10, mid: 5, // 기준(연도) = 100 × 구간별 상승률의 곱(5.1)
    // 0.4.2: 기준 상승률을 구간별로(사용자 피드백 "다음 작품일수록 좋은 평가가 어렵다"). 1970~80년 7%, 1980~90년 2%, 1990년부터 2.5%.
    // 신중 봇의 원점수는 1970년대에 빠르게(직원 성장·팀 확대·초기 연구) 오르고 1985년 뒤로 느려져, 단일 4.5%면 등급이 1980년 7.5 → 1995년 5.9로 떨어졌다
    growthFrom: [1970, 1980, 1990, 2010], growthRates: [0.045, 0.03, 0.025, 0.015],
  }, // 5.1: 기준(연도) = 100 × (1 + growth)^(연도 − 1970), 표시 = 5 × 원점수 / 기준. 3단계 조정 3.5% → 4.5%(설계 결정 d, 허용 3~5%)
  powertrain: { base: 40, growth: 1.25 }, // 5.3: 동력 점수 = 40 × 1.25^(단계 − 1). 0.4.2: 1.22 → 1.25(연구 효과를 키워 연구를 게을리하면 등급이 떨어지게)
  salary: { base: 250, perAbility: 12 }, // 9.1: 월급 = 250 + 능력 × 12
  dev: { // 6장
    scale: 1.03, // 0.4.2 시간 척도: 2.4 → 1.03(보통 설계 기간 12 → 28주, 총 점수는 그대로).
    // 보정 계수(설계서 공식에 없는 값, 1.0이면 평균 등급 약 2.2): 주간 산출에 곱한다(1970년·초기 직원·보통·12주·균등이면 표시 등급 평균 4~5가 되도록)
    abilityDiv: 8, randMin: 0.85, randMax: 1.15, // 직원 1명 주간 산출 = 능력 / 8 × 예산 배수 × 컨디션 × 난수
    roleSplit: { designer: { D: 0.6, U: 0.4 }, engineer: { P: 0.5, E: 0.5 }, tester: { Q: 1 } } as Record<string, Partial<Record<'P' | 'E' | 'U' | 'D' | 'Q', number>>>,
    dirTotal: 10, dirMax: 4, dirBase: 0.5, dirDiv: 4, // 방향 배수 = 0.5 + 배분점 / 4
    budgets: { low: { out: 0.8, cost: 0.5 }, normal: { out: 1, cost: 1 }, high: { out: 1.25, cost: 2 } },
    designWeeks: [20, 28, 36], minTestWeeks: 2, // 0.4.2 시간 척도(신차 개발 약 40~60주): 8/12/16 → 20/28/36주
    devEra: { years: [1980, 1990, 2000, 2010, 2020, 2030], values: [1, 18, 58, 70, 70, 70], refBody: 'sedanS', bodyExp: 0.5 }, // 1.0.0 시제차 비용의 시대 배수(devScale)
    prototypePerWeek: 2150, staffCostShare: 0.43, // 0.4.2: 설계가 12 → 28주로 늘어 주당 시제차 비용 5000 → 2150, 주간 개발비의 직원 몫도 × 0.43(총 개발비는 그대로).
    // 시제차 비용(주당). 0.4.1 난이도 완화 5600 → 5000(첫 차 개발비 약 10.6억). 4단계 5800 → 5600(경쟁사 난수 순서가 바뀌어 첫 차 개발비 중앙값이 12억을 조금 넘어서). 2단계 조정 4000 → 5800: 시장 보간을 바꾸며 시장 배수를 올리자 첫 차 회수가 짧아져서, 개발비를 약 11.8억(설계자 결정 6~12억 안)으로
    defectPerPoint: 1 / 12, testerDiv: 23, engineerDiv: 70, // 6.3: 설계 중 결함 += 점수/12, 시험 중 결함 −= 꼼꼼함/23 + 기술/70(0.4.2 시간 척도: 10·30 → 23·70, 시험 기간도 약 2.3배)
    defectQPer: 0.01, defectQMax: 0.4, // 남은 결함 1개당 품질 −1%(최대 −40%)
    estError: 0.15, // 화면용 결함 수 오차 ±15%
    teamBase: 4, teamExp: 0.53, // 팀 규모 체감: 산출 × (n / 4)^(−0.53), 4명 이하는 1(3단계 설계 결정 a, k 허용 0~0.6)
    maxOptions: 2, teams: 1, // 본사 1등급 값(화면 호환용). 실제 옵션 슬롯·개발팀 수는 hq.levels를 쓴다
  },
  critics: { // 7.2
    list: [
      { id: 'performance', name: '성능파', w: { P: 0.6, D: 0.4 } },
      { id: 'household', name: '살림꾼', w: { U: 0.4, E: 0.4, Q: 0.2 } },
      { id: 'design', name: '디자인파', w: { D: 0.7, Q: 0.3 } },
      { id: 'value', name: '가성비파', w: null }, // 전체 평균 × 가격 매력
    ] as { id: string; name: string; w: Partial<Record<'P' | 'E' | 'U' | 'D' | 'Q', number>> | null }[],
    noise: 0.7, manyDefects: 15, manyDefectsPenalty: 1, okDefects: 5, // 결함 15개 이상이면 전원 −1. 5개 이하면 화면에서 "출시해도 좋습니다"
    min: 1, max: 10,
    valueEps: 1, // 가성비파의 가격 매력 = (기준가 / 판매가)^1 (0.2~2.5)
    masterpiece: 8, masterpieceRep: 4, flop: 3.5, flopRep: -3, // 혹평: 평균 3.5 이하면 평판 −3 × 난이도 감점 배수(0.5.1: 4 → 3.5, 첫 차 평론 4점대는 혹평이 아니다)
  },
  market: { // 7.3
    scale: 0.53, // 시장 규모 배수(보정용). 2단계 1.15 → 2.1(기하 보간으로 1970년대 시장이 줄어서). 3단계 2.1 → 0.53: 공장 증설로 생산 한도가 풀리자
    // 1990년 주문이 5등급 공장(월 2만 대)의 3배를 넘어서, 경쟁 차 기본 A(rivals.base)를 함께 낮춰 1970년대 판매는 그대로 두고 후반 시장만 줄였다
    shareExp: 2, // 점유율 = A^지수 / Σ A^지수. 설계서 7.3은 3, 승자 독식 완화로 2(설계자 결정 허용 범위 2~3)
    priceAppealMin: 0.2, priceAppealMax: 2.5,
    overpriceExp: 6, overpriceHardAt: 1.08, overpriceHardExp: 20, // 기준가보다 비싸게 팔면 가격 매력 × (기준가/판매가)^6 × (기준가 × 1.08/판매가)^20(108% 넘는 부분만, 가격 올리기 봇이 유리해지지 않게). 0.5.0: 지수 20 하나였을 때 108%만 받아도 판매가 1/20로 줄었다(자르기 뒤에 곱한다)
    erosion: { fromYear: 1995, perYear: 0.004, max: 0.035 }, // 0.5.1 시장 포화: 1995년부터 시장 기준가가 해마다 0.4%씩 낮아져 최대 3.5%(후반 현금 폭발 억제, 원가는 그대로).
    // 0.7.0: 최대 6% → 3.5%. 대당 이익이 판매가의 약 9%라 6%를 깎으면 2010년 전후 공장 5등급 유지비를 못 넘어 보통 신중 봇 60년 생존이 6/20이었다(3.5%면 18/20). 2003년까지는 같은 값
    // 1.0.0 시대별 원가 상승: 1975년 0 → 1995년 +4%(원가 배수에 곱한다). 옵션 값을 기준가에 넣어(optionValue) 봇이 값싼 옵션으로 대당 이익을 깎지 않게 되자 1990년대 이익률이 약 4%p 올라서, 그만큼 되돌린다
    costEra: { from: 1975, to: 1995, max: 0.07 },
    primaryBoost: 1.25, // 겨냥 고객층 인지도 +25%
    secondaryBoost: 1.12, // 7.7.0 보조 겨냥 고객층 인지도 +12%(고르지 않으면 없음). 봇 측정으로 정한다(누적 판매 +15% 이내, 최소 +8%)
    logistics: 0, // 국내 물류비(대당)
  },
  awareness: { // 7.3 인지도
    base: 0.15, repDiv: 250, reviewPer: 0.03, // 시작 = 0.15 + 평판/250 + (평론 평균 − 5) × 0.03
    marketingTarget: [0, 0.15, 0.3, 0.45], // 마케팅 등급별 목표 인지도 가산
    marketingCost: [0, 500, 1500, 4000], // 마케팅 등급별 월 비용
    wordOfMouth: 0.02, // 품질 표시 등급 1당 목표 +0.02
    rate: 0.15, // 매달 목표값으로 15%씩 다가간다
  },
  life: { start: 0.6, rampMonths: 3, plateauMonths: 30, decay: 0.006, oldMonths: 72, oldDecay: 0.03, oldFloor: 0.3 }, // 1.0.0 oldMonths·oldDecay: 수명 나이 72개월(6년)부터 매달 3%씩 더 줄어든다(이 노후 몫은 oldFloor 30% 아래로 내려가지 않는다. 하한이 없으면 13년 된 차의 수명이 4%가 되어 판매 0, 페이스리프트 옵션도 예상에 반영되지 않았다. 사용자 화면: 11년 된 차가 수명 24%에도 월 수십억을 벌어 풀체인지할 이유가 약했다) // 출시 0~3개월 0.6 → 1.0, 30개월까지 1.0, 이후 매달 −0.6%. 0.4.2: 매달 −1.2%(3개월부터)에서 바꿈. 기준 상승(등급 낮아짐)만으로도 판매가 해마다 약 20%씩 줄어, 수명 감소를 늦게·약하게 해야 6~7년에 정점의 25% 아래가 된다
  recall: { perDefect: 0.02, maxYear: 0.4, costPerCar: 12, rep: -3, awarenessMult: 0.8 }, // rep: 평판 감점 최대(0.5.1: −5 고정 → 규모 비례 최대 −3) // 6.3. 리콜 대당 비용 0.4.1에서 15 → 12만원(결함이 남은 차의 부담 완화)
  factory: { // 9.3 공장. capacity·lines·upkeep·costMult는 1등급 값(화면 호환용), sim은 levels를 쓴다
    capacity: 300, lines: 1, upkeep: 3000, costMult: 1, // 0.4.1: 1등급 유지비 5,000 → 4,000. 0.4.2: 4,000 → 3,000(보통에서 서툰 플레이 봇 30년 파산 25% → 15%)
    levels: [ // 월 생산, 생산 라인(동시 차종), 건설비, 월 유지비, 원가 배수
      // 3단계 봇 측정으로 조정(설계서 9.3 표: 건설비 8억/50억/250억/1,200억, 유지비 0.5/1.5/4/10/25억, 원가 배수 1/.95/.9/.85/.8).
      // 후속 보정: 건설비 17억/260억/2,200억/7,000억, 유지비 0.5/1.9/5.2/18.6/52.5억(성장이 30년 이상에 걸치도록)
      // 대당 이익이 판매가의 약 10%라 원가 배수 0.8이면 이익이 3배가 되어 돈이 폭발했다 → 배수를 완만하게, 건설비·유지비를 올림
      // 0.4.1 난이도 완화: 1·2등급 유지비 0.5/1.9억 → 0.4/1.6억(초반 부담), 3등급 건설비 260 → 320억·유지비 15.6 → 22억(초반 완화로 신중 봇의 공장이 너무 빨리 커지지 않게)
      { capacity: 300, lines: 1, cost: 0, upkeep: 3000, costMult: 1 },
      { capacity: 1000, lines: 3, cost: 170000, upkeep: 16000, costMult: 0.99 },
      // 4단계 보정: 3~5등급 유지비 5.2/18.6/52.5억 → 15.6/84/240억(연구로 차체·동력이 좋아져 1980년대 이익이 커진 만큼, 큰 공장을 굴리는 비용을 올림)
      { capacity: 3000, lines: 3, cost: 3200000, upkeep: 150000, costMult: 0.98 },
      { capacity: 8000, lines: 5, cost: 25000000, upkeep: 340000, costMult: 0.97 },
      { capacity: 20000, lines: 8, cost: 90000000, upkeep: 850000, costMult: 0.96 },
      // 1.0.0 사용자 지적 "공장 유지비가 너무 비쌈": 3~5등급 유지비 22/110/260억 → 15/40/105억(한도의 70%를 채우면 매출의 약 3%). 중후반 돈은 개발비의 시대 상승(dev.devEra)으로 조인다.
      // 1.0.0 6·7등급(사용자 요청 "2만 대 넘게 팔린다"): 한도 1.6배씩, 월 유지비는 한도 1대당 약 52만원으로 5등급과 같게(규모가 커져도 대당 고정비가 낮아지지 않게), 원가 배수 그대로, 공사가 길다.
      // 국내 시장 전체가 월 약 5만 대라 1.0.0에는 7등급(5만 대)에서 멈췄다(7.3.0에 수출 몫으로 8등급을 더함)
      { capacity: 32000, lines: 11, cost: 200000000, upkeep: 1360000, costMult: 0.96, buildMonths: 9 },
      { capacity: 50000, lines: 14, cost: 320000000, upkeep: 2130000, costMult: 0.96, buildMonths: 12 },
      // 7.3.0 8~10등급(2020년대 봇의 주문이 7등급 한도의 1.6배라 판매 가산이 대수로 나타나지 않았다. 사용자 지시 "공장 10단계까지"): 한도 1.6·1.5·1.5배, 라인 +3씩,
      // 유지비는 한도 1대당 약 43만원(7등급보다 줄지 않게, patch0110 규칙), 승급비는 등급마다 크게 뛴다. 조건: 8등급 본사 7등급, 9등급 + 평판 rep, 10등급 본사 8등급. 늘어난 몫은 주로 수출로 간다
      { capacity: 80000, lines: 17, cost: 600000000, upkeep: 3410000, costMult: 0.96, buildMonths: 15, hq: 7 },
      { capacity: 120000, lines: 20, cost: 1200000000, upkeep: 5120000, costMult: 0.96, buildMonths: 18, hq: 7, rep: 250 },
      { capacity: 180000, lines: 23, cost: 2500000000, upkeep: 7680000, costMult: 0.96, buildMonths: 24, hq: 8 },
    ] as { capacity: number; lines: number; cost: number; upkeep: number; costMult: number; buildMonths?: number; hq?: number; rep?: number }[],
    buildMonths: 6, // 증설 공사 6개월
    bigLevel: 4, // 1.0.0: 이 등급부터 난이도의 bigUpkeepMult로 유지비를 곱한다
  },
  hq: { // 9.2 본사. upkeep은 1등급 값(화면 호환용)
    upkeep: 500,
    levels: [ // 이름, 승급비, 평판 조건, 정원, 개발팀, 옵션 슬롯, 월 유지비(유지비는 설계서에 없어 정한 후보값). 0.4.2: 3등급 평판 조건 30 → 20(신중 봇의 10년 평판 중앙값이 쉬움 24·보통 22)
      { name: '창고 공장', cost: 0, rep: 0, staff: 6, teams: 1, options: 2, upkeep: 500 },
      { name: '소형 사옥', cost: 50000, rep: 0, staff: 8, teams: 1, options: 2, upkeep: 1500 },
      { name: '본사 빌딩', cost: 400000, rep: 20, staff: 12, teams: 2, options: 3, upkeep: 5000 },
      { name: '연구 단지', cost: 3000000, rep: 55, staff: 16, teams: 2, options: 4, upkeep: 15000 },
      { name: '글로벌 본사', cost: 15000000, rep: 80, staff: 20, teams: 3, options: 4, upkeep: 40000 },
      // 3.0.0(사용자 지시: 차 6대에 직원 20명 상한은 모자라다). 유지비는 등급마다 약 2.5배(기존 3배·2.7배 추세)
      { name: '그룹 본사', cost: 80000000, rep: 120, staff: 30, teams: 4, options: 4, upkeep: 100000 },
      { name: '글로벌 캠퍼스', cost: 150000000, rep: 150, staff: 40, teams: 6, options: 4, upkeep: 250000 }, // 3.1.0 조건 3조·평판 170 → 1.5조·평판 150(60년 봇 6판: 모범 6/6, 신중 3/6 도달. 3조는 모범 1/6)
      // 6.4.0 후반의 큰 지출처(게임을 편하게 하는 쪽이라 승급비를 크게). 정원·개발팀이 늘고, 8등급만 연구 칸 +1(research.slots)·직속 전담팀 자리 +2(elite.seats). 유지비는 7등급의 2.5배
      { name: '세계 본부', cost: 600000000, rep: 300, staff: 50, teams: 7, options: 4, upkeep: 625000 },
    ],
  },
  staff: { // 9.1 직원
    roles: ['designer', 'engineer', 'tester', 'sales'] as const,
    hire: {
      postCost: [500, 2000, 10000], // 공고 1~3등급 비용
      abilityMin: [15, 30, 50], abilityMax: [35, 55, 80], // 등급별 후보 능력 범위
      repBonusDiv: 20, // 평판 보너스: 능력 + 평판 효과/20(평판 100에서 +5, 1.0.0: 상한 대신 평판 효과가 완만해진다)
      potentialMin: 5, potentialMax: 20, // 잠재력 = 능력 + 5~20(최대 100, 설계 결정 c)
      tier3Rep: 40, // 3등급 공고는 평판 40 이상
      candidates: 3, expireWeeks: 4,
    },
    severanceMonths: 2, // 퇴직금 = 월급 2개월분
    train: { perAbility: 40, min: 500, gainMin: 1, gainMax: 3, weeks: 4, perYear: 1 }, // 교육비 = 능력 × 40만원(최소 500만), 능력 +1~3, 4주, 연 1회(설계 결정 c)
    exp: { min: 1, max: 2 }, // 프로젝트를 마치면(출시) 참여 직원 능력 +1~2(잠재력 상한)
    condition: { // 컨디션 0~1
      perWeek: { low: 0.0022, normal: 0.0043, high: 0.011 }, // 프로젝트에서 일한 주마다 감소(예산 등급별). 0.4.2 시간 척도로 × 0.43
      recover: 0.05, // 프로젝트에서 일하지 않은 주마다 회복
      low: 0.3, lowMult: 0.6, mid: 0.6, midMult: 0.85, // 0.3 미만 산출 ×0.6, 0.3~0.6 ×0.85
    },
    restMaxWeeks: 12,
    sales: { awarenessDiv: 400, awarenessMax: 0.15, fleetDiv: 1000, fleetMax: 1.3, fleetSegment: 'fleet' }, // 영업: 인지도 수렴 +합/400(최대 +0.15), 법인 매력 ×(1 + 합/1000, 최대 1.3)
  },
  discontinue: { lastMonthMult: 0.5, recentMonths: 3, wellSelling: 0.7, rep: -2, adviceSales: 10, adviceMonths: 6, adviceDrop: 0.6 }, // 8.6
  loan: { base: 300000, revenueRatio: 0.3, rate: 0.006, highRate: 0.01, highUse: 0.7, bailoutLimitMult: 0.5 }, // 9.4: 한도 30억(0.4.1에서 20억 → 30억) + 최근 12개월 매출 × 0.3
  bankruptcy: { months: 12, bailoutRep: -20 }, // 0.4.1: 파산까지의 유예 6 → 12개월(사용자 피드백: 파산이 너무 잘 뜬다)
  rivals: { // 7.4·8.4: 경쟁 차 A = 기본값 + 강약 ± 0.1. 4~7년 주기로 새 모델, 주기 중간에 페이스리프트(2단계 단순 규칙, 5단계에서 완성)
    base: 0.39, noise: 0.1, // 1970년 경쟁 차 기본 A. 3단계 조정 1 → 0.42(시장 규모 배수와 함께, 위 market.scale 설명). 0.4.1 난이도 완화 0.42 → 0.39(초반만 약하게)
    baseGrowth: 0.052, baseMax: 1.25, // 경쟁사의 성장(설계 결정 b): 해마다 +0.052(0.4.1에서 0.05 → 0.052, 최대에 닿는 1986년쯤은 그대로), 최대 1.25(새 모델을 낼 때 반영)
    cycleMin: 48, cycleMax: 84, // 모델 교체 주기(개월)
    fresh: 0.15, decay: 0.006, // 새 모델 A = 기본 × (1 + 0.15), 수명 나이 1개월마다 ×(1 − 0.006). 주기 평균이 약 1.0이 되도록
    faceliftAt: 0.5, faceliftKeep: 0.4, // 주기의 절반에 페이스리프트: 수명 나이를 40%로
    response: { from: 1985, to: 1995, share0: 0.1, k: 3 }, // 1.0.0 경쟁사의 대응(market.rivalResponse)
    // 2.0.0 경쟁 모델의 겉으로 보이는 값(표시용, 판매 계산에 쓰지 않는다. sim/rivals.ts). d = 모델 기본 A − 그때 경쟁 차 기본 A(rivalBase)
    view: { criticMid: 6, criticPer: 10, hitAt: 0.6, statJitter: 0.6, pricePer: 0.02, myShareMax: 0.95 }, // 5.6.1 myShareMax: 내 칸 점유 어림의 상한(우리 판매가 시대·보상으로 칸 규모를 넘어도 경쟁사 점유·월 판매가 0으로 보이지 않게) // 추정 평론 = 6 + d × 10(1~10), 히트작 = 난수 몫이 noise의 60% 이상이고 같은 차급 다른 경쟁 모델보다 추정 평론이 낮지 않음(3.1.1), 능력치 = 평론 + 회사 모양 ± 0.6, 가격 = 시장 기준가 × (1 + (평론 − 6) × 2%)
    // 4.0.0 경쟁사 6곳: 판매 계산의 경쟁 차 A에 차급마다 같은 배수를 곱해, 그 차급 Σ(기본 A + 강약)^지수가 처음 3곳(refIds) 때와 같게 한다(회사가 늘어도 경쟁 합은 그대로, 나눠 가질 뿐).
    // 전기차 전문 회사(rivals.json ev)는 세기 몫 = min(1, evFloor + 충전 인프라 × evPer)만큼만 센다(전기차가 퍼질수록 세진다). 등장 연도(from) ± entryJitter개월(시드 해시)
    refIds: ['hyundae', 'porty', 'toyoda'], evFloor: 0.15, evPer: 1.5, entryJitter: 12,
    lateCells: ['suvL', 'suvS', 'sedanC', 'offroader', 'van', 'roadster', 'cuv', 'super'], // 0.6.0에 더한 칸: 새 게임의 첫 모델 강약 난수를 게임 난수 대신 해시로 뽑는다(기존 시드의 난수 순서가 그대로)
    // 7.12.0 경쟁사 다양화: 원래 6곳(이 밖의 회사가 권역에 있으면 권역 경쟁 합을 6곳 때로 맞춘다, market.regionNorm). homeShare: 본거지 진출 전 회사가 본거지 현지 업체 몫에서 갖는 비중(표시용)
    base6: ['hyundae', 'porty', 'toyoda', 'bmv', 'hondi', 'tesler'], homeShare: 0.15,
    bodies780: ['sedanC', 'offroader', 'van', 'roadster', 'cuv', 'super'], // 7.8.0에 더한 차체(lateCells에도 넣어 해시로 뽑는다. 3.7.1 옛 모델 이름 변환의 칸 순서에서는 뺀다)
  },
  lifecycle: { // 8장
    facelift: {
      goodFromMonths: 30, // 0.5.1: 출시 뒤 이보다 이르면 미리보기에 '지금 하면 효과가 작다'
      afterMonths: 18, designWeeks: 12, costShare: 0.4, // 출시 18개월 뒤, 설계 12주(0.4.2 시간 척도: 4 → 12, 리프트 전체 약 16~28주), 비용 = 그 세대 개발비의 40%(설계 4주 + 최소 시험 2주에 나눠 낸다). 설계서 25% → 40%(설계자 허용 25~40%, 리프트가 필수가 되지 않게, 3단계 봇 측정)
      dCap: 0.1, // 디자이너 점수는 D에만, 상한은 그 세대 원래 D의 +10%(설계서 +15% → 허용 8~15% 안)
      refresh: 0.025, // 0.4.2: 디자인 밖의 능력치(성능·연비·실용·품질)도 × 1.06(연식 변경 개선). 기준 상승으로 해마다 등급이 낮아지는 만큼을 약 1.3년 되돌린다(리프트 이익이 너무 작아서)
      defectKeep: 0.5, defectRate: 1 / 3, // 남은 결함 × 0.5로 시작, 새 결함은 1/3 속도
      lifeKeep: 0.3, lateMonths: 60, lateLifeKeep: 0.8, // 수명 나이를 30%로(세대 나이 60개월 이후면 80%로). 1.0.0: 0.6 → 0.3(출시 36개월 리프트가 '수요가 정점의 25%가 되는 때'를 12~29개월 → 24~41개월 늦추도록, 경쟁 차 고정 측정. 회수 4~8개월·세대 순이익 +26~35%로 0.4.2 범위 안)
      awareness: 0.06, switchMonthMult: 0.7, // 인지도 +0.06(설계서 +0.1 → 허용 0.04~0.10 안), 전환 달 생산 −30%
    },
    fullChange: {
      afterMonths: 36, sameBodyCost: 0.7, newBodyCost: 1, // 출시 36개월 뒤(또는 단종 상태), 비용 85%(같은 차체) / 100%
      equityPerReview: 0.03, equityReviewBase: 0.09, equityReviewMax: 0.2, equitySalesDiv: 150000, equitySalesMax: 0.1, equityMax: 0.3, // 자산 = clamp(0.03 × 평론 − 0.09, 0, 0.2) + min(0.1, 누적/15만). 0.5.1: −0.12·50만에서 바꿈(평론 4점·누적 5천 대부터 눈에 띄게)
      recallEquity: -0.05, newBodyEquity: 0.5, revivalMonths: 36, revivalEquity: 0.5, // 리콜 −0.05, 차체 변경 ×0.5, 단종 36개월 넘으면 부활 ×0.5
      worseReview: -1, betterReview: 0.5, // 전작 비교(0.4.2: 원점수 = 절대 성능): 어느 능력치든 전 세대 마지막 판보다 낮으면 평론 전원 −1, 모두 낮지 않고 평균이 뚜렷이 높으면 +0.5
      worseTolerance: 0.05, betterShare: 0.1, // 평균이 5% 넘게 낮아야 "못하다", 10% 이상 높아야 "진화했다"
      rebuyShare: 0.03, rebuyMonths: 12, rebuyMinQ: 3, // 전 세대 누적 판매의 3%를 12개월에 나눠 추가 수요(전 세대 품질 등급 3 미만이면 0, 0.5.1: 5 → 3)
    },
    retrofit: { costShare: 0.05, min: 5000 }, // 0.4.2 의무 장비 추가: 일시 비용 = 그 세대 개발비 × 5%(최소 5,000만원). 대당 원가는 장비 원가만큼 오른다
    lookCandidates: 3, // 3D 모양 후보 수
  },
  bots: { // 균형 봇의 경영 규칙(16장, 테스트용)
    respondFacelift: 24, // 7.13.0 respond 봇: 몫을 뺏기는 차의 페이스리프트 나이(개월)
    reserveMonths: 6,
    eliteCashMonths: 12, // 4.1.0 전담팀 봇: 영입비를 내고도 운영비 12개월 치가 남을 때만
    worldFill: 0.8, // 4.0.0 수출 봇: 권역 판매가 판매 상한의 80% 이상이면 판매 법인 투자 // 고정비(월급 + 유지비) 몇 개월치를 남기고 투자하는가
    expandRatio: 1.3, expandMonths: 3, boundShare: 0.97, expandFill: 0.75, fillFrom: 5, expandLoan: 0.7, // expandLoan(1.0.0): 증설비가 모자라면 대출 한도의 70%까지 빌린다
    // fillFrom(1.0.0): 이 등급부터 expandFill 조건(전에는 마지막 등급만). expandFill(0.4.2): 마지막 등급은 지난달 주문이 그 한도의 75% 이상일 때만 증설 // 공장 증설: 지난 3개월 모두 한도의 97% 이상 팔았고 지난달 주문이 한도의 1.3배 이상
    hqCashMult: 6, // 본사 승급: 현금이 승급비 × 6 + 여유분 이상일 때
    hq8CashMult: 3, // 6.4.0 8등급 승급(hq8 봇만): 현금이 승급비 × 3 + 여유분 이상일 때(× 6이면 60년 안에 거의 닿지 않는다)
    tier2Cash: 500000, tier3Cash: 5000000, // 채용 공고 등급: 현금 50억 이상 2등급, 500억 이상 3등급
    salesShare: 0.2, // 정원 중 영업 직원 비율
    leadMonths: 12, // 후속 차 개발을 시작하는 시점(교체 몇 개월 전). 0.4.2: 개발이 약 1년이 되어 5 → 12
    modelsPerBody: 1, // 차종 수 상한 = 쓸 수 있는 차체 수 × 이 값(생산 라인 수 이내)
    gougeStep: 0.05, // 가격 올리기 봇: 매달 ±5%
    bodySpread: 2, // 4단계: 이미 파는 차체의 가치를 (1 + 차 수)^2로 나눠 새 차체를 쓰게 한다
    rivalry: { cashMonths: 24, acquireMonths: 36 }, // 3.5.0 경쟁 2부 봇(선택): 영입·제휴·기술 구매는 그 돈 + 고정비 24개월 치가 남을 때, 인수는 값 + 고정비 36개월 치가 남을 때
    subs: { cashMonths: 24, investShare: 0.2, keepCash: 50000000 }, // 3.0.0 자회사 봇(선택): 지난 1년 흑자이고 설립비 + 고정비 24개월 치가 있으면 설립, 해마다 1월에 현금이 keepCash(5,000억)와 고정비 24개월 치를 넘으면 그 넘는 몫의 20%를 투자가 가장 적은(설립비 대비) 브랜드 자회사에
    execCashMonths: 12, // 0.7.0 임원 봇: 지난 1년 흑자이고 현금이 고정비 12개월 치 이상일 때만 임원 자리를 채운다
    weakShare: 0.5, // 지난달 수요가 (한도 ÷ 판매 차종 수)의 50% 미만인 약한 차는 풀체인지 가능 시점(36개월)에 교체
    clumsy: { priceMult: 1.1, changeMonths: 120, testWeeks: 5 }, // 0.4.1 더 서툰 봇: 기준가의 110%로 출시, 풀체인지 10년, 시험 5주(0.4.2 시간 척도 전의 최소 2주와 같은 양)
    ptLookYears: 2, ptAwareness: 0.6, // 1.0.0 동력 고르기: 출시 약 2년 뒤 시장, 인지도 0.6으로 어림
    novice: { launchDefects: 10, changeMonths: 96, manageEvery: 6, expandRatio: 2, cheapShare: 0.1 }, // 0.4.1 서툰 플레이 봇: 화면 결함 10개쯤에서 출시, 풀체인지 8년(0.4.2: 7.5 → 8년, 신중이 6.5년이 되어), 6개월마다 채용·교육·연구(현금의 10% 이하인 기술만), 주문이 한도의 2배를 넘어야 증설
  },
  research: { // 10장 연구
    pointsDiv: 10, // 교육·휴식 중이 아닌 엔지니어 1명이 매주 능력 / 10 점(개발에 배치되어 있으면 그 30%)
    projectShare: 0.3, // 0.5.0: 개발 중인 엔지니어도 연구 점수의 30%를 낸다(창업 직후 전원 개발이라 연구가 0이었다)
    labMult: 1.5, labHq: 4, // 전담 연구원(본사 4등급부터): 산출 × 1.5
    slots: [3, 4, 5, 6, 6, 6, 6, 7], // 본사 등급별 동시 연구 수. 0.4.2: 1/1/1/2/2 → 3/4/5/6/6(사용자 피드백: 연구 두 개는 박하다). 주간 점수는 시작 순으로 채우므로 칸이 늘어도 전체 속도는 같다
    earlyRate: 0.25, earlyMax: 4, // 등장 연도보다 먼저: 비용 × (1 + 0.25 × 앞당긴 햇수), 최대 4년
    lateYears: 8, lateMult: 0.5, // 등장 연도 + 8년이 지나면 비용 × 0.5
    repeatGrowth: 1.5, // 반복 기술(차세대)은 할 때마다 비용 × 1.5
    priorityShare: 0.5, // 0.5.1: 진행 중 연구는 주간 점수를 고르게 나눠 받고, 우선 연구가 있으면 그 연구가 50%, 나머지가 50%를 나눈다(다 끝나 남는 점수는 다른 연구로)
    worldFirst: 1, // 먼저 연구한 기술을 쓴 첫 차의 평론 +1(기술마다 한 번)
  },
  events: { // 11장 시대 사건
    shiftYears: 1, // 고정 사건 연도 ±1년(시드로 확정)
    warnMonths: 6, // 예고 뉴스: 시작 6개월 전
    lastEraYear: 2058, // 이 해 뒤로는 고정 사건이 없다(무작위 사건만). 1.2.0: 2035 → 2058(가상 사건)
    randomFrom: 1971, randomPerYear: [0.3, 0.5, 0.2], // 무작위 사건: 1971년부터 해마다 0/1/2회 확률
    choiceWeeks: 4, // 답하지 않으면 4주 뒤 기본 선택
    revenueMonths: 12, // 선택지 비용의 "최근 월평균 매출" 기간
    newsMax: 120, // 뉴스 기록 보관 개수(2.0.0 60 → 120: 경쟁 모델 세대교체 뉴스가 해마다 6~7건 더해진다)
    trendMin: 0.2, // 유행 계수 하한
    charging: { powertrain: 'ev', start: 0.05, perYear: 0.045, // 충전 인프라: 전기차 등장 사건부터 0.05, 해마다 +0.045(최대 1)
      // 7.9.0 플러그인 하이브리드: 수요 × (base + (1 − base) × 충전 인프라) × fade(연도 표, 전기차가 주류가 되며 줄어듦). 인프라가 낮을 때 전기차(× 인프라)보다 덜 깎인다
      plugin: { powertrain: 'phev', base: 0.75, fade: { years: [2025, 2035, 2045, 2055], values: [1, 0.85, 0.65, 0.5] } } },
  },
  autoDecide: { // 3.7.0 결정 자동 승인
    guardShare: 0.1, // 안전선: 고른 선택지의 현금 지출이 지금 현금의 10% 이상이면(또는 현금보다 크면) 자동으로 하지 않고 묻는다
    logShow: 8, // 설정·할 일 창에 보이는 최근 자동 승인 수
  },
  // 1.5.0 새 게임 선택지(설계서 9.8). 시작 연도: 그 해 1월에 시작, 시작 연도 − techSlackYears까지 나온 기술은 연구 완료.
  // byYear: 시작 연도별 시작 현금 배수(난이도 현금에 곱한다)·본사/공장 등급·직원 능력 가산·더 두는 직원 직무(그 시대 개발비 devEra·원가에 맞춤.
  // 보통 신중 봇 시드 8개 20년 파산 0, 맨손 포함. 2000년 ×300·2015년 ×500에서는 2015년 1판이 19년째에, 맨손 2000년 4판이 6~10년째에 파산해 올렸다)
  newGame: {
    years: [1970, 1985, 2000, 2015] as const, techSlackYears: 3,
    byYear: {
      '1970': { cash: 1, hq: 1, factory: 1, ability: 0, roles: [] as const },
      '1985': { cash: 12, hq: 2, factory: 2, ability: 15, roles: ['designer', 'tester'] as const },
      '2000': { cash: 400, hq: 2, factory: 3, ability: 35, roles: ['designer', 'engineer', 'tester', 'sales'] as const },
      '2015': { cash: 600, hq: 2, factory: 3, ability: 40, roles: ['designer', 'engineer', 'tester', 'sales'] as const },
      '1995': { cash: 150, hq: 2, factory: 2, ability: 30, roles: ['designer', 'engineer', 'tester', 'sales'] as const }, // 6.2.0 시나리오 '후발 주자'만 쓴다(시작 연도 목록에는 없음)
    },
    conditions: { // 시작 현금 배수(난이도와 별개)
      normal: { name: '보통', cash: 1 },
      rich: { name: '넉넉한 자금', cash: 1.5 },
      lean: { name: '맨손', cash: 0.7 },
    },
    challenges: { // 고르면 해당 명령을 거절한다. 보상 없음(기록에만 남는다)
      evOnly: { name: '전기차만', desc: '전기 외 동력으로는 신차·풀체인지 개발을 시작할 수 없습니다. 가솔린 차를 내는 브랜드 자회사는 세울 수 없고, 전기차가 아닌 모델이 있는 경쟁사는 인수할 수 없습니다. 2010년 이후 시작에서만.', minYear: 2010, powertrain: 'ev', max: 0 },
      names3: { name: '차종 세 개까지', desc: '차종(파생 포함)은 세 개까지. 풀체인지·페이스리프트는 됩니다. 자회사·인수 브랜드의 모델은 세지 않습니다.', minYear: 0, powertrain: '', max: 3 },
      noLoan: { name: '대출 없이', desc: '은행 대출을 받을 수 없습니다. 구제 금융은 받을 수 있지만 받으면 이 과제는 실패로 남습니다.', minYear: 0, powertrain: '', max: 0 },
      noExec: { name: '임원 없이', desc: '임원을 임명하거나 채용할 수 없습니다.', minYear: 0, powertrain: '', max: 0 },
    },
  },
  // 6.2.0 회사 성향(설계서 9.15, 계산은 sim/trait.ts). add: 가산(키 → 값, 화면에 "+8%" 식). 키의 뜻은 traitKeys. 고르면 그때부터 적용, 바꿀 수 없다
  // miles: 판마다 한 번 열리는 이정표(k: 잴 것, at: 기준) → 칭호·뉴스 한 줄·평판 +milestoneRep
  trait: {
    milestoneRep: 3,
    keys: { // 화면 문구와 단위(pct: 백분율, pt: 점, n: 정수)
      research: { label: '연구 속도', unit: 'pct' }, future: { label: '미래 기술 진척', unit: 'pct' },
      design: { label: '개발 중 디자인 점수', unit: 'pct' }, critic: { label: '신차 평론', unit: 'pt' },
      capacity: { label: '본사 공장 생산 한도', unit: 'pct' }, cost: { label: '대당 원가', unit: 'cut' },
      defects: { label: '개발 중 결함', unit: 'cut' }, crisis: { label: '위기 사건 비용·판매 감소·평판 감점', unit: 'cut' },
      motor: { label: '모터스포츠 예산 전력', unit: 'pct' }, sports: { label: '스포츠카·쿠페 판매', unit: 'pct' },
      luxPts: { label: '고급 브랜드 격 점수', unit: 'pt' }, heritage: { label: '고급 브랜드 유산 점수', unit: 'pct' }, rich: { label: '부유층 차 판매', unit: 'pct' },
      entry: { label: '해외 진출비', unit: 'cut' }, aw: { label: '해외 인지도 오르는 속도', unit: 'pct' },
      hire: { label: '채용 후보 능력·성장 한계', unit: 'n' }, train: { label: '교육 한 번의 능력 상승', unit: 'n' },
      fresh: { label: '출시 첫 1년 판매', unit: 'pct' }, abroad: { label: '해외 판매', unit: 'pct' },
      // 6.4.0 랜드마크만 쓰는 칸(성향에는 없다)
      quality: { label: '개발 중 품질 점수', unit: 'pct' }, dexp: { label: '출시 때 디자이너 능력 상승', unit: 'n' },
      visit: { label: '국내 판매(전시장 방문)', unit: 'pct' }, awDom: { label: '국내 인지도 목표', unit: 'pp' }, family: { label: '가족·청년 차 국내 판매', unit: 'pct' },
    },
    list: {
      tech: { name: '기술 중심', desc: '연구와 미래 기술에 강한 회사입니다.', add: { research: 0.15, future: 0.15, cost: 0.01 },
        miles: [{ id: 'tech1', k: 'research', at: 30, title: '기술의 회사', news: '연구 30건을 마쳐 업계에서 기술의 회사로 불리기 시작했다.' },
          { id: 'tech2', k: 'future', at: 1, title: '미래 기술 개척자', news: '미래 기술 대형 과제의 첫 단계를 끝냈다. 기술 잡지가 표지에 실었다.' }] },
      design: { name: '디자인 중심', desc: '겉모습과 평론으로 승부하는 회사입니다.', add: { design: 0.1, critic: 0.2, fresh: 0.08 },
        miles: [{ id: 'design1', k: 'review8', at: 1, title: '디자인 명가', news: '평론 8점 넘는 차를 내 디자인 명가라는 말을 듣기 시작했다.' },
          { id: 'design2', k: 'review8', at: 4, title: '평론가가 아끼는 회사', news: '평론 8점 넘는 차가 네 대째다. 평론가들이 다음 차를 기다린다.' }] },
      mass: { name: '대량 생산', desc: '많이 싸게 만드는 회사입니다.', add: { capacity: 0.06, cost: 0.02 },
        miles: [{ id: 'mass1', k: 'sold', at: 1000000, title: '국민 자동차 회사', news: '누적 판매 100만 대를 넘었다. 거리마다 이 회사 차가 보인다.' },
          { id: 'mass2', k: 'factory', at: 5, title: '거대 공장', news: '공장 5등급을 갖춰 한 해에 수십만 대를 만드는 회사가 됐다.' }] },
      quality: { name: '품질 제일', desc: '결함이 적고 위기에 강한 회사입니다.', add: { defects: 0.12, crisis: 0.15 },
        miles: [{ id: 'quality1', k: 'noRecall', at: 10, title: '믿고 사는 차', news: '창립 10년 동안 리콜이 한 번도 없었다. 소비자 조사에서 믿을 만한 회사 1위에 올랐다.' },
          { id: 'quality2', k: 'noRecall', at: 25, title: '품질의 대명사', news: '창립 25년 동안 리콜이 한 번도 없었다. 품질의 대명사로 불린다.' }] },
      motor: { name: '모터스포츠 혈통', desc: '경주로에서 이름을 알린 회사입니다.', add: { motor: 0.15, sports: 0.12, critic: 0.15 },
        miles: [{ id: 'motor1', k: 'motorWins', at: 1, title: '우승하는 회사', news: '모터스포츠 첫 우승. 경주로의 혈통이 증명됐다.' },
          { id: 'motor2', k: 'motorWins', at: 5, title: '경주로의 명가', news: '모터스포츠 통산 5번째 우승. 경주로의 명가로 불린다.' }] },
      lux: { name: '고급 지향', desc: '고급 브랜드와 부유층 손님에 강한 회사입니다.', add: { luxPts: 4, heritage: 0.25, rich: 0.08 },
        miles: [{ id: 'lux1', k: 'luxSub', at: 1, title: '고급차 그룹', news: '고급 브랜드를 세웠다. 고급차 그룹의 첫걸음이다.' },
          { id: 'lux2', k: 'luxTier', at: 2, title: '최고급 브랜드의 주인', news: '고급 브랜드가 최고급 격에 올랐다.' }] },
      export: { name: '수출 지향', desc: '해외 시장에 빨리 자리 잡는 회사입니다.', add: { entry: 0.25, aw: 0.2, abroad: 0.1 },
        miles: [{ id: 'export1', k: 'regions', at: 1, title: '수출 기업', news: '첫 해외 진출. 수출 기업의 길에 들어섰다.' },
          { id: 'export2', k: 'regions', at: 3, title: '세계로 가는 회사', news: '해외 세 권역에 모두 진출했다.' }] },
      talent: { name: '인재 제일', desc: '사람을 잘 뽑고 잘 키우는 회사입니다.', add: { hire: 5, train: 1, fresh: 0.04 },
        miles: [{ id: 'talent1', k: 'ace', at: 1, title: '인재 사관학교', news: '능력 90을 넘는 직원이 나왔다. 업계가 이 회사 출신을 찾는다.' },
          { id: 'talent2', k: 'staff', at: 30, title: '일하고 싶은 회사', news: '직원 30명을 넘었다. 취업 조사에서 일하고 싶은 회사로 꼽혔다.' }] },
    },
  },
  // 6.2.0 시나리오(설계서 9.15, 계산은 sim/start.ts). 시작 상황(연도·현금 배수·본사·공장·평판·빚·경쟁 세기) + 판 조건(rules) + 목표(k, 단계 3개, 기한 years년)
  // 목표 k: rep 평판 / sold 누적 판매(대) / net 순현금(현금 − 대출, 만원) / profit12 최근 12개월 이익(만원) / motorWins 모터스포츠 우승 횟수
  scenario: {
    tierNames: ['기준', '우수', '최우수'],
    list: {
      late: { name: '후발 주자', desc: '1995년에 늦게 뛰어듭니다. 경쟁사는 이미 크고 강합니다.', year: 1995, cash: 1, rivalMult: 1.1, rules: [] as string[],
        goal: { k: 'rep', at: [60, 120, 200], years: 20 } },
      rebuild: { name: '재건', desc: '빚이 많고 평판이 낮은 회사를 물려받았습니다. 빚을 갚고 다시 일으킵니다.', year: 1985, cash: 1, rep: 3, debt: 1.5, rules: [] as string[],
        goal: { k: 'net', at: [0, 100000000, 200000000], years: 15 } },
      evOnly: { name: '전기차만', desc: '2015년, 전기차만 만드는 회사로 시작합니다.', year: 2015, cash: 1, rules: ['evOnly'],
        goal: { k: 'sold', at: [300000, 450000, 700000], years: 15 } },
      bigOnly: { name: '고급차만', desc: '대형 세단·대형 SUV·스포츠카만 냅니다.', year: 2000, cash: 1, rules: ['bigOnly'],
        goal: { k: 'profit12', at: [5000000, 20000000, 50000000], years: 20 } },
      small: { name: '작은 회사', desc: '본사는 2등급까지, 차종은 세 개까지. 작게 오래 버는 회사를 만듭니다.', year: 1970, cash: 1, hqMax: 2, rules: ['hqMax', 'names3'],
        goal: { k: 'net', at: [20000000, 100000000, 450000000], years: 30 } },
      domestic: { name: '수출 없이', desc: '해외에 나가지 않고 국내 시장만으로 큽니다.', year: 1985, cash: 1, rules: ['noExport'],
        goal: { k: 'sold', at: [1000000, 2000000, 3000000], years: 30 } },
      motor: { name: '모터스포츠 명가', desc: '넉넉한 자금으로 시작합니다. 본사를 3등급으로 키워 투어링부터 나가고, 기한 안에 모터스포츠 우승을 쌓습니다.', year: 1985, cash: 2.5, rules: [] as string[],
        goal: { k: 'motorWins', at: [1, 3, 6], years: 25 } },
      crisis: { name: '위기의 시대', desc: '위기 사건이 잦음으로 고정됩니다. 흔들려도 평판을 지켜 냅니다.', year: 1985, cash: 1, crisis: 'often', rules: ['crisisFixed'],
        goal: { k: 'rep', at: [100, 200, 300], years: 30 } },
    },
    ruleText: { // 판 조건이 막는 일의 이유
      evOnly: '전기차만 만들 수 있습니다', names3: '차종은 세 개까지입니다', bigOnly: '대형 세단·대형 SUV·스포츠카·슈퍼카만 낼 수 있습니다',
      hqMax: '본사는 2등급까지입니다', noExport: '해외에 진출할 수 없습니다', crisisFixed: '위기 사건은 잦음으로 고정됩니다',
    },
    bigBodies: ['sedanL', 'suvL', 'sports', 'super'],
  },
  // 0.4.1 난이도(설계자 결정): 새 게임에서 고른다(인자를 빼면 easy). 예전 저장은 normal로 본다. 공식은 그대로, 아래 값을 읽는 자리에서 바꾼다.
  // cash: 시작 현금, loanBase: 대출 기본 한도, bankruptcyMonths: 파산 유예, rivalMult: 경쟁 차 A 배수, upkeepMult: 본사·공장 유지비 배수,
  // prototypeMult: 시제차 비용 배수, recallMult: 리콜 비용 배수(무상 수리 선택 포함), manyDefects: 평론 감점 결함 기준, bailouts: 구제 금융 횟수, repLossMult: 평판 감점 배수(혹평·리콜·단종, 0.5.1),
  // bigUpkeepMult(1.0.0): 공장 4등급 이상의 유지비 배수(upkeepMult 대신). 쉬움은 초반(공장 1~3등급) 유지비 절반을 그대로 두고 4등급부터 0.75배(쉬움의 중반 이후 돈이 보통의 2.5배를 넘지 않게)
  difficulty: {
    easy: { name: '쉬움', desc: '자금이 넉넉하고 경쟁이 약합니다. 처음 하는 분께 권합니다.', cash: 500000, loanBase: 500000, bankruptcyMonths: 24, rivalMult: 0.8, upkeepMult: 0.5, prototypeMult: 0.7, recallMult: 0.6, manyDefects: 20, bailouts: 2, repLossMult: 0.5, bigUpkeepMult: 0.75 },
    normal: { name: '보통', desc: '설계한 기본 균형입니다. 경영 게임에 익숙한 분께 맞습니다.', cash: 300000, loanBase: 300000, bankruptcyMonths: 12, rivalMult: 1, upkeepMult: 1, prototypeMult: 1, recallMult: 1, manyDefects: 15, bailouts: 1, repLossMult: 1, bigUpkeepMult: 1 },
    hard: { name: '어려움', desc: '자금이 빠듯하고 경쟁이 강하며, 구제 금융이 없습니다.', cash: 220000, loanBase: 200000, bankruptcyMonths: 6, rivalMult: 1.05, upkeepMult: 1.1, prototypeMult: 1, recallMult: 1, manyDefects: 15, bailouts: 0, repLossMult: 1, bigUpkeepMult: 1.1 },
  },
  exec: { // 0.7.0 임원(9.7). 금액 만원
    seats: [1, 2, 4, 5, 6, 6, 6, 6], // 본사 등급별 임원 자리 수
    allowance: 300, // 직원을 임원으로 임명하면 월급에 더하는 수당(월)
    allocMin: 0.5, // 5.6.1 생산 배분 자동 조정: 주문이 한도를 넘어도 대당 이익이 남는 차는 주문 비례 몫의 이만큼을 먼저 받는다(한 차만 0대가 되지 않게). 나머지는 대당 이익이 큰 차부터
    seatAllowance: [0, 0, 5000, 7000, 9000, 10000], // 0.8.0: 임원이 n명일 때 임원마다 더 붙는 수당(월). 2명까지(본사 1~2등급)는 0, 3명부터 누진. 임원이 정원 밖이 되어 균형을 여기와 replace(기준·폭·간격)로 맞춘다
    hiredPayMult: 1.6, // 외부에서 뽑은 임원의 월급 = 직원 월급 공식(능력) × 1.6
    postCost: 3000, candidates: 3, expireWeeks: 4, // 임원 공고비, 후보 수, 후보가 기다리는 주
    hireSkillMin: 45, hireSkillMax: 70, repBonusDiv: 10, // 외부 후보 능력 = 45~70 + 평판 효과/10(평판 100에서 +10, 1.0.0: 상한 대신 평판 효과가 완만해진다)
    match: 0.75, // 직원을 임명할 때 관련 직무가 아니면 임원 능력 = 직원 능력 × 0.75(관련 직무는 아래 related 배수)
    related: { hr: { sales: 1, tester: 0.85 }, product: { designer: 1, tester: 0.85 }, finance: { sales: 1 }, production: { tester: 1, engineer: 0.9 }, research: { engineer: 1 }, market: { sales: 1, designer: 0.9 }, world: { sales: 1, designer: 0.85 } } as Record<string, Record<string, number>>,
    tiers: [40, 60], // 임원 능력 40 미만: 뭉뚱그린 말(1단계), 60 미만: 대상만 짚음(2단계), 60 이상: 수치까지(3단계)
    delegateSkill: 45, // 위임을 켤 수 있는 임원 능력
    perExec: 2, reissueMonths: 6, worldOpenMax: 2, ignoredMonths: 18, reportsMax: 60, // 월 결산 때 임원별 제안 최대 2건, 같은 제안은 6개월(지운 제안은 18개월) 뒤에 다시, 보고함 60건 보관, 해외 진출 제안은 시장이 큰 2곳까지(7.10.0)
    hr: { growGap: 15, weakGap: 12, restWeeks: 2, trainCashMonths: 6, trainMax: 2 }, // 교육 권유: 성장 여지 15 이상, 해고 권유: 성장 한계 + 같은 직무 평균보다 12 낮음, 자동 교육: 현금이 운영비 6개월 치 이상, 동시에 2명까지
    replace: { cashMonths: 6, minGain: 25, capGain: 5, gapMonths: 24, rejectYears: 2, retryWeeks: 8, maxTries: 2 }, // 교체 고용: 현금이 운영비 6개월 치 초과, 기준 = max(대상 능력 + 25, 같은 직무 평균), 기준 + 5를 넘는 후보는 오지 않음, 같은 직무는 교체를 마친 뒤 24개월 동안 다시 제안하지 않음(0.8.0: 임원이 정원 밖이 되어 교체의 폭·빈도를 줄인다. 기준은 15 → 25), 거절하면 2년, 기준 미달이면 8주 뒤 한 번 더
    // 1.4.0 자동 채용·해고(인사 임원). 자동 채용: 현금 기준은 replace.cashMonths, 기준 미달이면 replace.retryWeeks 뒤 다시. 자동 해고: 판정은 hr.weakGap(성장 한계 + 같은 직무 평균보다 12 낮음),
    // 입사 tenureMonths개월 미만 제외, 한 달 1명, 직무별 minPerRole명·전체 minStaff명은 남김, 퇴직금을 내고도 운영비 fireCashMonths개월 치가 남을 때만
    autoStaff: { tenureMonths: 12, minPerRole: 1, minStaff: 4, fireCashMonths: 1 },
    research: { cashMonths: 6 }, // 자동 연구: 연구비를 내고도 운영비 6개월 치가 남을 때
    finance: { warnMonths: 6, avgMonths: 3, repayMonths: 6 }, // 현금 부족 예고: 최근 3개월 평균 손실이면 6개월 안에 바닥날 때, 대출 상환 권유: 갚고도 운영비 6개월 치가 남을 때
    product: { fullChangeLife: 0.55, faceliftPayback: 24 }, // 풀체인지 권유: 수명 막대 55% 아래, 페이스리프트 권유: 비용 회수 24개월 이내
    market: { minSales: 30, lowAwareness: 0.35 }, // 새 차급 권유: 예상 월 판매 30대 이상, 광고 권유: 인지도 35% 아래
  },
  // 1.3.0 세대교체 위임(기획 임원): 판매 중 세대 나이(개월) faceliftAt부터 페이스리프트(fullChangeAt − faceliftGap 전까지만), fullChangeAt부터(또는 수명 막대가 exec.product.fullChangeLife 아래로) 풀체인지.
  // 노후(life.oldMonths 72개월) 전에 다음 세대가 나오도록 개발 기간(약 10~12개월)만큼 앞서 시작한다. 현금: 예상 개발비 × cashDevMult + 운영비 cashMonths개월 치 이상일 때만.
  // waitReportMonths개월 넘게 못 하면 이유를 한 번 보고. 자동 출시: 결함을 다 잡았거나 시험이 maxTestWeeks주를 넘으면
  genAuto: { faceliftAt: 30, fullChangeAt: 58, faceliftGap: 18, cashDevMult: 1.5, cashMonths: 6, waitReportMonths: 6, maxTestWeeks: 28,
    splitTol: 0.3, splitWaitMonths: 12, splitWaitDrop: 2.5 }, // 4.1.0 풀체인지 팀 나누기: 나눈 팀의 예상 평론이 전작(전원 팀 예상이 더 낮으면 그 값)보다 splitTol 이하로만 낮으면 나눠 동시에.
  // splitWaitMonths개월 넘게 기다린 차종은 나눈 팀(또는 쉬는 직원 전원)으로라도 시작하되, 예상 평론이 전작보다 splitWaitDrop 넘게 떨어지면 기다린다(1.6.1 급락 방지)
  // 4.1.0 직속 전담팀(설계서 9.10, 계산은 sim/elite.ts). 본사 hq등급부터, 자리는 본사 등급별(정원과 따로), 개발팀 수와 별개인 한 팀. 위임·자동 처리는 쓰지 않는다
  elite: {
    hq: 3, seats: [0, 0, 4, 5, 7, 8, 10, 12],
    payMult: 2.5, // 월급 = 일반 월급 공식 × 2.5(옮겨 온 직원도 같다)
    // 전용 후보: refreshMonths개월마다 count명(직무는 디자이너·엔지니어·테스터 차례), 능력 abilityMin~abilityMax + 평판 효과/repDiv(최대 maxAbility), 성장 한계 = 능력 + potMin~potMax(최대 100). 시드 해시(게임 난수를 쓰지 않는다)
    cand: { count: 4, refreshMonths: 6, abilityMin: 76, abilityMax: 90, repDiv: 40, maxAbility: 96, potMin: 4, potMax: 12 },
    feeMult: 2.5, // 영입비 = 3등급 공고비 × 2.5
    // 자동 교육: 개발이 없는 동안. 주 수·연 횟수·능력 가산·비용 배수(일반 교육비 × costMult), 한계 = 성장 한계 + capAdd(최대 100)
    train: { weeks: 2, perYear: 4, gainMin: 2, gainMax: 4, costMult: 1.5, capAdd: 10, cashMonths: 3 },
    // 산출: 전담팀원의 주간 산출 × (1 + (out + 팀 호흡) × 기획 궁합). 궁합 = min(1, 차체·고객층 궁합)^compatExp × 동력 등급(tierFit[등급 − 1]). 결함은 산출 배수만큼 덜 생기고(같은 점수에 결함 1/배수), 시험은 배수만큼 빠르다
    out: 1.5, compatExp: 4, tierFit: [0.3, 0.6, 1],
    chem: { step: 0.05, max: 0.2 }, // 팀 호흡: 같은 구성으로 차를 완성할 때마다 +step(최대 max). 구성이 바뀌면 겹치는 비율(전담팀원 기준)만큼만 남기고 더한다
    noise: 0.4, // 전담팀 차의 평론 흔들림 배수(일반 ×1)
    opus: 9.5, awardBonus: 0.3, // 수작: 전담팀이 만든 평론 9.5 이상인 차. 시상식 점수 +0.3
  },
  former: { months: 12, feeMonths: 3 }, // 4.1.0 전 직원: 해고 뒤 12개월 동안 채용비(월급 3개월 치)로 다시 채용(능력·경력 그대로)
  // 7.2.0 라인업 로드맵(계획 도구, 균형과 무관): 항목 수 상한, 메모 글자 수, 목표 연도는 올해부터 yearsAhead년 뒤까지.
  // 연표: 올해 − past년부터 span년. 연표의 계획·개발 중 막대 길이는 genAuto.fullChangeAt(위임이 교체하는 나이)과 같게 어림한다
  roadmap: { max: 40, memoMax: 40, yearsAhead: 25, past: 2, span: 18, yearPx: 60 },
  // 7.2.0 재무 화면 대출 단추(화면 전용, 한도·이자는 loan): 빌리기 = 남은 한도 × borrowShares(1·2·5 × 10^n 만원으로 내림, minBorrow의 같은 자리 값이 하한) + 한도까지,
  // 갚기 = 잔액 × repayShares(내림, 하한 minRepay) + 모두 갚기(현금이 모자라면 갚을 수 있는 만큼)
  loanUi: { borrowShares: [0.1, 0.25, 0.5], minBorrow: [10000, 50000, 100000], repayShares: [0.25, 0.5], minRepay: 10000 },
  // 7.2.1 화면 움직임(화면 전용, sim과 무관). ms 단위. CSS 변수(--m-enter 등)도 여기 값으로 정한다(motion.ts의 applyMotionVars)
  // enter: 탭·구역 진입 페이드+밀림, roll: 숫자 굴리기, flip: 오늘 목록 항목이 제자리로 미끄러짐, flash: 지난달 손익(▲/▼) 바뀔 때 강조, grow: 막대·그래프 자라기
  // rollMaxSpeed: 이 빠르기(아주 빠름 4배) 이상이면 숫자를 굴리지 않고 바로 바꾼다
  motion: { enter: 220, roll: 400, flip: 220, flash: 700, grow: 450, fold: 200, press: 90, shift: 8, ease: 'cubic-bezier(.2,.8,.2,1)', rollMaxSpeed: 4 },
  notify: { dailyMs: 4000 }, // 7.6.0 기본이 '기록함만'인 일상 알림 종류를 화면에 띄우도록 켰을 때 떠 있는 시간(밀리초)
  nameMax: 16, // 1.5.0 차종 이름 최대 글자 수(이름 바꾸기 검증, 화면 입력칸 maxlength와 같다)
  derivative: { defectRate: 0.5 }, // 1.3.0 파생 모델 설계 중 결함은 보통의 절반 속도(차대를 그대로 쓴다). 종류별 수치는 data/variants.json
  // 1.3.0 개발 중 직원 성과: 배치된 직원마다 주당 확률 = chance × 능력, 크기는 능력에 비례(size [능력 0, 능력 100]). 프로젝트당 최대 maxPerProject건, 종류별 합계 상한 caps
  // (stat: 능력치 배수 합, cost: 원가 인하 합, acclaim: 인지도 가산 합, time: 줄인 설계 주). 세대 원가 인하 합은 costCutMax까지
  staffWins: { chance: 0.00012, maxPerProject: 3, caps: { stat: 0.08, cost: 0.02, acclaim: 0.06, time: 2 }, size: { stat: [0.015, 0.04], cost: [0.004, 0.012], acclaim: [0.015, 0.04], defects: [2, 6] }, costCutMax: 0.04 },
  devCheat: { cash: 5000000, reputation: 10 }, // 개발자 메뉴: 현금 +500억, 평판 +10
  forecast: { months: 3, spread: 0.3 }, // 0.5.0 출시 화면 예상 월 판매: 출시 3개월째 수요 ± 30%
  optionValue: { good: 1.05, bad: 0.8, fitMin: 0.2 }, // 1.0.0 옵션 값 = 원가 × good(그 옵션의 능력치에 대한 고객층 가중치 평균 ≥ fitMin) / bad(아니면). 차별 기준가에 더한다
  // 1.1.0 장비 구성(equip.ts). classPrice: 차급 경계(차체 기준가 2,000만 미만 소형, 4,500만 미만 중형, 그 위 대형·고급)
  // take: 기대 단계별 선택 사양 선택률 기본값, takeFit/takeMisfit: 고객층 궁합 배수, takeBigRare: 대형의 드문 장비 배수, optMarkup: 선택 사양 요금 = 원가 × 배수,
  // partBase·partPerRate: 선택 사양의 능력치 반영 = 0.3 + 0.5 × 선택률. missPen·optPen·freshBonus: 매력 배수(기대 장비 없음 −4.5%·선택 사양만 −1.5%·드문 장비를 기본으로 +2%, 최대 freshMax개), multMin: 하한.
  // review*: 평론 가감(기대 장비 없음 −0.3, 선택 사양만 −0.1, 드문 기본 장비 +0.15, 합 −1.5~+0.5).
  equip: { classPrice: [2000, 4500], take: { rare: 0.15, common: 0.4, expected: 0.75 }, takeFit: 1.3, takeMisfit: 0.5, takeBigRare: 1.5, takeMin: 0.03, takeMax: 0.9, optMarkup: 1.4,
    partBase: 0.3, partPerRate: 0.5, missPen: 0.045, optPen: 0.015, freshBonus: 0.02, freshMax: 3, multMin: 0.6,
    reviewMiss: 0.3, reviewOpt: 0.1, reviewFresh: 0.15, reviewMaxPen: 1.5, reviewMaxBonus: 0.5 },
  ledgerMonths: 24,
  price: { min: 0.6, max: 2.0 },
  pricePolicy: { pctMin: 80, pctMax: 120, pctChoices: [95, 100, 105] }, // 0.8.0 자동 가격: 기준가 유지 비율(%) 허용 범위와 화면 선택지
  // 0.10.0 실패한 차의 수습. 대상: 판매 중이고 평론 평균 reviewMax 이하이거나, 최근 poorMonths개월 평균 판매가 (공장 한도 ÷ 판매 차종 수)의 poorShare 미만
  rescue: {
    reviewMax: 4.5, poorMonths: 3, poorShare: 0.3,
    // 긴급 개선: 테스터·엔지니어가 fixWeeks주 시험만 한다(결함 감소는 시험과 같은 식). 주간 비용 = max(세대 개발비 × costShare ÷ fixWeeks, 그 팀의 보통 시험 한 주 비용 × testCostMult).
    // 뒤쪽 하한: 개선판이 '처음부터 시험을 더 한 경우'보다 싸지 않게(대충 내고 고치는 전략 방지). 끝나면 품질 × (1 + qGain), 평론·인지도·수명은 그대로. 세대당 1회
    fixWeeks: 8, costShare: 0.12, testCostMult: 1, qGain: 0.04,
    // 가격 인하 판매: 시장 기준가의 pct로 months개월 고정, 시작할 때 인지도 +awareness(광고 효과), 끝나면 자동 단종(평판 감점 없음). 수명 막대 lifeMax 이하이거나 평론 reviewMax 이하일 때만
    clearPct: 0.88, clearMonths: 6, clearAwareness: 0.08, lifeMax: 0.5,
  },
  // 0.10.0 판매 요인 분해의 기준 상태(이 값과 비교해 몇 % 깎거나 올렸는지). awareness: 기준 인지도, slumpShare·dropShare: 요약 한 줄을 띄우는 부진 기준
  factors: { awareness: 0.5, slumpShare: 0.3, dropShare: 0.3, minShow: 0.01 },
  todo: { candUrgentWeeks: 1, regUrgentMonths: 12 }, // 0.7.0 할 일 목록: 채용 후보가 이 주 이하로 남거나 규제 시행이 이 개월 이하로 남으면 급한 일
  // 1.2.0 전기차 시대(ev.ts). 동력이 events.charging.powertrain(전기)인 차에만 적용한다
  ev: {
    // 배터리 용량: cost = 전기 원가 가산(ptCostAdd) 배수, range = 주행 거리 배수, charge = 충전 시간 배수.
    // value = 시장이 쳐 주는 값 ÷ 원가 차이(차급별). 소형차는 작은 배터리의 절감분을 덜 깎아 주고, 대형차는 큰 배터리 값을 더 쳐 준다(표준은 지금과 같다)
    battery: {
      small: { name: '소형', cost: 0.7, range: 0.7, charge: 0.8, value: { small: 0.8, mid: 1, big: 1.2 } },
      std: { name: '표준', cost: 1, range: 1, charge: 1, value: { small: 1, mid: 1, big: 1 } },
      large: { name: '대형', cost: 1.4, range: 1.35, charge: 1.25, value: { small: 0.8, mid: 0.95, big: 1.05 } },
    },
    // 표준 배터리 주행 거리(km): 전기 동력 단계별 표(직선 보간), 표 뒤로는 단계마다 perLevel씩(연구로 계속 는다)
    range: { levels: [7, 8, 9, 10, 11, 12, 13, 14], km: [150, 220, 310, 420, 490, 550, 600, 640], perLevel: 30 },
    // 기대 주행 거리: 중형 기준 연도 표(표 뒤로는 마지막 값), 차급 배수(도심형 소형차는 덜 기대한다)
    expect: { years: [2010, 2015, 2020, 2025, 2030, 2040, 2050, 2060], km: [150, 200, 300, 400, 470, 550, 620, 660], class: { small: 0.65, mid: 1, big: 1.2 } },
    // 주행 거리 매력 = f(이 차) ÷ f(같은 단계 표준 배터리), f(u) = u^low(기대 미만) / 1 + high × min(u − 1, cap)(기대 이상), u = 주행 거리 ÷ 기대. 표준 배터리는 늘 1(지금과 같다)
    appeal: { low: 0.6, high: 0.15, cap: 0.5, min: 0.7, max: 1.15 },
    // 충전 속도: 충전 연구 단계(0~)별 10→80% 충전 분(표준 배터리)과 매력 가산. 표 뒤로는 마지막 값
    charge: { minutes: [60, 35, 20, 12, 8], appeal: [0, 0.04, 0.07, 0.09, 0.1] },
    // 전용 플랫폼: 실용 × (1 + u), 주행 거리 × (1 + range), 전기 원가 가산 × (1 − costCut)
    platform: { u: 0.06, range: 0.08, costCut: 0.2 },
    // 배터리 자체 생산: 등급별 건설비·월 유지비·전기차 대당 원가 절감·공사 개월. tech: 지을 수 있게 되는 연구
    plant: { tech: 'ec_ev', levels: [
      { cost: 3000000, upkeep: 150000, cut: 0.03, buildMonths: 9 },
      { cost: 15000000, upkeep: 500000, cut: 0.06, buildMonths: 12 },
      { cost: 60000000, upkeep: 1500000, cut: 0.09, buildMonths: 15 },
    ] },
  },
  // 3.0.0 자회사(sim/subs.ts, 설계서 9.9). 금액 만원, 기간 개월. 자회사 모델은 경쟁 모델(rivals)과 같은 구조(세대·주기·기본 A)로 그 차급 수요를 나눠 갖는다
  subs: {
    hqMin: 4, maxByHq: [0, 0, 0, 1, 3, 4, 4, 4], // 세울 수 있는 본사 등급, 본사 등급별 자회사 수 상한
    kinds: {
      // cost: 설립비, rep: 필요 평판, bodies·segments: 맡을 수 있는 차급·고객층(segment: 기본 고객층),
      // price·unitCost·vol: 시장 기준가·대당 원가·판매 대수 배수, a: 모델 세기(기본 A) 가산, rep0: 설립 때 브랜드 평판 = 본사 평판 × rep0
      premium: { name: '고급 브랜드', cost: 20000000, rep: 120, bodies: ['sedanM', 'sedanL', 'coupe', 'suv', 'suvL', 'sports', 'roadster', 'cuv', 'super'], segments: ['rich', 'enthusiast', 'youth'], segment: 'rich', price: 1.3, unitCost: 1.2, vol: 0.7, a: 0.03, rep0: 0.6, color: '#2b3a55' },
      value: { name: '보급형 브랜드', cost: 15000000, rep: 100, bodies: ['kei', 'hatch', 'sedanS', 'suvS', 'minivan', 'sedanM', 'sedanC', 'van', 'cuv'], segments: ['worker', 'family', 'youth', 'fleet'], segment: 'worker', price: 1, unitCost: 0.97, vol: 1.15, a: 0, rep0: 0.4, color: '#d9822b' },
      parts: { name: '부품 회사', cost: 10000000, rep: 100, color: '#5b7f5a' },
      finance: { name: '할부 금융', cost: 10000000, rep: 100, color: '#4a6fa5' },
      // 3.5.0 인수 브랜드(설립하지 않고 경쟁사를 사서 만든다). 모든 차급·고객층, 시장 가격·원가·물량은 경쟁사 때와 같게(1), 설립비 자리는 인수 때 자본(sub.cost)이 대신한다
      acquired: { name: '인수 브랜드', cost: 20000000, rep: 0, bodies: ['sedanS', 'sedanM', 'sedanL', 'hatch', 'coupe', 'minivan', 'kei', 'suvS', 'suv', 'suvL', 'pickup', 'sports', 'sedanC', 'offroader', 'van', 'roadster', 'cuv', 'super'], segments: ['youth', 'family', 'worker', 'rich', 'fleet', 'enthusiast'], segment: 'worker', price: 1, unitCost: 1, vol: 1, a: 0, rep0: 1, color: '#777777' },
    },
    defaultSub: { dividend: 50, share: 1 }, // 설립 때 배당 50%·공유 보통, 전략은 브랜드 growth·사업 stable
    switchMonths: 6, // 전략 전환 기간(효과가 이 기간에 걸쳐 직선으로 바뀐다)
    evFrom: 2010, // 전동화 전환을 고를 수 있는 해
    evPace: 2, // 3.1.1 전동화 전환: 라인업의 전기차 수 = 올림(모델 수 × min(1, 충전 인프라 × 이 값)), 전략 원가 배수(0.95)는 전기차에만. 충전 인프라가 모자란 2010년대에도 가솔린 모델이 남아 바닥을 받친다
    capPerCar: 4000, // 월 생산 한도 = 자본 ÷ 이 값(대)
    capitalPerModel: 10000000, // 모델 수 상한 = max(1, 자본 ÷ 이 값)(영역의 차급 수 이내)
    upkeep: 0.002, // 월 유지비 = 쓰는 자본 × 이 값(브랜드: min(자본, 판매 대수 × capPerCar), 사업: 자본). 남는 자본(유보·과잉 투자)에는 유지비가 없다
    dev: 20, // 모델 하나의 월 개발비 = 시장 기준가 × 이 값 × 전략·공유 배수
    pricePe: 2, // 가격을 기준(종류 배수)보다 내리면 세기 × (기준/가격)^이 값
    noise: 0.06, // 세대마다 기본 A ± 이 값(해시)
    presA: 0.1, noPres: 0.25, presCost: 0.04, presAllowance: 300, // 사장 능력 q = 능력/100(없으면 noPres): 기본 A + presA × (q − 0.5), 원가 × (1 − presCost × (q − 0.5) × 2), 사장 월급 = 직원 월급 + 수당
    techA: 0.16, // 본사 기술 수준(그해까지 나온 기술 중 연구한 몫 f): 기본 A + techA × (f − 1)(다 연구했으면 0)
    investA: 0.04, investMax: 0.2, // 본사가 넣은 돈(설립비 + 추가 투자)이 설립비의 2배가 될 때마다 기본 A + investA(최대 investMax). 재투자(이익 유보)는 생산 한도·모델 수만 늘린다
    repA: 0.05, repCap: 200, // 브랜드 평판: 기본 A + repA × (min(평판, repCap) − 100)/100
    aw: { base: 0.45, repDiv: 250 }, // 인지도: 점유 점수 × min(1, base + min(평판, repCap)/repDiv)(새 브랜드는 덜 알려져 있다)
    repDrift: 0.02, // 브랜드 평판은 해마다 본사 평판 × rep0 쪽으로 2%씩
    shareFx: [{ a: 0.02, dev: 1.15, cost: 1.03 }, { a: 0, dev: 1, cost: 1 }, { a: -0.04, dev: 0.75, cost: 0.94 }], // 공유 범위 좁게·보통·넓게: 기본 A(추정 평론 × 10), 개발비, 대당 원가
    cannibal: 0.25, // 제 살 깎기: 본사 차의 경쟁 합에 같은 차급 자회사 모델 A^지수 × 이 값을 더한다
    sellShare: 0.7, // 매각 대금 = 자본 × 이 값
    reportsMax: 40, monthsMax: 24,
    // 전략별 효과(전환 중에는 비중대로 섞는다). a: 기본 A 가산(rival은 상대의 주력 차급에서만), price·cost·dev·vol: 배수, payout: 배당 비율 배수(최대 100%),
    // cycle: 세대교체 주기(개월), max: 모델 수 상한(0 = 자본 상한까지, -1 = 지금 수 유지), subRep·hqRep: 해마다 자회사·본사 평판 가산
    strat: {
      growth: { name: '성장 중심', a: 0, price: 1, cost: 1, dev: 1.0, vol: 1.08, payout: 0.4, cycle: 54, max: 0, subRep: 0, hqRep: 0 },
      share: { name: '점유율 중심', a: 0.06, price: 0.96, cost: 1, dev: 0.9, vol: 1.1, payout: 1, cycle: 60, max: 0, subRep: 0, hqRep: 0 },
      profit: { name: '수익 중심', a: -0.03, price: 1.03, cost: 0.95, dev: 0.7, vol: 1, payout: 1.4, cycle: 78, max: -1, subRep: 0, hqRep: 0 },
      rival: { name: '경쟁사 대응', a: 0.1, price: 0.96, cost: 1, dev: 1.2, vol: 1, payout: 1, cycle: 48, max: 0, subRep: 0, hqRep: 0, noise: 2.5 },
      tech: { name: '기술 선도', a: 0.1, price: 1.07, cost: 1.02, dev: 1.1, vol: 1, payout: 1, cycle: 54, max: 0, subRep: 1.5, hqRep: 0.3 },
      stable: { name: '안정 유지', a: -0.01, price: 1, cost: 0.98, dev: 0.75, vol: 1, payout: 1, cycle: 72, max: -1, subRep: 0, hqRep: 0 },
      niche: { name: '틈새 공략', a: 0.02, price: 1.07, cost: 1, dev: 0.9, vol: 1, payout: 1, cycle: 66, max: 2, subRep: 0.5, hqRep: 0 },
      prestige: { name: '명성 구축', a: 0.2, price: 1.5, cost: 1.15, dev: 0.6, vol: 0.45, payout: 1, cycle: 60, max: 1, subRep: 4, hqRep: 1 },
      ev: { name: '전동화 전환', a: 0.02, price: 1, cost: 0.95, dev: 1.2, vol: 1, payout: 1, cycle: 60, max: 0, subRep: 0.5, hqRep: 0.2 },
    },
    business: ['growth', 'profit', 'stable'], // 사업 자회사가 고를 수 있는 전략
    notFor: { premium: ['share'], value: ['prestige'] } as Record<string, string[]>, // 브랜드 종류에 맞지 않는 전략
    // 사업 자회사: 규모 = min(scaleMax, (자본 ÷ 설립비)^0.5) × 사장 배수(0.75 + q/2) × 전략 배수(fx). 부품: 본사 원가 × (1 − cut × 규모)(최대 cutMax), 이익 = 본사 원가 × margin × 규모.
    // 금융: 본사 판매 × (1 + boost × 규모)(최대 boostMax), 이익 = 본사 매출 × financed × spread × 규모
    parts: { cut: 0.01, cutMax: 0.03, margin: 0.005 },
    finance: { boost: 0.015, boostMax: 0.04, financed: 0.3, spread: 0.014 },
    scaleMax: 3,
    bizFx: { growth: { fx: 1, margin: 0.9 }, profit: { fx: 0.85, margin: 1.35 }, stable: { fx: 1, margin: 1 } } as Record<string, { fx: number; margin: number }>,
    // 3.1.0 직접 운영·제작 지시·배지(설계서 9.9). 자회사 차는 본사 신차 기획과 같은 계산(planPreview·criticScores)으로 사양·평론을 정하고, 세기(기본 A)는 평론에서 거꾸로 정한다:
    // 기본 A = 그때 경쟁 차 기본 A + (평론 − 6) ÷ 10 + 종류 + 공유 범위 + 본사 투자 + 브랜드 평판(추정 방식의 평론 셈을 뒤집은 것). 개발비는 처음에 한 번(달마다 내는 개발비 없음)
    team: { roles: ['designer', 'designer', 'engineer', 'engineer', 'engineer', 'tester', 'tester'] as const, floor: 45, presBonus: 15 }, // 팀 능력을 대신하는 가상 팀: 직무 7명(본사 3~4등급 개발팀 한 팀 규모), 능력 = max(floor, 본사 개발 직원 평균) + presBonus × 사장 능력/100(사장이 없으면 0)
    planCost: 0.6, // 직접 기획·제작 지시의 개발비 = 본사 신차 개발비 계산 × 이 값 × 공유 범위 개발비 배수(본사 차대·시제차 설비를 함께 쓴다)
    shareLag: [5, 2, 0], shareTier: [2, 3, 3], // 공유 범위 좁게·보통·넓게: 나온 지 이 햇수가 안 된 본사 동력·장비는 쓰지 못한다, 동력 등급 상한
    character: { // 제작 지시의 성격: 개발 방향(합 10, 항목당 4 이하)
      luxury: { name: '고급', dir: { P: 2, E: 0, U: 2, D: 3, Q: 3 } },
      sport: { name: '스포츠', dir: { P: 4, E: 0, U: 1, D: 3, Q: 2 } },
      value: { name: '실속', dir: { P: 1, E: 4, U: 3, D: 1, Q: 1 } },
    },
    band: { // 가격대: 동력 등급(공유 범위 상한 안), 예산, 가격 배수
      low: { name: '낮게', tier: 1, budget: 'low', price: 0.9 },
      mid: { name: '보통', tier: 2, budget: 'normal', price: 1 },
      high: { name: '높게', tier: 3, budget: 'high', price: 1.1 },
    },
    defaultOrder: { premium: { character: 'luxury', band: 'high' }, value: { character: 'value', band: 'mid' }, acquired: { character: 'value', band: 'mid' } }, // 자회사가 스스로 다시 개발할 때(지시 차의 성격이 없으면)
    badge: { costShare: 0.3, timeShare: 1 / 3, critic: -0.5, cannibal: 1 }, // 본사 차 배지: 개발비 = 원본 세대 개발비 × 30%, 기간 = 원본 개발 기간 ÷ 3, 평론 −0.5, 본사 원본과의 자기 잠식 = a² × 1(일반 자회사 모델은 0.25)
    modelPrice: { min: 80, max: 130 }, // 직접 운영의 모델 가격: 브랜드 기준 가격의 80~130%
    target: { subRep: 3, hqRep: 0.5, maxSold: 10000000, maxProfit: 1e10 }, // 연간 목표를 이루면 브랜드 평판 +3, 본사 평판 +0.5(미달 벌칙 없음)
  },
  // 3.5.0 경쟁 2부(설계서 7.4, 계산은 sim/rivalry.ts). 사용자 균형 원칙: 쓰면 이득, 당하는 쪽은 약하게, 초반 파산·숫자 폭주만 막는다. 무작위는 시드 해시(게임 난수를 쓰지 않는다)
  rivalry: {
    on: true, // 끄면 경쟁 2부의 월초·월말 처리가 모두 멈춘다(기존 판 결과 회귀 점검용, rival200 테스트)
    // 대응 신차: 지난달 내 판매가 그 차급 월 규모의 share 이상이고 경쟁사 각각의 점유보다 크면, 그 차급이 가장 강한(rivals.json cells) 경쟁사가 delayMin~delayMax개월 뒤 맞불 모델을 낸다.
    // 맞불 모델의 기본 A = 평소 새 모델 + boost(추정 평론 +0.5). 같은 차급에는 출시 뒤 cooldown개월 동안 다시 예고하지 않는다. from년 전에는 없다(1.0.0 경쟁사의 대응과 같은 시기)
    counter: { share: 0.2, delayMin: 12, delayMax: 24, boost: 0.05, cooldown: 72, from: 1985 },
    // 가격 전쟁: 설립(시작) 뒤 startYears년(난이도별)이 지나면, 해마다 perYear 확률(달마다 나눠 굴림)로 경쟁사 하나가 내가 차를 파는 한 차급에서 cutMin~cutMax만큼 monthsMin~monthsMax개월 가격을 내린다.
    // 그동안 그 경쟁 차 세기 × (1 + 인하 폭 × aPer). 따라 내리면 그 기간 그 차급 내 차 가격 × (1 − 인하 폭)(끝나면 원래대로). 다음 전쟁은 끝나고 gap개월 뒤부터
    war: { startYears: { easy: 10, normal: 6, hard: 4 } as Record<string, number>, perYear: 0.35, cutMin: 0.04, cutMax: 0.08, monthsMin: 3, monthsMax: 6, aPer: 1.5, gap: 12, answerWeeks: 2 },
    // 이직 제안: 같은 시작 시점부터 해마다 perYear 확률로, 능력 상위 top명 중 한 명에게. 붙잡으면 월급 + raise(지금 월급 대비), 능력 + ability(잠재력 안), 컨디션 + condition. 직원은 어느 쪽이든 남는다
    poach: { perYear: 0.4, minStaff: 5, top: 3, raise: 0.1, ability: 2, condition: 0.15, gap: 6 },
    // 경쟁사 인재(영입 후보): 본사 hqMin등급부터 refreshMonths개월마다 count명. 능력 = 지금 직원 상위 평균 + addMin~addMax(최대 maxAbility), 월급 웃돈 = 직원 월급 × payPremium,
    // 영입비 = 월급(웃돈 포함) × feeMonths. 영입하면 그 경쟁사 세기 × (1 − weaken)(최대 weakMax까지 쌓인다)
    talent: { hqMin: 3, count: 2, refreshMonths: 6, addMin: 8, addMax: 18, minAbility: 60, maxAbility: 95, payPremium: 0.3, feeMonths: 12, weaken: 0.01, weakMax: 0.05 },
    // 기술 제휴: 본사 hqMin등급부터, 동시에 max곳, months개월. 계약금 = 지금 앞뒤 5년에 나온 기술의 평균 연구비 × feeTechs. 제휴 중 주간 연구 점수 × (1 + speed),
    // 그 경쟁사가 앞선 분야(rivals.json field)의 기술(그해까지 나온 것, 선행 기술 완료)을 연구비 × buyMult에 바로 사 온다
    alliance: { hqMin: 3, max: 2, months: 36, feeTechs: 2, speed: 0.25, buyMult: 1.5 },
    // 시상식(12월 결산): 그해(최근 window개월)에 나온 차가 겨룬다. 점수 = 부문 점수 ± jitter(시드 해시). 수상하면 본사 평판 + rep, 그 차 판매 × (1 + salesBoost) boostMonths개월, 인지도 + awareness.
    // 자회사 차가 받으면 브랜드 평판 + subRep와 같은 판매 보너스. 미수상 벌칙 없음
    awards: {
      window: 12, jitter: 0.3, salesBoost: 0.08, boostMonths: 12, awareness: 0.05, subRep: 2,
      cats: [
        { id: 'overall', name: '올해의 차', rep: 3, score: 'critic', bodies: null },
        { id: 'small', name: '올해의 소형차', rep: 1.5, score: 'critic', bodies: ['kei', 'hatch', 'sedanS', 'suvS', 'sedanC'] },
        { id: 'family', name: '올해의 패밀리카', rep: 1.5, score: 'critic', bodies: ['sedanM', 'sedanL', 'minivan', 'suv', 'suvL', 'cuv', 'van'] },
        { id: 'fun', name: '올해의 스포츠·레저', rep: 1.5, score: 'critic', bodies: ['coupe', 'sports', 'pickup', 'offroader', 'roadster', 'super'] },
        { id: 'tech', name: '올해의 기술상', rep: 1, score: 'tech', bodies: null },
        { id: 'design', name: '올해의 디자인상', rep: 1, score: 'design', bodies: null },
      ] as { id: string; name: string; rep: number; score: 'critic' | 'tech' | 'design'; bodies: string[] | null }[],
      keep: 300, // 기록 보관 개수
    },
    // 자회사 상장: 브랜드 자회사, 설립(인수) 뒤 years년·지난 12개월 흑자. 판 지분의 합은 steps 중 하나(최대 49%). 평가액 = 자본 + 지난 12개월 이익 × per
    ipo: { years: 3, steps: [20, 30, 49], per: 10 },
    // 경쟁사 인수: 본사 hqMin등급, 자회사 상한 안, 마지막 한 곳은 못 산다. 평가액 = 그 회사 연 매출 어림(칸 규모 × 점유 × 시장 기준가) × salesMult, 값 = 평가액 × (1 + premium).
    // 인수 브랜드의 자본 = 값 × capital, 브랜드 평판 = max(본사 평판, rep). 빈 몫: 인수한 회사의 세기는 남은 경쟁사가 absorb만큼 이어받는다(경쟁 합에 세기^지수 × absorb로 남는다)
    acquire: { hqMin: 5, salesMult: 0.6, premium: 0.3, capital: 0.5, rep: 140, absorb: 0.5, minPrice: 10000000 },
    logMax: 60,
  },
  // 4.0.0 세계 시장 1부(설계서 7.5, 계산은 sim/world.ts, 권역 자료는 data/regions.json). 금액 단위 만원. 권역 성격 수치는 일반적 경향을 반영한 게임용 가정
  world: {
    hqLevel: 3, // 진출 조건: 본사 3등급 + 권역별 평판(regions.json rep). 진출비는 권역별(entry), '수출 호황'(exportEase) 동안 그 배수
    awStart: 0.15, awBase: 0.12, awRepDiv: 250, awRate: 0.04, // 권역 브랜드 인지도: 시작 0.15, 목표 = 0.12 + 권역 평판 효과/250 + 판매 법인 가산, 매달 (목표 − 지금) × (0.04 + 법인 가산)씩
    // 권역 평판: 시작 = 국내 평판 × 0.25. 매달 + min(repYearMax, 그달 판매 × 12 / repSoldDiv) / 12 × (1 + 현지 공장 등급 × plant.rep) × (1 + repCrit × max(0, 그 권역에서 팔린 차의 평론 평균 − repCritBase)) × (1 + repOffice[판매 법인 등급])
    // 7.6.0(사용자 요청 "해외 평판 너무 천천히 오름"): 한 해 상한 3 → 8, 평론·판매 법인 가산을 새로 넣음. 7.5.0과 같게 하려면 repYearMax 3·repCrit 0·repOffice 모두 0
    repCarry: 0.25, repSoldDiv: 4000, repYearMax: 8, repCrit: 0.05, repCritBase: 5, repOffice: [0, 0.05, 0.1, 0.15, 0.25],
    capShare: [0.03, 0.08, 0.15, 0.3, 0.5], // 권역 판매 상한(그 권역 월 시장 규모의 몫): 수출만 / 판매 법인 1·2·3·4등급
    // 판매 법인 1~4등급: 투자비·월 유지비(× 권역 officeMult), 인지도 목표 가산·수렴 가산(0등급 = 법인 없음), 승급 조건 본사 등급·그 권역 평판(0 = 조건 없음).
    // 7.5.0 4등급(2020년대 수출 주문이 3등급 상한(30%)의 0.97배라 공장 9·10등급이 쓰이지 않았다. 사용자 지시): 상한 50%(봇 측정: 45%면 공장 9등급에 닿는 판이 6판 중 3판, 50%면 5판),
    // 투자비 3등급의 6배쯤(× 권역 배수 1.75~3조), 유지비 3배, 본사 7등급 + 그 권역 평판 120(봇 기준 북미 2010년대 초, 신흥 시장 2020년대 초)
    office: { cost: [1000000, 10000000, 40000000, 250000000], upkeep: [50000, 250000, 800000, 2400000], aw: [0, 0.15, 0.3, 0.45, 0.6], rate: [0, 0.03, 0.06, 0.1, 0.14],
      hq: [0, 0, 0, 7], rep: [0, 0, 0, 120] },
    pricePcts: [0.94, 0.97, 1, 1.03, 1.06], repriceMonths: 6, // 자동 권역 가격: 권역 기준가(차별 기준가 × 권역 가격 수준)의 이 비율 중 이익이 가장 큰 값, 6개월마다(판이 바뀌면 바로) 다시 셈
    autoMinSales: 15, autoLossMonths: 3, // 자동 수출: 예상 월 판매 15대 이상이고 대당 이익이 남는 차를 넣고, 3개월 연속 적자면 뺀다
    // ---------- 5.5.0 세계 시장 2부(설계서 7.5 2부) ----------
    // 현지 공장: 판매 법인 office등급 이상인 권역에 1~4등급(월 생산·건설비·월 유지비, 금액은 × 권역 plantMult(regions.json)). 국내 공장보다 작고 대당 고정비가 높다(조립 공장).
    // 현지 공장이 만든 차는 관세·운송비 0, 국내 공장 한도를 쓰지 않는다(그 권역 판매 상한 안). 대신 대당 원가 × costMult(현지 부품 조달·인건비).
    // 등급마다 권역 인지도 목표 + aw, 수렴 + rate, 권역 평판 성장 × (1 + rep). 5.5.0 봇 측정: 국내 공장 3·4·5등급 크기(3천·8천·2만 대)면 60년 현금이 3.5배가 되어(생산 한도가 풀려서) 줄였다
    plant: { office: 2, costMult: 1.04, aw: 0.02, rate: 0.005, rep: 0.1,
      levels: [{ capacity: 2000, cost: 9000000, upkeep: 100000, months: 9 }, { capacity: 5000, cost: 25000000, upkeep: 250000, months: 12 }, { capacity: 10000, cost: 60000000, upkeep: 500000, months: 15 },
        { capacity: 20000, cost: 140000000, upkeep: 1000000, months: 18, office: 3 }] as { capacity: number; cost: number; upkeep: number; months: number; office?: number }[] }, // 7.3.0 4등급: 판매 법인 3등급(판매 상한 30%)부터, 유지비는 한도 1대당 50만원(3등급과 같게)
    // 무역 사건: 진출한 권역마다 해마다 perYear 확률(달마다 나눠, 시드 해시), 같은 권역은 지난 사건이 끝나고 gap개월 뒤부터. 종류는 w 비중으로 고른다.
    // 관세 인상(관세율 + add)·인하(× mult), 환율(그 권역 판매가로 받는 돈 × mult), 수입 규제(판매 상한 × mult). 현지 공장이 있는 권역은 관세 인상·수입 규제를 받지 않는다.
    // 무역 협정(결정): 관세 × (1 − cut) 영구. 기다리면 wait개월 뒤, 로비 비용을 내면 fast개월 뒤. 로비 비용 = 앞당겨 아끼는 관세 어림 × lobby(최소 minLobby)
    trade: { perYear: 0.4, gap: 12,
      kinds: [
        { id: 'tariffUp', w: 2, value: 0.08, min: 12, max: 24 }, { id: 'tariffDown', w: 1, value: 0.5, min: 12, max: 24 },
        { id: 'fxUp', w: 1.5, value: 1.05, min: 6, max: 12 }, { id: 'fxDown', w: 1.5, value: 0.95, min: 6, max: 12 },
        { id: 'quota', w: 1, value: 0.5, min: 6, max: 12 }, { id: 'deal', w: 1, value: 0.5, min: 0, max: 0 },
      ] as { id: 'tariffUp' | 'tariffDown' | 'fxUp' | 'fxDown' | 'quota' | 'deal'; w: number; value: number; min: number; max: number }[],
      wait: 36, fast: 3, lobby: 0.3, minLobby: 50000 },
    // 자회사 해외 판매: 본사 판매 법인을 함께 쓴다(진출비 없음). 판매 상한은 자회사마다 본사와 같은 비율. 인수 브랜드의 권역 인지도 = max(본사 권역 인지도, 그 회사의 권역 세기 × inherit)
    sub: { inherit: 0.6, minSales: 15 },
    // 해외 담당 임원(exec 'world'): 권역 인지도 수렴 + awRate × 능력/100
    exec: { awRate: 0.02 },
    // ---------- 7.11.0 세계 시장 확장 2부(계산은 sim/world.ts). on: false면 7.10.0과 같은 판(테스트 도구 cut7110) ----------
    // payback: 판매 법인 승급이 이득인 등급 = 지금 주문·대당 이익으로 월 이익(판매 − 유지비) − 쌓인 승급 투자비 ÷ payback이 가장 큰 등급(화면 안내, 봇·해외 임원은 그 등급까지만 올린다).
    // lateMult(7.10.0)는 투자비(판매 법인 2등급부터·현지 공장 건설비)에만 곱하고 유지비에는 곱하지 않는다(옛 저장의 유지비가 갑자기 오르지 않게). highTariff: 관세가 이 이상이면 '관세 높은 권역'(현지 생산 안내, 봇·임원의 합작 진입)
    p2: { on: true, payback: 120, highTariff: 0.2,
      // 합작 법인: 진출 전(또는 수출만 하고 현지 공장이 없는) 권역에 세운다. 투자비 = (진출비(진출 전일 때) + 판매 법인 1등급 투자비) × cost, 판매 법인 1등급으로 시작.
      // 상대 회사 공장에서 만들어 관세·운송비가 없고 국내 공장 한도를 쓰지 않는다(대당 원가 × 현지 공장 costMult, 판매 상한 안). 권역 손익(유지비 뺀 뒤)의 share를 상대가 가져간다(적자도 나눈다).
      // 합작 중 판매 법인 승급 투자비는 (1 − share)만 낸다. 지분 인수: 값 = share × max(쌓인 투자 가치, 최근 12개월 권역 이익(나누기 전) × buyYears), 인수하면 합작 공장이 내 현지 공장 plant등급이 된다
      jv: { share: 0.5, cost: 0.6, buyYears: 4, plant: 2, botYears: 5 }, // botYears: 봇·임원은 인수 값이 최근 12개월 상대 몫의 이만큼 이하면 산다
      // 현지 전략 모델: 판매 중인 차를 한 권역 취향에 맞춘 판. 판매 법인 office등급(또는 합작)부터, 개발비 = 그 세대 개발비 × share(최소 min), months개월(현지 연구소 speed만큼 짧게).
      // 나오면 그 권역에서 그 차 수요 × (1 + sales), 그 권역 평판 성장 × (1 + rep × 전략형 판매 몫). 세대가 바뀌면 새로 만든다
      lm: { office: 2, share: 0.3, min: 50000, months: 6, sales: 0.15, rep: 0.3 },
      // 현지 연구소·디자인 센터 1~3등급: 판매 법인 office등급부터. 투자비·월 유지비 × 권역 officeMult(투자비는 lateMult도), 권역 수요 + demand, 권역 평판 성장 × (1 + rep), 전략 모델 개발 기간 − speed
      lab: { office: 2, cost: [50000000, 120000000, 300000000], upkeep: [300000, 800000, 1800000], demand: [0.05, 0.1, 0.15], rep: [0.1, 0.2, 0.35], speed: [0.2, 0.35, 0.5] },
      // 환율: 권역별로 천천히 오르내리는 판매 대금 배수(시드로 위상만 다른 두 사인파 합, 장기 평균 0). from년부터 ramp년에 걸쳐 커진다. 폭 amp(권역별, 없으면 base), 현지 생산(현지 공장·합작)이 있으면 × (1 − local)
      fx: { from: 1980, ramp: 5, base: 0.05, amp: { sea: 0.07, ind: 0.08, sa: 0.1, mea: 0.06 } as Record<string, number>, periods: [97, 41], w: [0.65, 0.35], local: 0.5 },
      // 권역 규제: 국내 규제를 regLead년 당겨 따르는 것·유럽 내연기관 규제(시대 사건)와 함께 한 체계(sim/world.ts regionRules). notice년 앞서 화면·뉴스로 알린다.
      // list: 그 권역만의 규제(게임용 가정). 장비가 없거나 금지 동력인 차는 그 권역에서 못 팔 뿐 벌금은 없다
      reg: { notice: 3, list: {
        na: [{ name: '후방 시야 기준', year: 2018, month: 5, options: ['rearCamera'] }],
        eu: [{ name: '유럽 안전 기준 강화', year: 2022, month: 7, options: ['adas'] }],
        ea: [{ name: '동아시아 배출 기준 강화', year: 2030, month: 1, powertrains: ['diesel'] }],
        oc: [{ name: '오세아니아 안전 기준 강화', year: 2025, month: 1, options: ['adas'] }],
      } as Record<string, RegionReg[]> },
    },
  },
  // 5.6.0 모터스포츠(설계서 9.11, 계산은 sim/motor.ts). 금액 단위 만원. 시즌은 1년: 2월 말에 그해 계획을 확정하고, 3~12월 월 결산마다 경기 한 번(10경기), 12월 결산에 최종 순위와 보상.
  // 팀 전력 = 예산 단계 점수 × (낸 예산 ÷ 낼 예산) + 관련 연구 점수 × (그해까지 나온 관련 기술 중 완료한 몫) + 출전 차 점수 × 평론 비율((평론 − carRef[0]) ÷ (carRef[1] − carRef[0]), 0~1)
  //   + 전담팀 점수 × min(1, 전담팀원 ÷ elite.full) + 연속 참가 경험(해마다 + exp.step, 최대 exp.max, 쉬면 − exp.decay).
  // 경기 성적 = 전력 + noise × (두 시드 해시의 합 − 1)(삼각 분포 ±noise), 순위 점수 points. 경쟁사 전력 = 급별 rivals 값 ± rivalJitter(해마다 시드 해시). 인수한 경쟁사·등장 전 경쟁사는 나오지 않는다.
  // 보상 배수 f = 우승 1, 그 밖은 0.6 × (팀 수 − 순위) ÷ (팀 수 − 2)(꼴찌 0). 벌칙 없음(쓴 예산만 나간다). 한 달 예산 = 연 예산 ÷ 경기 수(3~12월), 현금이 모자라면 남은 현금까지만 낸다(파산하지 않는다)
  motorsport: {
    on: true,
    races: 10, firstMonth: 2, lockMonth: 1, // 3월부터 10경기, 2월 결산에 그해 계획 확정(연중 변경은 다음 시즌)
    points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
    noise: 9, rivalJitter: 5, forecastRuns: 200, // 5.6.1 rivalJitter 3 → 5(한 시즌 10경기는 성적이 거의 전력 차로 정해져, 해마다 상대 흔들림을 키워 우승 확률이 계단이 아니게)
    stepNames: ['작게', '보통', '크게', '전력'], stepPts: [20, 30, 40, 50],
    carRef: [5, 10], elite: { pts: 10, full: 4 }, exp: { step: 2, max: 10, decay: 3 },
    warnShare: 0.25, autoShare: 0.1, // 직접 정한 연 예산 합이 현금의 25%를 넘으면 경고. 위임(시장 조사 임원 '모터스포츠 예산 자동 조정')은 연 예산 합이 현금의 10%를 넘지 않게
    sports: ['sports', 'coupe', 'roadster', 'super'], // 판매 가산을 받는 차급(+ 출전 차의 차급, 고성능판 파생)
    research: { mult: 0.25, months: 12 }, // 우승: 관련 분야 연구 점수 × (1 + 0.25) 12개월
    brand: { top: 3, value: 0.05, months: 12 }, // 최상위 포뮬러 3위 안: 전 차종 판매 × (1 + 0.05 × f) 12개월
    aw: { value: 0.08, months: 24 }, // 세계 급: 진출한 모든 권역 인지도 목표 + 0.08 × f, 24개월
    // 우승 기념 한정판(결정, events.json motorLimited): 출전 차(포뮬러는 판매 중 평론이 가장 높은 차) 바탕의 고성능판(variants.json gt) 한정 생산.
    // 값 = 그 차 시장 기준가 × 고성능판 가격 배수 × priceMult, 대당 원가 = 그 차 대당 원가 × 고성능판 원가 배수. 비용(결정 때) = 대수 × 대당 원가 + 바탕 개발비 × 고성능판 개발비 몫 × devShare(최소 devMin). months개월에 나눠 다 팔린다
    limited: { priceMult: 2, devShare: 0.1, devMin: 100000, months: 6 },
    // 5.6.1 연 예산 배수(ref: 투어링 2조·랠리 10조·포뮬러 40조, 만원) = clamp((최근 12개월 매출 ÷ 급별 기준 매출 ref) ^ exp, 1, max). 매출이 기준 이하인 초반은 5.6.0 금액 그대로. 한정판 대수는 배수 ^ limitedExp(약하게). 보상은 그대로
    scale: { ref: { touring: 200000000, rally: 1000000000, formula: 4000000000 }, exp: 0.35, max: 3, limitedExp: 0.3 },
    // 5.6.1 상대 팀 전력 성장: 급마다 from년부터 해마다 perYear, 최대 max(내 쪽 연구 점수는 '그해까지 나온 기술 중 완료 몫'이라 시대가 흘러도 상대 기준이고, 경험만 쌓여 후반 우승이 쉬웠다)
    rivalGrowth: { touring: { from: 1985, perYear: 0.2, max: 4 }, rally: { from: 1995, perYear: 0.2, max: 5.5 }, formula: { from: 2005, perYear: 0.2, max: 1 } }, // 후반 전력 단계(전담팀 없이 연구 완료·출전 차 평론 10·경험 최대)의 우승 확률이 투어링 약 58%·랠리 약 50%·포뮬러 약 31%(2025~2059, 시드 1~6)
    series: [
      { id: 'touring', name: '국내 투어링', short: '투어링', hq: 3, region: false, budget: [500000, 1000000, 1500000, 2000000],
        bodies: ['sedanS', 'sedanM', 'sedanL', 'hatch', 'sedanC'], car: 12, researchPts: 10, fields: ['powertrain', 'body'],
        techs: ['pw_carb', 'pw_efi', 'pw_dohc', 'pw_vvt', 'pw_gdi', 'pw_turbo', 'pw_next', 'bd_abs', 'pr_cad', 'pr_sim'],
        rivals: { bmv: 77, hondi: 73, toyoda: 71, hyundae: 68, porty: 62 } as Record<string, number>, locals: false,
        rep: 3, sales: 0.05, salesMonths: 24, units: 400, limitedRep: 2 },
      { id: 'rally', name: '세계 랠리·내구', short: '랠리·내구', hq: 5, region: true, budget: [5000000, 10000000, 15000000, 20000000],
        bodies: ['sports', 'coupe', 'suvS', 'suv', 'suvL', 'pickup', 'offroader', 'cuv'], car: 12, researchPts: 12, fields: ['powertrain', 'body'],
        techs: ['pw_efi', 'pw_dohc', 'pw_vvt', 'pw_gdi', 'pw_turbo', 'pw_next', 'bd_abs', 'bd_suv', 'pr_sim', 'pr_ai', 'ec_hybrid2'],
        rivals: { porty: 80, toyoda: 78, bmv: 72, hyundae: 70, landrobin: 62 } as Record<string, number>, locals: true, // 7.12.0 랠리의 다섯째 팀: 혼디 → 랜드로빈(같은 전력, 1993년 등장 전에는 빠진다) localPower: { volksbagen: 74, chevore: 66, datta: 50 } as Record<string, number>,
        rep: 6, sales: 0.08, salesMonths: 24, units: 800, limitedRep: 3 },
      { id: 'formula', name: '최상위 포뮬러', short: '포뮬러', hq: 6, region: false, budget: [30000000, 50000000, 75000000, 100000000],
        bodies: [] as string[], car: 0, researchPts: 24, fields: ['powertrain', 'body', 'eco'],
        techs: ['pw_dohc', 'pw_vvt', 'pw_gdi', 'pw_turbo', 'pw_next', 'bd_sports', 'pr_cad', 'pr_sim', 'pr_ai', 'pr_gigaCasting', 'ec_hybrid2', 'ec_battery3'],
        rivals: { bmv: 84, hondi: 80, toyoda: 78, porty: 74, ferraro: 66 } as Record<string, number>, locals: false, // 7.12.0 포뮬러의 다섯째 팀: 현다이 → 페라로(같은 전력)
        rep: 10, sales: 0.1, salesMonths: 24, units: 1500, limitedRep: 5 },
    ] as { id: string; name: string; short: string; hq: number; region: boolean; budget: number[]; bodies: string[]; car: number; researchPts: number; fields: string[]; techs: string[]; rivals: Record<string, number>; locals: boolean; localPower?: Record<string, number>; rep: number; sales: number; salesMonths: number; units: number; limitedRep: number }[],
  },
  // 5.7.0 고급 브랜드 운영(sim/lux.ts, 설계서 9.9 '고급 브랜드 운영'). 대상: 고급 브랜드(premium)와 고급 성격 경쟁사(rivals.json premium)를 인수한 브랜드. 금액 만원, 기간 개월.
  // 격 점수(0~100)는 달마다 목표 점수 쪽으로 drift만큼 다가간다. 격 = 점수·유산·플랫폼 상한 조건을 모두 채운 가장 높은 단계(오를 때는 한 달에 한 단계, 내릴 때는 점수가 문턱 − hold 아래일 때만)
  lux: {
    tiers: ['대중 고급', '고급', '최고급', '초고급'],
    pts: [0, 25, 65, 75], her: [0, 0, 8, 25], hold: 4, drift: 0.05, // 문턱 점수, 필요한 유산 점수
    price: [1, 1, 1.06, 1.15], vol: [1.04, 1, 1.02, 1.04], hqRep: [0, 0, 0.5, 1], // 격별: 판매가 배수(수요는 그대로 = 브랜드 값), 수요 배수(대중 고급은 넓은 고객, 높은 격은 부유층 선호), 해마다 본사 평판
    priceMax: [100, 105, 115, 125], priceMin: 90, // 가격 수준(%): 격이 허용하는 상한. 가격 수준은 수요에 영향(자회사 가격 효과와 같다)
    start: { pts: 37.5, tier: 1 }, // 새 고급 브랜드·5.7.0 전 저장 판: 고급(효과 배수 1 = 지금과 같다)
    acquired: { pts: 55, tier: 2, her: 10 }, // 고급 성격 경쟁사 인수: 최고급, 물려받은 유산
    // 목표 점수 구성
    base: 28,
    rep: { from: 100, per: 25, min: -5, max: 8 }, // 브랜드 평판: (min(평판, 300) − 100) ÷ 25, −5~+8
    wait: { low: 0.25, peak: 3, long: 12, max: 24, top: 15, tail: 5 }, // 주문 대기 개월: 0.25 미만 0, 3까지 0→15, 12까지 15, 24까지 15→5, 그 뒤 5
    mass: { from: 0.25, span: 0.25, max: 12 }, // 많이 풀기: 국내 판매 ÷ 모델 차급 칸 규모가 25%를 넘으면 −(넘친 몫 ÷ 25%) × 12, 최대 −12
    flag: { max: 12, from: 6, span: 3, opus: 1.5, elite: 1.25, vol: 0.05 }, // 기함 후광 h = clamp((평론 − 6) ÷ 3, 0, 1) × (수작 1.5 / 전담팀 1.25): 목표 +12 × h, 다른 모델 수요 × (1 + 0.05 × h)
    herPer: 0.25, herMax: 15, // 유산: 목표 + min(15, 유산 × 0.25)
    ident: { pts: 6, vol: 1.06, ramp: 12, auto: 0.7 }, // 정체성에 맞는 모델 비중 × 6, 맞는 모델 수요 × 1.06. 바꾸면 12개월에 걸쳐 효과가 돌아온다. 위임(사장이 고른 정체성)은 효과 70%
    disc: { names: ['할인 없음', '가끔 할인', '상시 할인'], price: [1, 0.97, 0.92], vol: [1, 1.03, 1.06], pts: [0, -6, -15] },
    waitPrice: { per: 0.01, max: 6 }, // 대기 웃돈: 판매가 × (1 + 1% × min(대기 개월, 6))
    leave: 0.1, // 주문 대기 중 달마다 떠나는 몫
    auto: { capTier: 2, capShare: 0.92, capMin: 1200, capStep: 100 }, // 위임 생산 상한: 격이 최고급 이상이면 연 상한 = 지난달 수요 × 12 × 0.92(100대 단위, 최소 1,200대), 아니면 제한 없음
    plat: { cost: 1.05, dev: 1.5 }, // 브랜드 전용 플랫폼: 대당 원가 × 1.05, 개발비 × 1.5. 격 상한 = (공유 범위 넓게 1 / 그 밖 2) + (전용 플랫폼 모델이 절반 이상이면 1)
    capMax: 2000000, sloganMax: 30, histMax: 40,
    heritage: { award: 3, motor: 2, opus: 4, long: 2, opusCritic: 9, longGen: 3 }, // 유산 점수: 수상, 본사 모터스포츠 우승(그해), 수작(평론 9 이상·수작 배지), 장수 모델(3세대부터 세대마다)
    // ---------- 5.7.5 고급 브랜드 운영 2부 ----------
    // 디자인 언어: 기존 얼굴 부품(render/shapes)과 대표 색. 새 모델·다음 세대가 그 얼굴로 나온다. 같은 얼굴 비율 f(모델마다 전조등·그릴·색이 맞는 몫의 평균) × pts를 격 목표에, 모든 모델 수요 × (1 + vol × f).
    // 위임(사장이 고른 얼굴, 색은 로고 색)은 효과 × auto. 바꾸면 이미 나온 모델이 다른 얼굴이 되어 비율이 내려갔다가 세대교체마다 회복한다
    look: {
      lamps: ['round', 'rect', 'oval', 'projector', 'swept', 'slim', 'vertical', 'split'],
      grilles: ['rect', 'bars', 'mesh', 'hex', 'kidney', 'vertical', 'twin', 'wide'],
      colors: [['딥 네이비', '#1d2a44'], ['버건디', '#5b1e2d'], ['아이보리', '#e8e4da'], ['브리티시 그린', '#2e4a3f'], ['실버', '#8b9099'], ['오닉스 블랙', '#16181d'], ['코냑 브라운', '#6b4a2f'], ['로쏘 레드', '#9c2b2b']] as [string, string][],
      pts: 4, vol: 0.02, auto: 0.7,
    },
    // 라인업 사다리: 모델마다 입문·주력·기함급(기함급 = 기함). 세 자리가 모두 차면 입문 수요 × (1 + entry), 주력 × (1 + core), 격 목표 + pts. 위임: 기함 말고 값이 가장 싼 차급이 입문(모델 3개 이상), 나머지 주력
    ladder: { names: ['입문', '주력', '기함급'], entry: 0.01, core: 0.02, pts: 2 },
    // 이름 규칙(제안용): 글자 + 숫자(차급별), 고유 이름(자료 목록, 위임과 같음)
    naming: { names: { alnum: '글자 + 숫자', word: '고유 이름' }, letter: { sedanS: 'S', sedanM: 'S', sedanL: 'S', hatch: 'H', coupe: 'C', sports: 'R', suvS: 'X', suv: 'X', suvL: 'X', minivan: 'V', kei: 'K', pickup: 'P', sedanC: 'S', offroader: 'X', van: 'V', roadster: 'R', cuv: 'X', super: 'R' } as Record<string, string>,
      num: { sedanS: 3, sedanM: 5, sedanL: 7, hatch: 1, coupe: 4, sports: 8, suvS: 3, suv: 5, suvL: 7, minivan: 6, kei: 1, pickup: 6, sedanC: 4, offroader: 6, van: 3, roadster: 6, cuv: 4, super: 9 } as Record<string, number> },
    // 브랜드 마케팅 네 갈래(모터쇼 출품·후원·홍보대사·오너 행사). 단계 없음·낮음·보통·높음, 달마다 브랜드 매출 × rate[단계], 효과 비율 eff[단계](많이 쓸수록 늘어나는 몫이 준다). 위임은 낮음.
    // 모터쇼: 출시 뒤 months개월 수요 × (1 + vol × e). 후원: 브랜드 평판 해마다 + rep × e(평판은 해마다 2%씩 본사 쪽으로 돌아가 결국 rep × e ÷ 0.02만큼 높게 머문다). 홍보대사: 정체성 효과(수요·격 목표) × (1 + mult × e). 오너 행사: 재구매 수요 × (1 + vol × e), 주문 대기 이탈 × (1 − leave × e)
    mkt: { names: ['모터쇼 출품', '후원(문화·스포츠)', '홍보대사', '오너 행사'], steps: ['없음', '낮음', '보통', '높음'], rate: [0, 0.0005, 0.0014, 0.003], eff: [0, 0.55, 0.85, 1], auto: 1,
      show: { vol: 0.25, months: 6 }, spon: { rep: 0.6 }, amb: { mult: 0.5 }, owner: { vol: 0.04, leave: 0.5 } },
    // 전용 조직(등급 1~3, 건설비는 본사 현금, 유지비는 자회사가 달마다). 디자인 스튜디오: 새로 나오는 모델(배지 제외) 평론 + studio. 개발 센터: 브랜드 전용 플랫폼 모델의 개발비 × (1 − dev), 개발 개월 − months, 평론 + critic.
    // 수석 디자이너(스튜디오 1등급부터, 본사 디자이너 한 명): 평론 + chief × 능력/100, 월급은 자회사가
    org: { names: { studio: '디자인 스튜디오', center: '개발 센터' }, cost: [5000000, 20000000, 80000000], upkeep: [30000, 100000, 250000],
      studio: [0.15, 0.3, 0.45], center: { dev: [0.1, 0.2, 0.3], months: [1, 2, 3], critic: [0.1, 0.2, 0.3] }, chief: 0.3 },
    // 특별판: 판매 중인 모델 하나, 세대당 한 번, 브랜드 전체 gap개월 간격. 대수 = 지난달 판매 × 12 × share(step 단위, 최소 min), 값 = 그 모델 판매가 × price, 대당 원가 × cost, months개월에 나눠 판다. 유산 + her.
    // 연식 변경: 노후 months개월을 되돌린다(세대당 max번, 되돌린 뒤 나이가 minAge개월 이상일 때), 비용 = 차급 기준가 × cost. 위임: 기함에 특별판(간격이 되면), 세대 나이가 주기의 at[0]·at[1]이면 연식 변경
    special: { gap: 12, share: 0.04, min: 30, step: 10, price: 1.6, cost: 1.15, months: 3, her: 1 },
    year: { months: 6, max: 2, cost: 20, at: [0.5, 0.75], minAge: 12 },
    // 5.8.1 규모 원가(많이 파는 길의 이득): 공유 범위 넓게·격이 tierMax(고급) 이하인 브랜드는 국내 판매 ÷ 모델 차급 규모(많이 풀기와 같은 점유)가 from을 넘는 만큼 대당 원가가 줄어 from + span에서 cut
    scale: { tierMax: 1, from: 0.1, span: 0.15, cut: 0.08 },
  },
  // 5.8.0 미래 기술 대형 과제(sim/future.ts, 설계서 10.5). 금액 만원. 실패 없음: 단계마다 '진척 금액'(cost)을 채우면 끝난다.
  // 한 달 투자 = 과제의 전력 연 투자(full) × 단계 몫(share) ÷ 12, 진척 = 낸 돈 × 속도(1 + 연구소 + 직속 전담팀 + 모터스포츠 우승 + 배터리 공장(전고체만)). 공동 개발은 낸 돈의 1 ÷ costShare배가 진척(비용을 나눈다), 그 단계는 독점 가산 없음.
  // 현금 보호: 이번 달 낼 돈이 (결산 뒤 현금 − 운영비 reserveMonths개월 치)를 넘으면 가장 비싼 과제부터 단계를 한 칸씩 낮추고(뉴스), 낮음으로도 넘으면 남는 만큼만 낸다(진척은 그만큼, 사라지지 않는다).
  // 이득(끝낸 단계마다, 상한이 있어 끝없이 불지 않는다): 대상 차 수요 + demand(국내·자회사), 출시 평론 + critic, 대상 동력 원가 가산 × (1 − ptCut), 평판 + rep. 경쟁사보다 먼저 끝낸 단계는 경쟁사가 따라올 때(rival년 ± 시드 1년)까지 수요 + first.demand, 끝낼 때 평판 + rep × first.rep
  // 경쟁사의 단계 완료는 표시와 독점 기간 계산에만 쓴다(경쟁 차 세기는 그대로)
  // 5.8.1 cap: 끝낸 단계의 본사 공장 생산 한도 가산(자율 주행 3·4단계 = 공장 자동화, 전고체 3단계 = 대량 양산). 후반 본사는 생산 한도에 막혀 수요 가산이 판매 대수로 나타나지 않았다
  future: {
    on: true,
    levels: ['낮음', '보통', '높음', '전력'], share: [0.4, 0.6, 0.8, 1],
    reserveMonths: 6, autoShare: 0.1, // 위임(연구소장 '미래 기술 투자 자동 조정'): 연 투자 합이 현금의 10% 안(가장 비싼 과제부터 낮추되 낮음 아래로는 내리지 않는다)
    demandCap: 0.25, ptCutCap: 0.5, // 한 차가 받는 과제 수요 가산 합 상한, 동력 원가 가산 절감 상한
    first: { demand: 0.04, rep: 0.5, jitter: 1 },
    elite: { speed: 0.25, full: 4 }, // 직속 전담팀 배치: 속도 + 0.25 × min(1, 전담팀원 ÷ 4). 배치한 동안 전담팀은 차를 개발하지 못한다
    motor: 0.5, // 모터스포츠 우승의 연구 가산(+25%, 12개월) × 0.5를 모든 과제 속도에
    battery: 0.08, // 전고체: 배터리 공장 등급마다 속도 + 8%
    joint: { costShare: 0.5 }, // 기술 제휴(경쟁사와 공동 개발): 비용 절반, 독점 가산 없음. 제휴가 하나 이상 있을 때
    // 전용 연구소(본사 hq등급부터): 건설비 본사 현금, 공사 months개월, 과제에 투자하는 달만 유지비. 속도 + speed
    lab: { hq: 5, levels: [{ cost: 50000000, upkeep: 200000, speed: 0.15, months: 12 }, { cost: 150000000, upkeep: 500000, speed: 0.3, months: 18 }, { cost: 300000000, upkeep: 1000000, speed: 0.45, months: 24 }] },
    projects: [
      { id: 'auto', name: '자율 주행', open: { year: 2015, hq: 5, tech: 'el_adas' }, full: 260000000,
        target: { options: ['adas', 'autonomy2', 'autonomy3', 'autonomy4'] as string[], powertrains: [] as string[], bodies: [] as string[] }, targetName: '주행 보조·자율주행 장비를 넣은 차',
        stages: [
          { name: '운전 보조 고도화', cost: 200000000, demand: 0.02, critic: 0.2, ptCut: 0, rep: 5, rival: 2020, cap: 0 },
          { name: '고속도로 자율 주행', cost: 330000000, demand: 0.03, critic: 0.3, ptCut: 0, rep: 8, rival: 2027, cap: 0 },
          { name: '도심 자율 주행', cost: 500000000, demand: 0.04, critic: 0.3, ptCut: 0, rep: 12, rival: 2035, cap: 0.08 },
          { name: '완전 자율 주행', cost: 620000000, demand: 0.05, critic: 0.4, ptCut: 0, rep: 20, rival: 2045, cap: 0.1 },
        ] },
      { id: 'solid', name: '전고체 배터리', open: { year: 2020, hq: 5, tech: 'ec_battery2' }, full: 230000000,
        target: { options: [] as string[], powertrains: ['ev'] as string[], bodies: [] as string[] }, targetName: '전기차',
        stages: [
          { name: '셀 신뢰성 확보', cost: 330000000, demand: 0.02, critic: 0.2, ptCut: 0.03, rep: 5, rival: 2026, cap: 0 },
          { name: '시범 생산 라인', cost: 430000000, demand: 0.03, critic: 0.2, ptCut: 0.05, rep: 8, rival: 2031, cap: 0 },
          { name: '대량 양산 공정', cost: 560000000, demand: 0.04, critic: 0.3, ptCut: 0.07, rep: 15, rival: 2037, cap: 0.1 },
        ] },
      { id: 'h2', name: '수소 연료 전지', open: { year: 2005, hq: 5, tech: 'ec_hybrid2' }, full: 150000000,
        target: { options: [] as string[], powertrains: ['ev', 'hybrid', 'phev'] as string[], bodies: ['suvL', 'pickup', 'minivan', 'sedanL'] as string[] }, targetName: '대형 세단·대형 SUV·미니밴·픽업의 하이브리드·플러그인 하이브리드·전기차',
        stages: [
          { name: '연료 전지 스택', cost: 200000000, demand: 0.03, critic: 0.2, ptCut: 0.01, rep: 4, rival: 2010, cap: 0 },
          { name: '수소 저장·충전', cost: 260000000, demand: 0.04, critic: 0.2, ptCut: 0.01, rep: 6, rival: 2016, cap: 0 },
          { name: '연료 전지 전기차', cost: 360000000, demand: 0.05, critic: 0.3, ptCut: 0.02, rep: 12, rival: 2025, cap: 0 },
        ] },
    ],
  },
  // 5.9.0 특별한 차(sim/special.ts, 설계서 9.12). 금액 만원. 실패 없음: 예산이 적으면 효과가 작을 뿐이다. 착수비는 그달 결산에서 나가고, 착수 뒤에도 운영비 reserveMonths개월 치가 남아야 시작할 수 있다.
  // 콘셉트카·초고급차 비용 = 기준 × 회사 규모 배수(지난 12개월 본사 매출 ÷ scale.ref)^exp, 1~max
  special: {
    on: true,
    reserveMonths: 6,
    scale: { ref: 500000000, exp: 0.5, max: 3 },
    // 콘셉트카(팔지 않는 전시용 차): 본사 hq등급부터, 한 번에 한 대. 공개(모터쇼) 때 평판 + rep, demandMonths개월 동안 본사(또는 고른 브랜드) 차 수요 + demand,
    // 공개 뒤 window개월 안에 같은 차급으로 내는 본사 신차의 출시 평론 + critic(양산 반영), 본사 디자이너 상위 expN명 능력 + exp(성장 한계 안), 브랜드 이름이면 유산 + her
    concept: {
      hq: 3, steps: ['작게', '보통', '크게'],
      cost: [1500000, 4000000, 10000000], months: [6, 9, 14],
      rep: [4, 8, 15], demand: [0.03, 0.05, 0.08], demandMonths: [12, 18, 24],
      critic: [0.2, 0.4, 0.6], window: [24, 30, 36], exp: [1, 2, 3], expN: 2, her: [3, 6, 10],
      // 주제: 효과 배수(평판·수요·양산 반영 평론)와 양산 반영 기간 가산(개월)
      themes: [
        { id: 'future', name: '미래 디자인', desc: '양산 반영이 크고 길다', rep: 1, demand: 1, critic: 1.5, window: 12 },
        { id: 'tech', name: '기술 시연', desc: '평판이 크다. 미래 기술 과제 단계를 하나라도 끝냈으면 모든 효과 +50%', rep: 1.5, demand: 1, critic: 1, window: 0 },
        { id: 'brand', name: '브랜드 선언', desc: '수요 가산이 크다', rep: 1, demand: 1.5, critic: 1, window: 0 },
      ],
      futureBoost: 0.5,
      auto: { gap: 24, share: 0.03 }, // 위임(기획 임원): 지난 착수에서 gap개월이 지나면 비용이 현금의 share 안인 가장 큰 단계로
    },
    // 한정판 초고급차(새로 개발하는 독립 차): 본사 hq등급·평판 minRep부터, 한 번에 한 대. 완성 뒤 sellMonths개월 동안 units대 × 팔리는 몫을 대당 차급 기준가 × price에 판다(대당 원가 = 값 × unitCost)
    // 팔리는 몫 = min(1, sell.base + (평론 − 8) × sell.per). 직속 전담팀이 맡으면 평론 + eliteCritic × min(1, 팀원 ÷ eliteFull), 평판 × (1 + eliteRep), 그동안 전담팀은 차를 개발하지 못한다
    halo: {
      hq: 5, minRep: 300, bodies: ['sports', 'coupe', 'sedanL', 'suvL', 'super', 'roadster'] as string[], steps: ['소량', '한정', '대규모 한정'],
      cost: [15000000, 30000000, 60000000], months: [18, 24, 30], units: [60, 150, 300], price: 40, unitCost: 0.35, sellMonths: 12,
      critic: [8.0, 8.5, 9.0], eliteCritic: 1, eliteFull: 4, sell: { base: 0.9, per: 0.1 },
      rep: [25, 45, 70], eliteRep: 0.25, demand: [0.02, 0.03, 0.04], demandMonths: 36,
      // 고급 브랜드 이름으로 내면: 유산 + her, 브랜드 격 목표 점수 + pts(ptsMonths개월), 브랜드 모델 수요 + vol(demandMonths개월), 본사 평판은 hqRep몫
      brand: { her: [20, 35, 55], pts: [4, 6, 8], ptsMonths: 60, vol: [0.03, 0.05, 0.08], hqRep: 0.3 },
    },
    demandCap: 0.1, // 본사 차 하나가 받는 콘셉트카·초고급차 수요 가산 합 상한(브랜드도 같다)
    // 맞춤 제작 부서(본사 소속, 1~3등급): 고급 브랜드(없으면 본사의 hqBodies 차) 구매자 중 rate + 격 × tier.rate가 맞춤 주문을 하고 값의 prem + 격 × tier.prem을 더 낸다(재료·공임을 빼고 margin이 남는다)
    // 특별 주문: 부서가 있으면 달마다 chance 확률(시드 해시)로 단 한 대 제작 의뢰. 받으면 차급 기준가 × gain이 그달 결산에 들어오고 유산 + her(브랜드가 없으면 본사 평판 + rep)
    shop: {
      hq: 4,
      levels: [{ cost: 10000000, months: 12, upkeep: 100000, rate: 0.04, prem: 0.15 }, { cost: 30000000, months: 18, upkeep: 250000, rate: 0.07, prem: 0.25 }, { cost: 80000000, months: 24, upkeep: 500000, rate: 0.1, prem: 0.35 }],
      tier: { rate: 0.02, prem: 0.05 }, margin: 0.3, hqBodies: ['sedanL', 'suvL', 'sports', 'coupe', 'super', 'roadster'] as string[],
      order: { chance: [0.04, 0.06, 0.09], gain: [150, 250, 400], her: [4, 6, 8], rep: [3, 4, 6] },
    },
  },
  // 6.3.0 모빌리티 신사업(sim/mobility.ts, 설계서 9.16). 금액 만원. 사업 4갈래를 권역마다(국내, 해외는 판매 법인이 있는 권역) 진출비 + 규모(작게·보통·크게) + 월 운영으로 한다.
  // 차대수 목표 = fleet[규모] × 권역 배수. 목표까지 rampMonths개월에 걸쳐 내 차(투입 차)를 사고, 수명(life개월)이 다한 차는 장부 값 × residual에 팔고 새로 산다.
  // 사업부가 사는 차는 본사 공장이 만들어 판다(내 차 판매 대수에 더함, 대당 값 = 국내 가격 × fleetDisc). 일반 주문을 밀어내지 않는다: 남는 생산 한도를 먼저 쓰고,
  // 한도가 차 있으면 특근으로 공장 한도의 overtime.share까지 더 만든다(그 몫의 대당 원가 × (1 + overtime.cost)). 그래도 모자라면 다음 달로 미룬다.
  // 이용료(달마다 차 한 대) = 산 값 × rev × 이용률, 운영비 = 산 값 × op × 운영비 배수, 사업장 유지비 = upkeep[규모] × 권역 배수.
  // 투입 차 맞음(0~1) = Σ 능력치 등급/10 × w + 동력·장비 가산. 이용률 = util.base + util.fit × (맞음 − 0.5), 운영비 배수 = 1 + opFit × (0.5 − 맞음).
  // 본업 이득(국내 차대수 ÷ 그 사업 국내 '크게' 목표, 최대 1 = 규모 몫): 법인 판매 매력(lease), 소형·전기·청년 차 수요(share), 전자·친환경 연구와 자율 주행·전고체 과제 속도(hail, 모든 권역),
  // 모든 차 수요 + 법인 매력(robo, 자율주행 택시 보급 시대를 메움), 이용자의 재구매(투입 차 주문 = 차대수 × rebuy), 평판(달마다 rep × 규모 몫, 진출 때 enterRep)
  // 현금 보호: 이번 달 낼 돈(차 구입 + 운영비 + 유지비 + 진출비 − 이용료)이 (현금 − 운영비 reserveMonths개월 치)를 넘으면 가장 비싼 사업부터 규모를 한 칸씩 낮추고, 작게로도 넘으면 이번 달 차를 사지 않는다. 현금이 회복되면 고른 규모로 돌아간다
  mobility: {
    on: true,
    sizes: ['작게', '보통', '크게'],
    reserveMonths: 6, rampMonths: 24, fleetDisc: 0.95,
    overtime: { share: 0.06, cost: 0.06 },
    regionMult: { domestic: 1, na: 0.8, eu: 0.7, ea: 0.5, sea: 0.4, ind: 0.4, sa: 0.4, mea: 0.4, oc: 0.3 } as Record<string, number>, // 7.10.0 신흥 시장 → 동아시아, 새 권역은 시장 크기에 맞춰 작게
    util: { base: 0.75, fit: 0.4 }, opFit: 0.4,
    auto: { share: 0.04, upMonths: 36 }, // 위임(기획 임원 '모빌리티 사업 자동 운영'): 해마다 1월(사업이 새로 열리면 그달), 진출비 + 첫해 차 구입 어림이 현금의 share 안인 가장 큰 규모로. 진출한 지 upMonths개월이 지난 사업은 같은 기준으로 한 칸 키운다
    biz: [
      { id: 'lease', name: '장기 대여·리스', short: '리스', desc: '내 차를 법인과 개인에게 몇 해씩 빌려준다', open: { year: 1992, hq: 3, tech: null as string | null, auto: false },
        fleet: [3000, 8000, 16000], entry: 300000, upkeep: [5000, 12000, 25000], life: 36, rev: 0.03, op: 0.004, residual: 0.4,
        bodies: ['sedanS', 'sedanM', 'sedanL', 'hatch', 'suvS', 'suv', 'suvL', 'minivan', 'pickup', 'sedanC', 'cuv', 'van'] as string[], w: { P: 0, E: 0.3, U: 0.3, D: 0, Q: 0.4 }, pt: { hybrid: 0.08, diesel: 0.04, ev: 0.04, lpg: 0.08, phev: 0.06 } as Record<string, number>, opts: {} as Record<string, number>,
        fitText: '세단·SUV·크로스오버·미니밴·상용 밴·픽업 가운데 품질(내구)·연비·실용이 좋은 차',
        rebuy: 0.004, rep: 0.02, enterRep: 1, gain: { fleet: 0.1 } },
      { id: 'share', name: '차량 공유', short: '공유', desc: '도시에서 시간 단위로 빌려준다', open: { year: 2010, hq: 4, tech: null as string | null, auto: false },
        fleet: [1500, 4000, 8000], entry: 1000000, upkeep: [8000, 20000, 40000], life: 48, rev: 0.06, op: 0.025, residual: 0.25,
        bodies: ['kei', 'hatch', 'sedanS', 'suvS'] as string[], w: { P: 0, E: 0.5, U: 0.3, D: 0, Q: 0.2 }, pt: { ev: 0.15, hybrid: 0.05, phev: 0.08 } as Record<string, number>, opts: {} as Record<string, number>,
        fitText: '경차·해치백·소형 세단·소형 SUV 가운데 연비·실용이 좋은 차(전기차·플러그인 하이브리드면 더 좋음)',
        rebuy: 0.003, rep: 0.03, enterRep: 2, gain: { demand: 0.05, bodies: ['kei', 'hatch', 'sedanS', 'suvS'] as string[], segment: 'youth' } },
      { id: 'hail', name: '호출 서비스', short: '호출', desc: '운전기사가 있는 차를 앱으로 부른다', open: { year: 2015, hq: 4, tech: 'el_nav' as string | null, auto: false },
        fleet: [2000, 5000, 10000], entry: 3000000, upkeep: [20000, 50000, 100000], life: 48, rev: 0.098, op: 0.06, residual: 0.2,
        bodies: ['sedanS', 'sedanM', 'sedanL', 'suv', 'minivan', 'sedanC', 'cuv'] as string[], w: { P: 0, E: 0.25, U: 0.4, D: 0, Q: 0.35 }, pt: { hybrid: 0.1, ev: 0.1, lpg: 0.08, phev: 0.1 } as Record<string, number>, opts: { adas: 0.05, autonomy2: 0.05, autonomy3: 0.05, autonomy4: 0.05 } as Record<string, number>,
        fitText: '세단·중형 SUV·크로스오버·미니밴 가운데 실용·품질이 좋은 차(LPG·하이브리드·플러그인 하이브리드·전기차, 주행 보조 장비면 더 좋음)',
        rebuy: 0.001, rep: 0.03, enterRep: 2, gain: { research: 0.15, fields: ['electronics', 'eco'] as string[], future: 0.1, projects: ['auto', 'solid'] as string[] } },
      { id: 'robo', name: '무인 택시', short: '무인', desc: '운전석 없이 달리는 택시. 차를 사지 않는 사람이 늘어나는 시대의 본업 감소를 메운다', open: { year: 0, hq: 5, tech: null as string | null, auto: true },
        fleet: [5000, 15000, 40000], entry: 20000000, upkeep: [100000, 250000, 600000], life: 60, rev: 0.07, op: 0.035, residual: 0.15,
        bodies: ['hatch', 'sedanM', 'suvS', 'suv', 'minivan'] as string[], w: { P: 0, E: 0.3, U: 0.4, D: 0, Q: 0.3 }, pt: { ev: 0.15 } as Record<string, number>, opts: { autonomy4: 0.15 } as Record<string, number>, need: ['autonomy3', 'autonomy4'] as string[],
        fitText: '해치백·중형 세단·SUV·미니밴 가운데 자율주행 3·4단계 장비를 넣은 차(전기차·4단계면 더 좋음)',
        rebuy: 0.002, rep: 0.08, enterRep: 5, gain: { demand: 0.06, fleet: 0.1 } },
    ],
  },
  // 6.4.0 랜드마크(sim/landmark.ts, 설계서 9.17). 금액 만원. 본사와 따로 짓는 상징 건물. 한 번에 한 곳 공사, 건설비는 공사 months개월에 나눠 월 결산에서 낸다.
  // 이번 달 낼 공사비가 (결산 뒤 현금 − 운영비 reserveMonths개월 치)를 넘으면 그달 공사를 쉰다(진척 없음, 벌칙 없음). 완공하면 평판 rep 한 번, 해마다 repYear(달로 나눠), 월 유지비 upkeep.
  // add: 다른 계산이 traitAdd로 읽는 칸(성향과 같은 칸에 더한다. 단위는 trait.keys). 실패·무작위·철거 없음, 한 번 지으면 계속.
  // flagship은 지을 때 판매 법인이 있는 해외 권역 하나를 고른다: 그 권역 인지도 목표 + region.aw, 권역 평판 해마다 + region.rep
  // 위임(기획 임원 '랜드마크 자동 건설'): 해마다 1월, 공사 중인 곳이 없으면 열린 것 가운데 싼 것부터 건설비가 (현금 − 쌓인 개발비 − 운영비 reserveMonths개월 치) × auto.share 안이면 착공
  landmark: {
    on: true,
    reserveMonths: 6,
    auto: { share: 0.1 },
    list: [
      { id: 'track', name: '주행 시험장', desc: '험로·고속 주회로·충돌 시험동을 갖춘 시험장', open: { hq: 4, year: 1985, rep: 0 }, cost: 15000000, months: 18, upkeep: 20000, rep: 4, repYear: 0.5,
        add: { defects: 0.08, quality: 0.04 } as Record<string, number> },
      { id: 'hall', name: '브랜드 체험관', desc: '시승 코스와 전시장을 갖춘 도심 체험관', open: { hq: 5, year: 1990, rep: 0 }, cost: 20000000, months: 18, upkeep: 30000, rep: 6, repYear: 1,
        add: { visit: 0.03, awDom: 0.04 } as Record<string, number> },
      { id: 'tower', name: '본사 사옥 타워', desc: '도심에 세우는 그룹의 얼굴', open: { hq: 6, year: 1995, rep: 150 }, cost: 50000000, months: 36, upkeep: 50000, rep: 10, repYear: 2,
        add: { hire: 3 } as Record<string, number> },
      { id: 'design', name: '디자인 센터', desc: '스튜디오·점토 모형실·색채 연구실을 모은 건물', open: { hq: 6, year: 1998, rep: 0 }, cost: 30000000, months: 24, upkeep: 40000, rep: 5, repYear: 0.5,
        add: { design: 0.06, dexp: 1 } as Record<string, number> },
      { id: 'park', name: '자동차 테마파크', desc: '주행 체험·어린이 교통 학교·전시관을 갖춘 가족 공원', open: { hq: 7, year: 2005, rep: 250 }, cost: 80000000, months: 30, upkeep: 80000, rep: 8, repYear: 1.5,
        add: { family: 0.05 } as Record<string, number> },
      { id: 'flagship', name: '해외 플래그십 전시관', desc: '해외 대도시 한복판의 대표 전시관', open: { hq: 7, year: 2010, rep: 300 }, cost: 40000000, months: 24, upkeep: 40000, rep: 6, repYear: 1,
        add: {} as Record<string, number>, region: { aw: 0.06, rep: 3 } },
    ] as { id: string; name: string; desc: string; open: { hq: number; year: number; rep: number }; cost: number; months: number; upkeep: number; rep: number; repYear: number; add: Record<string, number>; region?: { aw: number; rep: number } }[],
  },
  // 7.0.0 신차 공개 행사(sim/unveil.ts, 설계서 9.18). 금액 만원. 새 차종·풀체인지·파생 모델을 출시할 때 고른다(페이스리프트는 행사 없음).
  // 비용 = 가격 × units × hqMult[본사 등급 − 1], 단 현금 × cap을 넘지 않는다(상한). 고를 수 있으려면 비용을 낸 뒤 (현금 − 쌓인 개발비 − 운영비 reserveMonths개월 치)가 0 이상.
  // 효과: 사전 계약 = 출시 때 이 차의 한 달 수요 어림 × (pre + 장소 pre + 예고된 차 pre). 출시 달부터 spread개월에 나눠 수요에 더하고, 생산 한도에 막힌 몫은 다음 달로 넘긴다(expire개월 뒤 남은 몫은 사라진다, 벌칙 없음).
  // 그 차 인지도 + aw, 평판 + rep(한 번). 세계 동시 공개는 판매 법인이 있는 해외 권역 인지도 + worldAw. 조용히 출시(0)는 아무것도 바꾸지 않는다(6.4.0과 같은 결과)
  unveil: {
    on: true,
    reserveMonths: 6,
    sizes: [
      { name: '조용히 출시', desc: '행사 없이 뉴스 한 줄로 출시합니다.', hq: 1, office: false, units: 0, cap: 0, pre: 0, aw: 0, rep: 0 },
      { name: '발표회', desc: '기자와 판매점을 불러 차를 소개합니다.', hq: 1, office: false, units: 10, cap: 0.03, pre: 0.3, aw: 0.03, rep: 0.5 },
      { name: '대형 공개 행사', desc: '무대·조명·초청객을 갖춘 큰 행사입니다.', hq: 3, office: false, units: 30, cap: 0.05, pre: 0.6, aw: 0.06, rep: 1.5 },
      { name: '세계 동시 공개', desc: '국내와 해외 판매 법인에서 같은 날 공개합니다.', hq: 5, office: true, units: 70, cap: 0.08, pre: 1.0, aw: 0.1, rep: 3 },
    ],
    hqMult: [1, 1.4, 2, 2.8, 4, 5.5, 7.5, 10], // 회사 규모(본사 등급)
    worldAw: 0.03,
    // 장소: need 'land' = 그 랜드마크 완공, 'show' = 모터쇼(year년부터, 평판 rep 이상). 각각 작은 가산(regionAw: 해외 플래그십 전시관 권역 인지도)
    venues: [
      { id: 'hq', name: '본사', pre: 0, aw: 0, rep: 0 },
      { id: 'motorshow', name: '모터쇼', show: { year: 1975, rep: 30 }, pre: 0.1, aw: 0, rep: 0.5 },
      { id: 'hall', name: '브랜드 체험관', land: 'hall', pre: 0.05, aw: 0.03, rep: 0 },
      { id: 'tower', name: '본사 사옥 타워', land: 'tower', pre: 0.05, aw: 0, rep: 1 },
      { id: 'flagship', name: '해외 플래그십 전시관', land: 'flagship', pre: 0.05, aw: 0, rep: 0, regionAw: 0.03 },
    ] as { id: string; name: string; land?: string; show?: { year: number; rep: number }; pre: number; aw: number; rep: number; regionAw?: number }[],
    teased: 0.15, // 예고된 차: 같은 차급 콘셉트카의 양산 반영 기간 안이면 사전 계약 + 한 달 수요의 15%
    spread: 3, expire: 12,
    // 첫 시승 기사: 출시 다음 달 결산. 별점 = 평론 평균 / 2(0.5점 단위, 1~5). 별점 ≥ min이면 평판 + (별점 − 3) × rep, 그 차 인지도 + (별점 − 3) × aw. 낮아도 벌칙 없음(0)
    star: { min: 3.5, rep: 1, aw: 0.03 },
    slogan: { min: 7, review: 5 }, // 7.1.1 공개 무대 표어: 첫 강점 점수(0~10, 5가 그해 보통)가 min 이상이고 평론 평균이 review 이상일 때만 강점을 쓴다. 아니면 차급·용도만
    outlets: ['주간 드라이브 노트', '도로와 바퀴', '시승 일보', '한빛 모터 리뷰'], // 가상의 매체
    auto: { share: 0.1 }, // 위임(기획 임원 '신차 공개 행사 자동 결정'): 비용이 (현금 − 쌓인 개발비 − 운영비 6개월 치) × share 안인 가장 큰 규모, 사전 계약 가산이 가장 큰 장소
  },
  // 7.1.0 숙적 구도(sim/nemesis.ts, 설계서 9.19). 금액 만원. 원칙: 이기면 얻고, 져도 내 현금·직원·판매·평판은 줄지 않는다(놓치는 것만 있다). 무작위는 시드 해시
  nemesis: {
    on: true,
    startYears: 1, // 창립(또는 늦은 시작) 뒤 이 햇수가 지나야 첫 숙적을 정한다(12월 결산)
    autoYears: 2, minYears: 3, // 자동 교체: 다른 회사가 연말 기준 autoYears년 연속 가장 가깝게 붙고, 지금 숙적이 minYears년 이상 이어졌을 때(직접 지목한 숙적은 자동으로 바꾸지 않는다)
    pickYears: 3, // 직접 지목·바꾸기는 이 햇수에 한 번
    reserveMonths: 6, // 현금 여유 = 현금 − 쌓인 개발비 − 운영비 6개월 치(위임·적극 참여 봇)
    // 비교 기사: 내 새 세대(새 차종·풀체인지·파생) 출시 after개월 뒤부터 window개월 안, 숙적이 같은 차급 차를 팔고 있으면 한 달에 한 건.
    // 항목(디자인·품질·성능·연비·가격 대비)마다 점수 차가 tie보다 크면 승패, 이긴 항목이 많은 쪽이 종합 승자(같으면 점수 합).
    // 이기면 그 차 인지도 + aw, 평판 + rep, 그 차급 국내 수요 × (1 + demand) months개월. 지면 0
    art: { after: 2, window: 9, tie: 0.3, aw: 0.03, rep: 1, demand: 0.03, months: 6, keep: 30 },
    // 연간 판매 대결: 1~12월 국내 판매(숙적은 국내 판매 어림). 차이가 큰 쪽의 tie 안이면 무승부. 이기면 평판 rep + repStep × (연승 − 1)(최대 repMax),
    // 다음 해 1년 동안 내 차 국내 인지도 목표 + aw + awStep × (연승 − 1)(최대 awMax, 광고 효과 가산). 지면 0. 숙적이 그해 중간에 바뀌면 그해는 대결 없음
    year: { tie: 0.02, rep: 2, repStep: 1, repMax: 5, aw: 0.01, awStep: 0.005, awMax: 0.03 },
    // 인재 영입 경쟁: 본사 hqMin등급부터, 지난 경쟁 뒤 gapYears년이 지나면 해마다 perYear 확률. 능력 = 내 상위 3명 평균 + addMin~addMax(minAbility~maxAbility).
    // 제안 3단계: 계약금 = 능력 월급 × fee개월(이길 때만 낸다), 월급 가산 = 능력 월급 × pay. 이길 확률 = p + min(repPMax, 평판 × repP) + (본사 등급 − 3) × hqP(0.05~0.95)
    talent: { hqMin: 3, gapYears: 3, perYear: 0.4, addMin: 8, addMax: 16, minAbility: 65, maxAbility: 98,
      offers: [{ name: '보통 조건', fee: 6, pay: 0.2, p: 0.35 }, { name: '높은 조건', fee: 12, pay: 0.4, p: 0.6 }, { name: '아주 높은 조건', fee: 24, pay: 0.7, p: 0.85 }],
      repP: 0.0004, repPMax: 0.08, hqP: 0.015, grow: 0.01 },
    // 인수 다툼: 경쟁사 하나가 매물로 나옴(내가 지금 인수할 수 있는 회사만, 숙적 제외). 지난 다툼 뒤 gapYears년, 해마다 perYear 확률. 입찰가 = 인수 값 × mult(이길 때만 낸다)
    // 지면(건너뛰어도) 숙적이 인수해 그 회사는 경쟁사 목록에서 빠지고 숙적 경쟁력 + grow. 숙적이 가져가는 회사는 maxTaken곳까지, 경쟁사가 minLeft곳 아래로 줄지 않게
    bid: { gapYears: 6, perYear: 0.3, maxTaken: 2, minLeft: 3, grow: 0.03,
      levels: [{ name: '인수 값 그대로', mult: 1, p: 0.35 }, { name: '웃돈 10%', mult: 1.1, p: 0.6 }, { name: '웃돈 25%', mult: 1.25, p: 0.85 }] },
    growMax: 0.06, // 숙적 경쟁력(경쟁 차 A) 가산 상한(영입·인수, 숙적이 바뀌어도 모든 회사 합)
    auto: { share: 0.3 }, // 위임(기획 임원 '숙적 영입·입찰 자동 결정'): 비용이 현금 여유 × share 안인 가장 높은 단계, 없으면 건너뛰기
    logMax: 400,
  },
  // 6.0.0 차 박물관·회사 연대기(설계서 9.13). 기록을 읽기만 한다(균형 변화 없음)
  crisis: { // 6.1.0 위기 사건·경쟁사 사건(설계서 9.14). '벌칙 없음' 원칙의 예외(사용자 승인): 잠깐 판매·현금이 줄지만 파산까지는 가지 않게. 무작위는 시드 해시
    on: true,
    quietYears: 8, // 창립 뒤 이 햇수 동안 내 위기 없음
    gap: { normal: 36, often: 18 } as Record<string, number>, // 위기가 끝난 뒤 다음 위기까지 최소 달 수
    perMonth: { normal: 0.04, often: 0.08 } as Record<string, number>, // 조건이 되는 달마다 위기가 일어날 확률(종류 가중치 합 1 기준)
    cashMonths: 6, // 현금이 운영비 이 개월 치보다 적으면 위기를 미룬다
    smallMonths: 24, smallScale: 0.5, // 현금이 운영비 이 개월 치보다 적으면 규모를 절반으로
    costCap: 0.2, // 대응 비용 상한: 그때 현금의 20%(그 달 현금이 마이너스가 되지 않게)
    revMonths: 6, // 비용 기준 '최근 월평균 매출' 기간
    rep: { hit: 0.03, hitMin: 1, hitMax: 12, bonus: 0.016, bonusMin: 1, bonusMax: 12 }, // 위기 동안 빠지는 평판 = 평판 × hit(1~12) × 선택지 배수, 끝나면 돌려준다. 끝날 때 더하는 평판 = 평판 × bonus(1~12) × 선택지 배수
    defaultChoice: 1, // 답하지 않으면 가운데 선택지
    // 종류: weight 기본 가중치, need 일어날 조건, target 대상(gen 차 한 대·pt 같은 동력·all 모든 차·none), prep 줄이는 대비 수단. 선택지: cost(최근 월평균 매출 배수), dom(대상 차 판매), all(모든 차 판매), cap(생산 한도), exp(해외 판매), months, hit·bonus(평판 배수)
    types: [
      { id: 'crisisRecall', weight: 1, prep: 'quality', choices: [
        { cost: 0.35, dom: 0.9, all: 0.99, cap: 1, exp: 1, months: 4, hit: 0.5, bonus: 1 },
        { cost: 0.15, dom: 0.82, all: 0.97, cap: 1, exp: 1, months: 9, hit: 1, bonus: 0.3 },
        { cost: 0.03, dom: 0.72, all: 0.94, cap: 1, exp: 1, months: 15, hit: 1.5, bonus: 0 }] },
      { id: 'crisisSupply', weight: 1, prep: 'supply', choices: [
        { cost: 0.25, dom: 1, all: 1, cap: 0.95, exp: 1, months: 2, hit: 0.2, bonus: 0.5 },
        { cost: 0.08, dom: 1, all: 1, cap: 0.8, exp: 1, months: 5, hit: 0.4, bonus: 0.2 },
        { cost: 0, dom: 1, all: 1, cap: 0.65, exp: 1, months: 8, hit: 0.6, bonus: 0 }] },
      { id: 'crisisPlant', weight: 0.8, prep: 'supply', choices: [
        { cost: 0.3, dom: 1, all: 1, cap: 0.85, exp: 1, months: 2, hit: 0.5, bonus: 1 },
        { cost: 0.12, dom: 1, all: 1, cap: 0.75, exp: 1, months: 6, hit: 1, bonus: 0.3 },
        { cost: 0.02, dom: 1, all: 1, cap: 0.7, exp: 1, months: 10, hit: 1.3, bonus: 0 }] },
      { id: 'crisisProbe', weight: 0.8, prep: 'quality', choices: [
        { cost: 0.3, dom: 0.9, all: 0.99, cap: 1, exp: 1, months: 4, hit: 0.5, bonus: 1.2 },
        { cost: 0.12, dom: 0.82, all: 0.97, cap: 1, exp: 1, months: 9, hit: 1, bonus: 0.3 },
        { cost: 0.06, dom: 0.72, all: 0.94, cap: 1, exp: 1, months: 18, hit: 1.6, bonus: 0 }] },
      { id: 'crisisPress', weight: 1, prep: 'quality', choices: [
        { cost: 0.25, dom: 1, all: 0.95, cap: 1, exp: 1, months: 3, hit: 0.5, bonus: 1 },
        { cost: 0.05, dom: 1, all: 0.9, cap: 1, exp: 1, months: 8, hit: 1, bonus: 0.2 },
        { cost: 0, dom: 1, all: 0.85, cap: 1, exp: 1, months: 14, hit: 1.5, bonus: 0 }] },
      { id: 'crisisFx', weight: 1, prep: 'team', choices: [
        { cost: 0.2, dom: 1, all: 1, cap: 1, exp: 0.95, months: 3, hit: 0, bonus: 0.3 },
        { cost: 0.08, dom: 1, all: 1, cap: 1, exp: 0.85, months: 8, hit: 0, bonus: 0 },
        { cost: 0, dom: 1, all: 1, cap: 1, exp: 0.75, months: 12, hit: 0, bonus: 0 }] },
    ],
    cond: { // 회사 상태에 따른 가중치 배수
      recall: { badReview: 5, defects: 2, per: 2, min: 0.3 }, // 판매 중인 차 중 평론 5 미만이거나 결함이 2개 넘게 남은 차의 비율 × 2를 더한다. 그런 차가 없으면 × 0.3
      supply: { full: 0.95, fullMult: 3, busy: 0.8, busyMult: 1, idleMult: 0.3 }, // 지난달 생산 ÷ 생산 한도
      plant: { minLevel: 2, perLevel: 0.3 }, // 공장 2등급부터, 등급 × 0.3
      probe: { diesel: 2, base: 0.5 }, // 판매 중 디젤차 비율 × 2 + 0.5
      press: { low: 6, per: 1.5, min: 0.5 }, // 평론 6 미만 차 비율 × 1.5 + 0.5
      fx: { minShare: 0.15, per: 2 }, // 해외 매출 비중 15% 이상일 때, 비중 × 2
    },
    prep: { // 대비 수단. upkeep: 최근 월평균 매출 배수(월), min: 최소 월 유지비(만원)
      quality: { upkeep: 0.0006, min: 300, weight: 0.5, impact: 0.7 }, // 품질 관리 강화: 리콜·규제 조사·품질 논란이 덜 자주(×0.5), 덜 아프게(비용·판매·평판 ×0.7)
      supply: { upkeep: 0.0004, min: 200, weight: 0.5, impact: 0.5 }, // 부품 재고·복수 조달: 공급 차질·공장 사고가 덜 자주, 생산 감소 절반
      team: { upkeep: 0.0004, min: 200, cost: 0.75, months: 0.7, bonus: 1.5 }, // 위기 대응 조직: 대응 비용 ×0.75, 기간 ×0.7, 끝날 때 평판 ×1.5
    } as Record<string, { upkeep: number; min: number; weight?: number; impact?: number; cost?: number; months?: number; bonus?: number }>,
    delegate: { cashShare: 0.1, reserveMonths: 6 }, // 재무 임원 위임 '위기 자동 대응': 비용이 현금의 10% 이하이고 운영비 6개월 치가 남는 가장 적극적인 선택
    rival: { // 경쟁사 사건(위기 '끔'이면 없음)
      startYears: 5, perMonth: { normal: 0.03, often: 0.05 } as Record<string, number>, gap: { normal: 12, often: 8 } as Record<string, number>,
      types: [ // good: 나에게 기회인 사건
        { id: 'rvRecall', weight: 1, good: true, mult: 0.9, months: 12 },
        { id: 'rvHalt', weight: 0.8, good: true, mult: 0.85, months: 5 },
        { id: 'rvDistress', weight: 0.6, good: true, mult: 0.92, months: 24, disc: 0.3 },
        { id: 'rvMerger', weight: 0.5, good: false, mult: 1.06, months: 36 },
        { id: 'rvTech', weight: 0.8, good: false, mult: 1.05, months: 24, rep: { per: 0.006, min: 1, max: 5 } },
      ],
    },
  },
  museum: {
    milestones: [100000, 1000000, 10000000, 100000000], // 본사 누적 판매 이정표(대)
    show: 4, // 연대기 한 해에 바로 보이는 사건 수(나머지는 펼치기)
  },
  street: { // 7.4.0 거리 풍경(설계서 9.22). 보기 전용: 판매·현금·평판을 바꾸지 않는다
    life: { keep: 5, zero: 20 }, // 연식별 잔존율: 산 지 5년까지 모두 다니고, 그 뒤 곧게 줄어 20년에 0
    cap: { low: 30, mid: 45, high: 60 }, // 화질 단계별 한 거리의 차 수 상한(다니는 차 + 세워 둔 차)
    density: { years: [1970, 1980, 1990, 2000, 2010], values: [0.35, 0.55, 0.75, 0.9, 1] }, // 자동차 보급 단계: 상한 × 이 값
    stages: [1980, 2000, 2020], // 시대 단계 경계: 1970년대 / 1980~90년대 / 2000~2010년대 / 2020년대 이후
    ownerModels: { mine: 6, other: 3 }, // 회사 하나가 거리에 내놓는 서로 다른 차 모양 수(모델 캐시·그리기 호출 상한)
    makerCycle: 6, // 현지 업체 차의 세대 주기(년, 외형 시대용)
    chargers: 6, // 충전 인프라 100%일 때 인도의 충전기 수(2000년대 단계부터)
    taxiBodies: ['sedanS', 'sedanM', 'sedanL', 'hatch', 'minivan', 'sedanC'], // 법인·택시 고객층 차 중 택시 표시등을 다는 차급
    parked: 0.35, // 세워 둔 차 몫
  },
  // 7.8.0 동력별 점유(시장 탭, 보기 전용). 경쟁사 차의 동력은 판매 계산에 없어 시대 곡선으로 어림한다(시드·달에서 다시 셈해 저장하지 않는다).
  // 경쟁 시장의 동력 몫 = 곡선(국내 기준, 그 동력이 나온 해부터) × 권역 동력 배수(regions.json pt) × 유행(market.json trend) × 시대 사건 동력 배수.
  // 전기는 곡선 × 충전 인프라 보급률. 가솔린(첫 동력)은 나머지(최소 gasMin). 회사 성격: 동력 배수(rival)를 곱해 합 1로 다시 맞춘다. 전기차 전문 회사(ev)는 전기 100%
  // 7.12.0 경쟁사와의 협력(sim/coop.ts): 엔진 공급(팔기·사 오기), 공동 개발, 기술 제휴의 공동 연구·기술 빌려주기. 금액 만원, 기간 개월. 끊어도 벌칙 없음
  // 7.13.0 경쟁 현실화(sim/compete.ts). 약함(weak)은 null = 7.12.0과 같은 계산. 1980~1990년에 서서히 켜진다(첫 10년 보호)
  compete: { on: true, from: 1980, to: 1990, protect: 10, lateYear: 2000, refN: 6, histYears: 12, newsStep: 0.1, accelCool: 24, accelAge: 0.5, evIds: ['tesler', 'byado'] as string[],
    fold: { keep: 3 }, lose: { drop: 0.03, rel: 0.15 }, // lose: 지난해보다 몫이 3%p 넘게, 또 15% 넘게 줄면 '몫을 뺏기는 중'
    byDiff: { easy: 'weak', normal: 'normal', hard: 'strong' } as Record<string, 'weak' | 'normal' | 'strong'>,
    levels: {
      weak: null,
      normal: { crowd: 0.3, ev: 1, form: { rate: 0.1, min: 0.9, max: 1.1 }, fold: { form: 0.92, share: 0.02 }, accel: { share: 0.3 }, respK: 1.5 },
      strong: { crowd: 0.8, ev: 1.5, form: { rate: 0.15, min: 0.8, max: 1.2 }, fold: { form: 0.84, share: 0.03 }, accel: { share: 0.25 }, respK: 2 },
    } as Record<'weak' | 'normal' | 'strong', { crowd: number; ev: number; form: { rate: number; min: number; max: number }; fold: { form: number; share: number }; accel: { share: number }; respK: number } | null> },
  coop: {
    on: true, fromYear: 1980, hqMin: 3, repMin: 30, // 1980년부터, 본사 3등급·평판 30부터. 숙적과는 맺을 수 없다
    engine: { sellRate: 0.05, sellMonths: 60, sellMax: 3, buyCost: 0.08 }, // 팔기: 달마다 그 동력 연구비 × 5%를 60개월, 동시에 3건. 사 오기: 그 동력 차 대당 원가 +8%(직접 연구를 마치면 저절로 끝)
    dev: { share: 0.3, max: 2, months: 60, boost: 0.05 }, // 차 공동 개발: 개발비 30%를 상대가 낸다, 동시에 2건. 상대는 출시 달부터 60개월 그 차급에 자매 모델(점유 점수 +5%)
    joint: { cut: 0.3 }, // 공동 연구(기술 제휴 한 건에 한 번): 남은 연구량 −30%, 연구비 30% 환급
    lic: { rate: 0.05, months: 24, years: 6 }, // 기술 빌려주기(제휴 한 곳에 한 건): 최근 6년 안에 마친 내 기술, 달마다 연구비 × 5%를 24개월
  },
  ptShare: {
    years: [1970, 1980, 1990, 2000, 2010, 2020, 2030, 2040, 2050],
    curve: {
      diesel: [0.01, 0.03, 0.08, 0.15, 0.24, 0.15, 0.06, 0.02, 0.01],
      hybrid: [0, 0, 0, 0.01, 0.04, 0.12, 0.16, 0.12, 0.08],
      ev: [0, 0, 0, 0, 0.12, 0.22, 0.4, 0.58, 0.7],
      lpg: [0, 0.01, 0.06, 0.09, 0.07, 0.04, 0.02, 0.01, 0.005], // 7.9.0 국내 택시·법인 중심. 권역 배수(북미 0.05)로 해외는 작다
      phev: [0, 0, 0, 0, 0.01, 0.05, 0.07, 0.04, 0.02], // 7.9.0 전기와 같이 충전 인프라 배수(ptInfraMult)를 곱한다
    } as Record<string, number[]>,
    gasMin: 0.02,
    rival: { hyundae: { ev: 1.1, lpg: 1.6 }, porty: { diesel: 1.2, ev: 0.85, lpg: 0.6 }, toyoda: { hybrid: 1.9, ev: 0.8, phev: 1.2, lpg: 1.1 }, bmv: { diesel: 1.3, ev: 1.1, phev: 1.4, lpg: 0.3 }, hondi: { hybrid: 1.4, lpg: 0.8 }, mercena: { diesel: 1.4, phev: 1.3, hybrid: 0.7, ev: 0.9, lpg: 0.2 }, suzuky: { lpg: 1.3, hybrid: 1.0, ev: 0.6, diesel: 0.8 }, ferraro: { diesel: 0.05, hybrid: 0.6, phev: 1.3, ev: 0.5, lpg: 0 }, isuzoo: { diesel: 2.0, lpg: 1.2, hybrid: 0.5, ev: 0.7, phev: 0.4 }, landrobin: { diesel: 1.5, phev: 1.25, ev: 0.7, hybrid: 0.8, lpg: 0.1 } } as Record<string, Record<string, number>>,
  },
};
