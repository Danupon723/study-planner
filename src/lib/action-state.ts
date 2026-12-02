/** ผลลัพธ์ของ Server Action ที่ส่งกลับให้ฟอร์ม (ข้อความทั้งหมดเป็นภาษาไทย) */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** ค่าที่ผู้ใช้กรอก — ใช้เติมกลับเมื่อ validate ไม่ผ่าน (React รีเซ็ตฟอร์มหลัง action) */
  values?: Record<string, string>;
} | null;

export const GENERIC_ERROR = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
export const SESSION_ERROR = "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";

/** ดึงเฉพาะค่าข้อความจาก FormData (ตัดช่องภายในของ React/Next ที่ขึ้นต้นด้วย $ACTION) */
export function rawFormValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) out[key] = value;
  }
  return out;
}
