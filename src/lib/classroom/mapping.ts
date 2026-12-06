import { zonedPartsToUtc } from "@/lib/datetime";
import type { AssignmentStatus } from "@/lib/types";

type GoogleDate = { year: number; month: number; day: number };
type GoogleTime = { hours?: number; minutes?: number; seconds?: number };

/**
 * แปลง dueDate + dueTime จาก Classroom เป็น timestamptz (ISO UTC)
 *
 * - Classroom ระบุทั้ง dueDate และ dueTime เป็น UTC
 * - มี dueDate + dueTime  -> ใช้ตามนั้น (UTC)
 *   (dueTime ที่เป็น `{}` คือ 00:00 UTC เพราะ Google ละฟิลด์ที่เป็น 0 ไว้ใน JSON)
 * - มี dueDate แต่ไม่มี dueTime -> ใช้ 23:59 เวลา Asia/Bangkok ของวันนั้น
 *   เหตุผล: ผู้ใช้เข้าใจว่า "ส่งภายในวันนั้น" ตามเวลาไทย ถ้าใช้ 23:59 UTC จะกลายเป็น 06:59
 *   ของวันถัดไปในไทย ทำให้แสดงผิดวัน
 * - ไม่มี dueDate -> null (ไม่มีกำหนดส่ง)
 */
export function classroomDueToUtcIso(
  dueDate: GoogleDate | undefined,
  dueTime: GoogleTime | undefined,
): string | null {
  if (!dueDate) return null;
  const { year, month, day } = dueDate;

  // ตรวจว่าเป็นวันที่จริง (กัน 31 ก.พ. ที่ Date.UTC จะ roll over)
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }

  if (dueTime === undefined) {
    return zonedPartsToUtc({ year, month, day, hour: 23, minute: 59, second: 0 }).toISOString();
  }
  const utc = Date.UTC(year, month - 1, day, dueTime.hours ?? 0, dueTime.minutes ?? 0, dueTime.seconds ?? 0);
  return new Date(utc).toISOString();
}

/**
 * สถานะการส่งของ Classroom -> สถานะของแอป
 * NEW/CREATED/RECLAIMED_BY_STUDENT -> todo ; TURNED_IN/RETURNED -> done
 * STUDENT_EDITED_AFTER_TURN_IN ถือว่า done (เคยส่งแล้ว แค่แก้ไขหลังส่ง) ; ไม่รู้จัก/ไม่มีข้อมูล -> todo
 */
export function mapSubmissionState(state: string | undefined): AssignmentStatus {
  switch (state) {
    case "TURNED_IN":
    case "RETURNED":
    case "STUDENT_EDITED_AFTER_TURN_IN":
      return "done";
    default:
      return "todo";
  }
}

/** ลิงก์ของวิชา: https และ host เป็น classroom.google.com เท่านั้น (ตรงกับ check ของคอลัมน์ courses.link_url) */
export function sanitizeClassroomCourseLink(raw: string | undefined): string | null {
  const link = sanitizeGoogleLink(raw);
  if (!link) return null;
  return new URL(link).hostname.toLowerCase() === "classroom.google.com" ? link : null;
}

/** รับเฉพาะลิงก์ https ที่อยู่ในโดเมน google.com (รวมโดเมนย่อย เช่น classroom.google.com) */
export function sanitizeGoogleLink(raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host !== "google.com" && !host.endsWith(".google.com")) return null;
  return url.toString();
}
