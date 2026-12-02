"use client";

import Link from "next/link";
import { useEffect } from "react";
import { primaryButton, secondaryButton } from "@/components/form-bits";

/** หน้า error ภาษาไทย — ไม่แสดงข้อความ error ดิบจากระบบ */
export function ErrorView({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-bold text-zinc-900">เกิดข้อผิดพลาดบางอย่าง</h1>
      <p className="text-sm text-zinc-600">ขออภัย ไม่สามารถแสดงหน้านี้ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง</p>
      <div className="flex justify-center gap-2">
        <button type="button" className={primaryButton} onClick={() => retry()}>
          ลองใหม่
        </button>
        <Link href="/dashboard" className={secondaryButton}>
          กลับหน้าแดชบอร์ด
        </Link>
      </div>
    </div>
  );
}
