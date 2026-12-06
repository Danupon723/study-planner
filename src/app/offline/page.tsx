import type { Metadata } from "next";
import { buttonClass } from "@/components/ui/styles";

export const metadata: Metadata = { title: "ออฟไลน์ | Study Planner", robots: { index: false } };

/**
 * หน้านี้ถูกเก็บไว้ใน service worker และแสดงเมื่อเปิดหน้าอื่นไม่ได้เพราะไม่มีอินเทอร์เน็ต
 * เป็นหน้าสถิต ไม่มีข้อมูลผู้ใช้ และปุ่ม "ลองใหม่" เป็นลิงก์ href="" ที่โหลดหน้าเดิมซ้ำ (ใช้ได้แม้ยังไม่มี JavaScript)
 */
export default function OfflinePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-4 rounded-card border border-line bg-surface p-8 text-center shadow-card">
        <svg viewBox="0 0 48 48" className="mx-auto h-12 w-12 text-ink-3" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M6 18a26 26 0 0 1 36 0M12 25a17 17 0 0 1 24 0M18 32a8 8 0 0 1 12 0" />
          <circle cx="24" cy="38" r="1.5" fill="currentColor" />
          <path d="M8 8l32 32" />
        </svg>
        <h1 className="text-xl font-bold text-ink">ตอนนี้ออฟไลน์อยู่</h1>
        <p className="text-sm text-ink-2">
          เปิดหน้านี้ไม่ได้เพราะไม่มีสัญญาณอินเทอร์เน็ต ข้อมูลตารางเรียนและงานของคุณเก็บอยู่ในบัญชีออนไลน์
          จึงต้องเชื่อมต่อก่อนจึงจะดูได้ กรุณาตรวจสอบเครือข่ายแล้วลองใหม่
        </p>
        {/* href="" = โหลดหน้าที่ผู้ใช้พยายามเปิดอยู่ซ้ำ (URL เดิม) */}
        <a href="" className={buttonClass("primary")}>
          ลองใหม่
        </a>
      </div>
    </main>
  );
}
