// 내장 샘플 데이터. 이름·채널은 모두 지어낸 것이다.
import { computeRow } from "./derive";
import { addMonths, monthRange, type BizType, type Month } from "./settlement";
import { ADMIN, type AppState, type Contract, type Creator } from "./types";

export const STATE_VERSION = 1;
export const SAMPLE_FROM: Month = "2025-06";
export const SAMPLE_TO: Month = "2026-11";

const CREATORS: [string, string, BizType][] = [
  ["김하늘", "하늘의 부엌", "individual"],
  ["이준서", "준서게임방", "individual"],
  ["박서연", "서연로그", "sole"],
  ["최민재", "민재의 캠핑일지", "individual"],
  ["정유진", "유진 뷰티노트", "corp"],
  ["강도윤", "도윤테크", "sole"],
  ["윤지아", "지아의 그림시간", "individual"],
  ["임태호", "태호 헬스로그", "individual"],
  ["한소율", "소율 책방", "sole"],
  ["오시우", "시우 여행노트", "corp"],
  ["서예린", "예린 홈카페", "individual"],
  ["신동하", "동하의 차고", "corp"],
];

type TermSpec = [from: Month, rateBp: number, items: string[]];
type ContractSpec = [
  creator: number,
  title: string,
  start: Month,
  base: number,
  terms: TermSpec[],
];

// 분배율이 중간에 바뀐 계약: C-003(2026-03), C-008(2026-01)
const CONTRACTS: ContractSpec[] = [
  [0, "채널 광고 수익", "2025-06", 4_200_000, [["2025-06", 7000, ["편집비"]]]],
  [
    0,
    "브랜드 협찬",
    "2025-09",
    6_000_000,
    [["2025-09", 6250, ["촬영비", "편집비"]]],
  ],
  [
    1,
    "채널 광고 수익",
    "2025-06",
    5_500_000,
    [
      ["2025-06", 6000, ["편집비"]],
      ["2026-03", 6500, ["편집비"]],
    ],
  ],
  [2, "채널 광고 수익", "2025-06", 3_900_000, [["2025-06", 7000, ["촬영비"]]]],
  [2, "숏폼 채널", "2026-01", 1_800_000, [["2026-01", 5500, []]]],
  [
    3,
    "채널 광고 수익",
    "2025-06",
    3_100_000,
    [["2025-06", 6500, ["촬영비", "장비 대여비"]]],
  ],
  [
    4,
    "채널 광고 수익",
    "2025-06",
    12_000_000,
    [["2025-06", 8000, ["광고 집행비"]]],
  ],
  [
    5,
    "채널 광고 수익",
    "2025-06",
    7_400_000,
    [
      ["2025-06", 7000, ["편집비"]],
      ["2026-01", 7250, ["편집비", "광고 집행비"]],
    ],
  ],
  [6, "채널 광고 수익", "2025-08", 1_200_000, [["2025-08", 6000, []]]],
  [
    7,
    "채널 광고 수익",
    "2025-06",
    3_800_000,
    [["2025-06", 6750, ["촬영비", "편집비"]]],
  ],
  [8, "채널 광고 수익", "2025-11", 2_200_000, [["2025-11", 6000, ["편집비"]]]],
  [
    9,
    "채널 광고 수익",
    "2025-06",
    9_000_000,
    [["2025-06", 7500, ["촬영비", "광고 집행비"]]],
  ],
  [9, "브랜드 협찬", "2026-04", 5_000_000, [["2026-04", 7000, ["촬영비"]]]],
  [10, "채널 광고 수익", "2025-06", 2_900_000, [["2025-06", 7000, ["편집비"]]]],
  [
    11,
    "채널 광고 수익",
    "2025-07",
    6_600_000,
    [["2025-07", 7800, ["장비 대여비", "편집비"]]],
  ],
];

const EXPENSE_RANGE: Record<string, [number, number]> = {
  촬영비: [200, 500],
  편집비: [100, 300],
  "광고 집행비": [300, 1200],
  "장비 대여비": [80, 200],
};

/** 마지막 달에 아직 입력하지 않은 계약 (샘플 엑셀로 채워 볼 수 있다) */
const NOT_ENTERED_LAST = ["C-002", "C-005", "C-009", "C-011", "C-013"];

function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSample(): AppState {
  const creators: Creator[] = CREATORS.map(([name, channel, bizType], i) => ({
    id: `cr${String(i + 1).padStart(2, "0")}`,
    name,
    channel,
    bizType,
  }));

  const contracts: Contract[] = CONTRACTS.map(
    ([ci, title, start, , terms], i) => ({
      id: `ct${String(i + 1).padStart(2, "0")}`,
      code: `C-${String(i + 1).padStart(3, "0")}`,
      creatorId: creators[ci].id,
      title,
      startMonth: start,
      terms: terms.map(([from, rateBp, deductionItems]) => ({
        from,
        rateBp,
        deductionItems,
        savedAt: `${addMonths(from, -1)}-20T14:00:00+09:00`,
        savedBy: ADMIN,
      })),
    }),
  );

  const state: AppState = {
    version: STATE_VERSION,
    creators,
    contracts,
    entries: {},
    closings: {},
    log: [],
  };

  const months = monthRange(SAMPLE_FROM, SAMPLE_TO);
  const rand = prng(20250601);
  months.forEach((month, mi) => {
    state.entries[month] = {};
    contracts.forEach((c, i) => {
      const r1 = rand();
      const r2 = [rand(), rand(), rand(), rand()];
      if (month < c.startMonth) return;
      if (month === SAMPLE_TO && NOT_ENTERED_LAST.includes(c.code)) return;
      const base = CONTRACTS[i][3];
      const growth = 1000 + mi * 12; // 달마다 조금씩 늘어난다 (천분율)
      const swing = 780 + Math.floor(r1 * 500);
      const revenue =
        Math.floor((base * growth * swing) / 1_000_000) + Math.floor(r1 * 97);
      const term = c.terms.filter((t) => t.from <= month).at(-1)!;
      const expenses: Record<string, number> = {};
      term.deductionItems.forEach((name, k) => {
        const [lo, hi] = EXPENSE_RANGE[name];
        expenses[name] = (lo + Math.floor(r2[k] * (hi - lo))) * 1000;
      });
      state.entries[month][c.id] = { revenue, expenses };
    });
  });

  // 공제가 매출보다 큰 달 (정산 대상액 0)
  state.entries["2026-02"]["ct06"] = {
    revenue: 412_300,
    expenses: { 촬영비: 480_000, "장비 대여비": 120_000 },
  };
  // 원 미만 버림이 드러나는 금액
  state.entries["2026-10"]["ct02"] = {
    revenue: 6_033_333,
    expenses: { 촬영비: 320_000, 편집비: 180_000 },
  };

  // 마지막 달을 뺀 나머지는 확정해 둔다.
  for (const month of months.slice(0, -1)) {
    const at = `${addMonths(month, 1)}-05T10:30:00+09:00`;
    state.closings[month] = {
      month,
      confirmedAt: at,
      confirmedBy: ADMIN,
      rows: contracts.flatMap((c) => computeRow(state, c, month) ?? []),
    };
    state.log.push({ at, by: ADMIN, action: "confirm", month });
    if (month === "2026-08") {
      // 확정 취소 후 다시 확정한 이력
      state.log.push({
        at: "2026-09-08T16:12:00+09:00",
        by: ADMIN,
        action: "unconfirm",
        month,
        note: "C-010 편집비 누락 정정",
      });
      state.log.push({
        at: "2026-09-08T16:40:00+09:00",
        by: ADMIN,
        action: "confirm",
        month,
      });
      state.closings[month].confirmedAt = "2026-09-08T16:40:00+09:00";
    }
  }
  state.log.sort((a, b) => (a.at < b.at ? 1 : -1));
  return state;
}
