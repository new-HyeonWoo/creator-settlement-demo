"use client";
import Link from "next/link";
import { Loading } from "@/components/Shell";
import { Box, PageHeader, StatusBadge } from "@/components/ui";
import {
  creatorMonths,
  monthRows,
  sumPayout,
  workingMonth,
} from "@/lib/derive";
import { dateTime, monthLabel, monthShort, won } from "@/lib/format";
import { addMonths } from "@/lib/settlement";
import { useAppState } from "@/lib/store";

export default function DashboardPage() {
  const s = useAppState();
  if (!s) return <Loading />;

  const month = workingMonth(s);
  const groups = creatorMonths(s, month);
  const count = (st: string) => groups.filter((g) => g.status === st).length;
  const monthAll = monthRows(s, month);
  const entered = monthAll.filter((r) => r.entered);
  const missing = monthAll.filter((r) => !r.entered);
  const total = sumPayout(entered);

  const six = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5)).map(
    (m) => ({
      month: m,
      total: sumPayout(monthRows(s, m).filter((r) => r.entered)),
      confirmed: Boolean(s.closings[m]),
    }),
  );
  const max = Math.max(...six.map((x) => x.total), 1);

  return (
    <>
      <PageHeader
        title="대시보드"
        sub={`정산할 달은 ${monthLabel(month)}입니다.`}
      >
        <Link className="btn" href={`/input/?month=${month}`}>
          월별 데이터 입력
        </Link>
        <Link className="btn btn-primary" href={`/settlement/?month=${month}`}>
          정산 결과 보기
        </Link>
      </PageHeader>

      <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-3">
        <Box className="px-5 py-4">
          <div className="text-[13px] text-slate-500">
            {monthShort(month)} 지급 예정 총액
          </div>
          <div className="num mt-1 text-left text-[28px] font-semibold tracking-tight">
            {won(total)}
            <span className="ml-1 text-base font-medium text-slate-500">
              원
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            입력한 계약 {entered.length}건 기준
            {missing.length > 0 && ` · 입력 전 ${missing.length}건은 빠져 있습니다`}
          </div>
        </Box>
        {(["empty", "calculated", "confirmed"] as const).map((st) => (
          <Box key={st} className="px-5 py-4">
            <StatusBadge status={st} />
            <div className="num mt-2 text-left text-[28px] font-semibold tracking-tight">
              {count(st)}
              <span className="ml-1 text-base font-medium text-slate-500">
                명
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              크리에이터 {groups.length}명 중
            </div>
          </Box>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-[1.5fr_1fr] gap-3">
        <Box
          className="flex flex-col"
          title="최근 6개월 지급 총액"
          right={<span className="text-xs text-slate-400">단위: 원</span>}
        >
          <div className="flex min-h-[260px] flex-1 items-end gap-5 px-6 pb-4 pt-6">
            {six.map((x) => (
              <div
                key={x.month}
                className="flex h-full flex-1 flex-col justify-end"
              >
                <div className="num mb-1.5 text-center text-xs text-slate-700">
                  {won(x.total)}
                </div>
                <div
                  className={`rounded-t ${x.confirmed ? "bg-slate-700" : "border border-b-0 border-dashed border-blue-500 bg-blue-50"}`}
                  style={{ height: `${Math.max(2, (x.total / max) * 72)}%` }}
                  title={`${monthLabel(x.month)} ${won(x.total)}원`}
                />
                <div className="mt-2 border-t border-slate-200 pt-1.5 text-center text-xs text-slate-500">
                  {x.month}
                  <div
                    className={x.confirmed ? "text-slate-400" : "text-blue-700"}
                  >
                    {x.confirmed ? "확정" : "예정"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Box>

        <div className="flex flex-col gap-3">
          <Box
            title={`${monthShort(month)} 입력 전 계약 ${missing.length}건`}
            right={
              missing.length > 0 && (
                <Link
                  className="text-xs font-medium text-blue-700 hover:underline"
                  href={`/input/?month=${month}`}
                >
                  입력하기
                </Link>
              )
            }
          >
            {missing.length === 0 ? (
              <div className="px-4 py-4 text-[13px] text-slate-500">
                모든 계약의 매출을 입력했습니다. 정산 결과에서 확정할 수
                있습니다.
              </div>
            ) : (
              <table className="tbl">
                <tbody>
                  {missing.map((r) => (
                    <tr key={r.contractId}>
                      <td className="text-slate-500">{r.code}</td>
                      <td>{r.creatorName}</td>
                      <td className="text-slate-600">{r.contractTitle}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Box>
          <Box title="최근 확정 이력">
            <table className="tbl">
              <tbody>
                {s.log.slice(0, 4).map((l, i) => (
                  <tr key={i}>
                    <td>{l.month}</td>
                    <td
                      className={
                        l.action === "confirm" ? "text-emerald-700" : "minus"
                      }
                    >
                      {l.action === "confirm" ? "확정" : "확정 취소"}
                    </td>
                    <td className="text-slate-600">{l.by}</td>
                    <td className="num text-slate-500">{dateTime(l.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Box>
        </div>
      </div>
    </>
  );
}
