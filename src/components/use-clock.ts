"use client";

import { useSyncExternalStore } from "react";

// ตัวนับเวลาฝั่งเบราว์เซอร์ร่วมกันทั้งแอป: อัปเดตตามช่วงที่กำหนด และทันทีเมื่อแท็บกลับมา visible
// ฝั่ง server (และตอน hydrate) ค่าเป็น null เสมอ จึงไม่อ่าน Date.now() ตอน prerender และไม่เกิด hydration mismatch
let snapshot: number | null = null;

function makeSubscribe(intervalMs: number) {
  return (onChange: () => void) => {
    const tick = () => {
      snapshot = Date.now();
      onChange();
    };
    tick();
    const timer = setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  };
}

const subscribers = new Map<number, ReturnType<typeof makeSubscribe>>();

/** เวลาปัจจุบัน (ms) หรือ null จนกว่าจะ mount ฝั่งเบราว์เซอร์ */
export function useClock(intervalMs: number): number | null {
  let subscribe = subscribers.get(intervalMs);
  if (!subscribe) {
    subscribe = makeSubscribe(intervalMs);
    subscribers.set(intervalMs, subscribe);
  }
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );
}
