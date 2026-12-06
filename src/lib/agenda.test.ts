import { describe, expect, it } from "vitest";
import {
  addBangkokDays,
  bangkokDayDiff,
  bangkokDayKey,
  buildAgenda,
  formatDayHeading,
  formatDueLabel,
  greetingFor,
  groupByDay,
  startOfBangkokDay,
  summaryText,
} from "@/lib/agenda";

// ช่วยเขียนเวลาไทย (UTC+7) เป็น ms: bkk("2026-12-10 18:00")
const bkk = (s: string) => Date.parse(`${s.replace(" ", "T")}:00+07:00`);
const iso = (s: string) => new Date(bkk(s)).toISOString();

type A = { id: string; due_at: string | null; status: "todo" | "done"; created_at: string | null; course_id: string | null; hidden?: boolean };
const a = (id: string, due: string | null, extra: Partial<A> = {}): A => ({
  id,
  due_at: due,
  status: "todo",
  created_at: null,
  course_id: null,
  ...extra,
});

describe("ขอบเขตวัน Asia/Bangkok", () => {
  it("startOfBangkokDay ใช้เที่ยงคืนไทย ไม่ใช่เที่ยงคืน UTC", () => {
    // 2026-12-31 23:59:59 ไทย = 16:59:59Z -> ยังเป็นวันที่ 31
    expect(startOfBangkokDay(bkk("2026-12-31 23:59") + 59_000)).toBe(bkk("2026-12-31 00:00"));
    // 2027-01-01 00:00 ไทย = 17:00Z ของวันที่ 31 ธ.ค. (UTC) -> เริ่มวันใหม่
    expect(startOfBangkokDay(bkk("2027-01-01 00:00"))).toBe(bkk("2027-01-01 00:00"));
    expect(new Date(bkk("2027-01-01 00:00")).toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("addBangkokDays ข้ามเดือน ข้ามปี และปีอธิกสุรทิน", () => {
    expect(addBangkokDays(bkk("2026-12-31 00:00"), 1)).toBe(bkk("2027-01-01 00:00"));
    expect(addBangkokDays(bkk("2026-01-31 00:00"), 1)).toBe(bkk("2026-02-01 00:00"));
    expect(addBangkokDays(bkk("2028-02-28 00:00"), 1)).toBe(bkk("2028-02-29 00:00"));
    expect(addBangkokDays(bkk("2026-02-28 00:00"), 1)).toBe(bkk("2026-03-01 00:00"));
    expect(addBangkokDays(bkk("2027-01-01 00:00"), -1)).toBe(bkk("2026-12-31 00:00"));
  });

  it("bangkokDayDiff / bangkokDayKey", () => {
    expect(bangkokDayDiff(bkk("2026-12-31 23:59"), bkk("2027-01-01 00:00"))).toBe(1);
    expect(bangkokDayDiff(bkk("2026-12-10 00:00"), bkk("2026-12-10 23:59"))).toBe(0);
    expect(bangkokDayDiff(bkk("2026-12-10 08:00"), bkk("2026-12-09 23:00"))).toBe(-1);
    // 18:00Z = 01:00 ไทยของวันถัดไป
    expect(bangkokDayKey(Date.parse("2026-12-10T18:00:00Z"))).toBe("2026-12-11");
    expect(bangkokDayKey(Date.parse("2026-12-10T16:59:00Z"))).toBe("2026-12-10");
  });
});

describe("ข้อความ", () => {
  const now = bkk("2026-12-10 10:00");

  it("formatDueLabel: วันนี้ / พรุ่งนี้ / ในสัปดาห์ / ไกลกว่านั้น / เลยกำหนด", () => {
    expect(formatDueLabel(bkk("2026-12-10 15:30"), now)).toBe("อีก 5 ชม.");
    expect(formatDueLabel(bkk("2026-12-10 10:40"), now)).toBe("อีก 40 นาที");
    expect(formatDueLabel(now + 30_000, now)).toBe("อีกไม่ถึง 1 นาที");
    expect(formatDueLabel(bkk("2026-12-11 23:59"), now)).toBe("พรุ่งนี้ 23:59");
    expect(formatDueLabel(bkk("2026-12-12 18:00"), now)).toBe("วันเสาร์ 18:00");
    expect(formatDueLabel(bkk("2026-12-20 23:59"), now)).toBe("20 ธ.ค. 23:59");
    expect(formatDueLabel(bkk("2026-12-10 08:00"), now)).toBe("เลยกำหนด 2 ชม.");
    expect(formatDueLabel(bkk("2026-12-08 10:00"), now)).toBe("เลยกำหนด 2 วัน");
  });

  it("เที่ยงคืน: 23:59 ยังเป็นวันนี้ แต่ 00:00 เป็นพรุ่งนี้", () => {
    expect(formatDueLabel(bkk("2026-12-10 23:59"), now)).toBe("อีก 13 ชม.");
    expect(formatDueLabel(bkk("2026-12-11 00:00"), now)).toBe("พรุ่งนี้ 00:00");
  });

  it("ข้ามปี: ใส่ปี พ.ศ. เมื่อคนละปี และ 'พรุ่งนี้' ข้ามปีได้", () => {
    const nye = bkk("2026-12-31 20:00");
    expect(formatDueLabel(bkk("2027-01-01 09:00"), nye)).toBe("พรุ่งนี้ 09:00");
    expect(formatDueLabel(bkk("2027-01-20 09:00"), nye)).toBe("20 ม.ค. 2570 09:00");
    expect(formatDayHeading(bkk("2027-01-02 00:00"), nye)).toBe("วันเสาร์ที่ 2 ม.ค. 2570");
    expect(formatDayHeading(bkk("2026-12-11 00:00"), now)).toBe("วันศุกร์ที่ 11 ธ.ค.");
  });

  it("greetingFor และ summaryText", () => {
    expect(greetingFor(bkk("2026-12-10 07:00"))).toBe("สวัสดีตอนเช้า");
    expect(greetingFor(bkk("2026-12-10 13:00"))).toBe("สวัสดีตอนบ่าย");
    expect(greetingFor(bkk("2026-12-10 18:00"))).toBe("สวัสดีตอนเย็น");
    expect(greetingFor(bkk("2026-12-10 23:30"))).toBe("สวัสดีตอนค่ำ");
    expect(greetingFor(bkk("2026-12-10 02:00"))).toBe("สวัสดีตอนค่ำ");
    expect(summaryText({ classesToday: 3, dueToday: 2, overdue: 0 })).toBe("วันนี้มี 3 คาบ, งานครบกำหนด 2 ชิ้น");
    expect(summaryText({ classesToday: 0, dueToday: 0, overdue: 1 })).toBe(
      "วันนี้ไม่มีคาบเรียน, ไม่มีงานครบกำหนดวันนี้, เลยกำหนด 1 ชิ้น",
    );
  });
});

describe("groupByDay", () => {
  it("จัดกลุ่มตามวันไทย (due_at เป็น UTC) เรียงวันและเวลา", () => {
    const now = bkk("2026-12-10 10:00");
    const items = [
      a("late", iso("2026-12-12 23:59")),
      a("early", iso("2026-12-12 08:00")),
      a("next", iso("2026-12-13 00:00")),
      a("none", null),
    ];
    const groups = groupByDay(items, now);
    expect(groups.map((g) => g.key)).toEqual(["2026-12-12", "2026-12-13"]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["early", "late"]);
    expect(groups[0].offset).toBe(2);
  });
});

describe("buildAgenda", () => {
  const now = bkk("2026-12-10 10:00");
  const slot = (id: string, day: number, start: string, end: string) => ({ id, day_of_week: day, start_time: start, end_time: end });
  // 2026-12-10 เป็นวันพฤหัสบดี (4)
  const slots = [slot("s2", 4, "13:00", "14:00"), slot("s1", 4, "08:30", "09:30"), slot("other", 5, "09:00", "10:00")];

  it("แยกกลุ่ม เลยกำหนด/วันนี้/พรุ่งนี้/7 วัน/ภายหลัง/ไม่มีกำหนด", () => {
    const list = [
      a("od-old", iso("2026-12-08 12:00")),
      a("od-today", iso("2026-12-10 09:00")), // เลยมาแล้วในวันเดียวกัน
      a("today-late", iso("2026-12-10 23:59")),
      a("tmr", iso("2026-12-11 00:00")),
      a("w2", iso("2026-12-12 12:00")),
      a("w7", iso("2026-12-17 23:59")),
      a("far", iso("2026-12-18 00:00")), // วันที่ 8 = ภายหลัง
      a("nodue", null),
      a("baddate", "ไม่ใช่วันที่"),
    ];
    const g = buildAgenda(list, slots, now);
    expect(g.overdue.map((i) => i.id)).toEqual(["od-old", "od-today"]);
    expect(g.today.assignments.map((i) => i.id)).toEqual(["today-late"]);
    expect(g.tomorrow.map((i) => i.id)).toEqual(["tmr"]);
    expect(g.week.map((d) => d.key)).toEqual(["2026-12-12", "2026-12-17"]);
    expect(g.later.map((i) => i.id)).toEqual(["far"]);
    expect(g.noDue.map((i) => i.id)).toEqual(["nodue", "baddate"]);
    expect(g.summary).toMatchObject({ classesToday: 2, dueToday: 1, overdue: 2, pendingWithDue: 7, pendingNoDue: 2 });
  });

  it("คาบวันนี้เรียงตามเวลาและบอกสถานะ", () => {
    const g = buildAgenda([], slots, bkk("2026-12-10 09:00"));
    expect(g.today.slots.map((s) => [s.id, s.phase])).toEqual([
      ["s1", "ongoing"],
      ["s2", "upcoming"],
    ]);
  });

  it("ข้ามเที่ยงคืนไทย: งาน 23:59 เป็นวันนี้ ส่วน 00:00 เป็นพรุ่งนี้ และ 17:00Z ไม่ใช่วันเดียวกับ UTC", () => {
    const g = buildAgenda([a("a", "2026-12-10T16:59:00Z"), a("b", "2026-12-10T17:00:00Z")], [], now);
    expect(g.today.assignments.map((i) => i.id)).toEqual(["a"]);
    expect(g.tomorrow.map((i) => i.id)).toEqual(["b"]);
  });

  it("ข้ามปี: 31 ธ.ค. -> 1 ม.ค. เป็นพรุ่งนี้ และ 7 วันข้างหน้าข้ามเดือนได้", () => {
    const nye = bkk("2026-12-31 20:00");
    const g = buildAgenda([a("jan1", iso("2027-01-01 08:00")), a("jan3", iso("2027-01-03 08:00")), a("jan7", iso("2027-01-07 23:59")), a("jan8", iso("2027-01-08 00:00"))], [], nye);
    expect(g.tomorrow.map((i) => i.id)).toEqual(["jan1"]);
    expect(g.week.map((d) => d.key)).toEqual(["2027-01-03", "2027-01-07"]);
    expect(g.later.map((i) => i.id)).toEqual(["jan8"]);
  });

  it("ซ่อนงานที่ส่งแล้ว/ซ่อนไว้เป็นค่าเริ่มต้น และแสดงที่ส่งแล้วเมื่อเปิดตัวกรอง", () => {
    const list = [
      a("done-today", iso("2026-12-10 18:00"), { status: "done" }),
      a("done-old", iso("2026-12-05 18:00"), { status: "done" }),
      a("done-ancient", iso("2026-10-01 18:00"), { status: "done" }),
      a("hidden", iso("2026-12-10 18:00"), { hidden: true }),
      a("todo", iso("2026-12-10 18:00")),
    ];
    const hiddenByDefault = buildAgenda(list, [], now);
    expect(hiddenByDefault.today.assignments.map((i) => i.id)).toEqual(["todo"]);
    expect(hiddenByDefault.recentDone).toEqual([]);

    const shown = buildAgenda(list, [], now, { showSubmitted: true });
    expect(shown.today.assignments.map((i) => i.id).sort()).toEqual(["done-today", "todo"]);
    expect(shown.recentDone.map((i) => i.id)).toEqual(["done-old"]); // เก่ากว่า 14 วันไม่แสดง
    expect(shown.summary.dueToday).toBe(1); // นับเฉพาะที่ยังไม่ส่ง
    expect(shown.overdue).toEqual([]); // งานที่ส่งแล้วไม่ถือว่าเลยกำหนด
  });

  it("ไม่มีงานเลย", () => {
    const g = buildAgenda([], [], now);
    expect(g.summary).toEqual({ classesToday: 0, dueToday: 0, overdue: 0, pendingWithDue: 0, pendingNoDue: 0 });
    expect(g.week).toEqual([]);
  });
});
