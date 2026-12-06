"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui/styles";

const NAV_LINKS = [
  { href: "/dashboard", label: "แดชบอร์ด" },
  { href: "/courses", label: "วิชา" },
  { href: "/timetable", label: "ตารางเรียน" },
  { href: "/assignments", label: "งาน" },
];

export function Navbar({ displayName }: { displayName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const linkClass = (href: string) =>
    `btn inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium ${
      isActive(href) ? "bg-primary-soft text-primary-soft-ink" : "text-ink-2"
    }`;

  const signOutButton = (
    <form action={signOut}>
      <button type="submit" className={buttonClass("secondary", "sm")}>
        ออกจากระบบ
      </button>
    </form>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <nav aria-label="เมนูหลัก" className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="text-lg font-bold text-ink">
            Study Planner
          </Link>
          <div className="hidden gap-1 sm:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={linkClass(link.href)}
                aria-current={isActive(link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <ThemeToggle />
          <span className="max-w-48 truncate text-sm text-ink-2">{displayName}</span>
          {signOutButton}
        </div>

        <button
          type="button"
          className="btn inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-2 sm:hidden"
          aria-label={open ? "ปิดเมนู" : "เปิดเมนู"}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((value) => !value)}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2}>
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line px-4 py-3 sm:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={linkClass(link.href)}
                aria-current={isActive(link.href) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </div>
          <div className="mt-3 border-t border-line pt-3">
            <ThemeToggle className="w-full" />
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
            <span className="truncate text-sm text-ink-2">{displayName}</span>
            {signOutButton}
          </div>
        </div>
      )}
    </header>
  );
}
