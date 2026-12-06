/**
 * สิทธิ์ (scope) ที่ขอจาก Google — อ่านอย่างเดียวทั้งหมด
 * - classroom.courses.readonly: courses.list
 * - classroom.coursework.me.readonly: courseWork.list / studentSubmissions.list (งานของตัวเอง)
 * - classroom.announcements.readonly: announcements.list (สตรีม)
 * - classroom.courseworkmaterials.readonly: courseWorkMaterials.list (เอกสารประกอบ)
 * - classroom.topics.readonly: topics.list (ชื่อหัวข้อ)
 * - classroom.profile.photos: ให้ courses.teachers.list / userProfiles.get คืนชื่อเต็มของครู
 *   (scope นี้ไม่ได้ลงท้าย .readonly แต่ใช้อ่านโปรไฟล์อย่างเดียว; แอปเก็บเฉพาะชื่อ ไม่เก็บอีเมลหรือรูป)
 * ห้ามเพิ่ม scope อื่น (โดยเฉพาะ scope ที่เขียนได้) และห้ามขอ offline access (ไม่ใช้ refresh token)
 */
export const CLASSROOM_SCOPES = [
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
  "https://www.googleapis.com/auth/classroom.announcements.readonly",
  "https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly",
  "https://www.googleapis.com/auth/classroom.topics.readonly",
  "https://www.googleapis.com/auth/classroom.profile.photos",
] as const;

export const CLASSROOM_SCOPE_STRING = CLASSROOM_SCOPES.join(" ");

/** โดเมนเดียวที่ตัวซิงก์เรียกได้ */
export const CLASSROOM_API_ORIGIN = "https://classroom.googleapis.com";

/** ค่าที่ callback ใช้แยกว่าเป็นการซิงก์ Classroom */
export const SYNC_PARAM = "sync";
export const SYNC_PARAM_VALUE = "classroom";

/** หน้าที่กลับไปหลังซิงก์ (ต้องอยู่ใน allowlist ของ lib/redirect) */
export const SYNC_RETURN_PATH = "/assignments";

export const SOURCE_CLASSROOM = "classroom" as const;

/** จำนวนคำขอพร้อมกันสูงสุดต่อวิชา */
export const SYNC_CONCURRENCY = 4;
export const REQUEST_TIMEOUT_MS = 10_000;
/** เพดานจำนวนรายการต่อหนึ่งรายการ list ต่อการซิงก์ (วิชา / งานต่อวิชา / การส่งงานต่อวิชา) */
export const MAX_ITEMS_PER_LIST = 500;
/** พารามิเตอร์ที่ callback ใช้: ซิงก์เฉพาะบางวิชา (รหัสคั่นด้วย comma) / รวมวิชาที่เก็บถาวร */
export const SYNC_ONLY_PARAM = "only";
export const SYNC_ARCHIVED_PARAM = "archived";
export const MAX_ONLY_COURSES = 50;

/** ให้หน้างานเริ่มซิงก์ทีละวิชาจากฝั่งเบราว์เซอร์ (callback ตั้งค่านี้หลังได้โทเค็นแล้ว) */
export const SYNC_RUN_PARAM = "syncrun";

/** route ซิงก์ทีละวิชา และคุกกี้โทเค็นชั่วคราว (เข้ารหัส httpOnly, path จำกัดเฉพาะ route ซิงก์) */
export const SYNC_API_BASE = "/api/classroom/sync";
export const SYNC_TOKEN_COOKIE = "classroom_sync_token";
/** อายุคุกกี้โทเค็น (วินาที) — ต้องไม่เกิน 50 นาที และน้อยกว่าอายุ access token ของ Google (1 ชม.) */
export const SYNC_TOKEN_TTL_SECONDS = 30 * 60;
/** จำนวนวิชาที่ซิงก์พร้อมกันจากเบราว์เซอร์ */
export const SYNC_RUN_CONCURRENCY = 3;

/** เพดานโพสต์ต่อวิชา */
/** เก็บชื่อครูไม่เกินกี่คนต่อวิชา */
export const MAX_TEACHERS_PER_COURSE = 20;
export const MAX_ANNOUNCEMENTS_PER_COURSE = 100;
export const ANNOUNCEMENT_MAX_AGE_DAYS = 180;
export const MAX_MATERIALS_PER_COURSE = 200;

/** ลองใหม่เมื่อเจอ 429/5xx ได้ไม่เกินกี่ครั้ง และฐาน backoff (มิลลิวินาที) */
export const MAX_RETRIES = 3;
export const RETRY_BASE_DELAY_MS = 500;
export const RETRY_MAX_DELAY_MS = 5_000;

/**
 * เวลาสูงสุดที่ใช้ซิงก์ — ต้องน้อยกว่า maxDuration ของ route (60 วินาที) เผื่อเวลาบันทึกฐานข้อมูลและ redirect
 * เมื่อถึงเวลานี้จะหยุดเริ่มวิชาใหม่และรายงานวิชาที่เหลือ
 */
export const SYNC_DEADLINE_MS = 45_000;

/** เพดานงาน (courseWork) รวมทุกวิชาต่อการซิงก์ */
export const MAX_WORK_PER_SYNC = 1000;
/** งานที่ยังไม่ส่งและเลยกำหนดเกินกี่วัน จะถูกซ่อนโดยค่าเริ่มต้น */
export const OLD_OVERDUE_DAYS = 60;
/** กัน loop ไม่สิ้นสุดถ้า Google ส่ง nextPageToken ไม่หยุด */
export const MAX_PAGES = 50;
