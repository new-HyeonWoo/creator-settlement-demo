"use client";
// 브라우저 저장소(localStorage)에 상태를 보관한다. 서버·DB 는 없다.
import { useSyncExternalStore } from "react";
import { STATE_VERSION, buildSample } from "./sample";
import type { AppState } from "./types";

const KEY = "creator-settlement-demo:v1";
let state: AppState | null = null;
const listeners = new Set<() => void>();

function load(): AppState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed?.version === STATE_VERSION && Array.isArray(parsed.contracts))
        return parsed;
    }
  } catch {}
  const fresh = buildSample();
  save(fresh);
  return fresh;
}

function save(s: AppState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    state = load();
    emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot(): AppState {
  if (!state) state = load();
  return state;
}

/** 서버에서 미리 만든 HTML 에서는 null. 브라우저에서 저장된 값을 읽은 뒤 채워진다. */
export function useAppState(): AppState | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** 규칙 함수로 상태를 바꾼다. 규칙에 어긋나면 던지고 상태는 그대로다. */
export function update(fn: (s: AppState) => AppState) {
  const next = fn(snapshot());
  state = next;
  save(next);
  emit();
}

export function resetToSample() {
  state = buildSample();
  save(state);
  emit();
}

// ---- 알림 ----
export interface Toast {
  id: number;
  text: string;
  tone: "ok" | "error";
}
let toasts: Toast[] = [];
let toastId = 0;
const toastListeners = new Set<() => void>();

export function notify(text: string, tone: Toast["tone"] = "ok") {
  const t = { id: ++toastId, text, tone };
  toasts = [...toasts, t];
  toastListeners.forEach((l) => l());
  setTimeout(
    () => {
      toasts = toasts.filter((x) => x.id !== t.id);
      toastListeners.forEach((l) => l());
    },
    tone === "error" ? 5000 : 2600,
  );
}

const NO_TOASTS: Toast[] = [];
export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toasts,
    () => NO_TOASTS,
  );
}

/** 규칙 함수를 실행하고 결과를 알림으로 보여 준다. 성공하면 true */
export function run(fn: (s: AppState) => AppState, okText?: string): boolean {
  try {
    update(fn);
    if (okText) notify(okText);
    return true;
  } catch (e) {
    notify(e instanceof Error ? e.message : String(e), "error");
    return false;
  }
}
