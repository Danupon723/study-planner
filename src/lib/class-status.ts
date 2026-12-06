/**
 * สถานะ "กำลังเรียน / คาบถัดไป" จากตารางเรียน — ฟังก์ชันล้วน รับเวลาปัจจุบันเป็น nowMs (ไม่เรียก Date.now())
 * - day_of_week: 1 = จันทร์ ... 7 = อาทิตย์ (ตามวันปฏิทิน Asia/Bangkok)
 * - start_time/end_time เป็นเวลาท้องถิ่นไทยแบบ "HH:mm" และเวลาจบต้องมากกว่าเวลาเริ่มในวันเดียวกัน (ไม่มีคาบข้ามเที่ยงคืน)
 * - คาบ "กำลังเรียน" เมื่อ start <= now < end: ที่เวลาจบพอดีคาบนั้นจบแล้ว และคาบที่เริ่มพอดีเวลานั้นถือว่าเริ่มแล้ว
 */
import { startOfBangkokDay, addBangkokDays } from "@/lib/agenda";
import { MINUTE_MS } from "@/lib/countdown";
import { DAY_NAMES_TH, getBangkokDayOfWeek, timeToMinutes } from "@/lib/datetime";
import type { TimetableSlot } from "@/lib/types";

/** ข้อมูลคาบขั้นต่ำที่ต้องใช้ (TimetableSlot ใช้ได้โดยตรง) */
export type ClassSlot = Pick<TimetableSlot, "id" | "day_of_week" | "start_time" | "end_time">;

type Timed<S> = { slot: S; startsAt: number; endsAt: number };

export type ClassStatus<S extends ClassSlot> =
  | {
      kind: "ongoing";
      slot: S;
      startsAt: number;
      endsAt: number;
      remainingMs: number;
      /** 0..1 */
      progress: number;
      /** คาบอื่นที่กำลังเรียนซ้อนกันอยู่ด้วย (เวลาชนกัน) */
      alsoOngoing: S[];
    }
  | { kind: "next-today"; slot: S; startsAt: number; startsInMs: number }
  | {
      kind: "next-day";
      slot: S;
      startsAt: number;
      startsInMs: number;
      /** 1 = พรุ่งนี้ ... 7 = วันเดียวกันของสัปดาห์หน้า */
      dayOffset: number;
      /** วันนี้มีคาบเรียนแต่จบหมดแล้ว (false = วันนี้ไม่มีเรียน) */
      finishedToday: boolean;
    }
  | { kind: "empty" };

function compareTimed<S extends ClassSlot>(a: Timed<S>, b: Timed<S>): number {
  return a.startsAt - b.startsAt || a.endsAt - b.endsAt || a.slot.id.localeCompare(b.slot.id);
}

/** คาบของวันที่ dayStartMs (00:00 ไทย) ที่เวลาอ่านได้และจบหลังเริ่ม */
function timedSlotsOfDay<S extends ClassSlot>(slots: readonly S[], dayOfWeek: number, dayStartMs: number): Timed<S>[] {
  const out: Timed<S>[] = [];
  for (const slot of slots) {
    if (slot.day_of_week !== dayOfWeek) continue;
    const start = timeToMinutes(slot.start_time);
    const end = timeToMinutes(slot.end_time);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) continue;
    out.push({ slot, startsAt: dayStartMs + start * MINUTE_MS, endsAt: dayStartMs + end * MINUTE_MS });
  }
  return out.sort(compareTimed);
}

export function getClassStatus<S extends ClassSlot>(slots: readonly S[], nowMs: number): ClassStatus<S> {
  const todayStart = startOfBangkokDay(nowMs);
  const todayDow = getBangkokDayOfWeek(new Date(nowMs));
  const today = timedSlotsOfDay(slots, todayDow, todayStart);

  // 1) กำลังเรียน — ถ้าเวลาชนกัน เลือกคาบที่เริ่มก่อน และบอกคาบอื่นที่ซ้อนใน alsoOngoing
  const ongoing = today.filter((t) => t.startsAt <= nowMs && nowMs < t.endsAt);
  if (ongoing.length > 0) {
    const [primary, ...rest] = ongoing;
    return {
      kind: "ongoing",
      slot: primary.slot,
      startsAt: primary.startsAt,
      endsAt: primary.endsAt,
      remainingMs: primary.endsAt - nowMs,
      progress: Math.min(1, Math.max(0, (nowMs - primary.startsAt) / (primary.endsAt - primary.startsAt))),
      alsoOngoing: rest.map((t) => t.slot),
    };
  }

  // 2) คาบถัดไปวันนี้
  const upcoming = today.find((t) => t.startsAt > nowMs);
  if (upcoming) {
    return { kind: "next-today", slot: upcoming.slot, startsAt: upcoming.startsAt, startsInMs: upcoming.startsAt - nowMs };
  }

  // 3) หมดคาบวันนี้ (หรือวันนี้ไม่มีเรียน) — หาคาบแรกของวันถัดไปที่มีเรียน ข้ามวันว่าง/เสาร์-อาทิตย์/ข้ามสัปดาห์ได้
  //    มองได้ถึง 7 วัน (วันเดียวกันของสัปดาห์หน้า) ซึ่งครอบคลุมทุกกรณีที่มีคาบอย่างน้อยหนึ่งคาบ
  for (let offset = 1; offset <= 7; offset++) {
    const dayStart = addBangkokDays(todayStart, offset);
    const dow = ((todayDow - 1 + offset) % 7) + 1;
    const first = timedSlotsOfDay(slots, dow, dayStart)[0];
    if (first) {
      return {
        kind: "next-day",
        slot: first.slot,
        startsAt: first.startsAt,
        startsInMs: first.startsAt - nowMs,
        dayOffset: offset,
        finishedToday: today.length > 0,
      };
    }
  }

  return { kind: "empty" };
}

/** "พรุ่งนี้" / "วันศุกร์" / "วันพฤหัสบดีหน้า" (offset 7 = วันเดียวกันของสัปดาห์หน้า) */
export function dayOffsetLabel(dayOffset: number, dayOfWeek: number): string {
  if (dayOffset === 1) return "พรุ่งนี้";
  const name = `วัน${DAY_NAMES_TH[dayOfWeek - 1] ?? ""}`;
  return dayOffset >= 7 ? `${name}หน้า` : name;
}
