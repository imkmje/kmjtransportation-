// 재무(설계서 9.4): 대출 한도·이율
import { config } from '../config';
import { loanRateMult } from './events';
import { diffOf } from './difficulty';
import type { CarState } from './types';

/** 최근 12개월 매출 */
export const revenue12 = (state: CarState): number => state.ledger.slice(-config.time.monthsPerYear).reduce((a, e) => a + e.revenue, 0);
/** 대출 한도 = (기본 한도(난이도, 보통 30억) + 최근 12개월 매출 × 0.3) × 구제 금융 배수 */
export const loanLimit = (state: CarState): number => (diffOf(state).loanBase + revenue12(state) * config.loan.revenueRatio) * state.loan.limitMult;
/** 월 이율: 한도의 70%를 넘게 쓰면 1.0%, 아니면 0.6%. 사건(외환위기)이 배수를 곱한다 */
export const loanRate = (state: CarState): number => rateAt(state, state.loan.balance);
/** 대출 잔액이 balance일 때의 월 이율(loanRate와 같은 계산) */
export const rateAt = (state: CarState, balance: number): number => (balance > loanLimit(state) * config.loan.highUse ? config.loan.highRate : config.loan.rate) * loanRateMult(state);

/** 1·2·5 × 10^n으로 내림(0 이하는 0) */
export const niceFloor = (x: number): number => { if (!(x > 0)) return 0; const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; };
/** 7.2.0 재무 화면 대출 단추(화면 전용, 상태를 바꾸지 않는다). amount: 만원, all: 한도까지·모두 갚기·갚을 수 있는 만큼, ok: 지금 누를 수 있나,
 *  rate: 그 단추를 누른 뒤 월 이율, up: 이자가 오르는 구간(한도의 highUse 초과)으로 들어가는지, after: 누른 뒤 잔액 */
export interface LoanBtn { amount: number; all?: 'limit' | 'all' | 'cash'; ok: boolean; rate: number; up: boolean; after: number }
export function loanButtons(state: CarState): { borrow: LoanBtn[]; repay: LoanBtn[] } {
  const U = config.loanUi, bal = state.loan.balance, room = Math.max(0, Math.floor(loanLimit(state) - bal)), now = rateAt(state, bal);
  const btn = (amount: number, after: number, all?: LoanBtn['all'], ok = true): LoanBtn => { const rate = rateAt(state, after); return { amount, ...(all ? { all } : {}), ok, rate, up: rate > now + 1e-12, after }; };
  const borrow: LoanBtn[] = [];
  U.borrowShares.forEach((sh, i) => { const a = Math.max(U.minBorrow[i] ?? 0, niceFloor(room * sh)); if (a < room && !borrow.some((b) => b.amount === a)) borrow.push(btn(a, bal + a)); });
  borrow.push(btn(room, bal + room, 'limit', room > 0));
  const repay: LoanBtn[] = [], cash = Math.max(0, Math.floor(state.cash));
  U.repayShares.forEach((sh) => { const a = Math.max(U.minRepay, niceFloor(bal * sh)); if (a < bal && !repay.some((b) => b.amount === a)) repay.push(btn(a, bal - a, undefined, cash >= a)); });
  repay.push(cash >= bal || bal <= 0 ? btn(bal, 0, 'all', bal > 0) : btn(cash, bal - cash, 'cash', cash > 0));
  return { borrow, repay };
}
