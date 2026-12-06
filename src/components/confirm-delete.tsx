"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";
import { Dialog } from "@/components/dialog";
import { dangerButton, secondaryButton, smallButton } from "@/components/form-bits";

/** ปุ่มลบพร้อมหน้าต่างยืนยัน — ผลลัพธ์ error แสดงในหน้าต่างเป็นภาษาไทย */
export function ConfirmDelete({
  triggerLabel = "ลบ",
  triggerAriaLabel,
  title,
  children,
  onConfirm,
}: {
  triggerLabel?: string;
  triggerAriaLabel: string;
  title: string;
  children: ReactNode;
  onConfirm: () => Promise<ActionState>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const close = () => {
    if (pending) return;
    setOpen(false);
    setError(null);
  };

  const confirm = () => {
    startTransition(async () => {
      const result = await onConfirm();
      if (result?.ok) {
        setOpen(false);
        setError(null);
      } else {
        setError(result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        className={`${smallButton} text-danger-ink`}
        aria-label={triggerAriaLabel}
        onClick={() => setOpen(true)}
      >
        {triggerLabel}
      </button>
      <Dialog open={open} onClose={close} title={title}>
        <div className="space-y-4 text-sm text-ink-2">
          {children}
          {error && (
            <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-danger-ink">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryButton} onClick={close} disabled={pending}>
              ยกเลิก
            </button>
            <button type="button" className={dangerButton} onClick={confirm} disabled={pending}>
              {pending ? "กำลังลบ..." : "ยืนยันการลบ"}
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
