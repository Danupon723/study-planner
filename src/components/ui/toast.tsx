"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

type ToastTone = "success" | "info" | "warning" | "danger";
type ToastAction = { label: string; onClick: () => void };
type ToastInput = { title: string; description?: string; tone?: ToastTone; durationMs?: number; /** ปุ่มในกล่อง เช่น "เลิกทำ" */ action?: ToastAction };
type ToastItem = Required<Pick<ToastInput, "title" | "tone">> & { id: number; description?: string; action?: ToastAction };

const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

/** แจ้งผลสั้น ๆ: const toast = useToast(); toast({ title: "บันทึกแล้ว", tone: "success" }) */
export function useToast() {
  return useContext(ToastContext);
}

const TONE_CLASS: Record<ToastTone, string> = {
  success: "border-success-line bg-success-soft text-success-ink",
  info: "border-info-line bg-info-soft text-info-ink",
  warning: "border-warning-line bg-warning-soft text-warning-ink",
  danger: "border-danger-line bg-danger-soft text-danger-ink",
};
const TONE_ICON: Record<ToastTone, string> = { success: "✓", info: "i", warning: "!", danger: "✕" };

const MAX_TOASTS = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    ({ title, description, tone = "info", durationMs = 5000, action }: ToastInput) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-(MAX_TOASTS - 1)), { id, title, description, tone, action }]);
      timers.current.set(id, setTimeout(() => dismiss(id), durationMs));
    },
    [dismiss],
  );

  useEffect(() => {
    const active = timers.current;
    return () => active.forEach((timer) => clearTimeout(timer));
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* พื้นที่ประกาศผล: อยู่เหนือขอบล่างและไม่บังเนื้อหาสำคัญบนจอ 360px */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-3 pb-[calc(max(0.75rem,env(safe-area-inset-bottom))+var(--tabbar-h))]"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "danger" ? "alert" : "status"}
            className={`toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-control border px-3.5 py-3 text-sm shadow-md ${TONE_CLASS[t.tone]}`}
          >
            <span aria-hidden="true" className="mt-0.5 w-4 shrink-0 text-center font-bold">
              {TONE_ICON[t.tone]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t.title}</p>
              {t.description && <p className="mt-0.5 break-words">{t.description}</p>}
            </div>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
                className="-my-1.5 min-h-11 shrink-0 rounded-control px-3 font-semibold underline"
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="ปิดการแจ้งเตือน"
              className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control hover:opacity-70"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
