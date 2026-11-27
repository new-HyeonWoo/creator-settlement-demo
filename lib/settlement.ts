// 정산 계산. 화면 코드와 분리된 순수 함수만 둔다.
// 모든 금액은 원 단위 정수다. 소수는 어디에도 쓰지 않는다.
// 계산 규칙을 바꾸려면 이 파일의 RULES 와 settle() 만 고치면 된다.

export type BizType = "individual" | "sole" | "corp";
export type Month = string; // "YYYY-MM"

/** 예시 정산 규칙. 실제 계약 규칙이 정해지면 이 값을 바꾼다. */
export const RULES = {
  /** 분배율 단위: 1bp = 0.01%. 62.5% 는 6250 으로 적는다. */
  rateScale: 10_000,
  /** 사업소득 소득세율 3% (천분율) */
  incomeTaxPermille: 30,
  /** 지방소득세 = 소득세의 10% (매출 기준 0.3%) */
  localTaxPercentOfIncomeTax: 10,
  /** 세액은 각각 10원 미만을 버린다 */
  taxTruncUnit: 10,
  /** 원천징수 대상 사업자 유형 */
  withheldTypes: ["individual"] as BizType[],
} as const;

export interface SettleInput {
  /** 월 매출 (원) */
  revenue: number;
  /** 공제 항목별 금액 (원) */
  deductions: number[];
  /** 분배율 (bp). 70% = 7000 */
  rateBp: number;
  bizType: BizType;
}

export interface Settlement {
  revenue: number;
  /** 공제 합계 */
  deductionTotal: number;
  /** 정산 대상액 = 매출 − 공제 합계 (0 미만이면 0) */
  base: number;
  /** 크리에이터 몫 = 정산 대상액 × 분배율 (원 미만 버림) */
  share: number;
  /** 소득세 3% (10원 미만 버림) */
  incomeTax: number;
  /** 지방소득세 (10원 미만 버림) */
  localTax: number;
  /** 원천세 = 소득세 + 지방소득세 */
  withholding: number;
  /** 지급액 = 크리에이터 몫 − 원천세 */
  payout: number;
  /** 원천징수 대상 여부. false 면 세금계산서 발행 대상 */
  withheld: boolean;
}

function assertWon(n: number, label: string) {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new RangeError(
      `${label}은(는) 0 이상의 원 단위 정수여야 합니다: ${n}`,
    );
  }
}

/** a × b ÷ d 를 정수로 계산하고 나머지는 버린다. 중간값이 커도 오차가 없도록 BigInt 로 계산한다. */
export function mulDivFloor(a: number, b: number, d: number): number {
  return Number((BigInt(a) * BigInt(b)) / BigInt(d));
}

/** unit 미만을 버린다. truncTo(56_864, 10) = 56_860 */
export function truncTo(n: number, unit: number): number {
  return Math.floor(n / unit) * unit;
}

export function settle(input: SettleInput): Settlement {
  const { revenue, deductions, rateBp, bizType } = input;
  assertWon(revenue, "매출");
  deductions.forEach((d) => assertWon(d, "공제 금액"));
  if (!Number.isInteger(rateBp) || rateBp < 0 || rateBp > RULES.rateScale) {
    throw new RangeError(`분배율은 0%~100% 사이여야 합니다: ${rateBp}bp`);
  }

  const deductionTotal = deductions.reduce((a, b) => a + b, 0);
  const base = Math.max(0, revenue - deductionTotal);
  const share = mulDivFloor(base, rateBp, RULES.rateScale);

  const withheld = RULES.withheldTypes.includes(bizType);
  let incomeTax = 0;
  let localTax = 0;
  if (withheld) {
    incomeTax = truncTo(
      mulDivFloor(share, RULES.incomeTaxPermille, 1000),
      RULES.taxTruncUnit,
    );
    localTax = truncTo(
      mulDivFloor(incomeTax, RULES.localTaxPercentOfIncomeTax, 100),
      RULES.taxTruncUnit,
    );
  }
  const withholding = incomeTax + localTax;

  return {
    revenue,
    deductionTotal,
    base,
    share,
    incomeTax,
    localTax,
    withholding,
    payout: share - withholding,
    withheld,
  };
}

// ---- 정산 기준(분배율·공제 항목) 이력 ----

export interface Term {
  /** 적용 시작 월. 이 달부터 다음 기준 전 달까지 쓴다. */
  from: Month;
  rateBp: number;
  deductionItems: string[];
  savedAt: string;
  savedBy: string;
}

/** 그 달에 적용되는 기준. 적용 시작 월이 그 달 이하인 것 중 가장 늦은 것. */
export function termFor<T extends { from: Month }>(
  terms: T[],
  month: Month,
): T | null {
  let found: T | null = null;
  for (const t of terms) {
    if (t.from <= month && (found === null || t.from > found.from)) found = t;
  }
  return found;
}

// ---- 월 ----

export function isMonth(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

export function addMonths(m: Month, n: number): Month {
  const [y, mm] = m.split("-").map(Number);
  const idx = y * 12 + (mm - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export function monthRange(from: Month, to: Month): Month[] {
  const out: Month[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}
