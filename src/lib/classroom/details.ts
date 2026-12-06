import { z } from "zod";
import { ERROR_KINDS } from "@/lib/classroom/errors";

/**
 * รายละเอียดผลซิงก์ (มีชื่อวิชา) — สร้างฝั่งเบราว์เซอร์จากผลทีละวิชา ไม่ถูกส่งผ่าน URL
 * แสดงเป็นข้อความธรรมดาเสมอ (React escape ให้)
 */
export type FailedCourse = { id: string; name: string; reason: (typeof ERROR_KINDS)[number] };

export type SyncDetails = {
  /** จำนวนวิชาที่ Google ส่งมา (ถ้าซิงก์เฉพาะบางวิชา = จำนวนวิชาที่ลองซิงก์) */
  received: number;
  /** จำนวนวิชาที่นำเข้าสำเร็จ */
  imported: number;
  failed: FailedCourse[];
  /** จำนวนประกาศ+เอกสารประกอบที่ซิงก์ได้ */
  posts?: number;
  /** สรุปการดึงชื่ออาจารย์ */
  teachers?: { found: number; missing: number; reasons: { reason: (typeof ERROR_KINDS)[number]; count: number }[] };
  archived: boolean;
  /** true = รอบนี้เป็นการลองซิงก์เฉพาะวิชาที่เลือก */
  only: boolean;
};

const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

/** แยกรหัสวิชาจากพารามิเตอร์ `only` (คั่นด้วย comma) — ตัวที่รูปแบบไม่ถูกต้องถูกทิ้ง */
export function parseOnlyParam(raw: string | null, max: number): string[] | null {
  if (!raw) return null;
  const ids = raw
    .split(",")
    .filter((id) => idSchema.safeParse(id).success)
    .slice(0, max);
  return ids.length > 0 ? ids : null;
}
