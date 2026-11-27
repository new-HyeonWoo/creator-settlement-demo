"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { allMonths, monthStatus, workingMonth } from "@/lib/derive";
import { monthLabel, won } from "@/lib/format";
import { addMonths, isMonth, type BizType, type Month } from "@/lib/settlement";
import {
  BIZ_LABEL,
  STATUS_LABEL,
  type AppState,
  type Status,
} from "@/lib/types";

export function PageHeader({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          {title}
        </h1>
        {sub && <div className="mt-1 text-[13px] text-slate-500">{sub}</div>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<Status, string> = {
  empty: "bg-slate-100 text-slate-600",
  calculated: "bg-blue-50 text-blue-700",
  confirmed: "bg-emerald-50 text-emerald-700",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function BizBadge({ type }: { type: BizType }) {
  return (
    <span className="inline-block rounded border border-slate-200 px-1.5 py-px text-xs text-slate-600">
      {BIZ_LABEL[type]}
    </span>
  );
}

/** 공제·세금처럼 빼는 금액. 0 이면 흐리게 */
export function Minus({ value }: { value: number }) {
  if (value === 0) return <span className="text-slate-300">0</span>;
  return <span className="minus">−{won(value)}</span>;
}

export function Box({
  title,
  right,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-lg border border-slate-200 bg-white ${className}`}
    >
      {title && (
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
          <h2 className="text-[13px] font-semibold text-slate-900">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

/** 주소의 ?month= 값을 읽고 바꾼다. 없으면 지금 정산할 달 */
export function useMonthParam(
  state: AppState,
): [Month, (m: Month) => void, Month[]] {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const months = allMonths(state);
  const q = params.get("month") ?? "";
  const month = isMonth(q) && months.includes(q) ? q : workingMonth(state);
  const set = (m: Month) => {
    const p = new URLSearchParams(params.toString());
    p.set("month", m);
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  };
  return [month, set, months];
}

export function MonthPicker({
  state,
  month,
  months,
  onChange,
}: {
  state: AppState;
  month: Month;
  months: Month[];
  onChange: (m: Month) => void;
}) {
  const i = months.indexOf(month);
  return (
    <div className="flex items-center gap-1.5">
      <button
        className="btn px-2.5"
        aria-label="이전 달"
        disabled={i <= 0}
        onClick={() => onChange(addMonths(month, -1))}
      >
        ‹
      </button>
      <select
        className="field min-w-[190px] font-medium"
        aria-label="정산월"
        value={month}
        onChange={(e) => onChange(e.target.value)}
      >
        {[...months].reverse().map((m) => (
          <option key={m} value={m}>
            {monthLabel(m)} · {STATUS_LABEL[monthStatus(state, m)]}
          </option>
        ))}
      </select>
      <button
        className="btn px-2.5"
        aria-label="다음 달"
        disabled={i >= months.length - 1}
        onClick={() => onChange(addMonths(month, 1))}
      >
        ›
      </button>
    </div>
  );
}

export function RulesPanel() {
  return (
    <Box title="예시 정산 규칙">
      <ol className="space-y-2.5 px-4 py-3 text-[12.5px] leading-relaxed text-slate-600">
        <li>
          <b className="font-semibold text-slate-800">정산 대상액</b> = 월 매출
          − 계약별 공제 항목 합계
          <div className="text-slate-500">0 미만이면 0</div>
        </li>
        <li>
          <b className="font-semibold text-slate-800">크리에이터 몫</b> = 정산
          대상액 × 분배율
          <div className="text-slate-500">원 미만 버림</div>
        </li>
        <li>
          <b className="font-semibold text-slate-800">원천세</b> (개인·사업소득
          3.3%)
          <div className="text-slate-500">
            소득세 3% + 지방소득세(소득세의 10%), 각각 10원 미만 버림
          </div>
          <div className="text-slate-500">
            개인사업자·법인은 원천징수 없음, 세금계산서 발행 대상
          </div>
        </li>
        <li>
          <b className="font-semibold text-slate-800">지급액</b> = 크리에이터 몫
          − 원천세
        </li>
        <li>분배율은 적용 시작 월부터만 새 기준을 씁니다.</li>
      </ol>
      <div className="border-t border-slate-200 px-4 py-2.5 text-xs leading-relaxed text-slate-400">
        데모용으로 정한 예시 규칙입니다. 실제 계약 규칙에 맞춰 바꿉니다.
      </div>
    </Box>
  );
}
