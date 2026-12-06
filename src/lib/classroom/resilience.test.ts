import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClassroomClient } from "@/lib/classroom/client";
import { parseOnlyParam } from "@/lib/classroom/details";
import { ClassroomError, describeErrorKindShort, ERROR_KINDS } from "@/lib/classroom/errors";
import { maskEmail } from "@/lib/classroom/mask";
import { syncClassroom, type SyncRepo } from "@/lib/classroom/sync";
import type { ClassroomClient } from "@/lib/classroom/client";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "table").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

describe("client: retry/backoff", () => {
  it("ลองใหม่เมื่อเจอ 429/5xx แล้วสำเร็จ", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({}, 429))
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ courses: [{ id: "a" }] }));
    const sleepImpl = vi.fn(async () => {});
    const client = createClassroomClient({ accessToken: "T", fetchImpl, sleepImpl });

    expect(await client.listAll("/v1/courses", {}, "courses")).toEqual([{ id: "a" }]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleepImpl).toHaveBeenCalledTimes(2);
  });

  it("ลองใหม่ไม่เกิน 3 ครั้ง แล้วโยน error ตาม status สุดท้าย", async () => {
    const fetchImpl = vi.fn(async () => json({}, 500));
    const client = createClassroomClient({ accessToken: "T", fetchImpl, sleepImpl: async () => {} });

    const error = await client.listAll("/v1/courses", {}, "courses").catch((e) => e);
    expect(error).toBeInstanceOf(ClassroomError);
    expect(error.kind).toBe("server");
    expect(fetchImpl).toHaveBeenCalledTimes(4); // 1 ครั้งแรก + ลองใหม่ 3 ครั้ง
  });

  it("ไม่ลองใหม่เมื่อเป็น 403/401/404", async () => {
    for (const status of [401, 403, 404]) {
      const fetchImpl = vi.fn(async () => json({}, status));
      const client = createClassroomClient({ accessToken: "T", fetchImpl, sleepImpl: async () => {} });
      await client.listAll("/v1/courses", {}, "courses").catch(() => {});
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it("เคารพ Retry-After แต่ไม่เกินเพดาน", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({}, 429, { "Retry-After": "2" }))
      .mockResolvedValueOnce(json({}, 429, { "Retry-After": "999" }))
      .mockResolvedValueOnce(json({ courses: [] }));
    const sleepImpl = vi.fn(async () => {});
    await createClassroomClient({ accessToken: "T", fetchImpl, sleepImpl }).listAll("/v1/courses", {}, "courses");
    expect(sleepImpl.mock.calls.map((c) => (c as unknown as number[])[0])).toEqual([2000, 5000]);
  });

  it("เลยเวลาสิ้นสุด: ไม่ยิงคำขอ และโยน deadline", async () => {
    const fetchImpl = vi.fn();
    const client = createClassroomClient({ accessToken: "T", fetchImpl, deadlineAt: 1000, nowImpl: () => 1000 });
    const error = await client.listAll("/v1/courses", {}, "courses").catch((e) => e);
    expect(error.kind).toBe("deadline");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("ถ้ารอ backoff แล้วจะเกินเวลา ไม่รอ ใช้ผลล่าสุดเลย", async () => {
    const fetchImpl = vi.fn(async () => json({}, 503));
    const sleepImpl = vi.fn(async () => {});
    const client = createClassroomClient({
      accessToken: "T",
      fetchImpl,
      sleepImpl,
      deadlineAt: 1000,
      nowImpl: () => 900, // เหลือ 100ms แต่ backoff ≥ 500ms
    });
    const error = await client.listAll("/v1/courses", {}, "courses").catch((e) => e);
    expect(error.kind).toBe("server");
    expect(sleepImpl).not.toHaveBeenCalled();
  });
});

describe("syncClassroom: ความทนทาน", () => {
  const repo: SyncRepo = {
    upsertCourses: async (rows) => new Map(rows.map((r) => [r.external_id, `db-${r.external_id}`])),
    upsertAssignments: async () => ({ autoHidden: 0 }),
  };

  function makeClient(opts: {
    courses: { id: string; name: string; courseState?: string }[];
    failing?: Record<string, ClassroomError>;
    seenParams?: Record<string, unknown>[];
  }): ClassroomClient {
    return {
      async get() {
        throw new ClassroomError("not_found", 404);
      },
      async listAll(path, params) {
        if (path === "/v1/courses") {
          opts.seenParams?.push(params);
          return opts.courses;
        }
        const id = decodeURIComponent(/courses\/([^/]+)/.exec(path)![1]);
        if (opts.failing?.[id]) throw opts.failing[id];
        return [];
      },
    };
  }

  it("รายงาน Google ส่งมา N / สำเร็จ M / ล้มเหลว K พร้อมชื่อวิชาและเหตุผล และไปต่อวิชาอื่น", async () => {
    const { outcome, details } = await syncClassroom({
      client: makeClient({
        courses: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }],
        failing: { b: new ClassroomError("forbidden", 403) },
      }),
      repo,
      userId: "u",
    });
    expect(outcome).toMatchObject({ status: "partial", courses: 2, failed: 1, reason: "forbidden" });
    expect(details).toEqual({
      received: 3,
      imported: 2,
      failed: [{ id: "b", name: "B", reason: "forbidden" }],
      archived: false,
      only: false,
    });
  });

  it("ขอ ACTIVE เป็นค่าเริ่มต้น และ ACTIVE+ARCHIVED เมื่อเลือกรวมวิชาเก็บถาวร", async () => {
    const seen: Record<string, unknown>[] = [];
    await syncClassroom({ client: makeClient({ courses: [], seenParams: seen }), repo, userId: "u" });
    await syncClassroom({
      client: makeClient({ courses: [], seenParams: seen }),
      repo,
      userId: "u",
      includeArchived: true,
    });
    expect(seen[0]).toMatchObject({ courseStates: "ACTIVE", studentId: "me" });
    expect(seen[1]).toMatchObject({ courseStates: ["ACTIVE", "ARCHIVED"] });
  });

  it("ซิงก์เฉพาะวิชาที่ระบุ (ลองใหม่เฉพาะที่ล้มเหลว)", async () => {
    const calls: string[] = [];
    const client: ClassroomClient = {
      async get() {
        throw new ClassroomError("not_found", 404);
      },
      async listAll(path) {
        calls.push(path);
        return path === "/v1/courses" ? [{ id: "a", name: "A" }, { id: "b", name: "B" }] : [];
      },
    };
    const { details } = await syncClassroom({ client, repo, userId: "u", onlyCourseIds: ["b"] });
    expect(details).toMatchObject({ received: 1, imported: 1, only: true });
    expect(calls.some((p) => p.includes("/courses/a/"))).toBe(false);
    expect(calls.some((p) => p.includes("/courses/b/"))).toBe(true);
  });

  it("ใกล้หมดเวลา: ไม่เริ่มวิชาที่เหลือ และรายงานเป็น deadline", async () => {
    let now = 0;
    const client: ClassroomClient = {
      async get() {
        throw new ClassroomError("not_found", 404);
      },
      async listAll(path) {
        if (path === "/v1/courses") {
          return ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id.toUpperCase() }));
        }
        now += 100; // แต่ละวิชาใช้เวลา
        return [];
      },
    };
    const { outcome, details } = await syncClassroom({
      client,
      repo,
      userId: "u",
      deadlineAt: 150,
      nowMs: () => now,
    });
    const deadlined = details!.failed.filter((f) => f.reason === "deadline");
    expect(deadlined.length).toBeGreaterThan(0);
    expect(details!.imported + details!.failed.length).toBe(6);
    expect(outcome.status).toBe("partial");
  });
});

describe("details / mask / messages", () => {
  it("parseOnlyParam กรองรหัสที่ผิดรูปแบบและจำกัดจำนวน", () => {
    expect(parseOnlyParam(null, 5)).toBeNull();
    expect(parseOnlyParam("a1,b2,../x,c3", 5)).toEqual(["a1", "b2", "c3"]);
    expect(parseOnlyParam("a,b,c,d", 2)).toEqual(["a", "b"]);
    expect(parseOnlyParam("../,;", 5)).toBeNull();
  });

  it("maskEmail", () => {
    expect(maskEmail("abcdef@school.ac.th")).toBe("ab***@school.ac.th");
    expect(maskEmail("a@x.com")).toBe("a***@x.com");
    expect(maskEmail("ab@x.com")).toBe("a***@x.com");
    expect(maskEmail(null)).toBeNull();
    expect(maskEmail("not-an-email")).toBeNull();
  });

  it("ทุกชนิด error มีเหตุผลสั้นเป็นภาษาไทย", () => {
    for (const kind of ERROR_KINDS) expect(describeErrorKindShort(kind)).toMatch(/[฀-๿]/);
  });
});
