import type { ReactNode } from "react";
import { buttonClass, controlClass } from "@/components/ui/styles";
import type { ActionState } from "@/lib/action-state";

// class กลางมาจาก design system (src/components/ui) — ชื่อเดิมคงไว้เพื่อให้ฟอร์มเดิมใช้ต่อได้
export const inputClass = controlClass;
export const primaryButton = buttonClass("primary");
export const secondaryButton = buttonClass("secondary");
export const dangerButton = buttonClass("danger");
export const smallButton = buttonClass("secondary", "sm");

/** ป้ายกำกับ + ช่องกรอก + ข้อความ error ของช่องนั้น */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-ink-3">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} className="text-xs font-medium text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/** ข้อความ error รวมของฟอร์ม (aria-live เพื่อให้ screen reader อ่านเมื่อมีการเปลี่ยน) */
export function FormMessage({ state }: { state: ActionState }) {
  return (
    <div aria-live="polite">
      {state && !state.ok && state.message && (
        <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          {state.message}
        </p>
      )}
    </div>
  );
}

export { EmptyState } from "@/components/ui/empty-state";

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      {action}
    </div>
  );
}
