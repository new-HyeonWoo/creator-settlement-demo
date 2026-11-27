import type { BizType, Month, Settlement, Term } from "./settlement";

export const BIZ_LABEL: Record<BizType, string> = {
  individual: "개인",
  sole: "개인사업자",
  corp: "법인",
};

/** 계약에서 고를 수 있는 공제 항목 */
export const DEDUCTION_ITEMS = [
  "촬영비",
  "편집비",
  "광고 집행비",
  "장비 대여비",
] as const;

export interface Creator {
  id: string;
  name: string;
  channel: string;
  bizType: BizType;
}

export interface Contract {
  id: string;
  /** 엑셀 이관에서 쓰는 계약코드 */
  code: string;
  creatorId: string;
  title: string;
  startMonth: Month;
  terms: Term[];
}

export interface Entry {
  /** null 이면 아직 입력 전 */
  revenue: number | null;
  expenses: Record<string, number>;
}

export interface ResultRow extends Settlement {
  contractId: string;
  code: string;
  contractTitle: string;
  creatorId: string;
  creatorName: string;
  bizType: BizType;
  entered: boolean;
  rateBp: number;
  termFrom: Month;
  items: { name: string; amount: number }[];
}

export interface Closing {
  month: Month;
  confirmedAt: string;
  confirmedBy: string;
  /** 확정 당시 계산 결과. 이후 계약 기준이 바뀌어도 이 값은 바뀌지 않는다. */
  rows: ResultRow[];
}

export interface LogItem {
  at: string;
  by: string;
  action: "confirm" | "unconfirm";
  month: Month;
  note?: string;
}

export interface AppState {
  version: number;
  creators: Creator[];
  contracts: Contract[];
  entries: Record<Month, Record<string, Entry>>;
  closings: Record<Month, Closing>;
  log: LogItem[];
}

export type Status = "empty" | "calculated" | "confirmed";
export const STATUS_LABEL: Record<Status, string> = {
  empty: "입력 전",
  calculated: "계산 완료",
  confirmed: "확정",
};

export const ADMIN = "송미란";
