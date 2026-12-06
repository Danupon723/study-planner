import { z } from "zod";
import { MAX_TEACHERS_PER_COURSE } from "@/lib/classroom/constants";
import { cleanText } from "@/lib/classroom/posts";

/**
 * ชื่อครูจาก courses.teachers.list / userProfiles.get — อ่านเฉพาะ profile.name.fullName เท่านั้น
 * (โครงสร้างผ่าน zod; อีเมล/รูป/รหัสผู้ใช้ไม่ถูกอ่านออกมาและไม่ถูกเก็บ)
 */
const profileSchema = z.object({
  name: z.object({ fullName: z.string().optional() }).optional(),
});
const teacherSchema = z.object({ profile: profileSchema.optional() });

const NAME_MAX = 100;
const JOINED_MAX = 500;

function cleanName(raw: string | undefined): string {
  return cleanText(raw ?? "", NAME_MAX).replace(/\s+/g, " ");
}

/** รายการครู -> ชื่อเต็มที่ไม่ซ้ำ (ไม่เกิน MAX_TEACHERS_PER_COURSE คน) */
export function parseTeacherNames(rawTeachers: readonly unknown[]): string[] {
  const names: string[] = [];
  for (const raw of rawTeachers) {
    const parsed = teacherSchema.safeParse(raw);
    if (!parsed.success) continue;
    const name = cleanName(parsed.data.profile?.name?.fullName);
    if (name && !names.includes(name)) names.push(name);
    if (names.length >= MAX_TEACHERS_PER_COURSE) break;
  }
  return names;
}

/** userProfiles.get -> ชื่อเต็ม (ชื่อเดียว) หรือ [] */
export function parseProfileName(rawProfile: unknown): string[] {
  const parsed = profileSchema.safeParse(rawProfile);
  const name = parsed.success ? cleanName(parsed.data.name?.fullName) : "";
  return name ? [name] : [];
}

/** ต่อชื่อด้วยจุลภาคสำหรับเก็บลง courses.teacher */
export function joinTeacherNames(names: readonly string[]): string {
  return names.join(", ").slice(0, JOINED_MAX);
}

/** รหัสผู้ใช้ Google ของเจ้าของวิชา (ownerId) จาก courses.get — ไม่ตรงรูปแบบ = null */
export function parseOwnerId(rawCourse: unknown): string | null {
  const parsed = z.object({ ownerId: z.string().regex(/^[0-9A-Za-z_-]{1,64}$/) }).safeParse(rawCourse);
  return parsed.success ? parsed.data.ownerId : null;
}
