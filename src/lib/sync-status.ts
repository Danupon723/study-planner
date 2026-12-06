/** สถานะการซิงก์ Classroom จากเวลาซิงก์ล่าสุด (ฟังก์ชันล้วน ทดสอบได้) */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** เตือนเมื่อเกิน 6 วัน เพราะสิทธิ์ Google ของแอปในโหมดทดสอบหมดอายุใน 7 วัน */
export const STALE_AFTER_MS = 6 * DAY;
export const EXPIRES_AFTER_MS = 7 * DAY;

export type SyncState = "never" | "fresh" | "stale" | "expired";

export type SyncStatus = {
  state: SyncState;
  /** เช่น "3 ชั่วโมงที่แล้ว" (ว่างเมื่อยังไม่เคยซิงก์) */
  ago: string;
};

export function formatAgo(elapsedMs: number): string {
  if (elapsedMs < MINUTE) return "เมื่อสักครู่";
  if (elapsedMs < HOUR) return `${Math.floor(elapsedMs / MINUTE)} นาทีที่แล้ว`;
  if (elapsedMs < DAY) return `${Math.floor(elapsedMs / HOUR)} ชั่วโมงที่แล้ว`;
  return `${Math.floor(elapsedMs / DAY)} วันที่แล้ว`;
}

export function getSyncStatus(lastSyncedAt: string | null, now: number): SyncStatus {
  const last = lastSyncedAt ? Date.parse(lastSyncedAt) : NaN;
  if (!Number.isFinite(last)) return { state: "never", ago: "" };
  const elapsed = Math.max(0, now - last); // นาฬิกาเครื่องเร็วกว่า server เล็กน้อยไม่ควรติดลบ
  const state: SyncState = elapsed >= EXPIRES_AFTER_MS ? "expired" : elapsed > STALE_AFTER_MS ? "stale" : "fresh";
  return { state, ago: formatAgo(elapsed) };
}
