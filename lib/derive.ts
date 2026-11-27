import {
  addMonths,
  monthRange,
  settle,
  termFor,
  type Month,
} from "./settlement";
import type { AppState, Contract, Entry, ResultRow, Status } from "./types";

export const EMPTY_ENTRY: Entry = { revenue: null, expenses: {} };

/** 계약 한 건의 한 달 계산. 계약 시작 전이면 null. */
export function computeRow(
  state: AppState,
  contract: Contract,
  month: Month,
): ResultRow | null {
  if (month < contract.startMonth) return null;
  const term = termFor(contract.terms, month);
  if (!term) return null;
  const creator = state.creators.find((c) => c.id === contract.creatorId);
  if (!creator) return null;
  const entry = state.entries[month]?.[contract.id] ?? EMPTY_ENTRY;
  const items = term.deductionItems.map((name) => ({
    name,
    amount: entry.expenses[name] ?? 0,
  }));
  const result = settle({
    revenue: entry.revenue ?? 0,
    deductions: items.map((i) => i.amount),
    rateBp: term.rateBp,
    bizType: creator.bizType,
  });
  return {
    ...result,
    contractId: contract.id,
    code: contract.code,
    contractTitle: contract.title,
    creatorId: creator.id,
    creatorName: creator.name,
    bizType: creator.bizType,
    entered: entry.revenue !== null,
    rateBp: term.rateBp,
    termFrom: term.from,
    items,
  };
}

/** 한 달의 계약별 결과. 확정된 달은 확정 당시 보관한 값을 그대로 돌려준다. */
export function monthRows(state: AppState, month: Month): ResultRow[] {
  const closing = state.closings[month];
  if (closing) return closing.rows;
  const rows: ResultRow[] = [];
  for (const c of state.contracts) {
    const r = computeRow(state, c, month);
    if (r) rows.push(r);
  }
  return rows;
}

export function firstMonth(state: AppState): Month {
  return state.contracts.reduce(
    (m, c) => (c.startMonth < m ? c.startMonth : m),
    "9999-12",
  );
}

export function thisMonth(now = new Date()): Month {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** 지금 정산할 달: 아직 확정하지 않은 가장 이른 달 */
export function workingMonth(state: AppState): Month {
  let m = firstMonth(state);
  while (state.closings[m]) m = addMonths(m, 1);
  return m;
}

/** 화면에서 고를 수 있는 달 (첫 계약 시작 월 ~ 정산할 달과 이번 달 중 늦은 쪽) */
export function allMonths(state: AppState, now = new Date()): Month[] {
  const w = workingMonth(state);
  const t = thisMonth(now);
  return monthRange(firstMonth(state), w > t ? w : t);
}

export function lastConfirmedMonth(state: AppState): Month | null {
  const closed = Object.keys(state.closings).sort();
  return closed.length ? closed[closed.length - 1] : null;
}

export function monthStatus(state: AppState, month: Month): Status {
  if (state.closings[month]) return "confirmed";
  const rows = monthRows(state, month);
  return rows.length > 0 && rows.every((r) => r.entered)
    ? "calculated"
    : "empty";
}

export interface CreatorMonth {
  creatorId: string;
  creatorName: string;
  bizType: ResultRow["bizType"];
  status: Status;
  rows: ResultRow[];
  revenue: number;
  deductionTotal: number;
  share: number;
  withholding: number;
  payout: number;
}

/** 크리에이터별로 묶은 한 달 결과 */
export function creatorMonths(state: AppState, month: Month): CreatorMonth[] {
  const confirmed = Boolean(state.closings[month]);
  const map = new Map<string, CreatorMonth>();
  for (const r of monthRows(state, month)) {
    let g = map.get(r.creatorId);
    if (!g) {
      g = {
        creatorId: r.creatorId,
        creatorName: r.creatorName,
        bizType: r.bizType,
        status: "calculated",
        rows: [],
        revenue: 0,
        deductionTotal: 0,
        share: 0,
        withholding: 0,
        payout: 0,
      };
      map.set(r.creatorId, g);
    }
    g.rows.push(r);
    g.revenue += r.revenue;
    g.deductionTotal += r.deductionTotal;
    g.share += r.share;
    g.withholding += r.withholding;
    g.payout += r.payout;
  }
  for (const g of map.values()) {
    g.status = confirmed
      ? "confirmed"
      : g.rows.every((r) => r.entered)
        ? "calculated"
        : "empty";
  }
  return [...map.values()];
}

export function sumPayout(rows: ResultRow[]): number {
  return rows.reduce((a, r) => a + r.payout, 0);
}

/** 확정된 달만 더한 누적 지급액 */
export function cumulativePayout(state: AppState, creatorId: string): number {
  let total = 0;
  for (const c of Object.values(state.closings)) {
    for (const r of c.rows) if (r.creatorId === creatorId) total += r.payout;
  }
  return total;
}
