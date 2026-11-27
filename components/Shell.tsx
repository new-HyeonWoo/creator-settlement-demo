"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { notify, resetToSample, useToasts } from "@/lib/store";
import { ADMIN } from "@/lib/types";

const NAV = [
  ["/", "대시보드"],
  ["/creators/", "크리에이터"],
  ["/contracts/", "계약 등록·수정"],
  ["/input/", "월별 데이터 입력"],
  ["/settlement/", "정산 계산 결과"],
  ["/history/", "월별 내역 조회"],
  ["/import/", "엑셀 이관"],
] as const;

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const toasts = useToasts();
  const [asking, setAsking] = useState(false);
  const active = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href);

  return (
    <div className="flex min-h-screen min-w-[1200px]">
      <aside className="fixed inset-y-0 left-0 flex w-[208px] flex-col border-r border-slate-200 bg-slate-50">
        <div className="px-5 pb-4 pt-5 text-[15px] font-semibold tracking-tight text-slate-900">
          정산 관리
        </div>
        <nav className="flex-1 px-2">
          {NAV.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={`mb-0.5 block rounded-md px-3 py-2 text-[13px] ${
                active(href)
                  ? "bg-white font-semibold text-slate-900 shadow-[0_0_0_1px_#e2e8f0]"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-slate-200 px-4 py-4 text-xs text-slate-500">
          <div className="mb-2 text-slate-700">관리자 {ADMIN}</div>
          {asking ? (
            <div>
              <div className="mb-2 leading-snug">
                입력한 내용을 지우고 샘플 데이터로 되돌립니다.
              </div>
              <div className="flex gap-1.5">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    resetToSample();
                    setAsking(false);
                    notify("샘플 데이터로 초기화했습니다");
                  }}
                >
                  초기화
                </button>
                <button className="btn btn-sm" onClick={() => setAsking(false)}>
                  취소
                </button>
              </div>
            </div>
          ) : (
            <button
              className="btn btn-sm w-full"
              onClick={() => setAsking(true)}
            >
              샘플로 초기화
            </button>
          )}
          <div className="mt-3 leading-snug text-slate-400">
            시연용 데모입니다. 데이터는 이 브라우저에만 저장됩니다.
          </div>
        </div>
      </aside>

      <main className="ml-[208px] min-w-0 flex-1 px-6 pb-16 pt-7">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>

      <div
        className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2"
        role="status"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-md px-4 py-2.5 text-[13px] text-white shadow-lg ${t.tone === "error" ? "bg-red-700" : "bg-slate-900"}`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="py-10 text-[13px] text-slate-400">불러오는 중입니다</div>
  );
}
