import { describe, expect, it } from "vitest";
import {
  buildAnnouncementRows,
  buildMaterialRows,
  buildTopicMap,
  cleanText,
  groupByTopic,
  matchesQuery,
  NO_TOPIC_LABEL,
  normalizeMaterials,
  parseStoredMaterials,
  sanitizeMaterialUrl,
  type CoursePost,
} from "@/lib/classroom/posts";
import { sealToken, openToken } from "@/lib/classroom/token-cookie";
import { buildRunOutcome } from "@/lib/classroom/run";
import { syncOneCourse, type PostsRepo } from "@/lib/classroom/course-sync";
import type { ClassroomClient } from "@/lib/classroom/client";
import { ClassroomError } from "@/lib/classroom/errors";
import type { SyncRepo } from "@/lib/classroom/sync";
import { CLASSROOM_SCOPES } from "@/lib/classroom/constants";

const NOW = Date.parse("2026-12-02T03:00:00Z");
const DAY = 86_400_000;
const ctx = { userId: "u1", dbCourseId: "db-c1", courseId: "c1", syncedAt: new Date(NOW).toISOString() };
const iso = (offsetDays: number) => new Date(NOW + offsetDays * DAY).toISOString();

describe("cleanText", () => {
  it("ลบ NUL/ตัวควบคุม คงบรรทัดใหม่ ตัดความยาว และไม่แปลง HTML", () => {
    expect(cleanText("a\u0000b\u0007c\r\nd", 100)).toBe("abc\nd");
    expect(cleanText("<script>alert(1)</script>", 100)).toBe("<script>alert(1)</script>"); // เก็บเป็นข้อความ ไม่ตีความ
    expect(cleanText("x".repeat(50), 10)).toHaveLength(10);
  });
});

describe("normalizer ไฟล์แนบ", () => {
  it("รับเฉพาะ https และ host ใน allowlist 8 ตัวแบบตรงตัว", () => {
    expect(sanitizeMaterialUrl("https://drive.google.com/file/d/1/view")).toContain("drive.google.com");
    expect(sanitizeMaterialUrl("https://www.youtube.com/watch?v=x")).not.toBeNull();
    expect(sanitizeMaterialUrl("https://youtu.be/x")).not.toBeNull();
    expect(sanitizeMaterialUrl("http://drive.google.com/x")).toBeNull();
    expect(sanitizeMaterialUrl("https://evil.example/x")).toBeNull();
    expect(sanitizeMaterialUrl("https://google.com.evil.example/x")).toBeNull();
    expect(sanitizeMaterialUrl("https://notgoogle.com/x")).toBeNull();
    expect(sanitizeMaterialUrl("https://evil.drive.google.com/x")).toBeNull(); // ไม่รับโดเมนย่อยนอกรายการ
    expect(sanitizeMaterialUrl("https://mail.google.com/x")).toBeNull();
    expect(sanitizeMaterialUrl("data:text/html,<script>1</script>")).toBeNull();
    for (const host of ["drive.google.com", "docs.google.com", "forms.google.com", "forms.gle", "youtube.com", "www.youtube.com", "youtu.be", "classroom.google.com"]) {
      expect(sanitizeMaterialUrl(`https://${host}/x`)).not.toBeNull();
    }
    expect(sanitizeMaterialUrl("https://user:pw@drive.google.com/x")).toBeNull();
    expect(sanitizeMaterialUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeMaterialUrl(123)).toBeNull();
  });

  it("แปลงทั้งสี่ชนิดและข้ามรูปแบบที่ไม่รู้จัก", () => {
    const out = normalizeMaterials([
      { driveFile: { driveFile: { id: "1", title: "ใบงาน.pdf", alternateLink: "https://drive.google.com/file/d/1/view" } } },
      { youtubeVideo: { id: "v", title: "คลิป", alternateLink: "https://www.youtube.com/watch?v=v" } },
      { link: { url: "https://school.example/page", title: "เว็บโรงเรียน" } },
      { form: { formUrl: "https://forms.gle/abc", title: "" } },
      { somethingElse: {} },
      "not-an-object",
    ]);
    expect(out).toEqual([
      { type: "drive", title: "ใบงาน.pdf", url: "https://drive.google.com/file/d/1/view" },
      { type: "youtube", title: "คลิป", url: "https://www.youtube.com/watch?v=v" },
      { type: "form", title: "แบบฟอร์ม", url: "https://forms.gle/abc" },
    ]);
    expect(normalizeMaterials(undefined)).toEqual([]);
  });

  it("จำกัดจำนวน 20 รายการและขนาด JSON ไม่เกิน 18,000 ไบต์", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ link: { url: "https://docs.google.com/x", title: `t${i}` } }));
    expect(normalizeMaterials(many)).toHaveLength(20);
    const huge = Array.from({ length: 20 }, () => ({ link: { url: "https://docs.google.com/" + "x".repeat(2000), title: "ก".repeat(200) } }));
    const bytes = new TextEncoder().encode(JSON.stringify(normalizeMaterials(huge))).length;
    expect(bytes).toBeLessThanOrEqual(18_000);
  });

  it("อ่านค่าจากฐานข้อมูลอย่างระวัง: รูปแบบผิดถูกทิ้ง url นอก allowlist ถูกล้าง", () => {
    expect(parseStoredMaterials("x")).toEqual([]);
    expect(
      parseStoredMaterials([
        { type: "link", title: "ok", url: "https://evil.example/" },
        { type: "weird", title: "x", url: null },
        { type: "drive", title: "d", url: "https://drive.google.com/x" },
      ]),
    ).toEqual([
      { type: "link", title: "ok", url: null },
      { type: "drive", title: "d", url: "https://drive.google.com/x" },
    ]); // ลิงก์ school.example อยู่นอก allowlist จึงถูกทิ้งทั้งรายการ
  });
});

describe("ประกาศ: เพดานและตัวกรอง", () => {
  const ann = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    text: `ประกาศ ${id}\nบรรทัดสอง`,
    state: "PUBLISHED",
    creationTime: iso(-1),
    updateTime: iso(-1),
    ...over,
  });

  it("ไม่เกิน 100 โพสต์ ล่าสุดมาก่อน", () => {
    const raw = Array.from({ length: 150 }, (_, i) => ann(`a${i}`, { updateTime: iso(-1 - i * 0.5) }));
    const rows = buildAnnouncementRows(raw, ctx, NOW);
    expect(rows).toHaveLength(100);
    expect(rows[0].external_id).toBe("c1:announcement:a0");
    expect(Date.parse(rows[0].source_updated_at!)).toBeGreaterThan(Date.parse(rows[99].source_updated_at!));
  });

  it("ตัดโพสต์ที่เก่ากว่า 180 วัน และที่ไม่ใช่ PUBLISHED และที่ว่างเปล่า", () => {
    const rows = buildAnnouncementRows(
      [
        ann("new"),
        ann("edge", { creationTime: iso(-179), updateTime: iso(-179) }),
        ann("old", { creationTime: iso(-181), updateTime: iso(-181) }),
        ann("draft", { state: "DRAFT" }),
        ann("deleted", { state: "DELETED" }),
        { id: "empty", state: "PUBLISHED", text: "   ", creationTime: iso(-1) },
        { notAnId: true },
      ],
      ctx,
      NOW,
    );
    expect(rows.map((r) => r.external_id)).toEqual(["c1:announcement:new", "c1:announcement:edge"]);
  });

  it("ชื่อ = บรรทัดแรก (≤100) และเนื้อหาเป็นข้อความธรรมดา", () => {
    const [row] = buildAnnouncementRows([ann("x", { text: `${"ก".repeat(150)}\n<b>x</b>` })], ctx, NOW);
    expect(row.title).toHaveLength(100);
    expect(row.body).toContain("<b>x</b>");
    expect(row).toMatchObject({ kind: "announcement", source: "classroom", user_id: "u1", course_id: "db-c1" });
    expect("hidden" in row).toBe(false); // ไม่ส่ง hidden → upsert ไม่ทับที่ผู้ใช้ซ่อน
    expect("topic_name" in row).toBe(false);
  });
});

describe("เอกสารประกอบ: เพดาน หัวข้อ และการจัดกลุ่ม", () => {
  const mat = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    title: `เอกสาร ${id}`,
    state: "PUBLISHED",
    updateTime: iso(-1),
    ...over,
  });

  it("ไม่เกิน 200 รายการ และใส่ชื่อหัวข้อ (เฉพาะชื่อ)", () => {
    const topics = buildTopicMap([{ topicId: "t1", name: "บทที่ 1" }, { topicId: "t2" }, { nope: 1 }]);
    expect([...topics.entries()]).toEqual([["t1", "บทที่ 1"]]);

    const raw = Array.from({ length: 260 }, (_, i) => mat(`m${i}`, { topicId: i % 2 ? "t1" : "zzz" }));
    const rows = buildMaterialRows(raw, topics, ctx);
    expect(rows).toHaveLength(200);
    expect(rows.find((r) => r.external_id.endsWith(":m1"))?.topic_name).toBe("บทที่ 1");
    expect(rows.find((r) => r.external_id.endsWith(":m0"))?.topic_name).toBeNull();
  });

  it("ถ้าดึงหัวข้อไม่สำเร็จ ไม่ใส่คีย์ topic_name (ไม่ทับค่าเดิม)", () => {
    const [row] = buildMaterialRows([mat("m")], undefined, ctx);
    expect("topic_name" in row).toBe(false);
  });

  const post = (id: string, topic: string | null, daysAgo: number): CoursePost => ({
    id,
    course_id: "c",
    kind: "material",
    title: id,
    body: "",
    materials: [],
    topic_name: topic,
    link_url: null,
    source_created_at: iso(-daysAgo),
    source_updated_at: iso(-daysAgo),
    hidden: false,
  });

  it("groupByTopic: หัวข้อที่ใหม่สุดก่อน, 'ไม่มีหัวข้อ' ท้ายสุด, ในกลุ่มใหม่→เก่า", () => {
    const groups = groupByTopic([
      post("a", "บทที่ 1", 10),
      post("b", null, 1),
      post("c", "บทที่ 2", 2),
      post("d", "บทที่ 1", 5),
      post("e", "  ", 3),
    ]);
    expect(groups.map((g) => g.topic)).toEqual(["บทที่ 2", "บทที่ 1", NO_TOPIC_LABEL]);
    expect(groups[1].posts.map((p) => p.id)).toEqual(["d", "a"]);
    expect(groups[2].posts.map((p) => p.id)).toEqual(["b", "e"]);
  });

  it("matchesQuery ค้นหาในชื่อ เนื้อหา หัวข้อ และชื่อไฟล์แนบ", () => {
    const p = { ...post("x", "ฟิสิกส์", 1), title: "สรุปบทที่ 3", body: "Newton", materials: [{ type: "drive" as const, title: "สไลด์.pdf", url: null }] };
    expect(matchesQuery(p, "")).toBe(true);
    expect(matchesQuery(p, "สรุป")).toBe(true);
    expect(matchesQuery(p, "newton")).toBe(true);
    expect(matchesQuery(p, "ฟิสิกส์")).toBe(true);
    expect(matchesQuery(p, "สไลด์")).toBe(true);
    expect(matchesQuery(p, "เคมี")).toBe(false);
  });
});

describe("คุกกี้โทเค็นชั่วคราว", () => {
  const secret = "x".repeat(40);

  it("เข้ารหัสแล้วถอดกลับได้ และตัวอักษรของโทเค็นไม่อยู่ในคุกกี้", () => {
    const sealed = sealToken({ token: "ya29.SECRET", userId: "u1", ttlSeconds: 60, nowMs: 1000 }, secret);
    expect(sealed).not.toContain("ya29");
    expect(openToken(sealed, secret, "u1", 2000)).toBe("ya29.SECRET");
  });

  it("ปฏิเสธเมื่อหมดอายุ, ผู้ใช้คนอื่น, secret ผิด, ถูกแก้ไข หรือรูปแบบผิด", () => {
    const sealed = sealToken({ token: "t", userId: "u1", ttlSeconds: 60, nowMs: 1000 }, secret);
    expect(openToken(sealed, secret, "u1", 1000 + 61_000)).toBeNull();
    expect(openToken(sealed, secret, "u2", 2000)).toBeNull();
    expect(openToken(sealed, "y".repeat(40), "u1", 2000)).toBeNull();
    const [v, iv, blob] = sealed.split(".");
    const flipped = blob.slice(0, -2) + (blob.endsWith("A") ? "B" : "A") + blob.slice(-1);
    expect(openToken(`${v}.${iv}.${flipped}`, secret, "u1", 2000)).toBeNull();
    expect(openToken("garbage", secret, "u1")).toBeNull();
    expect(openToken(undefined, secret, "u1")).toBeNull();
  });

  it("sealed แต่ละครั้งไม่เหมือนกัน (IV สุ่ม)", () => {
    const a = sealToken({ token: "t", userId: "u", ttlSeconds: 60 }, secret);
    const b = sealToken({ token: "t", userId: "u", ttlSeconds: 60 }, secret);
    expect(a).not.toBe(b);
  });
});

describe("buildRunOutcome", () => {
  const r = (id: string, ok: boolean, over = {}) => ({
    id,
    name: id,
    ok,
    assignments: ok ? 2 : 0,
    announcements: ok ? 1 : 0,
    materials: ok ? 1 : 0,
    autoHidden: 0,
    teachers: { count: ok ? 1 : 0, ...(ok ? {} : { reason: "forbidden" as const }) },
    ...(ok ? {} : { kind: "forbidden" as const }),
    ...over,
  });
  const flags = { archived: false, only: false };

  it("ok / partial / error ตามจำนวนวิชาที่ล้ม", () => {
    expect(buildRunOutcome([r("a", true), r("b", true, { autoHidden: 3 })], flags)).toMatchObject({
      outcome: { status: "ok", courses: 2, assignments: 4, hiddenOld: 3 },
      details: { received: 2, imported: 2, posts: 4, failed: [] },
    });
    const partial = buildRunOutcome([r("a", true), r("b", false)], flags);
    expect(partial.outcome).toMatchObject({ status: "partial", courses: 1, failed: 1, reason: "forbidden" });
    expect(partial.details.failed).toEqual([{ id: "b", name: "b", reason: "forbidden" }]);
    expect(buildRunOutcome([r("a", false), r("b", false)], flags).outcome).toEqual({ status: "error", reason: "forbidden" });
  });
});

describe("syncOneCourse (ต่อวิชา)", () => {
  function setup(opts: { failPath?: RegExp; failKind?: ClassroomError }) {
    const posts: unknown[] = [];
    const assignments: unknown[] = [];
    const calls: { path: string; max?: number }[] = [];
    const repo: SyncRepo & PostsRepo = {
      upsertCourses: async () => new Map(),
      upsertAssignments: async (rows) => {
        assignments.push(...rows);
        return { autoHidden: 0 };
      },
      upsertPosts: async (rows) => void posts.push(...rows),
      findCourseDbId: async () => "db-c1",
      updateCourseTeacher: async () => {},
    };
    const client: ClassroomClient = {
      async get() {
        throw new ClassroomError("not_found", 404);
      },
      async listAll(path, _params, _key, max) {
        calls.push({ path, max });
        if (opts.failPath?.test(path)) throw opts.failKind ?? new ClassroomError("forbidden", 403);
        if (path.endsWith("/topics")) return [{ topicId: "t1", name: "บทที่ 1" }];
        if (path.endsWith("/announcements")) return [{ id: "a1", text: "สวัสดี", updateTime: new Date().toISOString() }];
        if (path.endsWith("/courseWorkMaterials")) return [{ id: "m1", title: "สไลด์", topicId: "t1" }];
        if (path.endsWith("/courseWork")) return [{ id: "w1", title: "งาน", topicId: "t1" }];
        return [];
      },
    };
    return { repo, client, posts, assignments, calls };
  }

  it("ซิงก์งาน ประกาศ เอกสาร พร้อมชื่อหัวข้อ และใช้เพดานที่กำหนด", async () => {
    const t = setup({});
    const res = await syncOneCourse({ client: t.client, repo: t.repo, userId: "u1", courseId: "c1", dbCourseId: "db-c1", workBudget: 1000 });
    expect(res).toMatchObject({ ok: true, assignments: 1, announcements: 1, materials: 1 });
    expect(t.assignments[0]).toMatchObject({ topic_name: "บทที่ 1" });
    expect(t.posts).toHaveLength(2);
    expect(t.calls.find((c) => c.path.endsWith("/announcements"))?.max).toBe(100);
    expect(t.calls.find((c) => c.path.endsWith("/courseWorkMaterials"))?.max).toBe(200);
  });

  it("ส่วนหนึ่งล้ม (เช่น ไม่มี scope ประกาศ) ส่วนอื่นยังบันทึก และวิชานี้ถือว่าไม่สำเร็จ", async () => {
    const t = setup({ failPath: /announcements/ });
    const res = await syncOneCourse({ client: t.client, repo: t.repo, userId: "u1", courseId: "c1", dbCourseId: "db-c1", workBudget: 1000 });
    expect(res).toMatchObject({ ok: false, kind: "forbidden", http: 403, assignments: 1, materials: 1, announcements: 0 });
  });

  it("หัวข้อล้ม: ไม่ถือว่าล้มเหลว และไม่ใส่ topic_name (ไม่ทับค่าเดิม)", async () => {
    const t = setup({ failPath: /topics/ });
    const res = await syncOneCourse({ client: t.client, repo: t.repo, userId: "u1", courseId: "c1", dbCourseId: "db-c1", workBudget: 1000 });
    expect(res.ok).toBe(true);
    expect("topic_name" in (t.assignments[0] as object)).toBe(false);
  });

  it("scope ครบ: ไม่มี scope ที่เขียนได้ และมีตัวที่เพิ่มใหม่", () => {
    // ทุกตัวเป็นการอ่าน: .readonly หรือ profile.photos (อ่านโปรไฟล์ — ใช้ให้ teachers.list คืนชื่อเต็ม)
    expect(CLASSROOM_SCOPES.every((s) => s.endsWith(".readonly") || s.endsWith("classroom.profile.photos"))).toBe(true);
    expect(CLASSROOM_SCOPES.join(" ")).toContain("classroom.profile.photos");
    expect(CLASSROOM_SCOPES.join(" ")).toContain("announcements.readonly");
    expect(CLASSROOM_SCOPES.join(" ")).toContain("courseworkmaterials.readonly");
    expect(CLASSROOM_SCOPES.join(" ")).toContain("topics.readonly");
  });
});
