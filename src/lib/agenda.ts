/**
 * ตรรกะวันที่ของหน้า "วันนี้" — ฟังก์ชันล้วนทั้งหมด (รับเวลาปัจจุบันเป็น nowMs เสมอ ไม่เรียก Date.now())
 * - due_at ในฐานข้อมูลเป็น UTC แต่ "วัน" ทั้งหมดนับตามปฏิทิน Asia/Bangkok (เที่ยงคืนไทย ไม่ใช่เที่ยงคืน UTC)
 * - การเลื่อนวัน (พรุ่งนี้/ข้ามเดือน/ข้ามปี) ทำผ่านปฏิทินวันที่ ไม่ใช่บวก 24 ชม. ตรง ๆ
 */
import { sortAssignments } from "@/lib/assignments";
import { formatRemaining, HOUR_MS, MINUTE_MS } from "@/lib/countdown";
import { DAY_NAMES_TH, getZonedParts, zonedPartsToUtc } from "@/lib/datetime";
import { getSlotPhase, getTodaySlots, type SlotPhase } from "@/lib/timetable";
import type { Assignment, TimetableSlot } from "@/lib/types";

const DAY_MS = 24 * HOUR_MS;

export const MONTH_SHORT_TH = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
] as const;

/** จำนวนวันข้างหน้าที่แสดงเป็นกลุ่ม "7 วันข้างหน้า" (นับจากวันนี้ = 0 → วันที่ 2..7) */
export const WEEK_AHEAD_DAYS = 7;
/** งานที่ส่งแล้วและกำหนดส่งผ่านมาไม่เกินกี่วัน ถึงจะแสดงในกลุ่ม "ส่งแล้ว" */
export const RECENT_DONE_DAYS = 14;

// ---------------------------------------------------------------- ขอบเขตวัน (Asia/Bangkok)

/** instant (ms, UTC) ของเวลา 00:00 ตามปฏิทินไทย ของวันที่ ms ตกอยู่ */
export function startOfBangkokDay(ms: number): number {
  const p = getZonedParts(new Date(ms));
  return zonedPartsToUtc({ year: p.year, month: p.month, day: p.day, hour: 0, minute: 0, second: 0 }).getTime();
}

/** 00:00 (ไทย) ของวันที่เลื่อนจาก dayStartMs ไป n วันตามปฏิทิน (ข้ามเดือน/ข้ามปี/ปีอธิกสุรทินถูกต้อง) */
export function addBangkokDays(dayStartMs: number, n: number): number {
  const p = getZonedParts(new Date(dayStartMs));
  const shifted = new Date(Date.UTC(p.year, p.month - 1, p.day + n));
  return zonedPartsToUtc({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: 0,
    minute: 0,
    second: 0,
  }).getTime();
}

/** วันของ targetMs ห่างจากวันของ nowMs กี่วันตามปฏิทินไทย (0 = วันเดียวกัน, 1 = พรุ่งนี้, -1 = เมื่อวาน) */
export function bangkokDayDiff(nowMs: number, targetMs: number): number {
  const day = (ms: number) => {
    const p = getZonedParts(new Date(ms));
    return Date.UTC(p.year, p.month - 1, p.day) / DAY_MS;
  };
  return day(targetMs) - day(nowMs);
}

/** "2026-12-31" ตามปฏิทินไทย — ใช้เป็น key จัดกลุ่ม */
export function bangkokDayKey(ms: number): string {
  const p = getZonedParts(new Date(ms));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

// ---------------------------------------------------------------- ข้อความ

export function formatClock(ms: number): string {
  const p = getZonedParts(new Date(ms));
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** "11 ธ.ค." หรือ "2 ม.ค. 2570" (ใส่ปี พ.ศ. เมื่อคนละปีกับวันนี้) */
export function formatShortThaiDate(ms: number, nowMs: number): string {
  const p = getZonedParts(new Date(ms));
  const base = `${p.day} ${MONTH_SHORT_TH[p.month - 1]}`;
  return p.year === getZonedParts(new Date(nowMs)).year ? base : `${base} ${p.year + 543}`;
}

function weekdayName(ms: number): string {
  const p = getZonedParts(new Date(ms));
  const jsDay = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(); // 0 = อาทิตย์
  return DAY_NAMES_TH[jsDay === 0 ? 6 : jsDay - 1];
}

/** หัวข้อของวัน เช่น "วันศุกร์ที่ 11 ธ.ค." */
export function formatDayHeading(ms: number, nowMs: number): string {
  return `วัน${weekdayName(ms)}ที่ ${formatShortThaiDate(ms, nowMs)}`;
}

/**
 * ข้อความเวลาเหลือของงาน เช่น "อีก 5 ชม." / "อีก 40 นาที" / "พรุ่งนี้ 23:59" / "วันศุกร์ 18:00" / "20 ธ.ค. 23:59"
 * งานเลยกำหนด: "เลยกำหนด 2 วัน 3 ชม."
 */
export function formatDueLabel(dueMs: number, nowMs: number): string {
  const diff = dueMs - nowMs;
  if (diff < 0) return `เลยกำหนด ${formatRemaining(diff)}`;

  const offset = bangkokDayDiff(nowMs, dueMs);
  if (offset === 0) {
    if (diff < MINUTE_MS) return "อีกไม่ถึง 1 นาที";
    if (diff < HOUR_MS) return `อีก ${Math.floor(diff / MINUTE_MS)} นาที`;
    return `อีก ${Math.floor(diff / HOUR_MS)} ชม.`;
  }
  if (offset === 1) return `พรุ่งนี้ ${formatClock(dueMs)}`;
  if (offset <= WEEK_AHEAD_DAYS) return `วัน${weekdayName(dueMs)} ${formatClock(dueMs)}`;
  return `${formatShortThaiDate(dueMs, nowMs)} ${formatClock(dueMs)}`;
}

export function greetingFor(nowMs: number): string {
  const hour = getZonedParts(new Date(nowMs)).hour;
  if (hour >= 5 && hour < 12) return "สวัสดีตอนเช้า";
  if (hour >= 12 && hour < 17) return "สวัสดีตอนบ่าย";
  if (hour >= 17 && hour < 21) return "สวัสดีตอนเย็น";
  return "สวัสดีตอนค่ำ";
}

/** สรุปสั้น เช่น "วันนี้มี 3 คาบ, งานครบกำหนด 2 ชิ้น, เลยกำหนด 1 ชิ้น" */
export function summaryText(s: { classesToday: number; dueToday: number; overdue: number }): string {
  const parts = [
    s.classesToday > 0 ? `วันนี้มี ${s.classesToday} คาบ` : "วันนี้ไม่มีคาบเรียน",
    s.dueToday > 0 ? `งานครบกำหนด ${s.dueToday} ชิ้น` : "ไม่มีงานครบกำหนดวันนี้",
  ];
  if (s.overdue > 0) parts.push(`เลยกำหนด ${s.overdue} ชิ้น`);
  return parts.join(", ");
}

// ---------------------------------------------------------------- จัดกลุ่ม

type AgendaAssignment = Pick<Assignment, "id" | "due_at" | "status" | "created_at" | "course_id"> & { hidden?: boolean };

export type DayGroup<T> = {
  key: string; // "YYYY-MM-DD" (ไทย)
  dayStartMs: number;
  /** 0 = วันนี้, 1 = พรุ่งนี้, ... */
  offset: number;
  label: string;
  items: T[];
};

/** จัดกลุ่มงานตามวัน (ปฏิทินไทย) เรียงวันใกล้ → ไกล และเรียงงานในวันตามเวลา; งานที่ไม่มี/อ่านกำหนดส่งไม่ได้จะถูกข้าม */
export function groupByDay<T extends AgendaAssignment>(items: readonly T[], nowMs: number): DayGroup<T>[] {
  const groups = new Map<string, DayGroup<T>>();
  for (const item of sortAssignments(items)) {
    const due = item.due_at ? Date.parse(item.due_at) : NaN;
    if (Number.isNaN(due)) continue;
    const key = bangkokDayKey(due);
    let group = groups.get(key);
    if (!group) {
      const dayStartMs = startOfBangkokDay(due);
      group = { key, dayStartMs, offset: bangkokDayDiff(nowMs, due), label: formatDayHeading(dayStartMs, nowMs), items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()].sort((a, b) => a.dayStartMs - b.dayStartMs);
}

export type AgendaSlot<S> = S & { phase: SlotPhase };

export type Agenda<T, S> = {
  /** ยังไม่ส่งและเลยกำหนด — เก่าสุดก่อน */
  overdue: T[];
  today: { slots: AgendaSlot<S>[]; assignments: T[] };
  tomorrow: T[];
  /** วันที่ 2–7 นับจากวันนี้ จัดกลุ่มตามวัน */
  week: DayGroup<T>[];
  /** กำหนดส่งหลังจาก 7 วันข้างหน้า (แสดงแค่จำนวน) */
  later: T[];
  noDue: T[];
  /** ส่งแล้วย้อนหลัง (เฉพาะเมื่อเปิด "แสดงที่ส่งแล้ว") — ล่าสุดก่อน */
  recentDone: T[];
  summary: { classesToday: number; dueToday: number; overdue: number; /** งานค้างที่มีกำหนดส่ง (ทุกกลุ่ม) */ pendingWithDue: number; pendingNoDue: number };
};

/**
 * จัดงาน/คาบเป็นกลุ่มของหน้า "วันนี้" ณ เวลา nowMs
 * - งานที่ซ่อนไม่แสดงเสมอ; งานที่ส่งแล้ว (status = done รวมติ๊กในแอป) แสดงเมื่อ showSubmitted เท่านั้น
 * - งานที่ยังไม่ส่งและ due_at < now = เลยกำหนด (แม้เลยมาไม่กี่นาทีในวันเดียวกัน) ไม่ซ้ำในกลุ่มอื่น
 */
export function buildAgenda<T extends AgendaAssignment, S extends Pick<TimetableSlot, "id" | "day_of_week" | "start_time" | "end_time">>(
  assignments: readonly T[],
  slots: readonly S[],
  nowMs: number,
  options: { showSubmitted?: boolean } = {},
): Agenda<T, S> {
  const showSubmitted = options.showSubmitted ?? false;
  const todayStart = startOfBangkokDay(nowMs);
  const tomorrowStart = addBangkokDays(todayStart, 1);
  const dayAfterStart = addBangkokDays(todayStart, 2);
  const weekEnd = addBangkokDays(todayStart, WEEK_AHEAD_DAYS + 1); // ไม่รวมปลาย: วันที่ 2..7
  const recentDoneFrom = addBangkokDays(todayStart, -RECENT_DONE_DAYS);

  const overdue: T[] = [];
  const todayItems: T[] = [];
  const tomorrow: T[] = [];
  const weekItems: T[] = [];
  const later: T[] = [];
  const noDue: T[] = [];
  const recentDone: T[] = [];

  for (const a of assignments) {
    if (a.hidden === true) continue;
    const done = a.status === "done";
    if (done && !showSubmitted) continue;

    const due = a.due_at ? Date.parse(a.due_at) : NaN;
    if (Number.isNaN(due)) {
      noDue.push(a);
    } else if (!done && due < nowMs) {
      overdue.push(a);
    } else if (due < todayStart) {
      if (due >= recentDoneFrom) recentDone.push(a);
    } else if (due < tomorrowStart) {
      todayItems.push(a);
    } else if (due < dayAfterStart) {
      tomorrow.push(a);
    } else if (due < weekEnd) {
      weekItems.push(a);
    } else {
      later.push(a);
    }
  }

  const now = new Date(nowMs);
  const todaySlots = getTodaySlots(slots, now).map((slot) => ({ ...slot, phase: getSlotPhase(slot, now) }));
  const pending = (list: readonly T[]) => list.filter((a) => a.status !== "done").length;

  return {
    overdue: sortAssignments(overdue),
    today: { slots: todaySlots, assignments: sortAssignments(todayItems) },
    tomorrow: sortAssignments(tomorrow),
    week: groupByDay(weekItems, nowMs),
    later: sortAssignments(later),
    noDue: sortAssignments(noDue),
    recentDone: sortAssignments(recentDone).reverse(),
    summary: {
      classesToday: todaySlots.length,
      dueToday: pending(todayItems),
      overdue: overdue.length,
      pendingWithDue: overdue.length + pending(todayItems) + pending(tomorrow) + pending(weekItems) + pending(later),
      pendingNoDue: pending(noDue),
    },
  };
}
