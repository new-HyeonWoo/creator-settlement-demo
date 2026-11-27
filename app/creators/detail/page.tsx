"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loading } from "@/components/Shell";
import TermHistory from "@/components/TermHistory";
import { BizBadge, Box, Minus, PageHeader, StatusBadge } from "@/components/ui";
import {
  allMonths,
  creatorMonths,
  cumulativePayout,
  workingMonth,
} from "@/lib/derive";
import { won } from "@/lib/format";
import { useAppState } from "@/lib/store";

export default function CreatorDetailPage() {
  const s = useAppState();
  const id = useSearchParams().get("id");
  if (!s) return <Loading />;
  const creator = s.creators.find((c) => c.id === id);
  if (!creator) {
    return (
      <div className="py-10 text-[13px] text-slate-500">
        크리에이터를 찾을 수 없습니다.{" "}
        <Link className="text-blue-700 hover:underline" href="/creators/">
          목록으로
        </Link>
      </div>
    );
  }
  const contracts = s.contracts.filter((c) => c.creatorId === creator.id);
  const month = workingMonth(s);
  const monthly = allMonths(s)
    .map((m) => ({
      m,
      g: creatorMonths(s, m).find((g) => g.creatorId === creator.id),
    }))
    .filter((x) => x.g)
    .reverse()
    .slice(0, 12);

  return (
    <>
      <div className="mb-2 text-xs text-slate-500">
        <Link className="hover:underline" href="/creators/">
          크리에이터
        </Link>{" "}
        / {creator.name}
      </div>
      <PageHeader
        title={creator.name}
        sub={
          <span className="flex items-center gap-2">
            {creator.channel} <BizBadge type={creator.bizType} />
            {creator.bizType === "individual"
              ? "원천징수 3.3% 대상"
              : "원천징수 없음 · 세금계산서 발행 대상"}
          </span>
        }
      >
        <Link
          className="btn btn-primary"
          href={`/contracts/edit/?creator=${creator.id}`}
        >
          계약 등록
        </Link>
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-3">
        <div className="flex min-w-0 flex-col gap-3">
          {contracts.map((c) => (
            <Box
              key={c.id}
              title={
                <span>
                  {c.title}{" "}
                  <span className="ml-1.5 font-normal text-slate-500">
                    {c.code} · {c.startMonth} 시작
                  </span>
                </span>
              }
              right={
                <Link
                  className="btn btn-sm"
                  href={`/contracts/edit/?id=${c.id}`}
                >
                  수정
                </Link>
              }
            >
              <TermHistory contract={c} month={month} />
            </Box>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <Box className="px-5 py-4">
            <div className="text-[13px] text-slate-500">
              누적 지급액 (확정 기준)
            </div>
            <div className="num mt-1 text-left text-2xl font-semibold tracking-tight">
              {won(cumulativePayout(s, creator.id))}
              <span className="ml-1 text-sm font-medium text-slate-500">
                원
              </span>
            </div>
          </Box>
          <Box
            title="최근 12개월"
            right={
              <Link
                className="text-xs font-medium text-blue-700 hover:underline"
                href={`/history/?creator=${creator.id}`}
              >
                전체 내역
              </Link>
            }
          >
            <table className="tbl">
              <thead>
                <tr>
                  <th>월</th>
                  <th className="num">원천세</th>
                  <th className="num">지급액</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {monthly.map(({ m, g }) => (
                  <tr key={m}>
                    <td>{m}</td>
                    <td className="num">
                      <Minus value={g!.withholding} />
                    </td>
                    <td className="num font-medium">
                      {g!.status === "empty" ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        won(g!.payout)
                      )}
                    </td>
                    <td className="num">
                      <StatusBadge status={g!.status} />
                    </td>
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
