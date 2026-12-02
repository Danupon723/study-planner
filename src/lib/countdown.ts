export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** ช่วงเวลาที่ถือว่า "ใกล้ครบกำหนด" */
export const DUE_SOON_MS = DAY_MS;

/**
 * แปลงช่วงเวลา (ms, ใช้ค่าสัมบูรณ์) เป็นข้อความไทย โดยปัดลงเป็นนาที
 * เช่น "2 วัน 3 ชม." / "5 ชม. 20 นาที" / "12 นาที" / "ไม่ถึง 1 นาที"
 */
export function formatRemaining(ms: number): string {
  const totalMinutes = Math.floor(Math.abs(ms) / MINUTE_MS);
  if (totalMinutes < 1) return "ไม่ถึง 1 นาที";

  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return hours > 0 ? `${days} วัน ${hours} ชม.` : `${days} วัน`;
  if (hours > 0) return minutes > 0 ? `${hours} ชม. ${minutes} นาที` : `${hours} ชม.`;
  return `${minutes} นาที`;
}

function withPrefix(prefix: string, duration: string): string {
  // "เหลือ 2 วัน" แต่ "เหลือไม่ถึง 1 นาที"
  return duration.startsWith("ไม่") ? `${prefix}${duration}` : `${prefix} ${duration}`;
}

/** ข้อความนับถอยหลังกำหนดส่ง: "เหลือ 2 วัน 3 ชม." หรือ "เกินกำหนด 1 วัน" */
export function formatDueCountdown(dueMs: number, nowMs: number): string {
  const diff = dueMs - nowMs;
  return withPrefix(diff < 0 ? "เกินกำหนด" : "เหลือ", formatRemaining(diff));
}

/** ข้อความนับถอยหลังก่อนคาบเริ่ม: "อีก 2 ชม. 10 นาที" (ถ้าเริ่มแล้วคืน "เริ่มแล้ว") */
export function formatStartsIn(startMs: number, nowMs: number): string {
  const diff = startMs - nowMs;
  if (diff <= 0) return "เริ่มแล้ว";
  return withPrefix("อีก", formatRemaining(diff));
}
