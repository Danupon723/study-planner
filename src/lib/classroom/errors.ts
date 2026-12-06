/**
 * ชนิดของข้อผิดพลาดจาก Classroom/การซิงก์ — ข้อความที่ผู้ใช้เห็นมาจาก describeErrorKind เท่านั้น
 * ห้ามนำข้อความ/ body ดิบจาก Google ไปแสดงหรือ log (อาจมี token หรือข้อมูลภายใน)
 */
export const ERROR_KINDS = [
  "denied", // ผู้ใช้กดยกเลิก/ไม่ให้สิทธิ์
  "no_token", // กลับมาจาก Google แต่ไม่มี provider_token
  "unauthorized", // 401
  "forbidden", // 403
  "api_disabled", // 403: ยังไม่ได้เปิด Classroom API ในโปรเจกต์ Google Cloud
  "scope_insufficient", // 403: โทเค็นไม่มี scope ที่ต้องใช้
  "no_teacher", // ดึงชื่ออาจารย์ไม่ได้ (ไม่มีชื่อในข้อมูลของวิชา)
  "no_classroom", // บัญชีไม่มี/ไม่ได้เปิด Classroom
  "not_found", // 404
  "rate_limited", // 429
  "server", // 5xx
  "deadline", // ใกล้หมดเวลาของการซิงก์ จึงยังไม่ได้ซิงก์วิชานี้
  "network", // timeout / เชื่อมต่อไม่ได้
  "invalid_response", // รูปแบบข้อมูลไม่ตรงที่คาด
  "storage", // บันทึกลงฐานข้อมูลไม่สำเร็จ
  "unknown",
] as const;

export type ErrorKind = (typeof ERROR_KINDS)[number];

export class ClassroomError extends Error {
  readonly kind: ErrorKind;
  readonly status?: number;

  constructor(kind: ErrorKind, status?: number) {
    // message มีแค่ชนิด/สถานะ — ไม่มีข้อมูลจาก Google
    super(`classroom:${kind}${status ? `:${status}` : ""}`);
    this.name = "ClassroomError";
    this.kind = kind;
    this.status = status;
  }
}

/** reason ของ Google ที่บอกว่า "ยังไม่ได้เปิด Classroom API" */
const API_DISABLED_REASONS = ["accessNotConfigured", "SERVICE_DISABLED", "API_DISABLED"];
/** reason ที่บอกว่า scope ของโทเค็นไม่พอ */
const SCOPE_REASONS = ["insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT", "insufficientScopes"];

/** แปลง HTTP status (+ status string/reason ของ Google ที่ผ่านการตรวจรูปแบบแล้ว) เป็นชนิด error */
export function kindFromHttp(status: number, googleStatus?: string, reasons: readonly string[] = []): ErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) {
    if (reasons.some((r) => API_DISABLED_REASONS.includes(r))) return "api_disabled";
    if (reasons.some((r) => SCOPE_REASONS.includes(r))) return "scope_insufficient";
    return "forbidden";
  }
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server";
  if (status === 400 && googleStatus === "FAILED_PRECONDITION") return "no_classroom";
  return "unknown";
}

const MESSAGES: Record<ErrorKind, string> = {
  denied:
    "ยังไม่ได้ซิงก์ เพราะคุณยกเลิกหรือไม่ได้อนุญาตสิทธิ์อ่าน Google Classroom — กดซิงก์ใหม่และอนุญาตสิทธิ์ที่ขอ",
  no_token: "ไม่ได้รับสิทธิ์เข้าถึง Google Classroom จาก Google กรุณากดซิงก์ใหม่อีกครั้ง",
  unauthorized: "เซสชัน Google หมดอายุ กรุณาล็อกอินใหม่",
  forbidden: "บัญชีนี้อาจถูกผู้ดูแลระบบโรงเรียนจำกัดการเชื่อมต่อแอปภายนอก",
  api_disabled: "ยังไม่ได้เปิด Classroom API ในโปรเจกต์ Google",
  scope_insufficient: "สิทธิ์ไม่ครบ กรุณาล็อกอินใหม่และติ๊กสิทธิ์ Classroom ทุกช่อง",
  no_teacher: "ไม่พบชื่ออาจารย์ในข้อมูลของวิชานี้",
  no_classroom: "บัญชี Google นี้ไม่มี Google Classroom หรือยังไม่ได้เปิดใช้งาน",
  not_found: "ไม่พบข้อมูลใน Google Classroom (วิชาอาจถูกลบไปแล้ว)",
  rate_limited: "Google จำกัดจำนวนคำขอชั่วคราว กรุณารอสักครู่แล้วลองใหม่ภายหลัง",
  server: "บริการ Google Classroom มีปัญหาชั่วคราว กรุณาลองใหม่ภายหลัง",
  deadline: "ใกล้หมดเวลาของการซิงก์ จึงยังไม่ได้ซิงก์วิชานี้ กดลองซิงก์เฉพาะวิชาที่ล้มเหลวอีกครั้ง",
  network: "เชื่อมต่อ Google Classroom ไม่สำเร็จหรือใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง",
  invalid_response: "ได้รับข้อมูลจาก Google ในรูปแบบที่ไม่รองรับ กรุณาลองใหม่ภายหลัง",
  storage: "บันทึกข้อมูลที่ซิงก์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
  unknown: "ซิงก์จาก Google Classroom ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
};

export function describeErrorKind(kind: ErrorKind): string {
  return MESSAGES[kind];
}

/** เหตุผลแบบสั้น ใช้แสดงต่อท้ายชื่อวิชาที่ซิงก์ไม่สำเร็จ */
const SHORT_MESSAGES: Record<ErrorKind, string> = {
  denied: "ไม่ได้อนุญาตสิทธิ์",
  no_token: "ไม่ได้รับสิทธิ์จาก Google",
  unauthorized: "เซสชัน Google หมดอายุ",
  forbidden: "ไม่มีสิทธิ์เข้าถึงวิชานี้",
  api_disabled: "ยังไม่ได้เปิด Classroom API",
  scope_insufficient: "สิทธิ์ไม่ครบ",
  no_teacher: "ไม่พบชื่ออาจารย์",
  no_classroom: "ไม่มี Classroom",
  not_found: "ไม่พบวิชานี้",
  rate_limited: "Google จำกัดคำขอชั่วคราว",
  server: "บริการ Google มีปัญหา",
  deadline: "หมดเวลาก่อนซิงก์วิชานี้",
  network: "เชื่อมต่อไม่สำเร็จหรือช้าเกินไป",
  invalid_response: "ข้อมูลจาก Google ผิดรูปแบบ",
  storage: "บันทึกข้อมูลไม่สำเร็จ",
  unknown: "ไม่ทราบสาเหตุ",
};

export function describeErrorKindShort(kind: ErrorKind): string {
  return SHORT_MESSAGES[kind];
}

export function isErrorKind(value: unknown): value is ErrorKind {
  return typeof value === "string" && (ERROR_KINDS as readonly string[]).includes(value);
}
