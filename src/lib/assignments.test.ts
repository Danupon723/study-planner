import { describe, expect, it } from "vitest";
import {
  filterAssignments,
  getDueDay,
  getDueState,
  getUpcomingAssignments,
  sortAssignments,
} from "@/lib/assignments";
import { DAY_MS, HOUR_MS } from "@/lib/countdown";
import type { Assignment } from "@/lib/types";

const NOW = Date.parse("2026-12-02T05:00:00Z");
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

function make(id: string, over: Partial<Assignment> = {}): Assignment {
  return {
    id,
    course_id: null,
    title: id,
    description: null,
    due_at: null,
    status: "todo",
    created_at: "2026-11-01T00:00:00Z",
    ...over,
  };
}

describe("getDueState", () => {
  it("เกินกำหนด / ใกล้ครบ / ปกติ / ไม่มีกำหนด / ส่งแล้ว", () => {
    expect(getDueState(make("a", { due_at: iso(-HOUR_MS) }), NOW)).toBe("overdue");
    expect(getDueState(make("a", { due_at: iso(23 * HOUR_MS) }), NOW)).toBe("soon");
    expect(getDueState(make("a", { due_at: iso(24 * HOUR_MS) }), NOW)).toBe("soon");
    expect(getDueState(make("a", { due_at: iso(25 * HOUR_MS) }), NOW)).toBe("normal");
    expect(getDueState(make("a"), NOW)).toBe("none");
    expect(getDueState(make("a", { due_at: iso(-DAY_MS), status: "done" }), NOW)).toBe("done");
  });
});

describe("sortAssignments", () => {
  it("เรียงตามกำหนดส่ง งานไม่มีกำหนดอยู่ท้ายสุด", () => {
    const list = [
      make("none"),
      make("far", { due_at: iso(5 * DAY_MS) }),
      make("past", { due_at: iso(-DAY_MS) }),
      make("near", { due_at: iso(HOUR_MS) }),
    ];
    expect(sortAssignments(list).map((a) => a.id)).toEqual(["past", "near", "far", "none"]);
  });

  it("เสมอกันเรียงตามวันที่สร้าง และไม่แก้ array เดิม", () => {
    const list = [
      make("later", { created_at: "2026-11-10T00:00:00Z" }),
      make("earlier", { created_at: "2026-11-02T00:00:00Z" }),
    ];
    expect(sortAssignments(list).map((a) => a.id)).toEqual(["earlier", "later"]);
    expect(list[0].id).toBe("later");
  });
});

describe("filterAssignments", () => {
  const list = [
    make("todo-soon", { due_at: iso(HOUR_MS), course_id: "c1" }),
    make("overdue", { due_at: iso(-HOUR_MS), course_id: "c2" }),
    make("done-past", { due_at: iso(-DAY_MS), status: "done", course_id: "c1" }),
    make("nocourse", { due_at: iso(3 * DAY_MS) }),
  ];
  const ids = (xs: Assignment[]) => xs.map((a) => a.id);

  it("ยังไม่ส่ง", () => {
    expect(ids(filterAssignments(list, { status: "todo", course: "all" }, NOW))).toEqual([
      "todo-soon",
      "overdue",
      "nocourse",
    ]);
  });
  it("ส่งแล้ว", () => {
    expect(ids(filterAssignments(list, { status: "done", course: "all" }, NOW))).toEqual(["done-past"]);
  });
  it("เกินกำหนด ไม่นับงานที่ส่งแล้ว", () => {
    expect(ids(filterAssignments(list, { status: "overdue", course: "all" }, NOW))).toEqual(["overdue"]);
  });
  it("ตามวิชา และงานที่ไม่มีวิชา", () => {
    expect(ids(filterAssignments(list, { status: "all", course: "c1" }, NOW))).toEqual([
      "todo-soon",
      "done-past",
    ]);
    expect(ids(filterAssignments(list, { status: "all", course: "none" }, NOW))).toEqual(["nocourse"]);
  });
  it("รวมตัวกรองสถานะกับวิชา", () => {
    expect(ids(filterAssignments(list, { status: "todo", course: "c1" }, NOW))).toEqual(["todo-soon"]);
  });
});

describe("getUpcomingAssignments", () => {
  it("เฉพาะงานที่ยังไม่ส่งและมีกำหนดส่ง จำกัด 5 อันดับแรก", () => {
    const list = [
      make("nodue"),
      make("done", { due_at: iso(HOUR_MS), status: "done" }),
      ...[6, 1, 5, 2, 4, 3, 7].map((d) => make(`d${d}`, { due_at: iso(d * DAY_MS) })),
    ];
    expect(getUpcomingAssignments(list).map((a) => a.id)).toEqual(["d1", "d2", "d3", "d4", "d5"]);
  });
});

describe("getDueDay", () => {
  it("วันนี้/พรุ่งนี้ตามเขตเวลา Asia/Bangkok", () => {
    // NOW = 12:00 น. ของ 2 ธ.ค. เวลาไทย
    expect(getDueDay(make("a", { due_at: "2026-12-02T16:59:00Z" }), NOW)).toBe("today"); // 23:59 น.
    expect(getDueDay(make("a", { due_at: "2026-12-02T17:00:00Z" }), NOW)).toBe("tomorrow"); // 00:00 น. วันถัดไป
    expect(getDueDay(make("a", { due_at: "2026-12-04T05:00:00Z" }), NOW)).toBeNull();
    expect(getDueDay(make("a", { due_at: "2026-12-02T16:59:00Z", status: "done" }), NOW)).toBeNull();
    expect(getDueDay(make("a"), NOW)).toBeNull();
  });
});
