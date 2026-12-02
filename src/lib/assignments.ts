import { DUE_SOON_MS } from "@/lib/countdown";
import type { Assignment } from "@/lib/types";

type AssignmentLike = Pick<Assignment, "id" | "due_at" | "status" | "course_id" | "created_at">;

export type DueState = "done" | "overdue" | "soon" | "normal" | "none";

/** ยังไม่ส่งและเลยกำหนด = overdue; ยังไม่ส่งและเหลือ ≤ 24 ชม. = soon */
export function getDueState(a: Pick<Assignment, "due_at" | "status">, nowMs: number): DueState {
  if (a.status === "done") return "done";
  if (!a.due_at) return "none";
  const diff = Date.parse(a.due_at) - nowMs;
  if (Number.isNaN(diff)) return "none";
  if (diff < 0) return "overdue";
  if (diff <= DUE_SOON_MS) return "soon";
  return "normal";
}

/** เรียงตามกำหนดส่งใกล้ → ไกล งานไม่มีกำหนดส่งอยู่ท้ายสุด (เสมอกันเรียงตามวันที่สร้าง) */
export function sortAssignments<T extends AssignmentLike>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    const aDue = a.due_at ? Date.parse(a.due_at) : Number.POSITIVE_INFINITY;
    const bDue = b.due_at ? Date.parse(b.due_at) : Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue < bDue ? -1 : 1;
    const aCreated = a.created_at ? Date.parse(a.created_at) : 0;
    const bCreated = b.created_at ? Date.parse(b.created_at) : 0;
    if (aCreated !== bCreated) return aCreated - bCreated;
    return a.id.localeCompare(b.id);
  });
}

export type StatusFilter = "all" | "todo" | "done" | "overdue";
/** "all" = ทุกวิชา, "none" = งานที่ไม่มีวิชา, นอกนั้นเป็น course id */
export type CourseFilter = "all" | "none" | (string & {});

export function filterAssignments<T extends AssignmentLike>(
  list: readonly T[],
  filter: { status: StatusFilter; course: CourseFilter },
  nowMs: number,
): T[] {
  return list.filter((a) => {
    if (filter.status === "todo" && a.status !== "todo") return false;
    if (filter.status === "done" && a.status !== "done") return false;
    if (filter.status === "overdue" && getDueState(a, nowMs) !== "overdue") return false;
    if (filter.course === "none") return a.course_id === null;
    if (filter.course !== "all") return a.course_id === filter.course;
    return true;
  });
}

/** งานที่ยังไม่ส่งและมีกำหนดส่ง เรียงตามกำหนดส่ง (รวมงานเกินกำหนดไว้ต้นรายการ) */
export function getUpcomingAssignments<T extends AssignmentLike>(list: readonly T[], limit = 5): T[] {
  return sortAssignments(list.filter((a) => a.status === "todo" && a.due_at !== null)).slice(0, limit);
}
