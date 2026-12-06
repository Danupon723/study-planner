"use client";

import { useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/styles";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type PwaWindow = Window & { __spInstallPrompt?: InstallPromptEvent | null; __spInstalled?: boolean };

type InstallState = "none" | "prompt" | "ios";

function isStandalone(): boolean {
  const w = window as PwaWindow;
  return (
    w.__spInstalled === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function getState(): InstallState {
  if (isStandalone()) return "none"; // ติดตั้งแล้ว/เปิดจากแอปอยู่
  if ((window as PwaWindow).__spInstallPrompt) return "prompt";
  if (isIos()) return "ios";
  return "none";
}

function subscribe(onChange: () => void) {
  window.addEventListener("sp-install-change", onChange);
  return () => window.removeEventListener("sp-install-change", onChange);
}

/** ปุ่ม "ติดตั้งแอป" — แสดงเมื่อเบราว์เซอร์พร้อมให้ติดตั้ง, บน iOS แสดงวิธีเพิ่มไปยังหน้าจอโฮม, ซ่อนเมื่อติดตั้งแล้ว */
export function InstallAppButton() {
  const state = useSyncExternalStore(subscribe, getState, () => "none" as InstallState);

  if (state === "none") return null;

  if (state === "ios") {
    return (
      <p className="flex items-start gap-3 rounded-card border border-line bg-sunken p-3 text-sm text-ink-2">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </svg>
        <span>
          <span className="font-semibold text-ink">ติดตั้งแอป: </span>
          กดปุ่มแชร์ แล้วเลือกเพิ่มไปยังหน้าจอโฮม
        </span>
      </p>
    );
  }

  async function install() {
    const w = window as PwaWindow;
    const event = w.__spInstallPrompt;
    if (!event) return;
    w.__spInstallPrompt = null; // ใช้ได้ครั้งเดียว
    window.dispatchEvent(new Event("sp-install-change"));
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === "accepted") {
        w.__spInstalled = true;
        window.dispatchEvent(new Event("sp-install-change"));
      }
    } catch {
      // ผู้ใช้ปิดหน้าต่างหรือเบราว์เซอร์ไม่อนุญาต — ไม่ต้องแจ้งอะไร
    }
  }

  return (
    <button type="button" className={buttonClass("secondary", "md", "w-full")} onClick={install}>
      ติดตั้งแอป
    </button>
  );
}
