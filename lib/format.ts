import type { Month } from "./settlement";

export function won(n: number): string {
  return n.toLocaleString("ko-KR");
}

/** 6250 → "62.5%" */
export function rate(bp: number): string {
  return `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
}

/** "2026-03" → "2026년 3월" */
export function monthLabel(m: Month): string {
  const [y, mm] = m.split("-");
  return `${y}년 ${Number(mm)}월`;
}

/** "2026-03" → "3월" */
export function monthShort(m: Month): string {
  return `${Number(m.split("-")[1])}월`;
}

export function dateTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 입력 칸의 글자를 원 단위 정수로. 비어 있으면 null, 숫자가 아니면 undefined */
export function parseWon(text: string): number | null | undefined {
  const t = text.replace(/[,\s원]/g, "");
  if (t === "") return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : undefined;
}

export function toCsv(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}
