"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export type SegmentItem<T extends string> = { value: T; label: ReactNode; count?: number; ariaLabel?: string };

type Props<T extends string> = {
  items: readonly SegmentItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** ชื่อกลุ่มสำหรับ screen reader */
  label: string;
  /** tabs = แท็บเปลี่ยนเนื้อหา (role=tablist), radio = ตัวเลือกเดียวในกลุ่ม (role=radiogroup) */
  kind?: "tabs" | "radio";
  className?: string;
};

/**
 * Segmented control / Tabs: ใช้ลูกศร ซ้าย-ขวา Home End เลื่อนตัวเลือก (roving tabindex)
 * ปุ่มสูง >= 44px และเลื่อนแนวนอนได้เมื่อจอแคบ ไม่ทำให้หน้าล้น
 */
export function Segmented<T extends string>({ items, value, onChange, label, kind = "radio", className = "" }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const groupId = useId();

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = items.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (index + 1) % items.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (index - 1 + items.length) % items.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    onChange(items[next].value);
    refs.current[next]?.focus();
  }

  return (
    <div
      role={kind === "tabs" ? "tablist" : "radiogroup"}
      aria-label={label}
      className={`inline-flex max-w-full gap-1 overflow-x-auto rounded-control border border-line bg-sunken p-1 ${className}`}
    >
      {items.map((item, index) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role={kind === "tabs" ? "tab" : "radio"}
            id={`${groupId}-${item.value}`}
            aria-selected={kind === "tabs" ? selected : undefined}
            aria-checked={kind === "radio" ? selected : undefined}
            aria-label={item.ariaLabel}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`btn inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-[0.5rem] px-3 text-sm font-medium ${
              selected ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-ink-2"
            }`}
          >
            {item.label}
            {item.count !== undefined && (
              <span className={`rounded-pill px-1.5 text-xs ${selected ? "bg-primary-soft text-primary-soft-ink" : "bg-sunken-2 text-ink-2"}`}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** แท็บ: Segmented แบบ role=tablist — เนื้อหาของแท็บให้ผู้ใช้ผูกด้วย role="tabpanel" เอง */
export function Tabs<T extends string>(props: Omit<Props<T>, "kind">) {
  return <Segmented {...props} kind="tabs" />;
}
