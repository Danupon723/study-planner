"use client";

import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/actions/auth";
import { InstallAppButton } from "@/components/pwa/install-button";
import { buttonClass } from "@/components/ui/styles";

/** เมนูผู้ใช้ใน header: ชื่อ + ออกจากระบบ (ปิดด้วย Esc หรือคลิกนอกกล่อง) */
export function UserMenu({ displayName, email }: { displayName: string; email: string | null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = Array.from(displayName.trim())[0]?.toUpperCase() ?? "?";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="btn inline-flex h-11 w-11 items-center justify-center rounded-pill"
        aria-label={`เมนูผู้ใช้ ${displayName}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-pill bg-primary-soft text-sm font-bold text-primary-soft-ink" aria-hidden="true">
          {initial}
        </span>
      </button>
      {open && (
        <div id={panelId} className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] space-y-3 rounded-card border border-line bg-surface p-3 shadow-lg">
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{displayName}</p>
            {email && email !== displayName && <p className="truncate text-xs text-ink-3">{email}</p>}
          </div>
          <div className="hidden md:block">
            <InstallAppButton />
          </div>
          <form action={signOut}>
            <button type="submit" className={buttonClass("secondary", "md", "w-full")}>
              ออกจากระบบ
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
