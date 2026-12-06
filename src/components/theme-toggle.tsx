"use client";

import { useSyncExternalStore } from "react";
import { Segmented } from "@/components/ui/tabs";
import { parseThemePref, THEME_STORAGE_KEY, type ThemePref } from "@/lib/theme";

const EVENT = "sp-theme-change";

function readPref(): ThemePref {
  try {
    return parseThemePref(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return parseThemePref(document.documentElement.getAttribute("data-theme-pref"));
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function resolve(pref: ThemePref): "light" | "dark" {
  if (pref !== "system") return pref;
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

function apply(pref: ThemePref) {
  const root = document.documentElement;
  root.setAttribute("data-theme", resolve(pref));
  root.setAttribute("data-theme-pref", pref);
}

function setPref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // เก็บค่าไม่ได้ (โหมดส่วนตัว/ถูกบล็อก): ยังเปลี่ยนธีมในหน้านี้ได้ แต่จะไม่จำค่า
  }
  const commit = () => {
    apply(pref);
    window.dispatchEvent(new Event(EVENT));
  };
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const start = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
  // สลับแบบ cross-fade (opacity) เมื่อเบราว์เซอร์รองรับและผู้ใช้ไม่ได้ปิดอนิเมชัน
  if (start && !reduced) start.call(document, commit);
  else commit();
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const ITEMS = [
  { value: "system", label: <><Icon d="M3 5h18v11H3zM8 20h8M12 16v4" /><span>ตามระบบ</span></> },
  { value: "light", label: <><Icon d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /><span>สว่าง</span></> },
  { value: "dark", label: <><Icon d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /><span>มืด</span></> },
] as const;

/** ปุ่มเลือกธีม "ตามระบบ / สว่าง / มืด" — ใช้คีย์บอร์ดได้ (ลูกศร ซ้าย-ขวา) และจำค่าที่เลือก */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const pref = useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);

  // ตามระบบ: เมื่อค่าระบบเปลี่ยนระหว่างใช้งาน ให้ธีมเปลี่ยนตาม
  useSyncExternalStore(
    (callback) => {
      let media: MediaQueryList | null = null;
      try {
        media = window.matchMedia("(prefers-color-scheme: dark)");
      } catch {
        return () => {};
      }
      const onChange = () => {
        if (readPref() === "system") {
          apply("system");
          callback();
        }
      };
      media.addEventListener("change", onChange);
      return () => media?.removeEventListener("change", onChange);
    },
    () => 0,
    () => 0,
  );

  return (
    <Segmented
      label="ธีมของแอป"
      items={ITEMS}
      value={pref}
      onChange={(value) => setPref(parseThemePref(value))}
      className={className}
    />
  );
}
