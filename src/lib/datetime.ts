/**
 * โมดูลกลางสำหรับวัน/เวลาทั้งหมดของแอป
 * - ฐานข้อมูลเก็บเป็น UTC (timestamptz) ส่วนคาบเรียนเก็บเป็นเวลาท้องถิ่นแบบ `time`
 * - แสดงผลและรับค่าจากผู้ใช้เป็น Asia/Bangkok เสมอ (ไม่ขึ้นกับเขตเวลาของเบราว์เซอร์/เซิร์ฟเวอร์)
 * ห้ามแปลงเขตเวลาที่อื่นนอกจากไฟล์นี้
 */

/** เขตเวลาหลักของแอป — ใช้ทุกครั้งที่แสดงวัน/เวลา */
export const APP_TIME_ZONE = "Asia/Bangkok";
export const APP_LOCALE = "th-TH";

export const DAY_NAMES_TH = [
  "จันทร์",
  "อังคาร",
  "พุธ",
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
  "อาทิตย์",
] as const;

/** ชื่อวันภาษาไทยจาก day_of_week (1 = จันทร์ ... 7 = อาทิตย์) */
export function dayNameTh(dayOfWeek: number): string {
  return DAY_NAMES_TH[dayOfWeek - 1] ?? "";
}

export type ZonedParts = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** แยกส่วนวัน/เวลาของ instant หนึ่งตามเขตเวลา Asia/Bangkok */
export function getZonedParts(date: Date): ZonedParts {
  const out: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = Number(part.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  };
}

function partsAsUtcMs(p: ZonedParts): number {
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** แปลงเวลาท้องถิ่น (Asia/Bangkok) เป็น instant (UTC) */
export function zonedPartsToUtc(parts: ZonedParts): Date {
  const asUtc = partsAsUtcMs(parts);
  const offsetAt = (ms: number) => partsAsUtcMs(getZonedParts(new Date(ms))) - ms;
  let guess = asUtc - offsetAt(asUtc);
  guess = asUtc - offsetAt(guess); // รอบสอง กันกรณีขอบเขต offset เปลี่ยน
  return new Date(guess);
}

/** 1 = จันทร์ ... 7 = อาทิตย์ (ตามวันในเขตเวลา Asia/Bangkok) */
export function getBangkokDayOfWeek(date: Date): number {
  const { year, month, day } = getZonedParts(date);
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 = อาทิตย์
  return jsDay === 0 ? 7 : jsDay;
}

/** นาทีนับจากเที่ยงคืนของวันนั้น (เวลา Asia/Bangkok) */
export function getBangkokMinutesOfDay(date: Date): number {
  const { hour, minute } = getZonedParts(date);
  return hour * 60 + minute;
}

// ---------------------------------------------------------------- คาบเรียน (time)

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/;

/** "08:30" หรือ "08:30:00" -> "08:30"; ไม่ถูกต้องคืน null */
export function normalizeTime(value: string): string | null {
  const m = TIME_RE.exec(value.trim());
  return m ? `${m[1]}:${m[2]}` : null;
}

/** "08:30" -> 510 (นาทีนับจากเที่ยงคืน); ไม่ถูกต้องคืน NaN */
export function timeToMinutes(value: string): number {
  const normalized = normalizeTime(value);
  if (!normalized) return NaN;
  const [h, m] = normalized.split(":").map(Number);
  return h * 60 + m;
}

// ---------------------------------------------------------------- datetime-local <-> UTC

const LOCAL_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * ค่าจาก <input type="datetime-local"> (เวลา Asia/Bangkok) -> ISO string แบบ UTC
 * ไม่ถูกต้อง (รูปแบบผิด / วันที่ไม่มีจริง เช่น 30 ก.พ.) คืน null
 */
export function localInputToUtcIso(value: string): string | null {
  const m = LOCAL_INPUT_RE.exec(value.trim());
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1).map(Number);
  const parts: ZonedParts = { year, month, day, hour, minute, second: 0 };

  // ตรวจว่าเป็นวันที่จริง (Date.UTC จะ roll over เช่น 31 ก.พ. -> 3 มี.ค.)
  const check = new Date(partsAsUtcMs(parts));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    return null;
  }
  return zonedPartsToUtc(parts).toISOString();
}

/** ISO/UTC -> ค่าสำหรับ <input type="datetime-local"> เป็นเวลา Asia/Bangkok ("YYYY-MM-DDTHH:mm") */
export function utcToLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = getZonedParts(date);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// ---------------------------------------------------------------- แสดงผล

const fullDateFormatter = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** เช่น "วันอาทิตย์ที่ 29 พฤศจิกายน 2569" */
export function formatThaiFullDate(date: Date): string {
  return fullDateFormatter.format(date);
}

/** เช่น "2 ธ.ค. 2569 14:30" (เวลา Asia/Bangkok) */
export function formatThaiDateTime(date: Date): string {
  return dateTimeFormatter.format(date);
}
