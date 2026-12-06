import { describe, expect, it } from "vitest";
import type { ClassroomClient } from "@/lib/classroom/client";
import { logCourseDiagnostics } from "@/lib/classroom/diagnostics";
import { ClassroomError } from "@/lib/classroom/errors";
import { decodeOutcome, describeOutcome, encodeOutcome } from "@/lib/classroom/outcome";
import { applyAutoHideToNewRowsOnly, mapLimit, syncClassroom, type AssignmentRow, type CourseRow, type SyncRepo } from "@/lib/classroom/sync";

const USER = "user-1";

type DbRow = Record<string, unknown>;

/** ฐานข้อมูลจำลอง: ทำงานเหมือน ON CONFLICT (user_id, source, external_id) DO UPDATE เฉพาะคอลัมน์ที่ส่งมา */
function createFakeDb(seed: { courses?: DbRow[]; assignments?: DbRow[] } = {}) {
  const courses: DbRow[] = [...(seed.courses ?? [])];
  const assignments: DbRow[] = [...(seed.assignments ?? [])];
  let nextId = 1;

  function upsert(table: DbRow[], rows: DbRow[], defaults: DbRow) {
    const result: DbRow[] = [];
    for (const row of rows) {
      const existing = table.find(
        (r) => r.user_id === row.user_id && r.source === row.source && r.external_id === row.external_id,
      );
      if (existing) {
        Object.assign(existing, row); // อัปเดตเฉพาะคอลัมน์ที่ส่งมา
        result.push(existing);
      } else {
        const created = { id: `id-${nextId++}`, ...defaults, ...row };
        table.push(created);
        result.push(created);
      }
    }
    return result;
  }

  const repo: SyncRepo = {
    async upsertCourses(rows: CourseRow[]) {
      const saved = upsert(courses, rows as unknown as DbRow[], {});
      return new Map(saved.map((r) => [r.external_id as string, r.id as string]));
    },
    // เหมือน repo จริง: ซ่อนอัตโนมัติเฉพาะแถวที่ยังไม่มีในฐานข้อมูล
    async upsertAssignments(rows: AssignmentRow[]) {
      const existing = new Set(assignments.map((r) => r.external_id as string));
      const [prepared, autoHidden] = applyAutoHideToNewRowsOnly(rows, existing);
      upsert(assignments, prepared as unknown as DbRow[], { hidden: false });
      return { autoHidden };
    },
  };
  return { repo, courses, assignments };
}

type Course = { id: string; name: string; room?: string };
type Work = Record<string, unknown>;
type Submission = { courseWorkId: string; state?: string; late?: boolean };

/** Classroom จำลอง */
function createFakeClient(data: {
  courses: Course[];
  work: Record<string, Work[]>;
  submissions: Record<string, Submission[]>;
  failCourse?: Record<string, ClassroomError>;
  failCourses?: ClassroomError;
}) {
  const stats = { inFlight: 0, maxInFlight: 0, calls: [] as string[] };

  const client: ClassroomClient = {
    async get() {
      throw new ClassroomError("not_found", 404);
    },
    async listAll(path, params) {
      stats.calls.push(path);
      stats.inFlight++;
      stats.maxInFlight = Math.max(stats.maxInFlight, stats.inFlight);
      try {
        await new Promise((r) => setTimeout(r, 2));
        if (path === "/v1/courses") {
          if (data.failCourses) throw data.failCourses;
          expect(params).toMatchObject({ courseStates: "ACTIVE", studentId: "me" });
          return data.courses;
        }
        const m = /^\/v1\/courses\/([^/]+)\/courseWork(\/-\/studentSubmissions)?$/.exec(path);
        if (!m) throw new Error(`unexpected path ${path}`);
        const courseId = decodeURIComponent(m[1]);
        const failure = data.failCourse?.[courseId];
        if (failure) throw failure;
        if (m[2]) {
          expect(params).toMatchObject({ userId: "me" });
          return data.submissions[courseId] ?? [];
        }
        expect(params).toMatchObject({ orderBy: "dueDate asc" });
        return data.work[courseId] ?? [];
      } finally {
        stats.inFlight--;
      }
    },
  };
  return { client, stats };
}

const NOW = new Date("2026-12-02T03:00:00Z");

describe("syncClassroom", () => {
  const baseData = () => ({
    courses: [
      { id: "c1", name: "คณิตศาสตร์", room: "ห้อง 101" },
      { id: "c2", name: "ภาษาอังกฤษ" },
    ],
    work: {
      c1: [
        {
          id: "w1",
          title: "ใบงานที่ 1",
          description: "ทำข้อ 1-10",
          dueDate: { year: 2026, month: 12, day: 5 },
          dueTime: { hours: 3, minutes: 0 },
          alternateLink: "https://classroom.google.com/c/c1/a/w1",
          state: "PUBLISHED",
        },
        { id: "w2", title: "ไม่มีกำหนด", alternateLink: "http://evil.example/x" },
      ],
      c2: [{ id: "w1", title: "Essay", dueDate: { year: 2026, month: 12, day: 6 } }],
    } as Record<string, Work[]>,
    submissions: {
      c1: [{ courseWorkId: "w1", state: "CREATED", late: false }],
      c2: [{ courseWorkId: "w1", state: "TURNED_IN", late: true }],
    } as Record<string, Submission[]>,
  });

  it("นำเข้าวิชาและงาน แปลงสถานะ/เวลา/ลิงก์ และผูกวิชาถูกต้อง", async () => {
    const db = createFakeDb();
    const { client } = createFakeClient(baseData());

    const { outcome } = await syncClassroom({ client, repo: db.repo, userId: USER, now: NOW });

    expect(outcome).toEqual({ status: "ok", courses: 2, assignments: 3 });
    expect(db.courses.map((c) => [c.external_id, c.name, c.source])).toEqual([
      ["c1", "คณิตศาสตร์", "classroom"],
      ["c2", "ภาษาอังกฤษ", "classroom"],
    ]);
    expect(db.courses[0].room).toBe("ห้อง 101");
    expect("room" in db.courses[1]).toBe(false);

    const byId = Object.fromEntries(db.assignments.map((a) => [a.external_id as string, a]));
    // งานรหัส w1 ซ้ำข้ามวิชา แต่ external_id ไม่ชนกัน
    expect(Object.keys(byId).sort()).toEqual(["c1:w1", "c1:w2", "c2:w1"]);

    expect(byId["c1:w1"]).toMatchObject({
      user_id: USER,
      source: "classroom",
      course_id: db.courses[0].id,
      title: "ใบงานที่ 1",
      description: "ทำข้อ 1-10",
      due_at: "2026-12-05T03:00:00.000Z",
      status: "todo",
      submission_state: "CREATED",
      is_late: false,
      link_url: "https://classroom.google.com/c/c1/a/w1",
      last_synced_at: NOW.toISOString(),
    });
    // ไม่มี dueDate -> null, ไม่มีการส่ง -> todo, ลิงก์ที่ไม่ใช่ https/google ถูกทิ้ง
    expect(byId["c1:w2"]).toMatchObject({
      due_at: null,
      status: "todo",
      submission_state: null,
      link_url: null,
    });
    // dueDate ไม่มี dueTime -> 23:59 เวลา Bangkok = 16:59 UTC; ส่งแล้วและส่งช้า
    expect(byId["c2:w1"]).toMatchObject({
      course_id: db.courses[1].id,
      due_at: "2026-12-06T16:59:00.000Z",
      status: "done",
      submission_state: "TURNED_IN",
      is_late: true,
    });
  });

  it("ซิงก์ซ้ำสองรอบไม่เกิดรายการซ้ำ", async () => {
    const db = createFakeDb();
    const data = baseData();
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });

    expect(db.courses).toHaveLength(2);
    expect(db.assignments).toHaveLength(3);
  });

  it("งานที่เพิ่งส่งเปลี่ยนเป็น done ในการซิงก์รอบถัดไป", async () => {
    const db = createFakeDb();
    const data = baseData();
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });
    expect(db.assignments.find((a) => a.external_id === "c1:w1")?.status).toBe("todo");

    data.submissions.c1 = [{ courseWorkId: "w1", state: "TURNED_IN", late: false }];
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });

    const row = db.assignments.find((a) => a.external_id === "c1:w1");
    expect(row?.status).toBe("done");
    expect(row?.submission_state).toBe("TURNED_IN");
    expect(db.assignments).toHaveLength(3);
  });

  it("ไม่เขียนทับ hidden ที่ผู้ใช้ตั้งไว้ และไม่ส่งคอลัมน์ hidden/color ไปเลย", async () => {
    const db = createFakeDb();
    const data = baseData();
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });

    // ผู้ใช้ซ่อนงานหนึ่ง และตั้งสีวิชา
    db.assignments.find((a) => a.external_id === "c1:w1")!.hidden = true;
    db.courses[0].color = "#4f46e5";

    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });

    expect(db.assignments.find((a) => a.external_id === "c1:w1")?.hidden).toBe(true);
    expect(db.courses[0].color).toBe("#4f46e5");
    for (const row of db.assignments) expect("hidden" in row && row.hidden !== false).toBe(row.external_id === "c1:w1");
  });

  it("payload ที่ส่งเข้า repo ไม่มีคอลัมน์ hidden", async () => {
    const seen: AssignmentRow[] = [];
    const repo: SyncRepo = {
      upsertCourses: async (rows) => new Map(rows.map((r) => [r.external_id, `db-${r.external_id}`])),
      upsertAssignments: async (rows) => void seen.push(...rows),
    };
    await syncClassroom({ client: createFakeClient(baseData()).client, repo, userId: USER, now: NOW });
    expect(seen.length).toBeGreaterThan(0);
    for (const row of seen) {
      expect(Object.keys(row)).not.toContain("hidden");
      expect(row.source).toBe("classroom");
    }
  });

  it("ไม่แตะรายการ source='manual' (แม้ชื่อ/รหัสเหมือนกัน)", async () => {
    const manualCourse = { id: "m-c", user_id: USER, source: "manual", external_id: null, name: "วิชาของฉัน" };
    const manualAssignment = {
      id: "m-a",
      user_id: USER,
      source: "manual",
      external_id: null,
      title: "งานที่เพิ่มเอง",
      status: "todo",
      hidden: false,
    };
    const snapshot = structuredClone([manualCourse, manualAssignment]);
    const db = createFakeDb({ courses: [manualCourse], assignments: [manualAssignment] });

    await syncClassroom({ client: createFakeClient(baseData()).client, repo: db.repo, userId: USER, now: NOW });

    expect([db.courses[0], db.assignments[0]]).toEqual(snapshot);
    expect(db.courses).toHaveLength(3);
    expect(db.assignments).toHaveLength(4);
  });

  it("วิชาหนึ่งล้มเหลว: ซิงก์วิชาที่เหลือต่อและรายงานบางส่วน", async () => {
    const db = createFakeDb();
    const data = { ...baseData(), failCourse: { c2: new ClassroomError("server", 503) } };
    const { outcome } = await syncClassroom({
      client: createFakeClient(data).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });

    expect(outcome).toEqual({ status: "partial", courses: 1, assignments: 2, failed: 1, reason: "server" });
    expect(db.assignments.map((a) => a.external_id).sort()).toEqual(["c1:w1", "c1:w2"]);
  });

  it("ทุกวิชาล้ม (เช่น 403) -> error ไม่ใช่ partial", async () => {
    const db = createFakeDb();
    const err = new ClassroomError("forbidden", 403);
    const data = { ...baseData(), failCourse: { c1: err, c2: err } };
    const { outcome } = await syncClassroom({
      client: createFakeClient(data).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toEqual({ status: "error", reason: "forbidden" });
    expect(db.assignments).toHaveLength(0);
  });

  it("courses.list ล้ม -> error และไม่เขียนอะไรเลย", async () => {
    const db = createFakeDb();
    const data = { ...baseData(), failCourses: new ClassroomError("unauthorized", 401) };
    const { outcome } = await syncClassroom({
      client: createFakeClient(data).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toEqual({ status: "error", reason: "unauthorized" });
    expect(db.courses).toHaveLength(0);
  });

  it("ไม่มีวิชาที่กำลังเรียน -> ok 0 วิชา", async () => {
    const db = createFakeDb();
    const { outcome } = await syncClassroom({
      client: createFakeClient({ courses: [], work: {}, submissions: {} }).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toEqual({ status: "ok", courses: 0, assignments: 0 });
  });

  it("บันทึกฐานข้อมูลไม่สำเร็จ -> error ชนิด storage", async () => {
    const repo: SyncRepo = {
      upsertCourses: async () => {
        throw new Error("db down");
      },
      upsertAssignments: async () => {},
    };
    const { outcome } = await syncClassroom({
      client: createFakeClient(baseData()).client,
      repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toEqual({ status: "error", reason: "storage" });
  });

  it("จำกัดคำขอพร้อมกันและตัดความยาว/ข้อความที่ผิดปกติ", async () => {
    const courses = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, name: `วิชา ${i}` }));
    const work: Record<string, Work[]> = {};
    for (const c of courses) work[c.id] = [{ id: "w", title: "ก".repeat(500), description: "ข".repeat(5000) }];
    const db = createFakeDb();
    const { client, stats } = createFakeClient({ courses, work, submissions: {} });

    const { outcome } = await syncClassroom({ client, repo: db.repo, userId: USER, now: NOW });

    expect(outcome).toMatchObject({ status: "ok", courses: 12, assignments: 12 });
    // แต่ละวิชายิง 2 คำขอพร้อมกัน (งาน + การส่ง) และมีไม่เกิน 4 วิชาพร้อมกัน => <= 8
    expect(stats.maxInFlight).toBeLessThanOrEqual(8);
    expect(stats.maxInFlight).toBeGreaterThan(2);
    for (const a of db.assignments) {
      expect((a.title as string).length).toBe(200);
      expect((a.description as string).length).toBe(2000);
    }
  });

  it("ข้อความที่มี HTML ถูกเก็บเป็นข้อความธรรมดา ไม่ถูกแปลง", async () => {
    const db = createFakeDb();
    const data = {
      courses: [{ id: "c1", name: "<b>วิชา</b>" }],
      work: { c1: [{ id: "w", title: "<script>alert(1)</script>" }] },
      submissions: {},
    };
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });
    expect(db.courses[0].name).toBe("<b>วิชา</b>");
    expect(db.assignments[0].title).toBe("<script>alert(1)</script>");
  });

  it("ข้ามงานที่เป็นฉบับร่าง/ถูกลบ และรายการที่รูปแบบเสีย", async () => {
    const db = createFakeDb();
    const data = {
      courses: [{ id: "c1", name: "A" }, { nope: true }],
      work: {
        c1: [
          { id: "ok", title: "ok" },
          { id: "d", title: "draft", state: "DRAFT" },
          { id: "x", title: "deleted", state: "DELETED" },
          { title: "ไม่มี id" },
        ],
      },
      submissions: {},
    };
    const { outcome } = await syncClassroom({
      client: createFakeClient(data as never).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toEqual({ status: "ok", courses: 1, assignments: 1 });
  });
});

describe("mapLimit", () => {
  it("คงลำดับผลลัพธ์และไม่เกินจำนวนที่กำหนด", async () => {
    let running = 0;
    let max = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++;
      max = Math.max(max, running);
      await new Promise((r) => setTimeout(r, 3));
      running--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(max).toBeLessThanOrEqual(3);
  });
});

describe("outcome <-> search params", () => {
  it("เข้ารหัส/ถอดรหัสไปกลับได้ และไม่มีข้อมูลอ่อนไหว", () => {
    const cases = [
      { status: "ok", courses: 3, assignments: 12 },
      { status: "partial", courses: 2, assignments: 5, failed: 1, reason: "server" },
      { status: "error", reason: "forbidden" },
    ] as const;
    for (const outcome of cases) {
      const params = encodeOutcome(outcome);
      expect(decodeOutcome(Object.fromEntries(params))).toEqual(outcome);
    }
  });

  it("ค่าที่ถูกแก้ไข/ไม่ถูกต้องถูกปฏิเสธ (ไม่แสดงอะไร)", () => {
    expect(decodeOutcome({})).toBeNull();
    expect(decodeOutcome({ sync: "hacked" })).toBeNull();
    expect(decodeOutcome({ sync: "error", r: "<script>" })).toBeNull();
    expect(decodeOutcome({ sync: "ok", c: "-1", a: "2" })).toBeNull();
    expect(decodeOutcome({ sync: "ok", c: "x", a: "2" })).toBeNull();
  });

  it("ข้อความผลลัพธ์เป็นภาษาไทย", () => {
    expect(describeOutcome({ status: "ok", courses: 2, assignments: 7 }).text).toBe(
      "ซิงก์สำเร็จ: นำเข้า 2 วิชา, 7 งาน, ซ่อน 0 งานเก่า",
    );
    expect(describeOutcome({ status: "ok", courses: 0, assignments: 0 }).tone).toBe("warning");
    expect(describeOutcome({ status: "error", reason: "denied" }).tone).toBe("error");
  });
});

describe("งานเก่า / วิชาที่ไม่มีงาน / ไม่มีกำหนดส่ง", () => {
  const OLD = { year: 2026, month: 9, day: 1 }; // เลยกำหนดเกิน 60 วันเมื่อเทียบกับ NOW (2 ธ.ค. 2026)
  const RECENT = { year: 2026, month: 11, day: 20 };

  it("นำเข้าวิชา ACTIVE แม้ไม่มีงาน และนำเข้างานที่ไม่มีกำหนดส่ง", async () => {
    const db = createFakeDb();
    const data = {
      courses: [{ id: "c1", name: "ว่าง" }, { id: "c2", name: "มีงาน" }],
      work: { c2: [{ id: "w1", title: "ไม่มีวันส่ง" }] } as Record<string, Work[]>,
      submissions: {} as Record<string, Submission[]>,
    };
    const { outcome } = await syncClassroom({
      client: createFakeClient(data).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toEqual({ status: "ok", courses: 2, assignments: 1 });
    expect(db.courses).toHaveLength(2);
    expect(db.assignments[0].due_at).toBeNull();
  });

  it("งานที่ยังไม่ส่งและเลยกำหนดเกิน 60 วัน ถูกซ่อนอัตโนมัติ (งานที่ส่งแล้ว/ไม่เก่าไม่ถูกซ่อน)", async () => {
    const db = createFakeDb();
    const data = {
      courses: [{ id: "c1", name: "วิชา" }],
      work: {
        c1: [
          { id: "old-todo", title: "เก่า", dueDate: OLD },
          { id: "old-done", title: "เก่าแต่ส่งแล้ว", dueDate: OLD },
          { id: "recent", title: "ใหม่", dueDate: RECENT },
        ],
      } as Record<string, Work[]>,
      submissions: { c1: [{ courseWorkId: "old-done", state: "TURNED_IN" }] } as Record<string, Submission[]>,
    };
    const { outcome } = await syncClassroom({
      client: createFakeClient(data).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(outcome).toMatchObject({ status: "ok", assignments: 3, hiddenOld: 1 });
    const hidden = db.assignments.filter((a) => a.hidden === true).map((a) => a.external_id);
    expect(hidden).toEqual(["c1:old-todo"]);
  });

  it("งานเก่าที่ผู้ใช้เอากลับมาแล้ว ไม่ถูกซ่อนซ้ำเมื่อซิงก์รอบถัดไป", async () => {
    const db = createFakeDb();
    const data = {
      courses: [{ id: "c1", name: "วิชา" }],
      work: { c1: [{ id: "old", title: "เก่า", dueDate: OLD }] } as Record<string, Work[]>,
      submissions: {} as Record<string, Submission[]>,
    };
    await syncClassroom({ client: createFakeClient(data).client, repo: db.repo, userId: USER, now: NOW });
    expect(db.assignments[0].hidden).toBe(true);
    db.assignments[0].hidden = false; // ผู้ใช้กด "เอากลับมา"
    const { outcome } = await syncClassroom({
      client: createFakeClient(data).client,
      repo: db.repo,
      userId: USER,
      now: NOW,
    });
    expect(db.assignments[0].hidden).toBe(false);
    expect(outcome).toMatchObject({ status: "ok", assignments: 1 });
    expect((outcome as { hiddenOld?: number }).hiddenOld).toBeUndefined();
  });

  it("ตาราง diagnostics ใช้เฉพาะ dev และไม่มีเนื้อหางาน", async () => {
    const rows: unknown[] = [];
    const sample = [
      { course: "วิชา", courseState: "ACTIVE", result: "ok", http: 200, ms: 5, received: 3, submissions: 3, imported: 2, dropped: 1, droppedReasons: "x", alreadyDone: 1, noDueDate: 0, autoHidden: 0 },
    ];
    logCourseDiagnostics(sample, { env: "production", table: (r) => rows.push(r) });
    expect(rows).toHaveLength(0);
    logCourseDiagnostics(sample, { env: "development", table: (r) => rows.push(r) });
    expect(rows).toHaveLength(1);
  });
});
