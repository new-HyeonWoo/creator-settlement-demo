// 샘플 엑셀 파일을 만든다: npm run sample
import { writeFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { IMPORT_HEADER, SAMPLE_IMPORT_ROWS } from "../lib/sampleImportRows.ts";

const ws = XLSX.utils.aoa_to_sheet([IMPORT_HEADER, ...SAMPLE_IMPORT_ROWS]);
ws["!cols"] = [
  { wch: 10 },
  { wch: 10 },
  { wch: 14 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, "월별 매출·지출");
const out = "public/sample/settlement-import-sample.xlsx";
writeFileSync(out, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(out);
