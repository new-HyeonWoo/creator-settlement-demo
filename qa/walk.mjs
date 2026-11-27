// 브라우저로 7개 화면을 돌려 보는 점검: node qa/walk.mjs [기준 주소]
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_FROM ?? import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:4173";
const out = new URL("./shots/", import.meta.url).pathname;
const log = [];
const check = (name, ok, detail = "") => {
  log.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};

const browser = await chromium.launch();
const errors = [];

async function open(width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(`${width}: ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`${width}: ${e.message}`));
  return page;
}
const go = async (page, path) => {
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  await page.waitForSelector("h1");
};
const overflow = (page) =>
  page.evaluate(() => {
    const bad = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) bad.push(`page ${document.documentElement.scrollWidth}`);
    for (const t of document.querySelectorAll("table.tbl")) {
      const box = t.parentElement.getBoundingClientRect();
      if (t.scrollWidth > Math.ceil(box.width) + 1) bad.push(`table ${t.scrollWidth}>${Math.ceil(box.width)}`);
    }
    return bad;
  });

const PAGES = [
  ["1-dashboard", "/"],
  ["2-creators", "/creators/"],
  ["2-creator-detail", "/creators/detail/?id=cr01"],
  ["3-contracts", "/contracts/"],
  ["3-contract-edit", "/contracts/edit/?id=ct03"],
  ["4-input", "/input/"],
  ["5-settlement", "/settlement/"],
  ["6-history", "/history/"],
  ["7-import", "/import/"],
];

for (const width of [1440, 1280]) {
  const page = await open(width);
  for (const [name, path] of PAGES) {
    await go(page, path);
    if (name === "5-settlement") {
      await page.getByText("김하늘").first().click();
      await page.getByText("이준서").first().click();
    }
    if (name === "7-import") {
      await page.getByRole("button", { name: "샘플 파일로 해 보기" }).click();
      await page.getByRole("button", { name: /정상 \d+행 등록/ }).waitFor();
    }
    const bad = await overflow(page);
    check(`${width}px ${name} 표가 깨지지 않음`, bad.length === 0, bad.join(", "));
    await page.screenshot({ path: `${out}${width}-${name}.png`, fullPage: true });
  }
  await page.context().close();
}

// ---- 동작 ----
const page = await open(1440);
await go(page, "/");
check("처음 접속에 샘플이 보임", (await page.locator("body").innerText()).includes("2026년 11월"));
const dash = await page.locator("body").innerText();
check("대시보드 상태별 인원", /입력 전\s*5\s*명/.test(dash) && /계산 완료\s*7\s*명/.test(dash) && /확정\s*0\s*명/.test(dash));

// 4. 입력: 키보드로 칸 이동
await go(page, "/input/");
const first = page.locator('[data-cell="1:0"]'); // C-002 매출 (입력 전)
await first.click();
await page.keyboard.type("6482750");
await page.keyboard.press("ArrowRight");
await page.keyboard.type("350000");
await page.keyboard.press("ArrowRight");
await page.keyboard.type("180000");
await page.keyboard.press("Enter");
const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-cell"));
check("Enter로 아래 칸으로 이동", focused === "2:2", String(focused));
const rowText = await page.locator('[data-row="1"]').innerText();
// 6,482,750 − 530,000 = 5,952,750 × 62.5% = 3,720,468.75 → 3,720,468 / 111,610 / 11,160 → 3,597,698
check("입력 즉시 지급액 계산 (손계산 3,597,698)", rowText.includes("3,597,698"), rowText.replace(/\s+/g, " "));
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector('[data-cell="1:0"]');
check("새로고침 후 입력값 유지", (await page.locator('[data-cell="1:0"]').inputValue()) === "6,482,750");

// 붙여넣기
await page.locator('[data-cell="4:0"]').click(); // C-005
await page.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData("text/plain", "1734200\n");
  document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
await page.locator('[data-cell="4:0"]').click();
await page.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData("text/plain", "1734200\t999\n");
  document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
await page.waitForTimeout(200);
check("엑셀 범위 붙여넣기", (await page.locator('[data-row="4"]').innerText()).includes("953,810"), (await page.locator('[data-row="4"]').innerText()).replace(/\s+/g, " "));

// 7. 엑셀 이관
await go(page, "/import/");
await page.setInputFiles('input[type="file"]', "public/sample/settlement-import-sample.xlsx");
await page.getByRole("button", { name: /정상 \d+행 등록/ }).waitFor();
const preview = await page.locator("body").innerText();
check("엑셀 미리보기: 정상 6 · 오류 8", preview.includes("정상 6행") && preview.includes("오류 8행"));
await page.getByRole("button", { name: /정상 6행 등록/ }).click();
await page.waitForSelector("text=6행을 등록했습니다 (2026-11)");
check("정상 행만 등록", true);

// 5. 결과·확정
await go(page, "/settlement/");
await page.getByText("김하늘").first().click();
const steps = await page.locator("body").innerText();
// C-001 4,655,300 − 210,000 = 4,445,300 × 70% = 3,111,710 / 93,350 / 9,330 → 3,009,030
check("단계 펼침: C-001 손계산 3,009,030", steps.includes("3,111,710") && steps.includes("93,350") && steps.includes("9,330") && steps.includes("3,009,030"));
check("단계 펼침: C-002 손계산 3,597,698", steps.includes("3,720,468") && steps.includes("111,610") && steps.includes("11,160") && steps.includes("3,597,698"));
await page.getByText("오시우").first().click();
// C-013 법인 5,120,000 − 420,000 = 4,700,000 × 70% = 3,290,000
check("법인: 원천징수 없음, 3,290,000", (await page.locator("body").innerText()).includes("원천징수 없음 · 세금계산서 발행 대상") && (await page.locator("body").innerText()).includes("3,290,000"));
await page.screenshot({ path: `${out}flow-settlement-open.png`, fullPage: true });
await page.getByRole("button", { name: "11월 정산 확정" }).click();
await page.waitForSelector("text=11월 정산을 확정했습니다");
await page.reload({ waitUntil: "networkidle" });
await page.goto(BASE + "/settlement/?month=2026-11", { waitUntil: "networkidle" });
check("확정이 새로고침 후에도 유지, 누가 언제", /송미란 님이 \d{4}-\d{2}-\d{2} \d{2}:\d{2}에 확정/.test(await page.locator("body").innerText()));
await page.screenshot({ path: `${out}flow-settlement-confirmed.png`, fullPage: true });
await go(page, "/input/?month=2026-11");
check("확정된 달은 잠김", (await page.locator('[data-cell="0:0"]').getAttribute("readonly")) !== null);
await go(page, "/");
check("확정 후 대시보드는 12월로 넘어감", (await page.locator("body").innerText()).includes("2026년 12월"));

// 3. 분배율 변경 → 이전 달 불변
await go(page, "/history/?contract=ct01&from=2026-10&to=2026-11");
const before = await page.locator("tbody").innerText();
await go(page, "/contracts/edit/?id=ct01");
await page.locator("input.num").fill("75");
check("적용 문구", (await page.locator("body").innerText()).includes("2026-12부터 분배율 70% → 75%"));
await page.getByRole("button", { name: "기준 저장" }).click();
await page.waitForSelector("text=2026-12부터 적용할 기준을 저장했습니다");
await page.screenshot({ path: `${out}flow-contract-term.png`, fullPage: true });
await go(page, "/history/?contract=ct01&from=2026-10&to=2026-11");
check("분배율을 바꿔도 이전 달 결과는 그대로", (await page.locator("tbody").innerText()) === before);
await go(page, "/history/?contract=ct01&from=2026-12&to=2026-12");
check("새 달은 새 분배율 75%", (await page.locator("tbody").innerText()).includes("75%"));

// 확정 취소
await go(page, "/settlement/?month=2026-11");
await page.getByRole("button", { name: "확정 취소" }).click();
await page.getByPlaceholder(/취소 사유/).fill("C-002 촬영비 정정");
await page.getByRole("button", { name: "확정 취소" }).last().click();
await page.waitForSelector("text=11월 정산 확정을 취소했습니다");
const hist = await page.locator("body").innerText();
check("확정 취소 이력에 사유가 남음", hist.includes("C-002 촬영비 정정") && hist.includes("확정 취소"));
await go(page, "/input/?month=2026-11");
check("취소 후 다시 수정 가능", (await page.locator('[data-cell="0:0"]').getAttribute("readonly")) === null);

// 계약 등록
await go(page, "/contracts/edit/?creator=cr04");
await page.getByPlaceholder("예: 브랜드 협찬").fill("브랜드 협찬");
await page.getByLabel("촬영비").check();
await page.getByRole("button", { name: "등록", exact: true }).click();
await page.waitForSelector("text=C-016");
check("계약 등록 → C-016", true);

// 6. CSV
await go(page, "/history/?creator=cr02");
const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "CSV 내보내기" }).click()]);
const fs = await import("node:fs");
const csv = fs.readFileSync(await dl.path(), "utf8");
check("CSV 내보내기", csv.startsWith("﻿정산월,계약코드") && csv.trim().split("\r\n").length === 19, `${dl.suggestedFilename()} ${csv.trim().split("\r\n").length}줄`);

// 샘플로 초기화
await page.getByRole("button", { name: "샘플로 초기화" }).click();
await page.getByRole("button", { name: "초기화", exact: true }).click();
await go(page, "/");
check("샘플로 초기화", /입력 전\s*5\s*명/.test(await page.locator("body").innerText()));

check("콘솔 오류 없음", errors.length === 0, errors.slice(0, 5).join(" | "));
await browser.close();
const failed = log.filter((l) => !l.ok);
console.log(`\n${log.length - failed.length}/${log.length} 통과`);
process.exit(failed.length ? 1 : 0);
