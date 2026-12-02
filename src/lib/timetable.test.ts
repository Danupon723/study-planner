import { describe, expect, it } from "vitest";
import {
  findOverlappingSlot,
  getNextClass,
  getSlotPhase,
  getTodaySlots,
  timesOverlap,
} from "@/lib/timetable";

const t = (start: string, end: string) => ({ start_time: start, end_time: end });

describe("timesOverlap", () => {
  it("ซ้อนทับบางส่วน", () => {
    expect(timesOverlap(t("09:00", "10:30"), t("10:00", "11:00"))).toBe(true);
    expect(timesOverlap(t("10:00", "11:00"), t("09:00", "10:30"))).toBe(true);
  });
  it("อยู่ในช่วงอีกคาบทั้งหมด / คลุมทั้งคาบ", () => {
    expect(timesOverlap(t("09:00", "12:00"), t("10:00", "11:00"))).toBe(true);
    expect(timesOverlap(t("10:00", "11:00"), t("09:00", "12:00"))).toBe(true);
  });
  it("เวลาเดียวกันเป๊ะ", () => {
    expect(timesOverlap(t("09:00", "10:00"), t("09:00", "10:00"))).toBe(true);
  });
  it("ชนขอบ (จบ = เริ่ม) ไม่ถือว่าซ้อน", () => {
    expect(timesOverlap(t("09:00", "10:00"), t("10:00", "11:00"))).toBe(false);
    expect(timesOverlap(t("10:00", "11:00"), t("09:00", "10:00"))).toBe(false);
  });
  it("ห่างกัน", () => {
    expect(timesOverlap(t("08:00", "09:00"), t("13:00", "14:00"))).toBe(false);
  });
  it("รองรับรูปแบบ HH:mm:ss จากฐานข้อมูล", () => {
    expect(timesOverlap(t("09:00:00", "10:30:00"), t("10:00", "11:00"))).toBe(true);
  });
});

describe("findOverlappingSlot", () => {
  const existing = [
    { id: "a", day_of_week: 1, ...t("09:00", "10:00") },
    { id: "b", day_of_week: 1, ...t("13:00", "15:00") },
    { id: "c", day_of_week: 2, ...t("09:00", "10:00") },
  ];

  it("พบคาบที่ซ้อนในวันเดียวกัน", () => {
    expect(findOverlappingSlot({ day_of_week: 1, ...t("09:30", "11:00") }, existing)?.id).toBe("a");
  });
  it("วันต่างกันไม่ซ้อน", () => {
    expect(findOverlappingSlot({ day_of_week: 3, ...t("09:00", "10:00") }, existing)).toBeUndefined();
  });
  it("ไม่ซ้อน -> undefined", () => {
    expect(findOverlappingSlot({ day_of_week: 1, ...t("10:00", "13:00") }, existing)).toBeUndefined();
  });
  it("ตอนแก้ไข ไม่ชนกับตัวเอง", () => {
    expect(
      findOverlappingSlot({ day_of_week: 1, ...t("09:15", "09:45") }, existing, "a"),
    ).toBeUndefined();
  });
});

describe("getSlotPhase / getTodaySlots / getNextClass", () => {
  // 2026-12-07 เป็นวันจันทร์; 10:00 น. Bangkok = 03:00 UTC
  const mondayTen = new Date("2026-12-07T03:00:00Z");
  const slots = [
    { id: "late", course_id: "c1", day_of_week: 1, ...t("13:00", "14:00") },
    { id: "now", course_id: "c1", day_of_week: 1, ...t("09:30", "11:00") },
    { id: "done", course_id: "c1", day_of_week: 1, ...t("08:00", "09:00") },
    { id: "wed", course_id: "c2", day_of_week: 3, ...t("08:00", "09:00") },
  ];

  it("phase", () => {
    expect(getSlotPhase(t("13:00", "14:00"), mondayTen)).toBe("upcoming");
    expect(getSlotPhase(t("09:30", "11:00"), mondayTen)).toBe("ongoing");
    expect(getSlotPhase(t("08:00", "09:00"), mondayTen)).toBe("finished");
  });

  it("คาบวันนี้เรียงตามเวลาเริ่ม", () => {
    expect(getTodaySlots(slots, mondayTen).map((s) => s.id)).toEqual(["done", "now", "late"]);
  });

  it("คาบถัดไปในวันเดียวกัน ข้ามคาบที่เริ่มไปแล้ว", () => {
    const next = getNextClass(slots, mondayTen);
    expect(next?.slot.id).toBe("late");
    expect(next?.dayOffset).toBe(0);
    expect(next?.startsAt.toISOString()).toBe("2026-12-07T06:00:00.000Z");
  });

  it("หลังคาบสุดท้ายของวัน ไปวันถัดไปที่มีคาบ", () => {
    const evening = new Date("2026-12-07T12:00:00Z"); // 19:00 Bangkok
    const next = getNextClass(slots, evening);
    expect(next?.slot.id).toBe("wed");
    expect(next?.dayOffset).toBe(2);
    expect(next?.startsAt.toISOString()).toBe("2026-12-09T01:00:00.000Z");
  });

  it("วนข้ามสัปดาห์ (อาทิตย์ -> จันทร์หน้า)", () => {
    const only = [{ id: "m", course_id: "c", day_of_week: 1, ...t("08:00", "09:00") }];
    const sunday = new Date("2026-12-13T05:00:00Z"); // อาทิตย์ 12:00 Bangkok
    const next = getNextClass(only, sunday);
    expect(next?.dayOffset).toBe(1);
    expect(next?.startsAt.toISOString()).toBe("2026-12-14T01:00:00.000Z");
  });

  it("คาบเดียวที่เริ่มไปแล้ววันนี้ -> สัปดาห์หน้า (offset 7)", () => {
    const only = [{ id: "m", course_id: "c", day_of_week: 1, ...t("08:00", "09:00") }];
    const next = getNextClass(only, mondayTen);
    expect(next?.dayOffset).toBe(7);
    expect(next?.startsAt.toISOString()).toBe("2026-12-14T01:00:00.000Z");
  });

  it("ไม่มีคาบเลย -> null", () => {
    expect(getNextClass([], mondayTen)).toBeNull();
  });

  it("ใช้วันตามเวลา Bangkok ไม่ใช่ UTC", () => {
    // 22:00 UTC วันอาทิตย์ = 05:00 วันจันทร์ ใน Bangkok -> คาบจันทร์ 08:00 คือ "วันนี้"
    const only = [{ id: "m", course_id: "c", day_of_week: 1, ...t("08:00", "09:00") }];
    const next = getNextClass(only, new Date("2026-12-06T22:00:00Z"));
    expect(next?.dayOffset).toBe(0);
    expect(next?.startsAt.toISOString()).toBe("2026-12-07T01:00:00.000Z");
  });
});
