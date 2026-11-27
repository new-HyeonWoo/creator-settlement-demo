import { describe, expect, it } from "vitest";
import {
  addMonths,
  monthRange,
  settle,
  termFor,
  truncTo,
} from "../lib/settlement";

// 기대값은 모두 손으로 계산해 적었다.
describe("사업자 유형별 계산", () => {
  it("개인: 3.3% 원천징수", () => {
    // 3,482,760 − (300,000 + 150,000) = 3,032,760
    // × 62.5% = 1,895,475
    // 소득세 3% = 56,864.25 → 56,860 / 지방소득세 5,686 → 5,680
    expect(
      settle({
        revenue: 3_482_760,
        deductions: [300_000, 150_000],
        rateBp: 6250,
        bizType: "individual",
      }),
    ).toEqual({
      revenue: 3_482_760,
      deductionTotal: 450_000,
      base: 3_032_760,
      share: 1_895_475,
      incomeTax: 56_860,
      localTax: 5_680,
      withholding: 62_540,
      payout: 1_832_935,
      withheld: true,
    });
  });

  it("개인사업자: 원천징수 없음", () => {
    const r = settle({
      revenue: 5_000_000,
      deductions: [200_000],
      rateBp: 7000,
      bizType: "sole",
    });
    expect(r.base).toBe(4_800_000);
    expect(r.share).toBe(3_360_000);
    expect(r.withholding).toBe(0);
    expect(r.payout).toBe(3_360_000);
    expect(r.withheld).toBe(false);
  });

  it("법인: 원천징수 없음, 원 미만 버림", () => {
    // 11,345,678 × 80% = 9,076,542.4 → 9,076,542
    const r = settle({
      revenue: 12_345_678,
      deductions: [1_000_000],
      rateBp: 8000,
      bizType: "corp",
    });
    expect(r.share).toBe(9_076_542);
    expect(r.incomeTax).toBe(0);
    expect(r.localTax).toBe(0);
    expect(r.payout).toBe(9_076_542);
  });
});

describe("공제", () => {
  it("공제가 매출보다 크면 정산 대상액은 0", () => {
    const r = settle({
      revenue: 412_300,
      deductions: [480_000, 120_000],
      rateBp: 6500,
      bizType: "individual",
    });
    expect(r.deductionTotal).toBe(600_000);
    expect(r.base).toBe(0);
    expect(r.share).toBe(0);
    expect(r.withholding).toBe(0);
    expect(r.payout).toBe(0);
  });

  it("공제가 매출과 같으면 0, 1원 많으면 1원이 남는다", () => {
    expect(
      settle({
        revenue: 500_000,
        deductions: [500_000],
        rateBp: 10000,
        bizType: "sole",
      }).base,
    ).toBe(0);
    expect(
      settle({
        revenue: 500_001,
        deductions: [500_000],
        rateBp: 10000,
        bizType: "sole",
      }).payout,
    ).toBe(1);
  });

  it("공제 항목이 없으면 매출 전액이 정산 대상", () => {
    expect(
      settle({
        revenue: 1_000_000,
        deductions: [],
        rateBp: 6000,
        bizType: "sole",
      }).share,
    ).toBe(600_000);
  });
});

describe("원 미만 버림 (크리에이터 몫)", () => {
  const share = (base: number, rateBp: number) =>
    settle({ revenue: base, deductions: [], rateBp, bizType: "corp" }).share;
  it.each([
    [10_001, 5000, 5_000], // 5,000.5
    [3, 3333, 0], // 0.9999
    [10_000, 3333, 3_333], // 정확히 떨어짐
    [1_000_001, 6667, 666_700], // 666,700.6667
    [9_999, 9999, 9_998], // 9,998.0001
    [1, 10000, 1],
    [0, 7000, 0],
  ])("%i원 × %ibp = %i원", (base, bp, expected) => {
    expect(share(base, bp)).toBe(expected);
  });

  it("큰 금액에서도 오차가 없다", () => {
    // 123,456,789,012,345 × 33.33% = 41,148,147,777,814.5885…
    expect(share(123_456_789_012_345, 3333)).toBe(41_148_147_777_814);
  });
});

describe("10원 미만 버림 (원천세)", () => {
  const tax = (share: number) => {
    const r = settle({
      revenue: share,
      deductions: [],
      rateBp: 10000,
      bizType: "individual",
    });
    return [r.incomeTax, r.localTax, r.payout];
  };
  it.each([
    [333, 0, 0, 333], // 소득세 9.99 → 0
    [334, 10, 0, 324], // 소득세 10.02 → 10, 지방소득세 1 → 0
    [3_333, 90, 0, 3_243], // 99.99 → 90, 9 → 0
    [3_334, 100, 10, 3_224], // 100.02 → 100, 10
    [33_333, 990, 90, 32_253], // 999.99 → 990, 99 → 90
    [33_334, 1_000, 100, 32_234],
    [1_000_000, 30_000, 3_000, 967_000], // 정확히 3.3%
  ])(
    "몫 %i원 → 소득세 %i, 지방소득세 %i, 지급액 %i",
    (share, income, local, payout) => {
      expect(tax(share)).toEqual([income, local, payout]);
    },
  );

  it("truncTo", () => {
    expect(truncTo(56_864, 10)).toBe(56_860);
    expect(truncTo(9, 10)).toBe(0);
    expect(truncTo(10, 10)).toBe(10);
  });
});

describe("분배율 변경 전후", () => {
  const terms = [
    { from: "2025-06", rateBp: 6000 },
    { from: "2026-03", rateBp: 6500 },
  ];
  it("바뀐 달부터만 새 분배율을 쓴다", () => {
    expect(termFor(terms, "2025-05")).toBeNull();
    expect(termFor(terms, "2025-06")?.rateBp).toBe(6000);
    expect(termFor(terms, "2026-02")?.rateBp).toBe(6000);
    expect(termFor(terms, "2026-03")?.rateBp).toBe(6500);
    expect(termFor(terms, "2026-11")?.rateBp).toBe(6500);
  });

  it("순서가 뒤섞여 있어도 같다", () => {
    expect(termFor([...terms].reverse(), "2026-02")?.rateBp).toBe(6000);
  });

  it("같은 매출이라도 변경 전 달과 후 달의 지급액이 다르다", () => {
    const at = (month: string) =>
      settle({
        revenue: 5_000_000,
        deductions: [200_000],
        rateBp: termFor(terms, month)!.rateBp,
        bizType: "individual",
      });
    // 2월: 4,800,000 × 60% = 2,880,000 − (86,400 + 8,640) = 2,784,960
    expect(at("2026-02").payout).toBe(2_784_960);
    // 3월: 4,800,000 × 65% = 3,120,000 − (93,600 + 9,360) = 3,017,040
    expect(at("2026-03").payout).toBe(3_017_040);
  });
});

describe("잘못된 입력", () => {
  it("음수·소수 금액과 범위를 벗어난 분배율은 받지 않는다", () => {
    expect(() =>
      settle({ revenue: -1, deductions: [], rateBp: 7000, bizType: "sole" }),
    ).toThrow();
    expect(() =>
      settle({ revenue: 100.5, deductions: [], rateBp: 7000, bizType: "sole" }),
    ).toThrow();
    expect(() =>
      settle({ revenue: 100, deductions: [-5], rateBp: 7000, bizType: "sole" }),
    ).toThrow();
    expect(() =>
      settle({ revenue: 100, deductions: [], rateBp: 10001, bizType: "sole" }),
    ).toThrow();
    expect(() =>
      settle({ revenue: 100, deductions: [], rateBp: 62.5, bizType: "sole" }),
    ).toThrow();
  });
});

describe("월", () => {
  it("해를 넘겨 더하고 뺀다", () => {
    expect(addMonths("2025-12", 1)).toBe("2026-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(monthRange("2025-11", "2026-02")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});
