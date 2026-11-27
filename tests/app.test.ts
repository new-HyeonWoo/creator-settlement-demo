import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  RuleError,
  addTerm,
  confirmMonth,
  createContract,
  importEntries,
  setEntry,
  unconfirmMonth,
} from "../lib/actions";
import {
  computeRow,
  creatorMonths,
  monthRows,
  monthStatus,
  workingMonth,
} from "../lib/derive";
import { checkRows } from "../lib/importRows";
import { buildSample } from "../lib/sample";
import { IMPORT_HEADER, SAMPLE_IMPORT_ROWS } from "../lib/sampleImportRows";
import { monthRange, settle } from "../lib/settlement";

const NOW = "2026-11-27T10:00:00+09:00";

describe("샘플 데이터", () => {
  const s = buildSample();
  it("크리에이터 12명, 사업자 유형 3종, 계약 15건", () => {
    expect(s.creators).toHaveLength(12);
    expect(new Set(s.creators.map((c) => c.bizType)).size).toBe(3);
    expect(s.contracts).toHaveLength(15);
    const perCreator = s.creators.map(
      (c) => s.contracts.filter((x) => x.creatorId === c.id).length,
    );
    expect(perCreator.every((n) => n >= 1)).toBe(true);
    expect(perCreator.some((n) => n === 2)).toBe(true);
  });

  it("분배율이 중간에 바뀐 계약이 2건", () => {
    const changed = s.contracts.filter(
      (c) => new Set(c.terms.map((t) => t.rateBp)).size > 1,
    );
    expect(changed.map((c) => c.code)).toEqual(["C-003", "C-008"]);
  });

  it("2025-06 ~ 2026-11 매출이 있고, 마지막 달만 확정 전이다", () => {
    const months = monthRange("2025-06", "2026-11");
    expect(Object.keys(s.entries).sort()).toEqual(months);
    expect(Object.keys(s.closings).sort()).toEqual(months.slice(0, -1));
    expect(workingMonth(s)).toBe("2026-11");
    expect(monthStatus(s, "2026-11")).toBe("empty");
    const groups = creatorMonths(s, "2026-11");
    expect(groups.filter((g) => g.status === "empty")).toHaveLength(5);
    expect(groups.filter((g) => g.status === "calculated")).toHaveLength(7);
  });

  it("모든 달의 결과가 계산 함수와 같고, 단계 사이 식이 맞는다", () => {
    for (const month of monthRange("2025-06", "2026-11")) {
      for (const r of monthRows(s, month)) {
        expect(r.base).toBe(Math.max(0, r.revenue - r.deductionTotal));
        expect(r.payout).toBe(r.share - r.incomeTax - r.localTax);
        expect(r.incomeTax % 10).toBe(0);
        expect(r.localTax % 10).toBe(0);
        if (r.bizType !== "individual") expect(r.withholding).toBe(0);
        const again = settle({
          revenue: r.revenue,
          deductions: r.items.map((i) => i.amount),
          rateBp: r.rateBp,
          bizType: r.bizType,
        });
        expect(again.payout).toBe(r.payout);
      }
    }
  });

  it("손으로 계산한 값과 같다: 공제가 매출보다 큰 달", () => {
    // C-006 최민재(개인) 2026-02: 412,300 − (480,000 + 120,000) → 0
    const r = monthRows(s, "2026-02").find((x) => x.code === "C-006")!;
    expect([r.base, r.share, r.payout]).toEqual([0, 0, 0]);
  });

  it("손으로 계산한 값과 같다: 원 미만·10원 미만 버림", () => {
    // C-002 김하늘(개인) 2026-10: 6,033,333 − 500,000 = 5,533,333
    // × 62.5% = 3,458,333.125 → 3,458,333
    // 소득세 103,749.99 → 103,740 / 지방소득세 10,374 → 10,370 / 지급액 3,344,223
    const r = monthRows(s, "2026-10").find((x) => x.code === "C-002")!;
    expect([r.base, r.share, r.incomeTax, r.localTax, r.payout]).toEqual([
      5_533_333, 3_458_333, 103_740, 10_370, 3_344_223,
    ]);
  });

  it("분배율이 바뀐 계약은 바뀐 달부터 새 분배율", () => {
    const rateOf = (code: string, month: string) =>
      monthRows(s, month).find((x) => x.code === code)!.rateBp;
    expect([rateOf("C-003", "2026-02"), rateOf("C-003", "2026-03")]).toEqual([
      6000, 6500,
    ]);
    expect([rateOf("C-008", "2025-12"), rateOf("C-008", "2026-01")]).toEqual([
      7000, 7250,
    ]);
  });
});

describe("계약 기준 변경", () => {
  it("새 분배율은 적용 시작 월부터만 쓰이고 이전 달 결과는 그대로다", () => {
    const s = buildSample();
    const before = JSON.stringify(s.closings);
    const c = s.contracts.find((x) => x.code === "C-001")!;
    const prevNov = computeRow(s, c, "2026-11")!;
    const next = addTerm(
      s,
      c.id,
      { from: "2026-12", rateBp: 7500, deductionItems: ["편집비"] },
      NOW,
    );
    const c2 = next.contracts.find((x) => x.id === c.id)!;
    expect(c2.terms.map((t) => [t.from, t.rateBp])).toEqual([
      ["2025-06", 7000],
      ["2026-12", 7500],
    ]);
    expect(JSON.stringify(next.closings)).toBe(before);
    expect(computeRow(next, c2, "2026-11")).toEqual(prevNov);
    expect(computeRow(next, c2, "2026-12")!.rateBp).toBe(7500);
  });

  it("확정된 달에는 새 기준을 적용할 수 없다", () => {
    const s = buildSample();
    const c = s.contracts[0];
    expect(() =>
      addTerm(
        s,
        c.id,
        { from: "2026-10", rateBp: 7500, deductionItems: [] },
        NOW,
      ),
    ).toThrow(RuleError);
    expect(() =>
      addTerm(
        s,
        c.id,
        { from: "2026-11", rateBp: 7000, deductionItems: ["편집비"] },
        NOW,
      ),
    ).toThrow(/같습니다/);
  });

  it("계약을 등록하면 계약코드가 이어서 붙는다", () => {
    const s = buildSample();
    const { state, contract } = createContract(
      s,
      {
        creatorId: s.creators[3].id,
        title: "브랜드 협찬",
        startMonth: "2026-11",
        rateBp: 6250,
        deductionItems: ["촬영비"],
      },
      NOW,
    );
    expect(contract.code).toBe("C-016");
    expect(monthRows(state, "2026-11")).toHaveLength(16);
    expect(() =>
      createContract(
        s,
        {
          creatorId: s.creators[3].id,
          title: "x",
          startMonth: "2026-05",
          rateBp: 6000,
          deductionItems: [],
        },
        NOW,
      ),
    ).toThrow(RuleError);
  });
});

describe("확정과 확정 취소", () => {
  it("입력 전 계약이 있으면 확정할 수 없다", () => {
    expect(() => confirmMonth(buildSample(), "2026-11", NOW)).toThrow(/5건/);
  });

  it("확정하면 잠기고, 취소해야 수정할 수 있으며 이력이 남는다", () => {
    let s = buildSample();
    for (const c of s.contracts) {
      if (!s.entries["2026-11"][c.id])
        s = setEntry(s, "2026-11", c.id, { revenue: 1_000_000, expenses: {} });
    }
    s = confirmMonth(s, "2026-11", NOW);
    expect(monthStatus(s, "2026-11")).toBe("confirmed");
    expect(s.log[0]).toMatchObject({
      action: "confirm",
      month: "2026-11",
      by: "송미란",
      at: NOW,
    });
    const id = s.contracts[0].id;
    expect(() =>
      setEntry(s, "2026-11", id, { revenue: 1, expenses: {} }),
    ).toThrow(RuleError);
    expect(() => unconfirmMonth(s, "2026-11", " ", NOW)).toThrow(/사유/);
    s = unconfirmMonth(s, "2026-11", "매출 정정", NOW);
    expect(s.log[0]).toMatchObject({ action: "unconfirm", note: "매출 정정" });
    s = setEntry(s, "2026-11", id, { revenue: 1, expenses: {} });
    expect(monthRows(s, "2026-11")[0].revenue).toBe(1);
  });
});

describe("엑셀 이관", () => {
  it("샘플 행: 정상 6행, 오류 8행과 이유", () => {
    const s = buildSample();
    const rows = checkRows(s, [IMPORT_HEADER, ...SAMPLE_IMPORT_ROWS]);
    expect(rows.filter((r) => r.ok)).toHaveLength(6);
    expect(rows.filter((r) => !r.ok).map((r) => [r.rowNo, r.message])).toEqual([
      [8, "이미 확정된 달 (확정 취소 후 등록할 수 있음)"],
      [9, "등록되지 않은 계약코드"],
      [10, "매출이 숫자가 아님"],
      [11, "매출이 음수"],
      [12, "파일 안에 같은 월·계약이 이미 있음"],
      [13, "이 계약의 공제 항목이 아님: 광고 집행비"],
      [14, "계약 시작 월(2026-04) 이전"],
      [15, "정산월 형식이 맞지 않음 (예: 2026-11)"],
    ]);
    expect(rows[5].message).toBe("기존 입력값을 바꿈");
    const next = importEntries(
      s,
      rows
        .filter((r) => r.ok)
        .map((r) => ({
          month: r.month!,
          contractId: r.contractId!,
          entry: r.entry!,
        })),
    );
    expect(monthStatus(next, "2026-11")).toBe("calculated");
  });

  it("내려받는 샘플 파일이 같은 내용이다", () => {
    const wb = XLSX.read(
      readFileSync("public/sample/settlement-import-sample.xlsx"),
      { cellDates: true },
    );
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
      header: 1,
      defval: null,
    });
    expect(aoa).toEqual([IMPORT_HEADER, ...SAMPLE_IMPORT_ROWS]);
  });
});
