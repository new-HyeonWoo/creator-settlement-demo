"use client";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { Loading } from "@/components/Shell";
import {
  Box,
  MonthPicker,
  PageHeader,
  StatusBadge,
  useMonthParam,
} from "@/components/ui";
import { setEntry } from "@/lib/actions";
import { EMPTY_ENTRY, monthRows, monthStatus } from "@/lib/derive";
import { monthLabel, parseWon, rate, won } from "@/lib/format";
import { notify, run, update, useAppState } from "@/lib/store";
import { DEDUCTION_ITEMS, type AppState, type Entry } from "@/lib/types";

const COLS = ["매출", ...DEDUCTION_ITEMS];

function withValue(entry: Entry, col: number, value: number | null): Entry {
  if (col === 0) return { ...entry, revenue: value };
  return { ...entry, expenses: { ...entry.expenses, [COLS[col]]: value ?? 0 } };
}

function focusCell(r: number, c: number, dr: number, dc: number) {
  // 입력할 수 없는 칸은 건너뛴다.
  for (let i = 0; i < 40; i++) {
    r += dr;
    c += dc;
    const el = document.querySelector<HTMLInputElement>(
      `[data-cell="${r}:${c}"]`,
    );
    if (!el) {
      if (
        !document.querySelector(`[data-row="${r}"]`) ||
        c < 0 ||
        c >= COLS.length
      )
        return;
      continue;
    }
    el.focus();
    return;
  }
}

function Cell(props: {
  r: number;
  c: number;
  value: number | null;
  locked: boolean;
  label: string;
  onCommit: (v: number | null) => void;
  onPaste: (matrix: string[][]) => void;
}) {
  const { r, c, value, locked } = props;
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const justFocused = useRef(false);
  const editing = draft !== null;
  // 칸에 들어오면 바로 전체 선택한다. 곧바로 치는 첫 글자가 사라지지 않도록 그리기 전에 한다.
  useLayoutEffect(() => {
    if (editing && justFocused.current) ref.current?.select();
  }, [editing]);

  const commit = () => {
    if (draft === null) return;
    const v = parseWon(draft);
    setDraft(null);
    if (v === undefined)
      return notify("금액은 0 이상의 숫자로 입력하세요.", "error");
    if (v !== value) props.onCommit(v);
  };

  return (
    <input
      className="cell"
      data-cell={`${r}:${c}`}
      aria-label={props.label}
      inputMode="numeric"
      readOnly={locked}
      placeholder={c === 0 ? "입력" : "0"}
      value={
        draft ?? (value === null || (c > 0 && value === 0) ? "" : won(value))
      }
      ref={ref}
      onFocus={() => {
        if (locked) return;
        justFocused.current = true;
        setDraft(value === null || (c > 0 && value === 0) ? "" : String(value));
      }}
      onMouseUp={(e) => {
        // 눌러서 들어온 첫 번째에는 전체 선택을 유지한다.
        if (!justFocused.current) return;
        justFocused.current = false;
        e.preventDefault();
        e.currentTarget.select();
      }}
      onChange={(e) => {
        justFocused.current = false;
        setDraft(e.target.value);
      }}
      onBlur={commit}
      onPaste={(e) => {
        const t = e.clipboardData.getData("text");
        if (locked || !/[\t\n]/.test(t.trim())) return;
        e.preventDefault();
        setDraft(null);
        props.onPaste(
          t
            .replace(/\r/g, "")
            .replace(/\n$/, "")
            .split("\n")
            .map((line) => line.split("\t")),
        );
      }}
      onKeyDown={(e) => {
        const el = e.currentTarget;
        const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
        const atEnd = el.selectionStart === el.value.length;
        const all =
          el.selectionStart === 0 && el.selectionEnd === el.value.length;
        if (e.key === "Enter" || e.key === "ArrowDown") {
          e.preventDefault();
          focusCell(r, c, 1, 0);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          focusCell(r, c, -1, 0);
        } else if (e.key === "ArrowLeft" && (atStart || all)) {
          e.preventDefault();
          focusCell(r, c, 0, -1);
        } else if (e.key === "ArrowRight" && (atEnd || all)) {
          e.preventDefault();
          focusCell(r, c, 0, 1);
        } else if (e.key === "Escape") {
          setDraft(null);
          requestAnimationFrame(() => el.blur());
        }
      }}
    />
  );
}

export default function InputPage() {
  const s = useAppState();
  if (!s) return <Loading />;
  return <Grid s={s} />;
}

function Grid({ s }: { s: AppState }) {
  const [month, setMonth, months] = useMonthParam(s);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const locked = Boolean(s.closings[month]);
  const rows = monthRows(s, month);
  const status = monthStatus(s, month);
  const stamp = () => setSavedAt(new Date().toTimeString().slice(0, 5));

  const paste = (r0: number, c0: number, matrix: string[][]) => {
    let count = 0;
    let skipped = 0;
    try {
      update((prev) => {
        let next = prev;
        matrix.forEach((line, i) => {
          const row = rows[r0 + i];
          if (!row) return;
          let entry = next.entries[month]?.[row.contractId] ?? EMPTY_ENTRY;
          line.forEach((textValue, j) => {
            const c = c0 + j;
            if (c >= COLS.length) return;
            const v = parseWon(textValue);
            const allowed =
              c === 0 || row.items.some((it) => it.name === COLS[c]);
            if (v === undefined || !allowed) {
              if (textValue.trim() !== "") skipped++;
              return;
            }
            entry = withValue(entry, c, v);
            count++;
          });
          next = setEntry(next, month, row.contractId, entry);
        });
        return next;
      });
      stamp();
      notify(
        `${count}칸을 붙여넣었습니다${skipped ? ` (입력할 수 없는 ${skipped}칸은 건너뜀)` : ""}`,
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const totals = COLS.map((name, c) =>
    rows.reduce(
      (a, r) =>
        a +
        (c === 0
          ? r.revenue
          : (r.items.find((i) => i.name === name)?.amount ?? 0)),
      0,
    ),
  );
  const missing = rows.filter((r) => !r.entered).length;

  return (
    <>
      <PageHeader
        title="월별 데이터 입력"
        sub={
          locked
            ? `${monthLabel(month)} 정산은 확정되어 수정할 수 없습니다. 수정하려면 정산 계산 결과에서 확정 취소를 하세요.`
            : "칸을 누르고 바로 입력합니다. Enter·방향키로 칸을 옮기고, 엑셀에서 복사한 범위를 그대로 붙여넣을 수 있습니다."
        }
      >
        <MonthPicker
          state={s}
          month={month}
          months={months}
          onChange={setMonth}
        />
      </PageHeader>

      <div className="mb-3 flex items-center gap-3 text-[13px] text-slate-600">
        <StatusBadge status={status} />
        <span>
          계약 {rows.length}건 중 {rows.length - missing}건 입력
          {missing > 0 && !locked && ` · ${missing}건 남음`}
        </span>
        {savedAt && !locked && (
          <span className="text-emerald-700">저장했습니다 {savedAt}</span>
        )}
        <span className="flex-1" />
        <Link className="btn" href={`/import/`}>
          엑셀로 올리기
        </Link>
        <Link className="btn btn-primary" href={`/settlement/?month=${month}`}>
          정산 결과 보기
        </Link>
      </div>

      <Box className="overflow-hidden">
        <table className="tbl [&_td]:border-r [&_td]:border-[#eef2f6] [&_td:last-child]:border-r-0">
          <thead>
            <tr>
              <th>계약코드</th>
              <th>크리에이터</th>
              <th>계약</th>
              <th className="num">분배율</th>
              {COLS.map((c) => (
                <th key={c} className="num w-[124px]">
                  {c}
                </th>
              ))}
              <th className="num w-[130px]">지급액 (자동 계산)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={row.contractId} data-row={r}>
                <td className="text-slate-500">{row.code}</td>
                <td className="font-medium">{row.creatorName}</td>
                <td className="text-slate-600">{row.contractTitle}</td>
                <td className="num text-slate-600">{rate(row.rateBp)}</td>
                {COLS.map((name, c) => {
                  const item = row.items.find((i) => i.name === name);
                  if (c > 0 && !item) {
                    return (
                      <td
                        key={name}
                        className="num bg-slate-50 text-slate-300"
                        title="이 계약의 공제 항목이 아닙니다"
                      >
                        —
                      </td>
                    );
                  }
                  const value =
                    c === 0 ? (row.entered ? row.revenue : null) : item!.amount;
                  return (
                    <td
                      key={name}
                      className={`!p-0 ${c > 0 && value ? "[&_input]:text-[#b91c1c]" : ""} ${c === 0 && !row.entered && !locked ? "bg-amber-50/60" : ""}`}
                    >
                      <Cell
                        r={r}
                        c={c}
                        value={value}
                        locked={locked}
                        label={`${row.creatorName} ${row.contractTitle} ${name}`}
                        onCommit={(v) => {
                          if (
                            run((prev) =>
                              setEntry(
                                prev,
                                month,
                                row.contractId,
                                withValue(
                                  prev.entries[month]?.[row.contractId] ??
                                    EMPTY_ENTRY,
                                  c,
                                  v,
                                ),
                              ),
                            )
                          )
                            stamp();
                        }}
                        onPaste={(m) => paste(r, c, m)}
                      />
                    </td>
                  );
                })}
                <td className="num font-medium">
                  {row.entered ? (
                    won(row.payout)
                  ) : (
                    <span className="font-normal text-slate-400">입력 전</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="py-8 text-center text-slate-500">
                  이 달에 정산할 계약이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4}>합계</td>
              <td className="num">{won(totals[0])}</td>
              {totals.slice(1).map((t, i) => (
                <td key={i} className="num">
                  {t ? (
                    <span className="minus">{won(t)}</span>
                  ) : (
                    <span className="font-normal text-slate-300">0</span>
                  )}
                </td>
              ))}
              <td className="num">
                {won(rows.reduce((a, r) => a + (r.entered ? r.payout : 0), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </Box>
    </>
  );
}
