import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClassroomClient } from "@/lib/classroom/client";
import { fetchTeacherNames, syncOneCourse, type PostsRepo } from "@/lib/classroom/course-sync";
import { ClassroomError } from "@/lib/classroom/errors";
import { sanitizeClassroomCourseLink } from "@/lib/classroom/mapping";
import { buildRunOutcome } from "@/lib/classroom/run";
import { saveCourses, syncClassroom, type CourseRow, type SyncRepo } from "@/lib/classroom/sync";
import { joinTeacherNames, parseOwnerId, parseProfileName, parseTeacherNames } from "@/lib/classroom/teachers";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "table").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("parseTeacherNames", () => {
  it("เก็บเฉพาะ profile.name.fullName ไม่ซ้ำ ไม่เอาอีเมล/รูป/รหัส", () => {
    const names = parseTeacherNames([
      { courseId: "c", userId: "1", profile: { id: "1", name: { fullName: "ครู สมชาย" }, emailAddress: "t@school.ac.th", photoUrl: "https://x/p.png" } },
      { profile: { name: { fullName: "  ครู สมหญิง  " } } },
      { profile: { name: { fullName: "ครู สมชาย" } } },
      { profile: { name: { givenName: "ไม่มี fullName" } } },
      { profile: {} },
      "bad",
      null,
    ]);
    expect(names).toEqual(["ครู สมชาย", "ครู สมหญิง"]);
    expect(joinTeacherNames(names)).toBe("ครู สมชาย, ครู สมหญิง");
    expect(JSON.stringify(names)).not.toContain("school.ac.th");
  });

  it("จำกัด 20 คน และตัดความยาวชื่อ", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ profile: { name: { fullName: `ครู ${i}` } } }));
    expect(parseTeacherNames(many)).toHaveLength(20);
    expect(parseTeacherNames([{ profile: { name: { fullName: "ก".repeat(300) } } }])[0]).toHaveLength(100);
    expect(joinTeacherNames(Array.from({ length: 20 }, () => "ก".repeat(100)))).toHaveLength(500);
  });

  it("parseProfileName / parseOwnerId", () => {
    expect(parseProfileName({ id: "1", name: { fullName: "เจ้าของวิชา" }, emailAddress: "a@b.c" })).toEqual(["เจ้าของวิชา"]);
    expect(parseProfileName({})).toEqual([]);
    expect(parseProfileName("x")).toEqual([]);
    expect(parseOwnerId({ ownerId: "123456789" })).toBe("123456789");
    expect(parseOwnerId({ ownerId: "../x" })).toBeNull();
    expect(parseOwnerId({})).toBeNull();
  });
});

describe("fetchTeacherNames", () => {
  const client = (impl: Partial<ClassroomClient>): ClassroomClient => ({
    listAll: async () => [],
    get: async () => {
      throw new ClassroomError("not_found", 404);
    },
    ...impl,
  });

  it("ได้จาก teachers.list", async () => {
    const res = await fetchTeacherNames(
      client({ listAll: async () => [{ profile: { name: { fullName: "ครู ก" } } }] }),
      "c1",
    );
    expect(res).toEqual({ names: ["ครู ก"], fetch: { count: 1, via: "teachers" } });
  });

  it("teachers.list ล้ม (403) -> สำรองด้วย ownerId + userProfiles.get", async () => {
    const paths: string[] = [];
    const res = await fetchTeacherNames(
      client({
        listAll: async () => {
          throw new ClassroomError("forbidden", 403);
        },
        get: async (path) => {
          paths.push(path);
          return path.includes("userProfiles") ? { name: { fullName: "เจ้าของ" } } : { ownerId: "999" };
        },
      }),
      "c1",
    );
    expect(res.names).toEqual(["เจ้าของ"]);
    expect(res.fetch).toEqual({ count: 1, via: "profile" });
    expect(paths).toEqual(["/v1/courses/c1", "/v1/userProfiles/999"]);
  });

  it("ล้มทั้งสองทาง -> ไม่ throw, ว่างพร้อมเหตุผลและ HTTP status จากทางแรก", async () => {
    const res = await fetchTeacherNames(
      client({
        listAll: async () => {
          throw new ClassroomError("forbidden", 403);
        },
      }),
      "c1",
    );
    expect(res).toEqual({ names: [], fetch: { count: 0, reason: "forbidden", http: 403 } });
  });

  it("ได้รายการว่างและไม่มี ownerId -> เหตุผล no_teacher", async () => {
    const res = await fetchTeacherNames(client({ get: async () => ({}) }), "c1");
    expect(res.fetch).toEqual({ count: 0, reason: "no_teacher" });
  });
});

describe("syncOneCourse: ชื่ออาจารย์", () => {
  function setup(opts: { teachers?: unknown[] | Error }) {
    const updates: [string, string][] = [];
    const repo: SyncRepo & PostsRepo = {
      upsertCourses: async () => new Map(),
      upsertAssignments: async () => ({ autoHidden: 0 }),
      upsertPosts: async () => {},
      findCourseDbId: async () => "db-c1",
      updateCourseTeacher: async (id, teacher) => void updates.push([id, teacher]),
    };
    const c: ClassroomClient = {
      get: async () => {
        throw new ClassroomError("forbidden", 403);
      },
      async listAll(path) {
        if (path.endsWith("/teachers")) {
          if (opts.teachers instanceof Error) throw opts.teachers;
          return opts.teachers ?? [];
        }
        return [];
      },
    };
    return { repo, client: c, updates };
  }
  const run = (t: ReturnType<typeof setup>) =>
    syncOneCourse({ client: t.client, repo: t.repo, userId: "u", courseId: "c1", dbCourseId: "db-c1", workBudget: 100 });

  it("เขียนชื่อครูทุกคนคั่นด้วยจุลภาคลง courses.teacher", async () => {
    const t = setup({ teachers: [{ profile: { name: { fullName: "ก" } } }, { profile: { name: { fullName: "ข" } } }] });
    const res = await run(t);
    expect(t.updates).toEqual([["db-c1", "ก, ข"]]);
    expect(res.teachers).toMatchObject({ count: 2, via: "teachers" });
    expect(res.ok).toBe(true);
  });

  it("ดึงชื่อไม่ได้: ซิงก์ไม่ล้ม, ไม่แตะค่าเดิมใน courses.teacher, บันทึกเหตุผล", async () => {
    const t = setup({ teachers: new ClassroomError("forbidden", 403) });
    const res = await run(t);
    expect(res.ok).toBe(true);
    expect(t.updates).toEqual([]);
    expect(res.teachers).toMatchObject({ count: 0, reason: "forbidden", http: 403 });
  });
});

describe("ฟิลด์เพิ่มเติมของวิชา", () => {
  it("sanitizeClassroomCourseLink: เฉพาะ https://classroom.google.com", () => {
    expect(sanitizeClassroomCourseLink("https://classroom.google.com/c/abc")).toBe("https://classroom.google.com/c/abc");
    expect(sanitizeClassroomCourseLink("https://drive.google.com/x")).toBeNull();
    expect(sanitizeClassroomCourseLink("http://classroom.google.com/c/abc")).toBeNull();
    expect(sanitizeClassroomCourseLink("https://classroom.google.com.evil.example/c")).toBeNull();
    expect(sanitizeClassroomCourseLink(undefined)).toBeNull();
  });

  it("saveCourses ส่ง section/description/link ทุกครั้ง (null เมื่อไม่มี) และไม่ส่ง teacher", async () => {
    const seen: CourseRow[] = [];
    const repo = {
      upsertCourses: async (rows: CourseRow[]) => {
        seen.push(...rows);
        return new Map();
      },
    } as unknown as SyncRepo;
    await saveCourses(
      repo,
      "u",
      [
        { id: "a", name: "A", room: null, section: " ตอน 1 ", descriptionHeading: "หัวข้อ", description: "ราย\u0000ละเอียด", alternateLink: "https://classroom.google.com/c/a" },
        { id: "b", name: "B", room: null, alternateLink: "https://evil.example/x" },
      ],
      "t",
    );
    expect(seen[0]).toMatchObject({
      section: "ตอน 1",
      description_heading: "หัวข้อ",
      description: "รายละเอียด",
      link_url: "https://classroom.google.com/c/a",
    });
    expect(seen[1]).toMatchObject({ section: null, description_heading: null, description: null, link_url: null });
    for (const row of seen) expect(Object.keys(row)).not.toContain("teacher");
  });

  it("ซิงก์วิชาผ่าน syncClassroom แล้วฟิลด์ใหม่ถูกบันทึกและอัปเดตทับเมื่อซิงก์ซ้ำ", async () => {
    const table = new Map<string, Record<string, unknown>>();
    const repo: SyncRepo = {
      upsertCourses: async (rows) => {
        for (const r of rows) table.set(r.external_id, { ...(table.get(r.external_id) ?? { id: `id-${r.external_id}` }), ...r });
        return new Map([...table.entries()].map(([k, v]) => [k, v.id as string]));
      },
      upsertAssignments: async () => ({ autoHidden: 0 }),
    };
    const make = (section: string): ClassroomClient => ({
      get: async () => ({}),
      listAll: async (path) =>
        path === "/v1/courses"
          ? [{ id: "c1", name: "วิชา", section, alternateLink: "https://classroom.google.com/c/c1" }]
          : [],
    });
    await syncClassroom({ client: make("ตอน 1"), repo, userId: "u" });
    expect(table.get("c1")?.section).toBe("ตอน 1");
    await syncClassroom({ client: make("ตอน 2"), repo, userId: "u" });
    expect(table.get("c1")?.section).toBe("ตอน 2");
  });
});

describe("สรุปชื่ออาจารย์ในผลซิงก์", () => {
  const r = (id: string, count: number, reason?: "forbidden" | "no_teacher") => ({
    id,
    name: id,
    ok: true,
    assignments: 0,
    announcements: 0,
    materials: 0,
    autoHidden: 0,
    teachers: { count, ...(reason ? { reason } : {}) },
  });

  it("นับวิชาที่ได้/ไม่ได้ และรวมเหตุผล", () => {
    const { details } = buildRunOutcome(
      [r("a", 2), r("b", 0, "forbidden"), r("c", 0, "forbidden"), r("d", 0, "no_teacher"), r("e", 0)],
      { archived: false, only: false },
    );
    expect(details.teachers).toEqual({
      found: 1,
      missing: 4,
      reasons: [
        { reason: "forbidden", count: 2 },
        { reason: "no_teacher", count: 2 },
      ],
    });
  });
});
