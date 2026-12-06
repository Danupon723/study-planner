import { describe, expect, it } from "vitest";
import { classroomDueToUtcIso, mapSubmissionState, sanitizeGoogleLink } from "@/lib/classroom/mapping";

describe("classroomDueToUtcIso", () => {
  const date = { year: 2026, month: 12, day: 5 };

  it("มี dueDate + dueTime -> ตามเวลา UTC ที่ Google ให้มา", () => {
    expect(classroomDueToUtcIso(date, { hours: 16, minutes: 59 })).toBe("2026-12-05T16:59:00.000Z");
  });

  it("dueTime ที่ละฟิลด์ที่เป็น 0 ไว้ (เช่น {}) = 00:00 UTC ไม่ใช่ 'ไม่มีเวลา'", () => {
    expect(classroomDueToUtcIso(date, {})).toBe("2026-12-05T00:00:00.000Z");
    expect(classroomDueToUtcIso(date, { minutes: 30 })).toBe("2026-12-05T00:30:00.000Z");
  });

  it("มี dueDate แต่ไม่มี dueTime -> 23:59 เวลา Asia/Bangkok ของวันนั้น (= 16:59 UTC)", () => {
    expect(classroomDueToUtcIso(date, undefined)).toBe("2026-12-05T16:59:00.000Z");
  });

  it("ไม่มี dueDate -> null (แม้มี dueTime)", () => {
    expect(classroomDueToUtcIso(undefined, undefined)).toBeNull();
    expect(classroomDueToUtcIso(undefined, { hours: 10 })).toBeNull();
  });

  it("วันที่ที่ไม่มีจริง -> null", () => {
    expect(classroomDueToUtcIso({ year: 2026, month: 2, day: 30 }, undefined)).toBeNull();
  });

  it("ข้ามปีได้ถูกต้อง", () => {
    expect(classroomDueToUtcIso({ year: 2026, month: 12, day: 31 }, { hours: 20 })).toBe(
      "2026-12-31T20:00:00.000Z",
    );
  });
});

describe("mapSubmissionState", () => {
  it.each([
    ["NEW", "todo"],
    ["CREATED", "todo"],
    ["RECLAIMED_BY_STUDENT", "todo"],
    ["TURNED_IN", "done"],
    ["RETURNED", "done"],
    ["STUDENT_EDITED_AFTER_TURN_IN", "done"],
    ["SOMETHING_NEW", "todo"],
    [undefined, "todo"],
  ] as const)("%s -> %s", (state, expected) => {
    expect(mapSubmissionState(state)).toBe(expected);
  });
});

describe("sanitizeGoogleLink", () => {
  it("รับ https ในโดเมน google.com", () => {
    expect(sanitizeGoogleLink("https://classroom.google.com/c/abc/a/def")).toBe(
      "https://classroom.google.com/c/abc/a/def",
    );
    expect(sanitizeGoogleLink("https://google.com/x")).toBe("https://google.com/x");
  });

  it.each([
    "http://classroom.google.com/c/abc", // ไม่ใช่ https
    "https://evil.com/classroom.google.com",
    "https://classroom.google.com.evil.com/x",
    "https://notgoogle.com/x",
    "https://evilgoogle.com/x",
    "https://user:pass@classroom.google.com/x",
    "javascript:alert(1)",
    "data:text/html,<script>1</script>",
    "//classroom.google.com/x",
    "ไม่ใช่ url",
    "",
  ])("ทิ้งลิงก์ %s", (link) => {
    expect(sanitizeGoogleLink(link)).toBeNull();
  });

  it("undefined -> null", () => {
    expect(sanitizeGoogleLink(undefined)).toBeNull();
  });
});
