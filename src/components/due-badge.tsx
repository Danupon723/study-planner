"use client";

import { useNow } from "@/components/now-provider";
import { getDueState } from "@/lib/assignments";
import { formatDueCountdown } from "@/lib/countdown";
import type { Assignment } from "@/lib/types";

/**
 * สถานะกำหนดส่ง: ข้อความนับถอยหลังที่อัปเดตเองทุกนาที
 * เกินกำหนด/ใกล้ครบมีทั้งสี ไอคอน และข้อความกำกับ (ไม่ใช้สีอย่างเดียว)
 */
export function DueBadge({ assignment }: { assignment: Pick<Assignment, "due_at" | "status"> }) {
  const now = useNow();
  const state = getDueState(assignment, now);

  if (state === "done") {
    return <span className="text-sm font-medium text-emerald-800">✓ ส่งแล้ว</span>;
  }
  if (state === "none" || !assignment.due_at) {
    return <span className="text-sm text-zinc-500">ไม่มีกำหนดส่ง</span>;
  }

  const countdown = formatDueCountdown(Date.parse(assignment.due_at), now);

  if (state === "overdue") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-2 py-0.5 text-sm font-semibold text-red-800">
        <span aria-hidden="true">⚠</span>
        เกินกำหนด
        <span className="font-normal">· {countdown}</span>
      </span>
    );
  }
  if (state === "soon") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-amber-400 bg-amber-50 px-2 py-0.5 text-sm font-semibold text-amber-900">
        <span aria-hidden="true">⏰</span>
        ใกล้ครบกำหนด
        <span className="font-normal">· {countdown}</span>
      </span>
    );
  }
  return <span className="text-sm text-zinc-700">{countdown}</span>;
}
