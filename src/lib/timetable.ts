import {
  getBangkokDayOfWeek,
  getBangkokMinutesOfDay,
  getZonedParts,
  timeToMinutes,
  zonedPartsToUtc,
} from "@/lib/datetime";

type TimeRange = { start_time: string; end_time: string };
type SlotLike = TimeRange & { id: string; day_of_week: number };

/** ช่วงเวลาซ้อนทับกันหรือไม่ (ชนขอบ เช่น 9:00–10:00 กับ 10:00–11:00 ถือว่าไม่ซ้อน) */
export function timesOverlap(a: TimeRange, b: TimeRange): boolean {
  const aStart = timeToMinutes(a.start_time);
  const aEnd = timeToMinutes(a.end_time);
  const bStart = timeToMinutes(b.start_time);
  const bEnd = timeToMinutes(b.end_time);
  if ([aStart, aEnd, bStart, bEnd].some(Number.isNaN)) return false;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * หาคาบเดิมในวันเดียวกันที่เวลาซ้อนกับคาบใหม่
 * `excludeId` ใช้ตอนแก้ไข เพื่อไม่ให้ชนกับตัวเอง
 */
export function findOverlappingSlot<T extends SlotLike>(
  candidate: TimeRange & { day_of_week: number },
  existing: readonly T[],
  excludeId?: string | null,
): T | undefined {
  return existing.find(
    (slot) =>
      slot.id !== excludeId &&
      slot.day_of_week === candidate.day_of_week &&
      timesOverlap(candidate, slot),
  );
}

export function sortSlotsByTime<T extends TimeRange>(slots: readonly T[]): T[] {
  return [...slots].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
}

export type SlotPhase = "upcoming" | "ongoing" | "finished";

/** คาบนี้ยังไม่เริ่ม / กำลังเรียน / จบแล้ว (เทียบกับเวลาปัจจุบันในวันเดียวกัน) */
export function getSlotPhase(slot: TimeRange, now: Date): SlotPhase {
  const minutes = getBangkokMinutesOfDay(now);
  if (minutes < timeToMinutes(slot.start_time)) return "upcoming";
  if (minutes < timeToMinutes(slot.end_time)) return "ongoing";
  return "finished";
}

/** คาบของวันนี้ (Asia/Bangkok) เรียงตามเวลาเริ่ม */
export function getTodaySlots<T extends SlotLike>(slots: readonly T[], now: Date): T[] {
  const today = getBangkokDayOfWeek(now);
  return sortSlotsByTime(slots.filter((slot) => slot.day_of_week === today));
}

export type NextClass<T> = {
  slot: T;
  startsAt: Date;
  /** 0 = วันนี้, 1 = พรุ่งนี้ ... */
  dayOffset: number;
};

/** เวลาเริ่มของคาบ (instant UTC) ในวันที่เลื่อนไป `dayOffset` วันจากวันนี้ (ตามปฏิทิน Asia/Bangkok) */
function slotStartUtc(slot: TimeRange, now: Date, dayOffset: number): Date {
  const today = getZonedParts(now);
  const target = new Date(Date.UTC(today.year, today.month - 1, today.day + dayOffset));
  const [hour, minute] = slot.start_time.split(":").map(Number);
  return zonedPartsToUtc({
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    day: target.getUTCDate(),
    hour,
    minute,
    second: 0,
  });
}

/** คาบถัดไปที่ "เริ่ม" หลังเวลาปัจจุบัน (มองไปข้างหน้าได้ถึง 7 วัน) — ไม่มีคืน null */
export function getNextClass<T extends SlotLike>(
  slots: readonly T[],
  now: Date,
): NextClass<T> | null {
  const today = getBangkokDayOfWeek(now);
  let best: NextClass<T> | null = null;

  for (let offset = 0; offset <= 7; offset++) {
    const dow = ((today - 1 + offset) % 7) + 1;
    for (const slot of slots) {
      if (slot.day_of_week !== dow || Number.isNaN(timeToMinutes(slot.start_time))) continue;
      const startsAt = slotStartUtc(slot, now, offset);
      if (startsAt.getTime() <= now.getTime()) continue;
      if (!best || startsAt.getTime() < best.startsAt.getTime()) {
        best = { slot, startsAt, dayOffset: offset };
      }
    }
    if (best) break; // วันที่ใกล้กว่าย่อมเริ่มก่อนวันที่ไกลกว่าเสมอ
  }
  return best;
}
