import type { ReactNode } from "react";

/** หน้าว่าง = คำเชิญให้ทำอย่างถัดไป: บอกว่ายังไม่มีอะไร และมีปุ่มที่ทำได้ทันที */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong bg-surface p-8 text-center">
      <svg viewBox="0 0 48 48" className="mx-auto mb-3 h-10 w-10 text-ink-3" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <rect x="9" y="6" width="30" height="36" rx="4" />
        <path d="M16 16h16M16 24h16M16 32h9" strokeLinecap="round" />
      </svg>
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1.5 text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
