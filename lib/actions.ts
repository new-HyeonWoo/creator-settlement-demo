// 상태를 바꾸는 규칙. 모두 (이전 상태) → (새 상태) 순수 함수이고, 규칙에 어긋나면 이유를 담아 던진다.
import { computeRow, lastConfirmedMonth, monthRows } from "./derive";
import { RULES, isMonth, termFor, type Month } from "./settlement";
import { ADMIN, type AppState, type Contract, type Entry } from "./types";

export class RuleError extends Error {}

export function setEntry(
  state: AppState,
  month: Month,
  contractId: string,
  entry: Entry,
): AppState {
  if (state.closings[month])
    throw new RuleError(`${month} 정산은 확정되어 수정할 수 없습니다.`);
  const monthEntries = { ...(state.entries[month] ?? {}) };
  const expenses: Record<string, number> = {};
  for (const [k, v] of Object.entries(entry.expenses))
    if (v > 0) expenses[k] = v;
  if (entry.revenue === null && Object.keys(expenses).length === 0)
    delete monthEntries[contractId];
  else monthEntries[contractId] = { revenue: entry.revenue, expenses };
  return { ...state, entries: { ...state.entries, [month]: monthEntries } };
}

export function confirmMonth(
  state: AppState,
  month: Month,
  at: string,
): AppState {
  if (state.closings[month])
    throw new RuleError(`${month} 정산은 이미 확정되어 있습니다.`);
  const rows = monthRows(state, month);
  if (rows.length === 0) throw new RuleError("이 달에 정산할 계약이 없습니다.");
  const missing = rows.filter((r) => !r.entered);
  if (missing.length) {
    throw new RuleError(
      `매출을 입력하지 않은 계약이 ${missing.length}건 있습니다. 모두 입력한 뒤 확정하세요.`,
    );
  }
  return {
    ...state,
    closings: {
      ...state.closings,
      [month]: { month, confirmedAt: at, confirmedBy: ADMIN, rows },
    },
    log: [{ at, by: ADMIN, action: "confirm", month }, ...state.log],
  };
}

export function unconfirmMonth(
  state: AppState,
  month: Month,
  note: string,
  at: string,
): AppState {
  if (!state.closings[month])
    throw new RuleError(`${month} 정산은 확정 상태가 아닙니다.`);
  if (!note.trim()) throw new RuleError("확정 취소 사유를 적어 주세요.");
  const closings = { ...state.closings };
  delete closings[month];
  return {
    ...state,
    closings,
    log: [
      { at, by: ADMIN, action: "unconfirm", month, note: note.trim() },
      ...state.log,
    ],
  };
}

export interface TermInput {
  from: Month;
  rateBp: number;
  deductionItems: string[];
}

function checkTerm(state: AppState, t: TermInput, startMonth: Month) {
  if (!isMonth(t.from)) throw new RuleError("적용 시작 월을 고르세요.");
  if (
    !Number.isInteger(t.rateBp) ||
    t.rateBp < 0 ||
    t.rateBp > RULES.rateScale
  ) {
    throw new RuleError("분배율은 0~100% 사이, 소수 둘째 자리까지 입력하세요.");
  }
  if (t.from < startMonth)
    throw new RuleError(
      `적용 시작 월은 계약 시작 월(${startMonth}) 이후여야 합니다.`,
    );
  const last = lastConfirmedMonth(state);
  if (last && t.from <= last) {
    throw new RuleError(
      `${last}까지 확정되어 있습니다. 그 다음 달부터 적용할 수 있습니다.`,
    );
  }
}

/** 새 정산 기준을 이력에 쌓는다. 같은 적용 시작 월이 있으면 그 기준을 바꾼다. */
export function addTerm(
  state: AppState,
  contractId: string,
  t: TermInput,
  at: string,
): AppState {
  const contract = state.contracts.find((c) => c.id === contractId);
  if (!contract) throw new RuleError("계약을 찾을 수 없습니다.");
  checkTerm(state, t, contract.startMonth);
  const current = termFor(contract.terms, t.from);
  if (
    current &&
    current.rateBp === t.rateBp &&
    [...current.deductionItems].sort().join() ===
      [...t.deductionItems].sort().join()
  ) {
    throw new RuleError("지금 기준과 같습니다. 바뀐 내용이 없습니다.");
  }
  const terms = [
    ...contract.terms.filter((x) => x.from !== t.from),
    { ...t, savedAt: at, savedBy: ADMIN },
  ].sort((a, b) => (a.from < b.from ? -1 : 1));
  return replaceContract(state, { ...contract, terms });
}

export function renameContract(
  state: AppState,
  contractId: string,
  title: string,
): AppState {
  const contract = state.contracts.find((c) => c.id === contractId);
  if (!contract) throw new RuleError("계약을 찾을 수 없습니다.");
  if (!title.trim()) throw new RuleError("계약 이름을 입력하세요.");
  return replaceContract(state, { ...contract, title: title.trim() });
}

export function createContract(
  state: AppState,
  input: { creatorId: string; title: string; startMonth: Month } & Omit<
    TermInput,
    "from"
  >,
  at: string,
): { state: AppState; contract: Contract } {
  if (!state.creators.some((c) => c.id === input.creatorId))
    throw new RuleError("크리에이터를 고르세요.");
  if (!input.title.trim()) throw new RuleError("계약 이름을 입력하세요.");
  if (!isMonth(input.startMonth))
    throw new RuleError("계약 시작 월을 고르세요.");
  checkTerm(state, { ...input, from: input.startMonth }, input.startMonth);
  const n =
    state.contracts.reduce(
      (m, c) => Math.max(m, Number(c.id.slice(2)), Number(c.code.slice(2))),
      0,
    ) + 1;
  const contract: Contract = {
    id: `ct${String(n).padStart(2, "0")}`,
    code: `C-${String(n).padStart(3, "0")}`,
    creatorId: input.creatorId,
    title: input.title.trim(),
    startMonth: input.startMonth,
    terms: [
      {
        from: input.startMonth,
        rateBp: input.rateBp,
        deductionItems: input.deductionItems,
        savedAt: at,
        savedBy: ADMIN,
      },
    ],
  };
  return {
    state: { ...state, contracts: [...state.contracts, contract] },
    contract,
  };
}

function replaceContract(state: AppState, contract: Contract): AppState {
  return {
    ...state,
    contracts: state.contracts.map((c) =>
      c.id === contract.id ? contract : c,
    ),
  };
}

export function importEntries(
  state: AppState,
  rows: { month: Month; contractId: string; entry: Entry }[],
): AppState {
  let next = state;
  for (const r of rows) next = setEntry(next, r.month, r.contractId, r.entry);
  return next;
}

export { computeRow };
