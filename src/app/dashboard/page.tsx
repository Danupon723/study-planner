import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { formatThaiFullDate } from "@/lib/datetime";

export const metadata: Metadata = { title: "แดชบอร์ด | Study Planner" };

export default async function DashboardPage() {
  const user = await requireUser();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-zinc-500">{formatThaiFullDate(new Date())}</p>
        <h1 className="mt-1 text-2xl font-bold text-zinc-900">
          สวัสดี{user.name ? ` ${user.name}` : ""}
        </h1>
        {user.email && <p className="mt-1 text-zinc-600">{user.email}</p>}
      </section>

      <section className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-zinc-500">
        ยังไม่มีข้อมูล — ตารางเรียนและงานที่ต้องส่งจะแสดงที่นี่
      </section>
    </div>
  );
}
