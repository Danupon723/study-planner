import { describe, expect, it } from "vitest";
import { dayOffsetLabel, getClassStatus, type ClassSlot } from "@/lib/class-status";

// เวลาไทย (UTC+7) เป็น ms — ส่งเข้าเป็นพารามิเตอร์ ไม่ mock นาฬิกา
const bkk = (s: string) => Date.parse(`${s.replace(" ", "T")}${s.length === 16 ? ":00" : ""}+07:00`);
const slot = (id: string, day: number, start: string, end: string): ClassSlot => ({ id, day_of_week: day, start_time: start, end_time: end });

// 2026-12-10 = พฤหัสบดี (4), 12-11 = ศุกร์ (5), 12-12 = เสาร์ (6), 12-13 = อาทิตย์ (7), 12-14 = จันทร์ (1)
const THU = 4;

describe("กำลังเรียน", () => {
  const slots = [slot("a", THU, "09:00", "10:30")];

  it("คืนเวลาที่เหลือและความคืบหน้า", () => {
    const s = getClassStatus(slots, bkk("2026-12-10 09:45"));
    expect(s.kind).toBe("ongoing");
    if (s.kind !== "ongoing") return;
    expect(s.slot.id).toBe("a");
    expect(s.remainingMs).toBe(45 * 60_000);
    expect(s.progress).toBeCloseTo(45 / 90, 5);
    expect(s.startsAt).toBe(bkk("2026-12-10 09:00"));
    expect(s.endsAt).toBe(bkk("2026-12-10 10:30"));
    expect(s.alsoOngoing).toEqual([]);
  });

  it("เริ่มพอดี = กำลังเรียน (progress 0) และเวลาจบพอดี = จบแล้ว", () => {
    const atStart = getClassStatus(slots, bkk("2026-12-10 09:00"));
    expect(atStart.kind).toBe("ongoing");
    if (atStart.kind === "ongoing") expect(atStart.progress).toBe(0);
    expect(getClassStatus(slots, bkk("2026-12-10 10:30")).kind).toBe("next-day");
    expect(getClassStatus(slots, bkk("2026-12-10 08:59")).kind).toBe("next-today");
  });

  it("เวลาจบเท่ากับเวลาเริ่มคาบถัดไป: ที่รอยต่อเป็นคาบถัดไปทันที", () => {
    const back2back = [slot("a", THU, "09:00", "10:00"), slot("b", THU, "10:00", "11:00")];
    const before = getClassStatus(back2back, bkk("2026-12-10 09:59"));
    expect(before.kind === "ongoing" && before.slot.id).toBe("a");
    const at = getClassStatus(back2back, bkk("2026-12-10 10:00"));
    expect(at.kind === "ongoing" && at.slot.id).toBe("b");
    // ระหว่างคาบแรกยังไม่มีคาบ b ซ้อน
    expect(before.kind === "ongoing" && before.alsoOngoing).toEqual([]);
  });

  it("คาบที่เวลาซ้อนกัน: เลือกคาบที่เริ่มก่อนและรายงานคาบที่ซ้อน", () => {
    const overlap = [slot("late", THU, "10:00", "10:30"), slot("early", THU, "09:00", "11:00")];
    const s = getClassStatus(overlap, bkk("2026-12-10 10:15"));
    expect(s.kind).toBe("ongoing");
    if (s.kind !== "ongoing") return;
    expect(s.slot.id).toBe("early");
    expect(s.alsoOngoing.map((x) => x.id)).toEqual(["late"]);
    // พอคาบซ้อนจบ เหลือคาบเดียว
    const after = getClassStatus(overlap, bkk("2026-12-10 10:45"));
    expect(after.kind === "ongoing" && after.alsoOngoing).toEqual([]);
  });

  it("คาบที่เริ่ม 00:00 และจบ 23:59", () => {
    const edge = [slot("mid", THU, "00:00", "01:00"), slot("late", THU, "23:00", "23:59")];
    expect(getClassStatus(edge, bkk("2026-12-10 00:00")).kind).toBe("ongoing");
    expect(getClassStatus(edge, bkk("2026-12-10 00:00:00")).kind).toBe("ongoing");
    const lateOn = getClassStatus(edge, bkk("2026-12-10 23:58"));
    expect(lateOn.kind).toBe("ongoing");
    if (lateOn.kind === "ongoing") expect(lateOn.remainingMs).toBe(60_000);
    expect(getClassStatus(edge, bkk("2026-12-10 23:59")).kind).toBe("next-day");
  });
});

describe("คาบถัดไปวันนี้", () => {
  it("เลือกคาบที่เริ่มเร็วที่สุดที่ยังไม่เริ่ม และบอกเวลาที่เหลือก่อนเริ่ม", () => {
    const slots = [slot("c", THU, "15:00", "16:00"), slot("b", THU, "13:00", "14:00"), slot("past", THU, "08:00", "09:00")];
    const s = getClassStatus(slots, bkk("2026-12-10 10:50"));
    expect(s.kind).toBe("next-today");
    if (s.kind !== "next-today") return;
    expect(s.slot.id).toBe("b");
    expect(s.startsInMs).toBe(2 * 3_600_000 + 10 * 60_000);
  });

  it("คาบเดียวต่อวัน", () => {
    const s = getClassStatus([slot("only", THU, "13:00", "14:00")], bkk("2026-12-10 07:00"));
    expect(s.kind).toBe("next-today");
  });
});

describe("หมดคาบวันนี้ -> คาบแรกของวันถัดไปที่มีเรียน", () => {
  it("วันถัดไปมีเรียน = พรุ่งนี้ และบอกว่าวันนี้เรียนจบแล้ว", () => {
    const slots = [slot("t", THU, "09:00", "10:00"), slot("f2", 5, "11:00", "12:00"), slot("f1", 5, "08:30", "09:30")];
    const s = getClassStatus(slots, bkk("2026-12-10 17:00"));
    expect(s.kind).toBe("next-day");
    if (s.kind !== "next-day") return;
    expect(s.slot.id).toBe("f1");
    expect(s.dayOffset).toBe(1);
    expect(s.finishedToday).toBe(true);
    expect(s.startsAt).toBe(bkk("2026-12-11 08:30"));
    expect(s.startsInMs).toBe(bkk("2026-12-11 08:30") - bkk("2026-12-10 17:00"));
  });

  it("วันนี้ไม่มีเรียน: finishedToday = false", () => {
    const s = getClassStatus([slot("f", 5, "09:00", "10:00")], bkk("2026-12-10 12:00"));
    expect(s.kind === "next-day" && s.finishedToday).toBe(false);
  });

  it("ข้ามเสาร์-อาทิตย์ไปจันทร์", () => {
    const slots = [slot("mon", 1, "09:00", "10:00"), slot("fri", 5, "09:00", "10:00")];
    const s = getClassStatus(slots, bkk("2026-12-11 15:00")); // ศุกร์หลังเลิกเรียน
    expect(s.kind).toBe("next-day");
    if (s.kind !== "next-day") return;
    expect(s.slot.id).toBe("mon");
    expect(s.dayOffset).toBe(3);
    expect(s.startsAt).toBe(bkk("2026-12-14 09:00"));
  });

  it("สลับอาทิตย์ -> จันทร์ (วันอาทิตย์ 7 ตามด้วยจันทร์ 1)", () => {
    const slots = [slot("mon", 1, "08:00", "09:00")];
    const s = getClassStatus(slots, bkk("2026-12-13 20:00")); // อาทิตย์
    expect(s.kind === "next-day" && s.dayOffset).toBe(1);
    expect(s.kind === "next-day" && s.startsAt).toBe(bkk("2026-12-14 08:00"));
  });

  it("เวลา 23:59:30 ก่อนคาบ 00:00 ของวันถัดไป", () => {
    const slots = [slot("mon", 1, "00:00", "01:00")];
    const s = getClassStatus(slots, bkk("2026-12-13 23:59:30"));
    expect(s.kind).toBe("next-day");
    if (s.kind !== "next-day") return;
    expect(s.dayOffset).toBe(1);
    expect(s.startsInMs).toBe(30_000);
  });

  it("มีวันเดียวต่อสัปดาห์และคาบวันนี้จบแล้ว -> วันเดียวกันของสัปดาห์หน้า (offset 7)", () => {
    const s = getClassStatus([slot("thu", THU, "09:00", "10:00")], bkk("2026-12-10 12:00"));
    expect(s.kind).toBe("next-day");
    if (s.kind !== "next-day") return;
    expect(s.dayOffset).toBe(7);
    expect(s.startsAt).toBe(bkk("2026-12-17 09:00"));
    expect(s.finishedToday).toBe(true);
  });

  it("ข้ามปี: พฤหัสบดี 31 ธ.ค. -> ศุกร์ 1 ม.ค.", () => {
    const s = getClassStatus([slot("fri", 5, "09:00", "10:00")], bkk("2026-12-31 20:00"));
    expect(s.kind === "next-day" && s.startsAt).toBe(bkk("2027-01-01 09:00"));
  });

  it("ใช้วันปฏิทินไทย ไม่ใช่ UTC: 00:30 ไทย (17:30Z วันก่อน) ยังนับเป็นวันใหม่", () => {
    const slots = [slot("fri", 5, "09:00", "10:00")];
    const s = getClassStatus(slots, Date.parse("2026-12-10T17:30:00Z")); // = 2026-12-11 00:30 ไทย (ศุกร์)
    expect(s.kind).toBe("next-today");
  });
});

describe("ไม่มีตารางเรียน", () => {
  it("ไม่มีคาบเลย หรือมีแต่คาบที่เวลาไม่ถูกต้อง", () => {
    expect(getClassStatus([], bkk("2026-12-10 12:00")).kind).toBe("empty");
    const bad = [slot("x", THU, "abc", "10:00"), slot("y", THU, "10:00", "09:00"), slot("z", THU, "10:00", "10:00")];
    expect(getClassStatus(bad, bkk("2026-12-10 12:00")).kind).toBe("empty");
  });

  it("รับเวลาแบบมีวินาทีจากฐานข้อมูล (HH:mm:ss) ได้", () => {
    const s = getClassStatus([slot("a", THU, "09:00:00", "10:00:00")], bkk("2026-12-10 09:30"));
    expect(s.kind).toBe("ongoing");
  });
});

describe("dayOffsetLabel", () => {
  it("พรุ่งนี้ / ชื่อวัน / สัปดาห์หน้า", () => {
    expect(dayOffsetLabel(1, 5)).toBe("พรุ่งนี้");
    expect(dayOffsetLabel(3, 1)).toBe("วันจันทร์");
    expect(dayOffsetLabel(7, 4)).toBe("วันพฤหัสบดีหน้า");
  });
});
