"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { signOut } from "@/app/actions/auth";
import { BottomSheet } from "@/components/dialog";
import { InstallAppButton } from "@/components/pwa/install-button";
import { PageSkeleton } from "@/components/skeleton";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui/styles";
import { isActivePath, MORE_ICON, NAV_ITEMS, NavIcon, titleForPath } from "./nav-items";
import { SyncStatusCard } from "./sync-status-card";
import { UserMenu } from "./user-menu";

/**
 * โครงหน้าของแอป
 * - เดสก์ท็อป (md+): sidebar ซ้าย (เมนู + สถานะซิงก์) และ header บางด้านบน
 * - มือถือ: header โล่ง (ชื่อหน้า + ธีม + ผู้ใช้) และแถบเมนูล่าง 5 ปุ่ม (ปุ่มที่ห้า "เพิ่มเติม" เปิดแผ่นล่าง)
 */
export function AppShell({
  displayName,
  email,
  lastSyncedAt,
  children,
}: {
  displayName: string;
  email: string | null;
  lastSyncedAt: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="app-shell flex flex-1 bg-bg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-control focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-on-primary"
      >
        ข้ามไปยังเนื้อหาหลัก
      </a>

      {/* เดสก์ท็อป: sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-line bg-surface p-4 md:flex">
        <Link href="/today" className="btn flex min-h-11 items-center rounded-control px-2 text-lg font-bold text-ink">
          Study Planner
        </Link>
        <nav aria-label="เมนูหลัก">
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`btn flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium ${
                      active ? "bg-primary-soft text-primary-soft-ink" : "text-ink-2"
                    }`}
                  >
                    <NavIcon d={item.icon} className="h-5 w-5" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-auto">
          <SyncStatusCard lastSyncedAt={lastSyncedAt} email={email} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-surface px-4 md:px-8">
          <p className="min-w-0 flex-1 truncate text-lg font-bold text-ink">{titleForPath(pathname)}</p>
          <ThemeToggle variant="icon" />
          <UserMenu displayName={displayName} email={email} />
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+6rem)] outline-none md:px-8 md:py-8 md:pb-8"
        >
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </main>
      </div>

      {/* มือถือ: แถบเมนูล่าง 5 ปุ่ม */}
      <nav
        aria-label="เมนูล่าง"
        className="app-tabbar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:hidden"
      >
        <ul className="grid h-16 grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <li key={item.href} className="min-w-0">
                <Link href={item.href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
                  <span className={`flex h-8 w-14 items-center justify-center rounded-pill ${active ? "bg-primary-soft text-primary-soft-ink" : ""}`}>
                    <NavIcon d={item.icon} className="h-6 w-6" />
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="min-w-0">
            <button type="button" className={`${tabClass(moreOpen)} w-full`} aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
              <span className="flex h-8 w-14 items-center justify-center rounded-pill">
                <NavIcon d={MORE_ICON} className="h-6 w-6" />
              </span>
              <span>เพิ่มเติม</span>
            </button>
          </li>
        </ul>
      </nav>

      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="เพิ่มเติม">
        <div className="space-y-5">
          <SyncStatusCard lastSyncedAt={lastSyncedAt} email={email} />
          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink">ธีม</p>
            <ThemeToggle className="w-full" />
          </div>
          <InstallAppButton />
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <p className="min-w-0 truncate text-sm text-ink-2">{displayName}</p>
            <form action={signOut}>
              <button type="submit" className={buttonClass("secondary")}>
                ออกจากระบบ
              </button>
            </form>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

function tabClass(active: boolean) {
  return `btn flex h-16 min-w-11 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium ${active ? "text-primary-soft-ink" : "text-ink-2"}`;
}
