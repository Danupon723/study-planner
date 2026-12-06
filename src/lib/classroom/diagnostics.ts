import { CLASSROOM_SCOPES } from "@/lib/classroom/constants";
import type { GoogleErrorInfo } from "@/lib/classroom/schemas";

/**
 * เครื่องมือวินิจฉัยสำหรับ development เท่านั้น (NODE_ENV !== 'production')
 * - ไม่ log token, header Authorization, อีเมล หรือ URL ที่มี token
 * - ข้อความจาก Google ผ่าน redactSensitive ก่อน log เสมอ
 */

const TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";

export type DevLogOptions = {
  /** ใส่ได้เฉพาะตอนเทสต์ */
  env?: string | undefined;
  log?: (message: string) => void;
};

function isDev(env: string | undefined = process.env.NODE_ENV): boolean {
  return env !== "production";
}

/** ลบข้อมูลที่ไม่ควรอยู่ใน log: อีเมล, Bearer/access token, ค่ายาวที่ดูเหมือนโทเค็น */
export function redactSensitive(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/access_token=[^&\s"']+/gi, "access_token=[redacted]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\bya29\.[A-Za-z0-9._-]+/g, "[token]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]")
    .slice(0, 500);
}

export type CourseDiagnosticRow = {
  course: string;
  courseState: string;
  result: string;
  http: number | "-";
  ms: number;
  received: number;
  submissions: number;
  imported: number;
  dropped: number;
  droppedReasons: string;
  /** ผลดึงชื่ออาจารย์: จำนวน/ช่องทาง หรือเหตุผล+HTTP (ไม่มีชื่อจริง) */
  teachers?: string;
  alreadyDone: number;
  noDueDate: number;
  autoHidden: number;
};

/**
 * log ตารางสรุปต่อวิชา (เฉพาะ dev) — มีชื่อวิชากับตัวเลขเท่านั้น ไม่มีเนื้อหางาน/อีเมล/โทเค็น
 * dropped = ที่ไม่ถูกนำเข้า (เหตุผลใน droppedReasons); alreadyDone/noDueDate/autoHidden เป็นข้อมูลประกอบของที่นำเข้าแล้ว
 */
export function logCourseDiagnostics(
  rows: CourseDiagnosticRow[],
  options: DevLogOptions & { table?: (rows: CourseDiagnosticRow[]) => void } = {},
): void {
  if (!isDev(options.env ?? process.env.NODE_ENV)) return;
  const table = options.table ?? ((r: CourseDiagnosticRow[]) => console.table(r));
  table(rows);
}

/** log ผลตอบกลับ error ของ Classroom (เฉพาะ dev) — endpoint ใช้ pathname เท่านั้น ไม่มี query string */
export function logClassroomHttpError(
  info: { endpoint: string; httpStatus: number; google: GoogleErrorInfo },
  options: DevLogOptions = {},
): void {
  if (!isDev(options.env ?? process.env.NODE_ENV)) return;
  const log = options.log ?? ((m: string) => console.warn(m));
  const { endpoint, httpStatus, google } = info;

  log(
    `[classroom-dev] GET ${endpoint} -> HTTP ${httpStatus}` +
      ` | error.status=${google.status ?? "(none)"}` +
      ` | reasons=[${google.reasons.join(", ")}]` +
      ` | message=${JSON.stringify(redactSensitive(google.message ?? "(none)"))}`,
  );
}

/**
 * ตรวจ scope ที่ access token ได้รับจริง ผ่าน oauth2.googleapis.com/tokeninfo (เฉพาะ dev)
 * ส่ง token แบบ POST body (ไม่ใส่ใน URL) และ log เฉพาะ scope กับ expires_in
 */
export async function inspectGrantedScopes(
  accessToken: string,
  options: DevLogOptions & { fetchImpl?: typeof fetch } = {},
): Promise<void> {
  if (!isDev(options.env ?? process.env.NODE_ENV)) return;
  const log = options.log ?? ((m: string) => console.warn(m));
  const fetchImpl = options.fetchImpl ?? fetch;

  try {
    const response = await fetchImpl(TOKENINFO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: accessToken }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      log(`[classroom-dev] tokeninfo -> HTTP ${response.status} (โทเค็นไม่ถูกต้องหรือหมดอายุ)`);
      return;
    }

    const body: unknown = await response.json();
    const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const granted = typeof record.scope === "string" ? record.scope.split(/\s+/).filter(Boolean) : [];
    const missing = CLASSROOM_SCOPES.filter((scope) => !granted.includes(scope));
    const expiresIn = Number(record.expires_in);

    log(
      `[classroom-dev] tokeninfo scope=${JSON.stringify(granted.join(" "))}` +
        ` | expires_in=${Number.isFinite(expiresIn) ? expiresIn : "?"}s` +
        ` | missingRequiredScopes=[${missing.map((s) => s.replace("https://www.googleapis.com/auth/", "")).join(", ")}]`,
    );
  } catch {
    log("[classroom-dev] tokeninfo -> เรียกไม่สำเร็จ (เครือข่าย/timeout)");
  }
}

/** รหัสที่บอกว่า "ฐานข้อมูลยังไม่ได้รัน migration/สิทธิ์ไม่พอ" — ข้อความของรหัสเหล่านี้มีแค่ชื่อคอลัมน์/ตาราง ไม่มีข้อมูลของผู้ใช้ */
const SCHEMA_ERROR_CODES = new Set(["42703", "42P01", "42501", "PGRST204", "PGRST205", "PGRST200", "23514", "23502"]);

/**
 * log error จากการเขียนฐานข้อมูล: ทุกโหมด log เฉพาะ step + รหัส error
 * เฉพาะ development และเฉพาะรหัสด้าน schema/สิทธิ์ (คอลัมน์ไม่มี, ตารางไม่มี, RLS, check constraint) จึงแนบข้อความของ Postgres ด้วย
 * ไม่ log details/hint (อาจมีค่าของแถว) และไม่ log ข้อมูลที่ส่งไปเขียน
 */
export function logStorageError(
  step: string,
  error: { code?: string | null; message?: string | null },
  options: DevLogOptions = {},
): void {
  const log = options.log ?? ((m: string) => console.error(m));
  const code = error.code ?? "unknown";
  let line = `[classroom-sync] ${step} failed: ${code}`;
  if (isDev(options.env ?? process.env.NODE_ENV) && SCHEMA_ERROR_CODES.has(code) && error.message) {
    line += ` — ${error.message.slice(0, 200)} (ตรวจว่ารัน migration ครบหรือยัง)`;
  }
  log(line);
}
