import { describe, expect, it } from "vitest";
import {
  assignmentSchema,
  assignmentStatusSchema,
  courseSchema,
  fieldErrorsFrom,
  slotSchema,
} from "@/lib/validation";

const UUID = "123e4567-e89b-42d3-a456-426614174000";

describe("courseSchema", () => {
  it("รับข้อมูลถูกต้องและแปลงช่องว่างเป็น null", () => {
    const r = courseSchema.parse({ name: "  คณิตศาสตร์ ", teacher: "", room: "  ", color: "" });
    expect(r).toEqual({ id: undefined, name: "คณิตศาสตร์", teacher: null, room: null, color: null });
  });

  it("ต้องมีชื่อวิชา", () => {
    const r = courseSchema.safeParse({ name: "   " });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrorsFrom(r.error).name).toBe("กรุณากรอกชื่อวิชา");
  });

  it("ไม่รับชื่อที่ยาวเกิน และสีนอกรายการ", () => {
    const r = courseSchema.safeParse({ name: "ก".repeat(101), color: "#123456" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = fieldErrorsFrom(r.error);
      expect(errors.name).toContain("ไม่เกิน 100");
      expect(errors.color).toBe("สีที่เลือกไม่ถูกต้อง");
    }
  });

  it("ค่า null จาก FormData ถือเป็นว่าง", () => {
    const r = courseSchema.safeParse({ name: "ฟิสิกส์", teacher: null, room: null, color: null });
    expect(r.success).toBe(true);
  });

  it("id ต้องเป็น uuid ถ้าระบุ", () => {
    expect(courseSchema.safeParse({ id: "abc", name: "x" }).success).toBe(false);
    expect(courseSchema.safeParse({ id: UUID, name: "x" }).success).toBe(true);
  });
});

describe("slotSchema", () => {
  const valid = {
    course_id: UUID,
    day_of_week: "2",
    start_time: "09:00",
    end_time: "10:30",
    room: "",
  };

  it("รับข้อมูลถูกต้อง แปลงวันเป็นตัวเลข", () => {
    const r = slotSchema.parse(valid);
    expect(r.day_of_week).toBe(2);
    expect(r.start_time).toBe("09:00");
    expect(r.room).toBeNull();
  });

  it("เวลาสิ้นสุดต้องหลังเวลาเริ่ม", () => {
    for (const end_time of ["09:00", "08:00"]) {
      const r = slotSchema.safeParse({ ...valid, end_time });
      expect(r.success).toBe(false);
      if (!r.success) expect(fieldErrorsFrom(r.error).end_time).toBe("เวลาสิ้นสุดต้องหลังเวลาเริ่ม");
    }
  });

  it("วันต้องอยู่ระหว่าง 1-7", () => {
    expect(slotSchema.safeParse({ ...valid, day_of_week: "0" }).success).toBe(false);
    expect(slotSchema.safeParse({ ...valid, day_of_week: "8" }).success).toBe(false);
    expect(slotSchema.safeParse({ ...valid, day_of_week: "" }).success).toBe(false);
    expect(slotSchema.safeParse({ ...valid, day_of_week: "7" }).success).toBe(true);
  });

  it("ต้องเลือกวิชาและระบุเวลา", () => {
    const r = slotSchema.safeParse({ day_of_week: "1" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = fieldErrorsFrom(r.error);
      expect(errors.course_id).toBe("กรุณาเลือกวิชา");
      expect(errors.start_time).toBe("กรุณาระบุเวลาเริ่ม");
      expect(errors.end_time).toBe("กรุณาระบุเวลาสิ้นสุด");
    }
  });

  it("เวลารูปแบบผิดถูกปฏิเสธ", () => {
    expect(slotSchema.safeParse({ ...valid, start_time: "25:00" }).success).toBe(false);
  });
});

describe("assignmentSchema", () => {
  it("ใส่แค่ชื่องาน -> ค่าอื่นเป็น null", () => {
    const r = assignmentSchema.parse({ title: " รายงานบทที่ 1 " });
    expect(r).toEqual({
      id: undefined,
      title: "รายงานบทที่ 1",
      description: null,
      course_id: null,
      due_at: null,
    });
  });

  it("แปลงกำหนดส่ง (เวลา Bangkok) เป็น UTC", () => {
    const r = assignmentSchema.parse({ title: "x", due_at: "2026-12-05T23:59", course_id: UUID });
    expect(r.due_at).toBe("2026-12-05T16:59:00.000Z");
    expect(r.course_id).toBe(UUID);
  });

  it("ต้องมีชื่องาน", () => {
    const r = assignmentSchema.safeParse({ title: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrorsFrom(r.error).title).toBe("กรุณากรอกชื่องาน");
  });

  it("กำหนดส่งไม่ถูกต้อง / วิชาไม่ถูกต้อง", () => {
    const r = assignmentSchema.safeParse({ title: "x", due_at: "2026-02-30T10:00", course_id: "zzz" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = fieldErrorsFrom(r.error);
      expect(errors.due_at).toBe("วันและเวลากำหนดส่งไม่ถูกต้อง");
      expect(errors.course_id).toBe("วิชาที่เลือกไม่ถูกต้อง");
    }
  });

  it("รายละเอียดยาวเกินถูกปฏิเสธ", () => {
    expect(assignmentSchema.safeParse({ title: "x", description: "ก".repeat(2001) }).success).toBe(false);
  });
});

describe("assignmentStatusSchema", () => {
  it("รับเฉพาะ todo / done", () => {
    expect(assignmentStatusSchema.safeParse("todo").success).toBe(true);
    expect(assignmentStatusSchema.safeParse("done").success).toBe(true);
    expect(assignmentStatusSchema.safeParse("late").success).toBe(false);
  });
});
