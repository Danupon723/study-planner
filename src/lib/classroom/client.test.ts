import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClassroomClient } from "@/lib/classroom/client";
import { ClassroomError, describeErrorKind, ERROR_KINDS, kindFromHttp } from "@/lib/classroom/errors";
import { CLASSROOM_SCOPES } from "@/lib/classroom/constants";

// log วินิจฉัยตอน dev ถูกเปิดใน NODE_ENV=test จึงปิดเสียงไว้ (มีเทสต์เฉพาะใน diagnostics.test.ts)
beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("createClassroomClient", () => {
  it("เรียกเฉพาะ classroom.googleapis.com ด้วย Bearer และไม่ตาม redirect", async () => {
    const fetchImpl = vi.fn(async () => json({ courses: [{ id: "1" }] }));
    const client = createClassroomClient({ accessToken: "TOKEN", fetchImpl });
    await client.listAll("/v1/courses", { courseStates: "ACTIVE", studentId: "me" }, "courses");

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.origin).toBe("https://classroom.googleapis.com");
    expect(url.pathname).toBe("/v1/courses");
    expect(url.searchParams.get("courseStates")).toBe("ACTIVE");
    expect(url.searchParams.get("studentId")).toBe("me");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer TOKEN");
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("ปฏิเสธ path ที่พาไปโดเมนอื่น", async () => {
    const fetchImpl = vi.fn();
    const client = createClassroomClient({ accessToken: "T", fetchImpl });
    await expect(client.listAll("//evil.com/x", {}, "items")).rejects.toBeInstanceOf(ClassroomError);
    await expect(client.listAll("https://evil.com/x", {}, "items")).rejects.toBeInstanceOf(ClassroomError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("หยุดที่เพดานจำนวนรายการต่อการซิงก์ (500) แม้ Google ยังมีหน้าถัดไป", async () => {
    const page = () => json({ courseWork: Array.from({ length: 100 }, (_, i) => ({ id: String(i) })), nextPageToken: "n" });
    const fetchImpl = vi.fn(async () => page());
    const client = createClassroomClient({ accessToken: "T", fetchImpl });

    const items = await client.listAll("/v1/courses/c/courseWork", {}, "courseWork");

    expect(items).toHaveLength(500);
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it("แบ่งหน้าให้ครบตาม nextPageToken", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json({ courses: [{ id: "a" }], nextPageToken: "p2" }))
      .mockResolvedValueOnce(json({ courses: [{ id: "b" }], nextPageToken: "p3" }))
      .mockResolvedValueOnce(json({ courses: [{ id: "c" }] }));
    const client = createClassroomClient({ accessToken: "T", fetchImpl });

    const items = await client.listAll("/v1/courses", {}, "courses");

    expect(items).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
    const tokens = fetchImpl.mock.calls.map((c) => (c[0] as URL).searchParams.get("pageToken"));
    expect(tokens).toEqual([null, "p2", "p3"]);
  });

  it("ไม่มีรายการ (ไม่มีฟิลด์) -> อาร์เรย์ว่าง", async () => {
    const client = createClassroomClient({ accessToken: "T", fetchImpl: async () => json({}) });
    expect(await client.listAll("/v1/courses", {}, "courses")).toEqual([]);
  });

  it("แปลง HTTP error เป็นชนิด error โดยไม่เอาข้อความดิบออกมา", async () => {
    const secret = "ya29.SECRET-TOKEN-IN-ERROR";
    const cases: [number, string][] = [
      [401, "unauthorized"],
      [403, "forbidden"],
      [404, "not_found"],
      [429, "rate_limited"],
      [500, "server"],
      [503, "server"],
    ];
    for (const [status, kind] of cases) {
      const client = createClassroomClient({
        accessToken: "T",
        fetchImpl: async () => json({ error: { status: "PERMISSION_DENIED", message: secret } }, status),
        sleepImpl: async () => {}, // ไม่รอจริงตอนลองใหม่ (429/5xx)
      });
      const error = await client.listAll("/v1/courses", {}, "courses").catch((e) => e);
      expect(error).toBeInstanceOf(ClassroomError);
      expect(error.kind).toBe(kind);
      expect(error.message).not.toContain(secret);
      expect(describeErrorKind(error.kind)).not.toContain(secret);
    }
  });

  it("400 FAILED_PRECONDITION = บัญชีไม่มี Classroom", async () => {
    const client = createClassroomClient({
      accessToken: "T",
      fetchImpl: async () => json({ error: { status: "FAILED_PRECONDITION" } }, 400),
    });
    const error = await client.listAll("/v1/courses", {}, "courses").catch((e) => e);
    expect(error.kind).toBe("no_classroom");
  });

  it("timeout / เครือข่ายล้ม -> network และ body ที่ไม่ใช่ JSON -> invalid_response", async () => {
    const down = createClassroomClient({
      accessToken: "T",
      fetchImpl: async () => {
        throw new DOMException("timeout", "TimeoutError");
      },
    });
    expect((await down.listAll("/v1/courses", {}, "courses").catch((e) => e)).kind).toBe("network");

    const bad = createClassroomClient({
      accessToken: "T",
      fetchImpl: async () => new Response("<html>", { status: 200 }),
    });
    expect((await bad.listAll("/v1/courses", {}, "courses").catch((e) => e)).kind).toBe("invalid_response");

    const wrongShape = createClassroomClient({
      accessToken: "T",
      fetchImpl: async () => json({ courses: "nope" }),
    });
    expect((await wrongShape.listAll("/v1/courses", {}, "courses").catch((e) => e)).kind).toBe(
      "invalid_response",
    );
  });
});

describe("errors", () => {
  it("kindFromHttp", () => {
    expect(kindFromHttp(418)).toBe("unknown");
    expect(kindFromHttp(400)).toBe("unknown");
  });

  it("ทุกชนิด error มีข้อความไทยและไม่ว่าง", () => {
    for (const kind of ERROR_KINDS) {
      const text = describeErrorKind(kind);
      expect(text.length).toBeGreaterThan(10);
      expect(text).toMatch(/[฀-๿]/);
    }
  });

  it("แมปสาเหตุเป็นข้อความไทยเฉพาะเจาะจง", () => {
    expect(describeErrorKind("api_disabled")).toBe("ยังไม่ได้เปิด Classroom API ในโปรเจกต์ Google");
    expect(describeErrorKind("scope_insufficient")).toContain("ติ๊กสิทธิ์ Classroom ทุกช่อง");
    expect(describeErrorKind("unauthorized")).toContain("เซสชัน Google หมดอายุ");
    expect(describeErrorKind("forbidden")).toContain("ผู้ดูแลระบบโรงเรียน");
  });
});

describe("scope", () => {
  it("ขอเฉพาะ scope แบบอ่านอย่างเดียวห้าม scope ที่เขียนได้", () => {
    expect([...CLASSROOM_SCOPES]).toEqual([
      "https://www.googleapis.com/auth/classroom.courses.readonly",
      "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
      "https://www.googleapis.com/auth/classroom.announcements.readonly",
      "https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly",
      "https://www.googleapis.com/auth/classroom.topics.readonly",
      "https://www.googleapis.com/auth/classroom.profile.photos",
    ]);
    for (const scope of CLASSROOM_SCOPES) {
      expect(scope.endsWith(".readonly") || scope.endsWith("classroom.profile.photos")).toBe(true);
    }
  });
});
