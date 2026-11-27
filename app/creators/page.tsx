"use client";
import Link from "next/link";
import { useState } from "react";
import { Loading } from "@/components/Shell";
import { BizBadge, Box, PageHeader } from "@/components/ui";
import { cumulativePayout, lastConfirmedMonth } from "@/lib/derive";
import { rate, won } from "@/lib/format";
import { useAppState } from "@/lib/store";
import { BIZ_LABEL } from "@/lib/types";

export default function CreatorsPage() {
  const s = useAppState();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  if (!s) return <Loading />;

  const rows = s.creators
    .filter(
      (c) =>
        (!type || c.bizType === type) &&
        (!q || `${c.name} ${c.channel}`.includes(q.trim())),
    )
    .map((c) => ({
      c,
      contracts: s.contracts.filter((x) => x.creatorId === c.id),
      total: cumulativePayout(s, c.id),
    }));
  const last = lastConfirmedMonth(s);

  return (
    <>
      <PageHeader
        title="크리에이터"
        sub={`${s.creators.length}명 · 누적 지급액은 확정된 달${last ? `(${last}까지)` : ""}만 더합니다.`}
      >
        <input
          className="field w-[200px]"
          placeholder="이름·채널 검색"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="field"
          aria-label="사업자 유형"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="">사업자 유형 전체</option>
          {Object.entries(BIZ_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </PageHeader>
      <Box>
        <table className="tbl">
          <thead>
            <tr>
              <th>이름</th>
              <th>채널</th>
              <th>사업자 유형</th>
              <th>계약</th>
              <th className="num">누적 지급액</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, contracts, total }) => (
              <tr key={c.id} className="hoverable">
                <td className="font-medium">
                  <Link
                    className="hover:underline"
                    href={`/creators/detail/?id=${c.id}`}
                  >
                    {c.name}
                  </Link>
                </td>
                <td className="text-slate-600">{c.channel}</td>
                <td>
                  <BizBadge type={c.bizType} />
                </td>
                <td className="text-slate-600">
                  {contracts
                    .map(
                      (x) =>
                        `${x.title} ${rate(x.terms[x.terms.length - 1].rateBp)}`,
                    )
                    .join(" · ")}
                </td>
                <td className="num font-medium">{won(total)}</td>
                <td className="num">
                  <Link
                    className="text-blue-700 hover:underline"
                    href={`/creators/detail/?id=${c.id}`}
                  >
                    상세
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  조건에 맞는 크리에이터가 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Box>
    </>
  );
}
