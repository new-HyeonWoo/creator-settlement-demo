"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Loading } from "@/components/Shell";
import { Box, PageHeader } from "@/components/ui";
import { importEntries } from "@/lib/actions";
import { checkHeader, checkRows, type CheckedRow } from "@/lib/importRows";
import { run, useAppState } from "@/lib/store";
import { DEDUCTION_ITEMS, type AppState } from "@/lib/types";

const SAMPLE_URL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sample/settlement-import-sample.xlsx`;

export default function ImportPage() {
  const s = useAppState();
  if (!s) return <Loading />;
  return <Import s={s} />;
}

function Import({ s }: { s: AppState }) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [aoa, setAoa] = useState<unknown[][] | null>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [done, setDone] = useState<{ count: number; months: string[] } | null>(
    null,
  );

  const read = async (name: string, data: ArrayBuffer) => {
    setDone(null);
    setFileName(name);
    setAoa(null);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(data, { cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: null,
      });
      const headerError = checkHeader(table[0] ?? []);
      if (headerError) return setError(headerError);
      setError("");
      setAoa(table);
    } catch {
      setError("파일을 읽을 수 없습니다. .xlsx 파일인지 확인하세요.");
    }
  };

  const onFile = async (file?: File | null) => {
    if (!file) return;
    if (!/\.xlsx?$/i.test(file.name)) {
      setFileName(file.name);
      setAoa(null);
      return setError("엑셀 파일(.xlsx)만 올릴 수 있습니다.");
    }
    await read(file.name, await file.arrayBuffer());
  };

  const useSample = async () => {
    try {
      const res = await fetch(SAMPLE_URL);
      if (!res.ok) throw new Error();
      await read("settlement-import-sample.xlsx", await res.arrayBuffer());
    } catch {
      setError("샘플 파일을 불러오지 못했습니다.");
    }
  };

  // 저장된 데이터가 바뀌면 검증 결과도 다시 계산된다.
  const rows: CheckedRow[] = aoa ? checkRows(s, aoa) : [];
  const ok = rows.filter((r) => r.ok);
  const bad = rows.length - ok.length;

  const register = () => {
    const months = [...new Set(ok.map((r) => r.month!))].sort();
    const count = ok.length;
    if (
      run(
        (prev) =>
          importEntries(
            prev,
            ok.map((r) => ({
              month: r.month!,
              contractId: r.contractId!,
              entry: r.entry!,
            })),
          ),
        `${count}행을 등록했습니다`,
      )
    ) {
      setDone({ count, months });
      setAoa(null);
      setFileName("");
    }
  };

  return (
    <>
      <PageHeader
        title="엑셀 이관"
        sub="엑셀로 관리하던 월별 매출·지출을 올립니다. 미리보기에서 행마다 검증한 뒤 정상 행만 등록합니다."
      >
        <a className="btn" href={SAMPLE_URL} download>
          샘플 파일 내려받기
        </a>
        <button className="btn" onClick={useSample}>
          샘플 파일로 해 보기
        </button>
      </PageHeader>

      <div
        className={`flex items-center justify-between rounded-lg border border-dashed px-5 py-5 ${over ? "border-blue-600 bg-blue-50" : "border-slate-300 bg-slate-50"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFile(e.dataTransfer.files[0]);
        }}
      >
        <div>
          <div className="text-[13px] font-medium text-slate-800">
            {fileName || ".xlsx 파일을 여기에 끌어다 놓거나 고르세요"}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            첫 줄은 제목 줄: 정산월 · 계약코드 · 매출 ·{" "}
            {DEDUCTION_ITEMS.join(" · ")} (금액은 원 단위)
          </div>
        </div>
        <button className="btn" onClick={() => input.current?.click()}>
          파일 고르기
        </button>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {error && (
        <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-[13px] text-red-800">
          {error}
        </div>
      )}

      {done && (
        <div className="mt-3 flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-900">
          <span>
            {done.count}행을 등록했습니다 ({done.months.join(", ")}).
          </span>
          <span className="flex gap-3">
            <Link
              className="font-medium text-blue-700 hover:underline"
              href={`/input/?month=${done.months[done.months.length - 1]}`}
            >
              월별 데이터 입력에서 확인
            </Link>
            <Link
              className="font-medium text-blue-700 hover:underline"
              href={`/settlement/?month=${done.months[done.months.length - 1]}`}
            >
              정산 결과 보기
            </Link>
          </span>
        </div>
      )}

      {aoa && !error && (
        <Box
          className="mt-3 overflow-hidden"
          title={
            <span>
              미리보기{" "}
              <span className="ml-2 font-normal text-slate-600">
                전체 {rows.length}행 ·{" "}
              </span>
              <span className="font-medium text-emerald-700">
                정상 {ok.length}행
              </span>
              <span className="font-normal text-slate-600"> · </span>
              <span
                className={`font-medium ${bad ? "minus" : "text-slate-400"}`}
              >
                오류 {bad}행
              </span>
            </span>
          }
          right={
            <span className="flex items-center gap-3">
              {bad > 0 && (
                <span className="text-xs text-slate-500">
                  오류 행은 등록하지 않습니다
                </span>
              )}
              <button
                className="btn btn-primary btn-sm"
                disabled={ok.length === 0}
                onClick={register}
              >
                정상 {ok.length}행 등록
              </button>
            </span>
          }
        >
          <table className="tbl">
            <thead>
              <tr>
                <th className="num">행</th>
                <th>검증</th>
                <th>이유</th>
                <th>정산월</th>
                <th>계약코드</th>
                <th>크리에이터</th>
                <th className="num">매출</th>
                {DEDUCTION_ITEMS.map((n) => (
                  <th key={n} className="num">
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.rowNo} className={r.ok ? "" : "bg-red-50/60"}>
                  <td className="num text-slate-500">{r.rowNo}</td>
                  <td>
                    {r.ok ? (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700">
                        정상
                      </span>
                    ) : (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-800">
                        오류
                      </span>
                    )}
                  </td>
                  <td className={r.ok ? "text-slate-500" : "text-red-800"}>
                    {r.message}
                  </td>
                  <td>{r.monthText}</td>
                  <td>{r.codeText}</td>
                  <td className="text-slate-600">{r.creatorName ?? ""}</td>
                  <td className="num">{fmt(r.revenueText)}</td>
                  {DEDUCTION_ITEMS.map((n) => (
                    <td key={n} className="num text-slate-600">
                      {fmt(r.expenseTexts[n])}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-500">
                    제목 줄 아래에 데이터가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Box>
      )}
    </>
  );
}

/** 숫자로 읽히면 천 단위 콤마, 아니면 파일에 적힌 그대로 */
function fmt(text: string): string {
  return /^-?\d+$/.test(text) ? Number(text).toLocaleString("ko-KR") : text;
}
