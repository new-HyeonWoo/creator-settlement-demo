// 엑셀 이관: 시트에서 읽은 행을 검증한다. 파일 읽기(xlsx)와 분리해 테스트할 수 있게 했다.
import { isMonth, termFor, type Month } from "./settlement";
import { DEDUCTION_ITEMS, type AppState, type Entry } from "./types";

export interface CheckedRow {
  /** 엑셀 행 번호 (제목 줄이 1) */
  rowNo: number;
  monthText: string;
  codeText: string;
  revenueText: string;
  expenseTexts: Record<string, string>;
  ok: boolean;
  /** 오류 이유 또는 정상일 때 덧붙일 말 */
  message: string;
  month?: Month;
  contractId?: string;
  creatorName?: string;
  entry?: Entry;
}

const HEADER = ["정산월", "계약코드", "매출", ...DEDUCTION_ITEMS];

function text(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}`;
  }
  return String(v).trim();
}

function normalizeMonth(v: unknown): Month | null {
  const t = text(v)
    .replace(/[./]/g, "-")
    .replace(/^(\d{4})(\d{2})$/, "$1-$2");
  const m = t.match(/^(\d{4})-(\d{1,2})(-\d{1,2})?$/);
  if (!m) return null;
  const month = `${m[1]}-${m[2].padStart(2, "0")}`;
  return isMonth(month) ? month : null;
}

/** 금액 칸. 빈 칸은 null, 잘못된 값은 이유를 돌려준다. */
function amount(v: unknown): { value: number | null } | { error: string } {
  if (v === null || v === undefined || v === "") return { value: null };
  let n: number;
  if (typeof v === "number") n = v;
  else {
    const t = String(v).replace(/[,\s원]/g, "");
    if (t === "") return { value: null };
    if (!/^-?\d+(\.\d+)?$/.test(t)) return { error: "숫자가 아님" };
    n = Number(t);
  }
  if (n < 0) return { error: "음수" };
  if (!Number.isSafeInteger(n)) return { error: "원 단위 정수가 아님" };
  return { value: n };
}

export function checkHeader(header: unknown[]): string | null {
  const got = header.map(text);
  const missing = HEADER.slice(0, 3).filter((h) => !got.includes(h));
  return missing.length
    ? `제목 줄에 ${missing.join(", ")} 열이 없습니다.`
    : null;
}

/** aoa: 시트 전체를 2차원 배열로 읽은 것 (첫 줄이 제목) */
export function checkRows(state: AppState, aoa: unknown[][]): CheckedRow[] {
  const header = (aoa[0] ?? []).map(text);
  const col = (name: string) => header.indexOf(name);
  const seen = new Set<string>();
  const out: CheckedRow[] = [];

  aoa.slice(1).forEach((r, i) => {
    if (!r || r.every((c) => text(c) === "")) return;
    const row: CheckedRow = {
      rowNo: i + 2,
      monthText: text(r[col("정산월")]),
      codeText: text(r[col("계약코드")]),
      revenueText: text(r[col("매출")]),
      expenseTexts: {},
      ok: false,
      message: "",
    };
    for (const name of DEDUCTION_ITEMS) {
      row.expenseTexts[name] = col(name) >= 0 ? text(r[col(name)]) : "";
    }
    out.push(row);
    const fail = (message: string) => {
      row.message = message;
    };

    const month = normalizeMonth(r[col("정산월")]);
    if (!month) return fail("정산월 형식이 맞지 않음 (예: 2026-11)");
    row.month = month;

    const contract = state.contracts.find(
      (c) => c.code === row.codeText.toUpperCase(),
    );
    if (!contract) return fail("등록되지 않은 계약코드");
    row.contractId = contract.id;
    row.creatorName = state.creators.find(
      (c) => c.id === contract.creatorId,
    )?.name;

    if (month < contract.startMonth)
      return fail(`계약 시작 월(${contract.startMonth}) 이전`);
    if (state.closings[month])
      return fail("이미 확정된 달 (확정 취소 후 등록할 수 있음)");

    const revenue = amount(r[col("매출")]);
    if ("error" in revenue) return fail(`매출이 ${revenue.error}`);
    if (revenue.value === null) return fail("매출이 비어 있음");

    const term = termFor(contract.terms, month)!;
    const expenses: Record<string, number> = {};
    for (const name of DEDUCTION_ITEMS) {
      const a = amount(col(name) >= 0 ? r[col(name)] : null);
      if ("error" in a) return fail(`${name}이(가) ${a.error}`);
      if (a.value === null || a.value === 0) continue;
      if (!term.deductionItems.includes(name))
        return fail(`이 계약의 공제 항목이 아님: ${name}`);
      expenses[name] = a.value;
    }

    const key = `${month}|${contract.id}`;
    if (seen.has(key)) return fail("파일 안에 같은 월·계약이 이미 있음");
    seen.add(key);

    row.ok = true;
    row.entry = { revenue: revenue.value, expenses };
    const existing = state.entries[month]?.[contract.id];
    row.message =
      existing && existing.revenue !== null ? "기존 입력값을 바꿈" : "";
  });
  return out;
}
