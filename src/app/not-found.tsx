import Link from "next/link";
import { primaryButton } from "@/components/form-bits";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
        <p className="text-4xl font-bold text-zinc-300">404</p>
        <h1 className="text-xl font-bold text-zinc-900">ไม่พบหน้าที่ต้องการ</h1>
        <p className="text-sm text-zinc-600">หน้านี้อาจถูกย้ายหรือลบไปแล้ว</p>
        <Link href="/dashboard" className={primaryButton}>
          กลับหน้าแดชบอร์ด
        </Link>
      </div>
    </main>
  );
}
