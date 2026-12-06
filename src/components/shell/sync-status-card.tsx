"use client";

import { useNow } from "@/components/now-provider";
import { ClassroomSyncButton } from "@/app/(app)/assignments/classroom-sync";
import { formatThaiDateTime } from "@/lib/datetime";
import { getSyncStatus } from "@/lib/sync-status";

const TONE = {
  never: "border-line bg-sunken text-ink",
  fresh: "border-line bg-sunken text-ink",
  stale: "border-warning-line bg-warning-soft text-warning-ink",
  expired: "border-danger-line bg-danger-soft text-danger-ink",
} as const;

/** การ์ดสถานะซิงก์ Classroom: บอกว่าซิงก์ล่าสุดเมื่อไร + ปุ่มซิงก์ และเตือนเมื่อใกล้/เกิน 7 วัน */
export function SyncStatusCard({ lastSyncedAt, email }: { lastSyncedAt: string | null; email: string | null }) {
  const now = useNow();
  const status = getSyncStatus(lastSyncedAt, now);
  const fullTime = lastSyncedAt && status.state !== "never" ? formatThaiDateTime(new Date(lastSyncedAt)) : undefined;

  const title =
    status.state === "never"
      ? "ยังไม่เคยซิงก์ Classroom"
      : status.ago === "เมื่อสักครู่"
        ? "ซิงก์ล่าสุดเมื่อสักครู่"
        : `ซิงก์ล่าสุด ${status.ago}`;

  const note =
    status.state === "never"
      ? "ดึงวิชาและงานจาก Google Classroom (อ่านอย่างเดียว)"
      : status.state === "stale"
        ? "สิทธิ์ Google ในโหมดทดสอบหมดอายุที่ 7 วัน ซิงก์ใหม่เร็ว ๆ นี้เพื่อต่ออายุ"
        : status.state === "expired"
          ? "ครบ 7 วันแล้ว สิทธิ์ Google อาจหมดอายุ ซิงก์ใหม่เพื่อต่ออายุ"
          : null;

  return (
    <section aria-label="สถานะซิงก์ Classroom" className={`rounded-card border p-3 text-sm ${TONE[status.state]}`}>
      <p className="font-semibold" title={fullTime}>
        {(status.state === "stale" || status.state === "expired") && <span aria-hidden="true">⚠ </span>}
        {title}
      </p>
      {note && (
        <p role={status.state === "stale" || status.state === "expired" ? "status" : undefined} className="mt-1 text-xs">
          {note}
        </p>
      )}
      <div className="mt-3">
        <ClassroomSyncButton email={email} label="ซิงก์จาก Classroom" fullWidth showArchivedOption />
      </div>
    </section>
  );
}
