"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/toast";

/**
 * ลงทะเบียน service worker (เฉพาะ production) และแจ้งผู้ใช้เมื่อมีเวอร์ชันใหม่พร้อม
 * SW ไม่แตะ /auth/*, /api/* และคำขอข้ามโดเมน จึงไม่กระทบการล็อกอิน Google หรือการซิงก์ Classroom
 */
export function PwaClient() {
  const toast = useToast();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let notified = false;
    let userRequestedReload = false;
    let reloading = false;

    const notifyUpdate = (worker: ServiceWorker) => {
      if (notified) return;
      notified = true;
      toast({
        title: "มีเวอร์ชันใหม่",
        description: "กดเพื่อโหลดใหม่",
        tone: "info",
        durationMs: 60 * 60 * 1000,
        action: {
          label: "โหลดใหม่",
          onClick: () => {
            userRequestedReload = true;
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    };

    const onControllerChange = () => {
      // โหลดซ้ำเฉพาะเมื่อผู้ใช้กดเอง (การ claim ครั้งแรกหลังติดตั้งไม่ต้องรีโหลด)
      if (userRequestedReload && !reloading) {
        reloading = true;
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    let registration: ServiceWorkerRegistration | undefined;
    const onVisible = () => {
      if (document.visibilityState === "visible") registration?.update().catch(() => undefined);
    };

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) notifyUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) notifyUpdate(worker);
          });
        });
        document.addEventListener("visibilitychange", onVisible);
      })
      .catch(() => {
        // ลงทะเบียนไม่ได้: แอปยังใช้งานได้ตามปกติ แค่ไม่มีโหมดออฟไลน์
      });

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [toast]);

  return null;
}
