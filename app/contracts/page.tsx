"use client";
import Link from "next/link";
import { Loading } from "@/components/Shell";
import { BizBadge, Box, PageHeader } from "@/components/ui";
import { workingMonth } from "@/lib/derive";
import { rate } from "@/lib/format";
import { termFor } from "@/lib/settlement";
import { useAppState } from "@/lib/store";

export default function ContractsPage() {
  const s = useAppState();
  if (!s) return <Loading />;
  const month = workingMonth(s);
  return (
    <>
      <PageHeader
        title="계약 등록·수정"
        sub={`계약 ${s.contracts.length}건 · 분배율과 공제 항목은 ${month} 기준입니다.`}
      >
        <Link className="btn btn-primary" href="/contracts/edit/">
          계약 등록
        </Link>
      </PageHeader>
      <Box>
        <table className="tbl">
          <thead>
            <tr>
              <th>계약코드</th>
              <th>크리에이터</th>
              <th>계약</th>
              <th>계약 시작 월</th>
              <th className="num">분배율</th>
              <th>공제 항목</th>
              <th>기준 변경</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {s.contracts.map((c) => {
              const creator = s.creators.find((x) => x.id === c.creatorId)!;
              const t = termFor(c.terms, month) ?? c.terms[0];
              return (
                <tr key={c.id} className="hoverable">
                  <td className="text-slate-500">{c.code}</td>
                  <td>
                    <span className="mr-2 font-medium">{creator.name}</span>
                    <BizBadge type={creator.bizType} />
                  </td>
                  <td>{c.title}</td>
                  <td>{c.startMonth}</td>
                  <td className="num font-medium">{rate(t.rateBp)}</td>
                  <td className="text-slate-600">
                    {t.deductionItems.join(", ") || "없음"}
                  </td>
                  <td className="text-slate-600">
                    {c.terms.length > 1 ? (
                      `${c.terms[c.terms.length - 1].from}부터 변경`
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="num">
                    <Link
                      className="text-blue-700 hover:underline"
                      href={`/contracts/edit/?id=${c.id}`}
                    >
                      수정
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Box>
    </>
  );
}
