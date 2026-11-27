import { dateTime, rate } from "@/lib/format";
import { termFor, type Month } from "@/lib/settlement";
import type { Contract } from "@/lib/types";

/** 계약의 정산 기준 이력. month 에 적용 중인 기준을 표시한다. */
export default function TermHistory({
  contract,
  month,
}: {
  contract: Contract;
  month: Month;
}) {
  const current = termFor(contract.terms, month);
  const terms = [...contract.terms].reverse();
  return (
    <table className="tbl">
      <thead>
        <tr>
          <th>적용 시작 월</th>
          <th className="num">분배율</th>
          <th>공제 항목</th>
          <th>저장</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {terms.map((t) => (
          <tr key={t.from}>
            <td className="font-medium">{t.from}부터</td>
            <td className="num">{rate(t.rateBp)}</td>
            <td className="text-slate-600">
              {t.deductionItems.join(", ") || "없음"}
            </td>
            <td className="text-slate-500">
              {t.savedBy} · {dateTime(t.savedAt)}
            </td>
            <td className="num">
              {t === current ? (
                <span className="text-xs font-medium text-blue-700">
                  {month} 적용 중
                </span>
              ) : t.from > month ? (
                <span className="text-xs text-slate-500">적용 예정</span>
              ) : (
                <span className="text-xs text-slate-400">지난 기준</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
