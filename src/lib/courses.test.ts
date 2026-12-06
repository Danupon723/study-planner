import { describe, expect, it } from "vitest";
import { displayTeacher } from "@/lib/courses";
import { saveCourses, type CourseRow, type SyncRepo } from "@/lib/classroom/sync";
import { teacherManualSchema } from "@/lib/validation";

describe("displayTeacher", () => {
  it("ใช้ชื่อที่กรอกเอง ถ้าไม่มีใช้ของ Classroom", () => {
    expect(displayTeacher({ teacher: "ครู ก", teacher_manual: "ครู ข" })).toBe("ครู ข");
    expect(displayTeacher({ teacher: "ครู ก", teacher_manual: null })).toBe("ครู ก");
    expect(displayTeacher({ teacher: "ครู ก", teacher_manual: "   " })).toBe("ครู ก");
    expect(displayTeacher({ teacher: null })).toBeNull();
  });
});

describe("teacherManualSchema", () => {
  it("ตัดช่องว่าง, ค่าว่าง/null = ล้างค่า, ยาวเกิน 200 ถูกปฏิเสธ", () => {
    expect(teacherManualSchema.parse("  อ.สมชาย  ")).toBe("อ.สมชาย");
    expect(teacherManualSchema.parse("   ")).toBeNull();
    expect(teacherManualSchema.parse(null)).toBeNull();
    expect(teacherManualSchema.safeParse("ก".repeat(201)).success).toBe(false);
    expect(teacherManualSchema.safeParse("ก".repeat(200)).success).toBe(true);
    expect(teacherManualSchema.safeParse(123).success).toBe(false);
  });
});

describe("ซิงก์ไม่เขียนทับ teacher_manual", () => {
  it("แถววิชาที่ upsert ไม่มีคอลัมน์ teacher_manual (และ teacher)", async () => {
    const seen: CourseRow[] = [];
    const repo = {
      upsertCourses: async (rows: CourseRow[]) => {
        seen.push(...rows);
        return new Map();
      },
    } as unknown as SyncRepo;
    await saveCourses(repo, "u", [{ id: "a", name: "A", room: "101" }, { id: "b", name: "B", room: null }], "t");
    for (const row of seen) {
      expect(Object.keys(row)).not.toContain("teacher_manual");
      expect(Object.keys(row)).not.toContain("teacher");
    }
  });
});
