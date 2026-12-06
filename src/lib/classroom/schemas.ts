import { z } from "zod";

/**
 * Schema ของข้อมูลจาก Google Classroom — ตัดความยาวและถือเป็นข้อความธรรมดาเสมอ
 * (ห้าม render เป็น HTML; React escape ให้อยู่แล้วและเราไม่ใช้ dangerouslySetInnerHTML)
 */

export const LIMITS = {
  courseName: 100,
  room: 50,
  title: 200,
  description: 2000,
  externalId: 128,
} as const;

// ตัดช่องว่าง + ตัดความยาว ไม่ reject เพื่อไม่ให้ข้อมูลยาวผิดปกติทำให้ซิงก์ล้ม
const text = (max: number) => z.string().transform((s) => s.trim().slice(0, max));
const optionalText = (max: number) =>
  text(max)
    .optional()
    .transform((s) => (s ? s : null));

const idString = z.string().min(1).max(LIMITS.externalId);

export const googleDateSchema = z.object({
  year: z.number().int().min(1970).max(9999),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
});

// google.type.TimeOfDay: ฟิลด์ที่เป็น 0 อาจถูกละไว้ใน JSON จึงเป็น optional ทั้งหมด
export const googleTimeSchema = z.object({
  hours: z.number().int().min(0).max(23).optional(),
  minutes: z.number().int().min(0).max(59).optional(),
  seconds: z.number().int().min(0).max(59).optional(),
});

export const classroomCourseSchema = z.object({
  id: idString,
  name: text(LIMITS.courseName).transform((s) => s || "วิชาที่ไม่มีชื่อ"),
  room: optionalText(LIMITS.room),
  section: optionalText(LIMITS.room * 2),
  descriptionHeading: optionalText(300),
  description: optionalText(5000),
  alternateLink: z.string().max(2048).optional(),
  courseState: z
    .string()
    .regex(/^[A-Z_]{1,40}$/)
    .optional(),
});
export type ClassroomCourse = z.output<typeof classroomCourseSchema>;

export const classroomWorkSchema = z.object({
  id: idString,
  title: text(LIMITS.title).transform((s) => s || "งานที่ไม่มีชื่อ"),
  description: optionalText(LIMITS.description),
  dueDate: googleDateSchema.optional(),
  dueTime: googleTimeSchema.optional(),
  alternateLink: z.string().max(2048).optional(),
  state: z.string().optional(),
  topicId: z.string().max(LIMITS.externalId).optional(),
  maxPoints: z.number().min(0).max(1_000_000).optional(),
  workType: z.string().regex(/^[A-Z_]{1,50}$/).optional(),
  /** ไฟล์แนบดิบ — ตรวจและแปลงด้วย normalizeMaterials (allowlist) ตอนสร้างแถว */
  materials: z.unknown().optional(),
  creationTime: z.string().max(40).optional(),
  updateTime: z.string().max(40).optional(),
});
export type ClassroomWork = z.output<typeof classroomWorkSchema>;

export const classroomSubmissionSchema = z.object({
  courseWorkId: idString,
  state: z
    .string()
    .regex(/^[A-Z_]{1,40}$/)
    .optional(),
  late: z.boolean().optional(),
  assignedGrade: z.number().min(0).max(1_000_000).optional(),
});
export type ClassroomSubmission = z.output<typeof classroomSubmissionSchema>;

const safeEnum = z.string().regex(/^[A-Za-z0-9_]{1,80}$/);

/**
 * error body ของ Google (รูปแบบ google.rpc.Status): อ่านเฉพาะ error.status, error.message,
 * error.details[].reason และ error.errors[].reason (รูปแบบเก่า เช่น accessNotConfigured)
 * message ใช้เพื่อ log ตอน dev เท่านั้น — ไม่แสดงให้ผู้ใช้
 */
const reasonItems = z.array(z.looseObject({ reason: z.unknown().optional() })).optional();

export const googleErrorBodySchema = z.object({
  error: z.looseObject({
    status: z.unknown().optional(),
    message: z.unknown().optional(),
    details: reasonItems,
    errors: reasonItems,
  }),
});

export type GoogleErrorInfo = { status?: string; message?: string; reasons: string[] };

/** ดึงข้อมูล error จาก body ใดก็ได้ (ไม่ throw) — status/reasons ผ่านการตรวจรูปแบบแล้วจึงปลอดภัยที่จะใช้ตัดสินใจ */
export function extractGoogleError(body: unknown): GoogleErrorInfo {
  const parsed = googleErrorBodySchema.safeParse(body);
  if (!parsed.success) return { reasons: [] };
  const { status, message, details, errors } = parsed.data.error;

  const reasons: string[] = [];
  for (const item of [...(details ?? []), ...(errors ?? [])]) {
    const r = safeEnum.safeParse(item.reason);
    if (r.success && !reasons.includes(r.data)) reasons.push(r.data);
  }
  const st = safeEnum.safeParse(status);
  return {
    status: st.success ? st.data : undefined,
    message: typeof message === "string" ? message : undefined,
    reasons,
  };
}

/** parse รายการทีละตัว ตัวที่ไม่ผ่านถูกข้าม (ไม่ทำให้ทั้งหน้าล้ม) */
export function parseItems<T extends z.ZodType>(items: unknown[], schema: T): z.output<T>[] {
  const out: z.output<T>[] = [];
  for (const item of items) {
    const parsed = schema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}
