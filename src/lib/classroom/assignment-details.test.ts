import { describe, expect, it } from "vitest";
import type { ClassroomClient } from "@/lib/classroom/client";
import { fetchCourseAssignments, partitionCoursesByRoom, type CourseRow } from "@/lib/classroom/sync";

const client = (work: unknown[], submissions: unknown[]): ClassroomClient => ({
  get: async () => ({}),
  listAll: async (path) => (path.endsWith("/studentSubmissions") ? submissions : work),
});

async function fetchRows(work: unknown[], submissions: unknown[]) {
  const { rows } = await fetchCourseAssignments(
    client(work, submissions),
    "u",
    "c1",
    new Map([["c1", "db1"]]),
    "2026-01-01T00:00:00.000Z",
    Date.parse("2026-01-01T00:00:00Z"),
    "ACTIVE",
    { remaining: 1000 },
  );
  return rows;
}

describe("ซิงก์รายละเอียดงาน", () => {
  it("เก็บไฟล์แนบที่ผ่าน allowlist, คะแนน, ประเภท, เวลา — และไม่ส่ง hidden/is_done_local", async () => {
    const [row] = await fetchRows(
      [
        {
          id: "w1",
          title: "ใบงาน",
          state: "PUBLISHED",
          maxPoints: 10,
          workType: "ASSIGNMENT",
          creationTime: "2026-01-01T01:00:00.123Z",
          updateTime: "not-a-date",
          materials: [
            { driveFile: { driveFile: { title: "a.pdf", alternateLink: "https://drive.google.com/file/d/1/view" } } },
            { link: { url: "http://drive.google.com/x", title: "http" } },
            { link: { url: "javascript:alert(1)", title: "js" } },
            { link: { url: "https://evil.example/x", title: "นอกรายการ" } },
            { link: { url: "data:text/html,x", title: "data" } },
          ],
        },
      ],
      [{ courseWorkId: "w1", state: "RETURNED", assignedGrade: 8.5 }],
    );
    expect(row.materials).toEqual([{ type: "drive", title: "a.pdf", url: "https://drive.google.com/file/d/1/view" }]);
    expect(row.max_points).toBe(10);
    expect(row.assigned_grade).toBe(8.5);
    expect(row.work_type).toBe("ASSIGNMENT");
    expect(row.source_created_at).toBe("2026-01-01T01:00:00.123Z");
    expect(row.source_updated_at).toBeNull();
    expect(Object.keys(row)).not.toContain("is_done_local");
    expect(Object.keys(row)).not.toContain("hidden");
  });

  it("ไม่มีข้อมูลเพิ่ม -> ค่าว่าง/null ไม่ใช่ undefined", async () => {
    const [row] = await fetchRows([{ id: "w2", title: "x" }], []);
    expect(row).toMatchObject({ materials: [], max_points: null, assigned_grade: null, work_type: null });
  });

  it("ข้อมูลผิดรูป (maxPoints ติดลบ/workType แปลก) ทำให้งานนั้นถูกข้าม ไม่ทำให้ซิงก์ล้ม", async () => {
    const rows = await fetchRows(
      [
        { id: "bad", title: "x", maxPoints: -1 },
        { id: "bad2", title: "x", workType: "<script>" },
        { id: "ok", title: "ok" },
      ],
      [],
    );
    expect(rows.map((r) => r.external_id)).toEqual(["c1:ok"]);
  });
});

describe("ไม่เขียนทับ courses.room ด้วย null", () => {
  const base = { user_id: "u", source: "classroom", last_synced_at: "t", section: null, description_heading: null, description: null, link_url: null } as const;
  it("แยกกลุ่มที่ไม่มี room ออก เพื่อไม่ส่งคอลัมน์ room", () => {
    const rows: CourseRow[] = [
      { ...base, external_id: "a", name: "A", room: "ห้อง 1" },
      { ...base, external_id: "b", name: "B" },
    ];
    const [withRoom, withoutRoom] = partitionCoursesByRoom(rows);
    expect(withRoom.map((r) => r.external_id)).toEqual(["a"]);
    expect(withoutRoom.map((r) => r.external_id)).toEqual(["b"]);
    for (const r of withoutRoom) expect("room" in r).toBe(false);
  });
});
