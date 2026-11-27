"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { Loading } from "@/components/Shell";
import {
  BizBadge,
  Box,
  Minus,
  MonthPicker,
  PageHeader,
  RulesPanel,
  StatusBadge,
  useMonthParam,
} from "@/components/ui";
import { confirmMonth, unconfirmMonth } from "@/lib/actions";
import { creatorMonths, monthStatus } from "@/lib/derive";
import { dateTime, monthLabel, monthShort, rate, won } from "@/lib/format";
import { run, useAppState } from "@/lib/store";
import type { AppState, ResultRow } from "@/lib/types";

const line = "border-b border-slate-100";
function StepRow({
  label,
  calc,
  value,
  strong,
}: {
  label: string;
  calc?: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <tr className={strong ? "font-semibold text-slate-900" : "text-slate-700"}>
      <td className={`${line} w-[150px] py-1.5 pl-4`}>{label}</td>
      <td className={`${line} py-1.5 text-xs font-normal text-slate-500`}>
        {calc}
      </td>
      <td className={`${line} num w-[130px] py-1.5 pr-4`}>{value}</td>
    </tr>
  );
}

function Steps({ r, month }: { r: ResultRow; month: string }) {
  if (!r.entered) {
    return (
      <div className="px-4 py-3 text-[13px] text-slate-500">
        매출 입력 전입니다.{" "}
        <Link
          className="text-blue-700 hover:underline"
          href={`/input/?month=${month}`}
        >
          입력하러 가기
        </Link>
      </div>
    );
  }
  return (
    <table className="w-full text-[13px]">
      <tbody>
        <StepRow label="매출" value={won(r.revenue)} />
        {r.items.map((i) => (
          <StepRow
            key={i.name}
            label={`공제 · ${i.name}`}
            value={<Minus value={i.amount} />}
          />
        ))}
        {r.items.length === 0 && (
          <StepRow
            label="공제"
            calc="공제 항목 없음"
            value={<Minus value={0} />}
          />
        )}
        <StepRow
          label="정산 대상액"
          calc={
            r.revenue < r.deductionTotal
              ? `${won(r.revenue)} − ${won(r.deductionTotal)} → 공제가 매출보다 커서 0`
              : `${won(r.revenue)} − ${won(r.deductionTotal)}`
          }
          value={won(r.base)}
          strong
        />
        <StepRow
          label="크리에이터 몫"
          calc={`${won(r.base)} × ${rate(r.rateBp)} · 원 미만 버림 · ${r.termFrom}부터 적용한 분배율`}
          value={won(r.share)}
          strong
        />
        {r.withheld ? (
          <>
            <StepRow
              label="원천세 · 소득세"
              calc={`${won(r.share)} × 3% · 10원 미만 버림`}
              value={<Minus value={r.incomeTax} />}
            />
            <StepRow
              label="원천세 · 지방소득세"
              calc={`${won(r.incomeTax)} × 10% · 10원 미만 버림`}
              value={<Minus value={r.localTax} />}
            />
          </>
        ) : (
          <StepRow
            label="원천세"
            calc="원천징수 없음 · 세금계산서 발행 대상"
            value={<Minus value={0} />}
          />
        )}
        <StepRow
          label="지급액"
          calc={`${won(r.share)} − ${won(r.withholding)}`}
          value={won(r.payout)}
          strong
        />
      </tbody>
    </table>
  );
}

export default function SettlementPage() {
  const s = useAppState();
  if (!s) return <Loading />;
  return <Result s={s} />;
}

function Result({ s }: { s: AppState }) {
  const [month, setMonth, months] = useMonthParam(s);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [canceling, setCanceling] = useState(false);
  const [note, setNote] = useState("");

  const groups = creatorMonths(s, month);
  const status = monthStatus(s, month);
  const closing = s.closings[month];
  const missing = groups
    .flatMap((g) => g.rows)
    .filter((r) => !r.entered).length;
  const sum = (
    k: "revenue" | "deductionTotal" | "share" | "withholding" | "payout",
  ) => groups.reduce((a, g) => a + g[k], 0);
  const log = s.log.filter((l) => l.month === month);
  const allOpen =
    groups.length > 0 && groups.every((g) => open.has(g.creatorId));
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <>
      <PageHeader
        title="정산 계산 결과"
        sub={
          closing
            ? `${monthLabel(month)} 정산은 ${closing.confirmedBy} 님이 ${dateTime(closing.confirmedAt)}에 확정했습니다.`
            : missing > 0
              ? `매출을 입력하지 않은 계약이 ${missing}건 있습니다. 모두 입력하면 확정할 수 있습니다.`
              : "계산을 마쳤습니다. 금액을 확인하고 확정하세요."
        }
      >
        <MonthPicker
          state={s}
          month={month}
          months={months}
          onChange={(m) => {
            setCanceling(false);
            setMonth(m);
          }}
        />
        {closing ? (
          <button className="btn" onClick={() => setCanceling((v) => !v)}>
            확정 취소
          </button>
        ) : (
          <button
            className="btn btn-primary"
            disabled={status !== "calculated"}
            onClick={() =>
              run(
                (prev) => confirmMonth(prev, month, new Date().toISOString()),
                `${monthShort(month)} 정산을 확정했습니다`,
              )
            }
          >
            {monthShort(month)} 정산 확정
          </button>
        )}
      </PageHeader>

      {canceling && closing && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <span className="text-[13px] text-slate-800">
            확정을 취소하면 이 달을 다시 수정할 수 있습니다. 사유는 이력에
            남습니다.
          </span>
          <input
            className="field flex-1"
            placeholder="취소 사유 (예: 편집비 누락 정정)"
            value={note}
            autoFocus
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            className="btn"
            onClick={() => {
              if (
                run(
                  (prev) =>
                    unconfirmMonth(prev, month, note, new Date().toISOString()),
                  `${monthShort(month)} 정산 확정을 취소했습니다`,
                )
              ) {
                setCanceling(false);
                setNote("");
              }
            }}
          >
            확정 취소
          </button>
          <button className="btn" onClick={() => setCanceling(false)}>
            닫기
          </button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_256px] items-start gap-3">
        <Box className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
            <div className="flex items-center gap-2 text-[13px]">
              <StatusBadge status={status} />
              <span className="text-slate-600">
                크리에이터 {groups.length}명 · 줄을 누르면 계산 단계를 펼칩니다
              </span>
            </div>
            <button
              className="btn btn-sm"
              onClick={() =>
                setOpen(
                  allOpen ? new Set() : new Set(groups.map((g) => g.creatorId)),
                )
              }
            >
              {allOpen ? "모두 접기" : "모두 펼치기"}
            </button>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th className="w-8" />
                <th>크리에이터</th>
                <th className="num">매출</th>
                <th className="num">공제</th>
                <th className="num">크리에이터 몫</th>
                <th className="num">원천세</th>
                <th className="num">지급액</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const isOpen = open.has(g.creatorId);
                return (
                  <Fragment key={g.creatorId}>
                    <tr
                      className="hoverable cursor-pointer"
                      onClick={() => toggle(g.creatorId)}
                      aria-expanded={isOpen}
                    >
                      <td className="!pr-0 text-slate-400">
                        <button
                          className="w-5 text-left"
                          aria-label={`${g.creatorName} 계산 단계 ${isOpen ? "접기" : "펼치기"}`}
                        >
                          {isOpen ? "▾" : "▸"}
                        </button>
                      </td>
                      <td>
                        <span className="mr-2 font-medium">
                          {g.creatorName}
                        </span>
                        <BizBadge type={g.bizType} />
                        {g.rows.length > 1 && (
                          <span className="ml-2 text-xs text-slate-500">
                            계약 {g.rows.length}건
                          </span>
                        )}
                      </td>
                      <td className="num">{won(g.revenue)}</td>
                      <td className="num">
                        <Minus value={g.deductionTotal} />
                      </td>
                      <td className="num">{won(g.share)}</td>
                      <td className="num">
                        <Minus value={g.withholding} />
                      </td>
                      <td className="num font-semibold">
                        {g.status === "empty" ? (
                          <span className="font-normal text-slate-400">—</span>
                        ) : (
                          won(g.payout)
                        )}
                      </td>
                      <td className="num">
                        <StatusBadge status={g.status} />
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td
                          colSpan={8}
                          className="!whitespace-normal bg-slate-50 !p-3"
                        >
                          <div className="flex flex-col gap-2">
                            {g.rows.map((r) => (
                              <div
                                key={r.contractId}
                                className="overflow-hidden rounded-md border border-slate-200 bg-white"
                              >
                                <div className="border-b border-slate-200 px-4 py-2 text-[13px] font-medium">
                                  {r.contractTitle}{" "}
                                  <span className="ml-1 font-normal text-slate-500">
                                    {r.code} · 분배율 {rate(r.rateBp)}
                                  </span>
                                </div>
                                <Steps r={r} month={month} />
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td>합계</td>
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
          </table>
        </Box>

        <div className="flex flex-col gap-3">
          <RulesPanel />
          <Box title={`${monthShort(month)} 확정 이력`}>
            {log.length === 0 ? (
              <div className="px-4 py-3 text-[13px] text-slate-500">
                아직 확정한 적이 없습니다.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 text-[12.5px]">
                {log.map((l, i) => (
                  <li key={i} className="px-4 py-2.5">
                    <div className="flex justify-between">
                      <span
                        className={`font-medium ${l.action === "confirm" ? "text-emerald-700" : "minus"}`}
                      >
                        {l.action === "confirm" ? "확정" : "확정 취소"}
                      </span>
                      <span className="num text-slate-500">
                        {dateTime(l.at)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-slate-600">
                      {l.by}
                      {l.note && ` · ${l.note}`}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Box>
        </div>
      </div>
    </>
  );
}
