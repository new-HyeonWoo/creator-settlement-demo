"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Loading } from "@/components/Shell";
import TermHistory from "@/components/TermHistory";
import { BizBadge, Box, PageHeader } from "@/components/ui";
import { addTerm, createContract, renameContract } from "@/lib/actions";
import { lastConfirmedMonth, workingMonth } from "@/lib/derive";
import { rate } from "@/lib/format";
import { addMonths, monthRange, termFor, type Month } from "@/lib/settlement";
import { notify, run, update, useAppState } from "@/lib/store";
import { DEDUCTION_ITEMS, type AppState, type Contract } from "@/lib/types";

/** "62.5" → 6250. 소수 둘째 자리까지. 형식이 틀리면 null */
function parseRate(text: string): number | null {
  const m = text.trim().match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return bp <= 10000 ? bp : null;
}

function Label({
  text,
  hint,
  children,
}: {
  text: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid grid-cols-[120px_1fr] items-start gap-3 py-2">
      <span className="pt-2 text-[13px] text-slate-600">{text}</span>
      <span>
        {children}
        {hint && (
          <span className="mt-1 block text-xs text-slate-500">{hint}</span>
        )}
      </span>
    </label>
  );
}

function ItemChecks({
  value,
  onChange,
}: {
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1 pt-1.5">
      {DEDUCTION_ITEMS.map((name) => (
        <label key={name} className="flex items-center gap-1.5 text-[13px]">
          <input
            type="checkbox"
            className="size-4 accent-blue-700"
            checked={value.includes(name)}
            onChange={(e) =>
              onChange(
                DEDUCTION_ITEMS.filter((n) =>
                  n === name ? e.target.checked : value.includes(n),
                ),
              )
            }
          />
          {name}
        </label>
      ))}
    </span>
  );
}

function startOptions(s: AppState): Month[] {
  const last = lastConfirmedMonth(s);
  const first = last ? addMonths(last, 1) : workingMonth(s);
  return monthRange(first, addMonths(first, 11));
}

export default function ContractEditPage() {
  const s = useAppState();
  const params = useSearchParams();
  if (!s) return <Loading />;
  const id = params.get("id");
  const contract = id ? s.contracts.find((c) => c.id === id) : null;
  if (id && !contract) {
    return (
      <div className="py-10 text-[13px] text-slate-500">
        계약을 찾을 수 없습니다.{" "}
        <Link className="text-blue-700 hover:underline" href="/contracts/">
          목록으로
        </Link>
      </div>
    );
  }
  return contract ? (
    <EditForm key={contract.id} s={s} contract={contract} />
  ) : (
    <NewForm s={s} creatorId={params.get("creator") ?? ""} />
  );
}

function NewForm({ s, creatorId }: { s: AppState; creatorId: string }) {
  const router = useRouter();
  const months = startOptions(s);
  const [creator, setCreator] = useState(creatorId);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState(months[0]);
  const [rateText, setRateText] = useState("70");
  const [items, setItems] = useState<string[]>([]);

  const submit = () => {
    const bp = parseRate(rateText);
    if (bp === null)
      return notify(
        "분배율은 0~100 사이, 소수 둘째 자리까지 입력하세요.",
        "error",
      );
    try {
      let created: Contract | null = null;
      update((prev) => {
        const r = createContract(
          prev,
          {
            creatorId: creator,
            title,
            startMonth: start,
            rateBp: bp,
            deductionItems: items,
          },
          new Date().toISOString(),
        );
        created = r.contract;
        return r.state;
      });
      notify(`계약 ${created!.code}을(를) 등록했습니다`);
      router.push(`/contracts/edit/?id=${created!.id}`);
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <div className="mb-2 text-xs text-slate-500">
        <Link className="hover:underline" href="/contracts/">
          계약 등록·수정
        </Link>{" "}
        / 등록
      </div>
      <PageHeader title="계약 등록" />
      <Box className="max-w-[640px] px-5 py-3">
        <Label text="크리에이터">
          <select
            className="field w-full"
            value={creator}
            onChange={(e) => setCreator(e.target.value)}
          >
            <option value="">고르세요</option>
            {s.creators.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.channel}
              </option>
            ))}
          </select>
        </Label>
        <Label text="계약 이름">
          <input
            className="field w-full"
            placeholder="예: 브랜드 협찬"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Label>
        <Label
          text="계약 시작 월"
          hint={`확정된 달 다음(${months[0]})부터 고를 수 있습니다.`}
        >
          <select
            className="field w-[160px]"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          >
            {months.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Label>
        <Label
          text="분배율"
          hint="크리에이터가 받는 비율입니다. 소수 둘째 자리까지."
        >
          <span className="flex items-center gap-1.5">
            <input
              className="field num w-[100px]"
              inputMode="decimal"
              value={rateText}
              onChange={(e) => setRateText(e.target.value)}
            />
            %
          </span>
        </Label>
        <Label
          text="공제 항목"
          hint="고른 항목만 월별 데이터 입력에서 지출을 넣을 수 있습니다."
        >
          <ItemChecks value={items} onChange={setItems} />
        </Label>
        <div className="mt-2 flex justify-end gap-2 border-t border-slate-200 pt-3">
          <Link className="btn" href="/contracts/">
            취소
          </Link>
          <button className="btn btn-primary" onClick={submit}>
            등록
          </button>
        </div>
      </Box>
    </>
  );
}

function EditForm({ s, contract }: { s: AppState; contract: Contract }) {
  const creator = s.creators.find((c) => c.id === contract.creatorId)!;
  const last = lastConfirmedMonth(s);
  const months = startOptions(s).filter((m) => m >= contract.startMonth);
  const month = workingMonth(s);
  const [title, setTitle] = useState(contract.title);
  const [from, setFrom] = useState(months[0]);
  const base =
    termFor(contract.terms, from) ?? contract.terms[contract.terms.length - 1];
  const [rateText, setRateText] = useState(String(base.rateBp / 100));
  const [items, setItems] = useState<string[]>(base.deductionItems);

  const bp = parseRate(rateText);
  const changedRate = bp !== null && bp !== base.rateBp;
  const changedItems =
    [...items].sort().join() !== [...base.deductionItems].sort().join();
  const changed = changedRate || changedItems;

  const saveTerm = () => {
    if (bp === null)
      return notify(
        "분배율은 0~100 사이, 소수 둘째 자리까지 입력하세요.",
        "error",
      );
    run(
      (prev) =>
        addTerm(
          prev,
          contract.id,
          { from, rateBp: bp, deductionItems: items },
          new Date().toISOString(),
        ),
      `${from}부터 적용할 기준을 저장했습니다`,
    );
  };

  return (
    <>
      <div className="mb-2 text-xs text-slate-500">
        <Link className="hover:underline" href="/contracts/">
          계약 등록·수정
        </Link>{" "}
        / {contract.code}
      </div>
      <PageHeader
        title={`${creator.name} · ${contract.title}`}
        sub={
          <span className="flex items-center gap-2">
            {contract.code} · {contract.startMonth} 시작{" "}
            <BizBadge type={creator.bizType} />
          </span>
        }
      >
        <Link className="btn" href={`/creators/detail/?id=${creator.id}`}>
          크리에이터 상세
        </Link>
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,460px)_minmax(0,1fr)] items-start gap-3">
        <div className="flex flex-col gap-3">
          <Box title="정산 기준 변경" className="pb-3">
            <div className="px-5 pt-2">
              <Label text="분배율">
                <span className="flex items-center gap-1.5">
                  <input
                    className="field num w-[100px]"
                    inputMode="decimal"
                    value={rateText}
                    onChange={(e) => setRateText(e.target.value)}
                  />
                  %
                  <span className="ml-2 text-xs text-slate-500">
                    지금 {rate(base.rateBp)}
                  </span>
                </span>
              </Label>
              <Label text="공제 항목">
                <ItemChecks value={items} onChange={setItems} />
              </Label>
              <Label
                text="적용 시작 월"
                hint={
                  last
                    ? `${last}까지 확정되어 그 다음 달부터 고를 수 있습니다.`
                    : undefined
                }
              >
                <select
                  className="field w-[160px]"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                >
                  {months.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Label>
              <div
                className={`mt-2 rounded-md px-3 py-2.5 text-[13px] leading-relaxed ${changed ? "bg-blue-50 text-slate-800" : "bg-slate-50 text-slate-500"}`}
              >
                {bp === null ? (
                  "분배율을 숫자로 입력하세요."
                ) : changed ? (
                  <>
                    <b className="font-semibold">{from}부터</b>{" "}
                    {changedRate && (
                      <>
                        분배율 {rate(base.rateBp)} →{" "}
                        <b className="font-semibold">{rate(bp)}</b>
                      </>
                    )}
                    {changedRate && changedItems && ", "}
                    {changedItems && (
                      <>공제 항목 {items.join(", ") || "없음"}</>
                    )}
                    (으)로 적용합니다.
                    <br />
                    {addMonths(from, -1)}까지의 정산 결과는 바뀌지 않습니다.
                  </>
                ) : (
                  "바뀐 내용이 없습니다."
                )}
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  className="btn btn-primary"
                  disabled={!changed || bp === null}
                  onClick={saveTerm}
                >
                  기준 저장
                </button>
              </div>
            </div>
          </Box>

          <Box title="계약 이름" className="pb-3">
            <div className="flex gap-2 px-5 pt-3">
              <input
                className="field flex-1"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button
                className="btn"
                disabled={title.trim() === contract.title}
                onClick={() =>
                  run(
                    (prev) => renameContract(prev, contract.id, title),
                    "저장했습니다",
                  )
                }
              >
                저장
              </button>
            </div>
          </Box>
        </div>

        <Box
          title="기준 이력"
          right={
            <span className="text-xs text-slate-400">
              기준을 바꾸면 지우지 않고 쌓습니다
            </span>
          }
        >
          <TermHistory contract={contract} month={month} />
        </Box>
      </div>
    </>
  );
}
