"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Modal จาก <dialog> ของเบราว์เซอร์ (มี focus trap และปิดด้วย Esc ในตัว)
 * variant="sheet": บนมือถือเลื่อนขึ้นจากขอบล่าง (BottomSheet) บนจอกว้างเป็นกล่องกลางจอเหมือนเดิม
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  variant = "center",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  variant?: "center" | "sheet";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const sheet = variant === "sheet";

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={`${sheet ? "sheet mt-auto mb-0 w-full max-w-none rounded-t-sheet rounded-b-none sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-sheet" : "m-auto w-[calc(100%-2rem)] max-w-lg rounded-sheet"} border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-(--scrim)`}
    >
      {open && (
        <div className="max-h-[85vh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {sheet && <div className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-pill bg-line-strong sm:hidden" aria-hidden="true" />}
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-lg font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="btn -m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-2"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** แผ่นล่างบนมือถือ (alias ของ Dialog variant="sheet") */
export function BottomSheet(props: Omit<Parameters<typeof Dialog>[0], "variant">) {
  return <Dialog {...props} variant="sheet" />;
}
