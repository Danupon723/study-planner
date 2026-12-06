import type { SyncDetails } from "@/lib/classroom/details";
import type { ErrorKind } from "@/lib/classroom/errors";
import type { SyncOutcome } from "@/lib/classroom/outcome";

/** ผลของหนึ่งวิชา (ตามที่ route ซิงก์ทีละวิชาตอบกลับ) */
export type CourseRunResult = {
  id: string;
  name: string;
  ok: boolean;
  kind?: ErrorKind;
  assignments: number;
  announcements: number;
  materials: number;
  autoHidden: number;
  /** ผลดึงชื่ออาจารย์ของวิชานี้ */
  teachers: { count: number; reason?: ErrorKind };
};

/** รวมผลทีละวิชาเป็นสรุปทั้งรอบ (ใช้กฎเดียวกับ syncClassroom: ล้มทุกวิชา = error, ล้มบางวิชา = partial) */
export function buildRunOutcome(
  results: readonly CourseRunResult[],
  flags: { archived: boolean; only: boolean },
): { outcome: SyncOutcome; details: SyncDetails } {
  const failed = results.filter((r) => !r.ok);
  const succeeded = results.length - failed.length;
  const assignments = results.reduce((n, r) => n + r.assignments, 0);
  const posts = results.reduce((n, r) => n + r.announcements + r.materials, 0);
  const hiddenOld = results.reduce((n, r) => n + r.autoHidden, 0);

  // สรุปชื่ออาจารย์: วิชาที่ได้ชื่อ / ไม่ได้ (พร้อมเหตุผลที่พบบ่อย)
  const missing = results.filter((r) => r.teachers.count === 0);
  const reasonCounts = new Map<ErrorKind, number>();
  for (const r of missing) {
    const reason = r.teachers.reason ?? "no_teacher";
    reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
  }

  const details: SyncDetails = {
    teachers: {
      found: results.length - missing.length,
      missing: missing.length,
      reasons: [...reasonCounts.entries()].map(([reason, count]) => ({ reason, count })),
    },
    received: results.length,
    imported: succeeded,
    failed: failed.map((r) => ({ id: r.id, name: r.name, reason: r.kind ?? "unknown" })),
    posts,
    ...flags,
  };

  const hidden = hiddenOld > 0 ? { hiddenOld } : {};
  if (results.length > 0 && failed.length === results.length) {
    return { outcome: { status: "error", reason: failed[0].kind ?? "unknown" }, details };
  }
  if (failed.length > 0) {
    return {
      outcome: {
        status: "partial",
        courses: succeeded,
        assignments,
        failed: failed.length,
        reason: failed[0].kind ?? "unknown",
        ...hidden,
      },
      details,
    };
  }
  return { outcome: { status: "ok", courses: results.length, assignments, ...hidden }, details };
}
