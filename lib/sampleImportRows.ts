// 샘플 엑셀(public/sample/settlement-import-sample.xlsx)에 들어가는 행.
// 정상 6행, 오류 8행. scripts/make-sample-xlsx.ts 가 이 값으로 파일을 만든다.
export const IMPORT_HEADER = [
  "정산월",
  "계약코드",
  "매출",
  "촬영비",
  "편집비",
  "광고 집행비",
  "장비 대여비",
];

export const SAMPLE_IMPORT_ROWS: (string | number | null)[][] = [
  ["2026-11", "C-002", 6482750, 350000, 180000, null, null],
  ["2026-11", "C-005", 1734200, null, null, null, null],
  ["2026-11", "C-009", 1318640, null, null, null, null],
  ["2026-11", "C-011", 2405900, null, 150000, null, null],
  ["2026-11", "C-013", 5120000, 420000, null, null, null],
  ["2026-11", "C-001", 4655300, null, 210000, null, null],
  ["2026-10", "C-003", 5900000, null, 200000, null, null],
  ["2026-11", "C-099", 2100000, null, null, null, null],
  ["2026-11", "C-014", "삼백만원", null, 120000, null, null],
  ["2026-11", "C-010", -3800000, 300000, 150000, null, null],
  ["2026-11", "C-005", 1734200, null, null, null, null],
  ["2026-11", "C-004", 3950000, 250000, null, 300000, null],
  ["2025-12", "C-013", 4800000, 400000, null, null, null],
  ["2026/13", "C-006", 3100000, 280000, null, null, 90000],
];
