"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loading } from "@/components/Shell";
import { Box, Minus, PageHeader, StatusBadge } from "@/components/ui";
import { allMonths, monthRows } from "@/lib/derive";
import { rate, toCsv, won } from "@/lib/format";
import { notify, useAppState } from "@/lib/store";
import {
  BIZ_LABEL,
  STATUS_LABEL,
  type AppState,
  type Status,
} from "@/lib/types";

export default function HistoryPage() {
  const s = useAppState();
  if (!s) return <Loading />;
  return <History s={s} />;
}

function History({ s }: { s: AppState }) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const months = allMonths(s);
  const pick = (key: string, fallback: string) => {
    const v = params.get(key);
    return v && months.includes(v) ? v : fallback;
  };
  const creator = params.get("creator") ?? "";
  const contract = params.get("contract") ?? "";
  const from = pick("from", months[0]);
  const to = pick("to", months[months.length - 1]);
  const set = (patch: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  };

  const contracts = s.contracts.filter(
    (c) => !creator || c.creatorId === creator,
  );
  const rows = months
    .filter((m) => m >= from && m <= to)
    .reverse()
    .flatMap((m) => {
      const confirmed = Boolean(s.closings[m]);
      return monthRows(s, m)
        .filter(
          (r) =>
            (!creator || r.creatorId === creator) &&
            (!contract || r.contractId === contract),
        )
        .map((r) => ({
          m,
          r,
          status: (confirmed
            ? "confirmed"
            : r.entered
              ? "calculated"
              : "empty") as Status,
        }));
    });
  const sum = (
    k: "revenue" | "deductionTotal" | "share" | "withholding" | "payout",
  ) => rows.reduce((a, x) => a + x.r[k], 0);

  const download = () => {
    const csv = toCsv([
      [
        "정산월",
        "계약코드",
        "크리에이터",
        "사업자 유형",
        "계약",
        "분배율",
        "매출",
        "공제",
        "정산 대상액",
        "크리에이터 몫",
        "소득세",
        "지방소득세",
        "지급액",
        "상태",
      ],
      ...rows.map(({ m, r, status }) => [
        m,
        r.code,
        r.creatorName,
        BIZ_LABEL[r.bizType],
        r.contractTitle,
        rate(r.rateBp),
        r.revenue,
        r.deductionTotal,
        r.base,
        r.share,
        r.incomeTax,
        r.localTax,
        r.payout,
        STATUS_LABEL[status],
      ]),
    ]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = `정산내역_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    notify(`${rows.length}행을 CSV로 내보냈습니다`);
  };

  return (
    <>
      <PageHeader
        title="월별 내역 조회"
        sub={`${from} ~ ${to} · ${rows.length}행`}
      >
        <button className="btn" onClick={download} disabled={rows.length === 0}>
          CSV 내보내기
        </button>
      </PageHeader>

      <div className="mb-3 flex items-center gap-2">
        <select
          className="field"
          aria-label="크리에이터"
          value={creator}
          onChange={(e) => set({ creator: e.target.value, contract: "" })}
        >
          <option value="">크리에이터 전체</option>
          {s.creators.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label="계약"
          value={contract}
          onChange={(e) => set({ contract: e.target.value })}
        >
          <option value="">계약 전체</option>
          {contracts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} {s.creators.find((x) => x.id === c.creatorId)?.name} ·{" "}
              {c.title}
            </option>
          ))}
        </select>
        <span className="ml-2 text-[13px] text-slate-500">기간</span>
        <select
          className="field"
          aria-label="시작 월"
          value={from}
          onChange={(e) =>
            set({
              from: e.target.value,
              to: e.target.value > to ? e.target.value : to,
            })
          }
        >
          {months.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <span className="text-slate-400">~</span>
        <select
          className="field"
          aria-label="끝 월"
          value={to}
          onChange={(e) =>
            set({
              to: e.target.value,
              from: e.target.value < from ? e.target.value : from,
            })
          }
        >
          {months.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        {(creator ||
          contract ||
          from !== months[0] ||
          to !== months[months.length - 1]) && (
          <button
            className="btn"
            onClick={() => router.replace(path, { scroll: false })}
          >
            조건 지우기
          </button>
        )}
      </div>

      <Box className="overflow-hidden">
        <table className="tbl">
          <thead>
            <tr className="[&_th]:sticky [&_th]:top-0">
              <th>정산월</th>
              <th>계약코드</th>
              <th>크리에이터</th>
              <th>계약</th>
              <th className="num">분배율</th>
              <th className="num">매출</th>
              <th className="num">공제</th>
              <th className="num">크리에이터 몫</th>
              <th className="num">원천세</th>
              <th className="num">지급액</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ m, r, status }) => (
              <tr key={`${m}-${r.contractId}`} className="hoverable">
                <td>{m}</td>
                <td className="text-slate-500">{r.code}</td>
                <td className="font-medium">{r.creatorName}</td>
                <td className="text-slate-600">{r.contractTitle}</td>
                <td className="num text-slate-600">{rate(r.rateBp)}</td>
                <td className="num">
                  {status === "empty" ? (
                    <span className="text-slate-400">—</span>
                  ) : (
                    won(r.revenue)
                  )}
                </td>
                <td className="num">
                  <Minus value={r.deductionTotal} />
                </td>
                <td className="num">{won(r.share)}</td>
                <td className="num">
                  <Minus value={r.withholding} />
                </td>
                <td className="num font-semibold">
                  {status === "empty" ? (
                    <span className="font-normal text-slate-400">—</span>
                  ) : (
                    won(r.payout)
                  )}
                </td>
                <td className="num">
                  <StatusBadge status={status} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={11} className="py-8 text-center text-slate-500">
                  조건에 맞는 내역이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={5}>합계</td>
                <td className="num">{won(sum("revenue"))}</td>
                <td className="num">
                  <Minus value={sum("deductionTotal")} />
                </td>
                <td className="num">{won(sum("share"))}</td>
                <td className="num">
                  <Minus value={sum("withholding")} />
                </td>
                <td className="num">{won(sum("payout"))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </Box>
    </>
  );
}
