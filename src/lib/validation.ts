import { z } from "zod";
import { COURSE_COLOR_VALUES } from "@/lib/colors";
import { localInputToUtcIso, normalizeTime, timeToMinutes } from "@/lib/datetime";

// ค่าจาก FormData อาจเป็น null/"" -> ปฏิบัติเหมือนไม่ได้กรอก
const blankToEmpty = (v: unknown) => (typeof v === "string" ? v : "");

const optionalText = (label: string, max: number) =>
  z
    .preprocess(blankToEmpty, z.string().trim().max(max, `${label}ต้องไม่เกิน ${max} ตัวอักษร`))
    .transform((v) => (v === "" ? null : v));

const requiredText = (label: string, max: number) =>
  z.preprocess(
    blankToEmpty,
    z
      .string()
      .trim()
      .min(1, `กรุณากรอก${label}`)
      .max(max, `${label}ต้องไม่เกิน ${max} ตัวอักษร`),
  );

const optionalId = z
  .preprocess(blankToEmpty, z.union([z.literal(""), z.uuid("รหัสไม่ถูกต้อง")]))
  .transform((v) => (v === "" ? undefined : v));

const nullableCourseId = z
  .preprocess(blankToEmpty, z.union([z.literal(""), z.uuid("วิชาที่เลือกไม่ถูกต้อง")]))
  .transform((v) => (v === "" ? null : v));

const timeField = (label: string) =>
  z
    .preprocess(blankToEmpty, z.string().min(1, `กรุณาระบุ${label}`))
    .transform((v, ctx) => {
      const normalized = normalizeTime(v);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: `${label}ไม่ถูกต้อง` });
        return z.NEVER;
      }
      return normalized;
    });

// ---------------------------------------------------------------- วิชา

export const courseSchema = z.object({
  id: optionalId,
  name: requiredText("ชื่อวิชา", 100),
  teacher: optionalText("ชื่อครู", 100),
  room: optionalText("ห้อง", 50),
  color: z
    .preprocess(blankToEmpty, z.string())
    .refine((v) => v === "" || COURSE_COLOR_VALUES.includes(v), "สีที่เลือกไม่ถูกต้อง")
    .transform((v) => (v === "" ? null : v)),
});
export type CourseInput = z.output<typeof courseSchema>;

/** ชื่ออาจารย์ที่ผู้ใช้กรอกเอง: ตัดช่องว่าง ไม่เกิน 200 ตัวอักษร; ค่าว่าง/null = ล้างค่า */
export const teacherManualSchema = z
  .string({ error: "ข้อมูลไม่ถูกต้อง" })
  .trim()
  .max(200, "ชื่ออาจารย์ต้องไม่เกิน 200 ตัวอักษร")
  .nullable()
  .transform((v) => (v ? v : null));

// ---------------------------------------------------------------- คาบเรียน

export const slotSchema = z
  .object({
    id: optionalId,
    course_id: z.preprocess(blankToEmpty, z.uuid("กรุณาเลือกวิชา")),
    day_of_week: z.preprocess(
      (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
      z
        .number("กรุณาเลือกวัน")
        .int("กรุณาเลือกวัน")
        .min(1, "กรุณาเลือกวัน")
        .max(7, "กรุณาเลือกวัน"),
    ),
    start_time: timeField("เวลาเริ่ม"),
    end_time: timeField("เวลาสิ้นสุด"),
    room: optionalText("ห้อง", 50),
  })
  .superRefine((value, ctx) => {
    if (timeToMinutes(value.end_time) <= timeToMinutes(value.start_time)) {
      ctx.addIssue({
        code: "custom",
        path: ["end_time"],
        message: "เวลาสิ้นสุดต้องหลังเวลาเริ่ม",
      });
    }
  });
export type SlotInput = z.output<typeof slotSchema>;

// ---------------------------------------------------------------- งาน

export const assignmentSchema = z.object({
  id: optionalId,
  title: requiredText("ชื่องาน", 200),
  description: optionalText("รายละเอียด", 2000),
  course_id: nullableCourseId,
  // รับ datetime-local (เวลา Asia/Bangkok) แล้วแปลงเป็น UTC ISO
  due_at: z
    .preprocess(blankToEmpty, z.string().trim())
    .transform((v, ctx) => {
      if (v === "") return null;
      const iso = localInputToUtcIso(v);
      if (!iso) {
        ctx.addIssue({ code: "custom", message: "วันและเวลากำหนดส่งไม่ถูกต้อง" });
        return z.NEVER;
      }
      return iso;
    }),
});
export type AssignmentInput = z.output<typeof assignmentSchema>;

export const idSchema = z.uuid("รหัสไม่ถูกต้อง");
export const assignmentStatusSchema = z.enum(["todo", "done"], {
  error: "สถานะไม่ถูกต้อง",
});

/** ข้อความ error แรกของแต่ละช่อง: { name: "กรุณากรอกชื่อวิชา" } */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
