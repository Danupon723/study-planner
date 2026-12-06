import { z } from "zod";
import {
  ANNOUNCEMENT_MAX_AGE_DAYS,
  MAX_ANNOUNCEMENTS_PER_COURSE,
  MAX_MATERIALS_PER_COURSE,
  SOURCE_CLASSROOM,
} from "@/lib/classroom/constants";
import { sanitizeGoogleLink } from "@/lib/classroom/mapping";

/**
 * ประกาศ (announcements) และเอกสารประกอบ (courseWorkMaterials) จาก Classroom
 * - เก็บเป็นข้อความธรรมดาเท่านั้น (ไม่เก็บ/ไม่แสดง HTML) ตัดความยาวและเอาอักขระควบคุมออก
 * - ไฟล์แนบเก็บแค่ {type, title, url} — url ต้องเป็น https และ host อยู่ใน allowlist เท่านั้น ไม่เก็บตัวไฟล์
 */

export const POST_LIMITS = {
  title: 300,
  body: 20_000,
  topicName: 200,
  materialTitle: 200,
  materialsMax: 20,
  // เพดานของ JSON แบบกะทัดรัด; check ในฐานข้อมูลวัด jsonb::text (มีช่องว่างเพิ่ม) ที่ 20000 จึงเว้นขอบไว้
  materialsBytes: 18_000,
  externalId: 128,
} as const;

// ---------------------------------------------------------------- text

/** ตัดช่องว่าง/ความยาว และลบอักขระที่ Postgres/การแสดงผลไม่ควรได้ (NUL และตัวควบคุมอื่น ยกเว้นขึ้นบรรทัดใหม่/แท็บ) */
export function cleanText(input: string, max: number): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

// ----------------------------------------------------------- attachments

export type PostMaterial = { type: "drive" | "youtube" | "link" | "form"; title: string; url: string | null };

/** host ที่เก็บได้ (ตรงตัวเท่านั้น ไม่รวมโดเมนย่อยอื่น) — ไฟล์แนบที่ url อยู่นอกรายการนี้ถูกทิ้งทั้งรายการ */
const ALLOWED_HOSTS = new Set([
  "drive.google.com",
  "docs.google.com",
  "forms.google.com",
  "forms.gle",
  "youtube.com",
  "www.youtube.com",
  "youtu.be",
  "classroom.google.com",
]);

export function sanitizeMaterialUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  return ALLOWED_HOSTS.has(host) ? url.toString() : null;
}

const DEFAULT_TITLES: Record<PostMaterial["type"], string> = {
  drive: "ไฟล์จาก Google Drive",
  youtube: "วิดีโอ YouTube",
  link: "ลิงก์",
  form: "แบบฟอร์ม",
};

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
function obj(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * แปลง materials[] ของ Classroom (driveFile / youtubeVideo / link / form) เป็นรายการธรรมดา
 * ตัวที่ไม่รู้จักถูกข้าม; จำกัดจำนวนและขนาด JSON รวมไม่เกินเพดาน
 */
export function normalizeMaterials(raw: unknown): PostMaterial[] {
  if (!Array.isArray(raw)) return [];
  const out: PostMaterial[] = [];

  for (const item of raw) {
    const m = obj(item);
    if (!m) continue;
    let entry: PostMaterial | null = null;

    const drive = obj(obj(m.driveFile)?.driveFile);
    const youtube = obj(m.youtubeVideo);
    const link = obj(m.link);
    const form = obj(m.form);

    if (drive) {
      entry = { type: "drive", title: str(drive.title) ?? "", url: sanitizeMaterialUrl(drive.alternateLink) };
    } else if (youtube) {
      entry = { type: "youtube", title: str(youtube.title) ?? "", url: sanitizeMaterialUrl(youtube.alternateLink) };
    } else if (link) {
      entry = { type: "link", title: str(link.title) ?? "", url: sanitizeMaterialUrl(link.url) };
    } else if (form) {
      entry = { type: "form", title: str(form.title) ?? "", url: sanitizeMaterialUrl(form.formUrl) };
    }
    // url ไม่ผ่านการตรวจ (http, host นอกรายการ, javascript:, data: ฯลฯ) = ทิ้งทั้งรายการ ไม่เก็บแม้แต่ชื่อ
    if (!entry || !entry.url) continue;

    entry.title = cleanText(entry.title, POST_LIMITS.materialTitle) || DEFAULT_TITLES[entry.type];
    out.push(entry);
    if (out.length >= POST_LIMITS.materialsMax) break;
  }

  // ขนาด JSON ต้องไม่เกินเพดาน (ตรงกับ check ในฐานข้อมูล)
  const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
  while (out.length > 0 && bytes(out) > POST_LIMITS.materialsBytes) out.pop();
  return out;
}

/** อ่าน materials ที่เก็บในฐานข้อมูลกลับมาอย่างปลอดภัย (ไม่เชื่อรูปแบบ — ตรวจด้วย zod เสมอ) */
const storedMaterialSchema = z.object({
  type: z.enum(["drive", "youtube", "link", "form"]),
  title: z.string().max(POST_LIMITS.materialTitle),
  url: z.string().max(2048).nullable(),
});
export function parseStoredMaterials(raw: unknown): PostMaterial[] {
  if (!Array.isArray(raw)) return [];
  const out: PostMaterial[] = [];
  for (const item of raw.slice(0, POST_LIMITS.materialsMax)) {
    const parsed = storedMaterialSchema.safeParse(item);
    // กรอง url ซ้ำอีกชั้นตอนอ่าน (เผื่อข้อมูลในฐานข้อมูลถูกแก้โดยตรง)
    if (parsed.success) out.push({ ...parsed.data, url: sanitizeMaterialUrl(parsed.data.url) });
  }
  return out;
}

// -------------------------------------------------------- Google schemas

const idString = z.string().min(1).max(POST_LIMITS.externalId);

export const classroomAnnouncementSchema = z.object({
  id: idString,
  text: z.string().optional(),
  state: z.string().optional(),
  alternateLink: z.string().max(2048).optional(),
  creationTime: z.string().optional(),
  updateTime: z.string().optional(),
  materials: z.array(z.unknown()).optional(),
});

export const classroomMaterialSchema = z.object({
  id: idString,
  title: z.string().optional(),
  description: z.string().optional(),
  state: z.string().optional(),
  topicId: z.string().max(POST_LIMITS.externalId).optional(),
  alternateLink: z.string().max(2048).optional(),
  creationTime: z.string().optional(),
  updateTime: z.string().optional(),
  materials: z.array(z.unknown()).optional(),
});

export const classroomTopicSchema = z.object({
  topicId: idString,
  name: z.string().optional(),
});

/** topicId -> ชื่อหัวข้อ (เก็บเฉพาะชื่อ) */
export function buildTopicMap(rawTopics: unknown[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of rawTopics) {
    const parsed = classroomTopicSchema.safeParse(raw);
    if (!parsed.success) continue;
    const name = cleanText(parsed.data.name ?? "", POST_LIMITS.topicName);
    if (name) map.set(parsed.data.topicId, name);
  }
  return map;
}

// -------------------------------------------------------------- rows

export type PostRow = {
  user_id: string;
  course_id: string;
  kind: "announcement" | "material";
  source: typeof SOURCE_CLASSROOM;
  external_id: string;
  title: string;
  body: string;
  materials: PostMaterial[];
  /** ใส่เฉพาะเมื่อรู้ชื่อหัวข้อ (ถ้าไม่ใส่ upsert จะไม่ทับค่าเดิมในฐานข้อมูล) */
  topic_name?: string | null;
  link_url: string | null;
  source_created_at: string | null;
  source_updated_at: string | null;
  last_synced_at: string;
};

type RowContext = {
  userId: string;
  /** id ของวิชาในฐานข้อมูลเรา */
  dbCourseId: string;
  /** id ของวิชาใน Classroom */
  courseId: string;
  syncedAt: string;
};

function toIso(value: string | undefined): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function newestFirst(a: PostRow, b: PostRow): number {
  const at = Date.parse(a.source_updated_at ?? a.source_created_at ?? "") || 0;
  const bt = Date.parse(b.source_updated_at ?? b.source_created_at ?? "") || 0;
  return bt - at;
}

function isPublished(state: string | undefined): boolean {
  return state === undefined || state === "PUBLISHED";
}

function firstLine(text: string, max: number): string {
  const line = text.split("\n").find((l) => l.trim().length > 0) ?? "";
  return line.trim().slice(0, max);
}

/** ประกาศ: เฉพาะที่เผยแพร่แล้ว ไม่เก่ากว่า 180 วัน ล่าสุดก่อน และไม่เกิน 100 โพสต์ต่อวิชา */
export function buildAnnouncementRows(raw: unknown[], ctx: RowContext, nowMs: number): PostRow[] {
  const cutoff = nowMs - ANNOUNCEMENT_MAX_AGE_DAYS * 86_400_000;
  const rows: PostRow[] = [];

  for (const item of raw) {
    const parsed = classroomAnnouncementSchema.safeParse(item);
    if (!parsed.success || !isPublished(parsed.data.state)) continue;
    const a = parsed.data;

    const created = toIso(a.creationTime);
    const updated = toIso(a.updateTime);
    const stamp = Date.parse(updated ?? created ?? "");
    if (!Number.isNaN(stamp) && stamp < cutoff) continue; // เก่าเกินไป

    const body = cleanText(a.text ?? "", POST_LIMITS.body);
    const materials = normalizeMaterials(a.materials);
    if (!body && materials.length === 0) continue; // ไม่มีเนื้อหาให้แสดง

    rows.push({
      user_id: ctx.userId,
      course_id: ctx.dbCourseId,
      kind: "announcement",
      source: SOURCE_CLASSROOM,
      external_id: `${ctx.courseId}:announcement:${a.id}`,
      title: firstLine(body, 100) || "ประกาศ",
      body,
      materials,
      link_url: sanitizeGoogleLink(a.alternateLink),
      source_created_at: created,
      source_updated_at: updated,
      last_synced_at: ctx.syncedAt,
    });
  }

  return rows.sort(newestFirst).slice(0, MAX_ANNOUNCEMENTS_PER_COURSE);
}

/** เอกสารประกอบ: เฉพาะที่เผยแพร่แล้ว ล่าสุดก่อน ไม่เกิน 200 รายการต่อวิชา พร้อมชื่อหัวข้อ */
export function buildMaterialRows(
  raw: unknown[],
  topicNames: ReadonlyMap<string, string> | undefined,
  ctx: RowContext,
): PostRow[] {
  const rows: PostRow[] = [];

  for (const item of raw) {
    const parsed = classroomMaterialSchema.safeParse(item);
    if (!parsed.success || !isPublished(parsed.data.state)) continue;
    const m = parsed.data;

    rows.push({
      user_id: ctx.userId,
      course_id: ctx.dbCourseId,
      kind: "material",
      source: SOURCE_CLASSROOM,
      external_id: `${ctx.courseId}:material:${m.id}`,
      title: cleanText(m.title ?? "", POST_LIMITS.title) || "เอกสารประกอบ",
      body: cleanText(m.description ?? "", POST_LIMITS.body),
      materials: normalizeMaterials(m.materials),
      ...(topicNames ? { topic_name: m.topicId ? (topicNames.get(m.topicId) ?? null) : null } : {}),
      link_url: sanitizeGoogleLink(m.alternateLink),
      source_created_at: toIso(m.creationTime),
      source_updated_at: toIso(m.updateTime),
      last_synced_at: ctx.syncedAt,
    });
  }

  return rows.sort(newestFirst).slice(0, MAX_MATERIALS_PER_COURSE);
}

// ------------------------------------------------------------ display

export type CoursePost = {
  id: string;
  course_id: string;
  kind: "announcement" | "material";
  title: string;
  body: string;
  materials: PostMaterial[];
  topic_name: string | null;
  link_url: string | null;
  source_created_at: string | null;
  source_updated_at: string | null;
  hidden: boolean;
};

export const NO_TOPIC_LABEL = "ไม่มีหัวข้อ";

/**
 * จัดกลุ่มตามชื่อหัวข้อ: หัวข้อที่มีโพสต์ใหม่ล่าสุดมาก่อน, "ไม่มีหัวข้อ" อยู่ท้ายสุด, ในกลุ่มเรียงใหม่ → เก่า
 */
export function groupByTopic<T extends Pick<CoursePost, "topic_name" | "source_updated_at" | "source_created_at">>(
  posts: readonly T[],
): { topic: string; posts: T[] }[] {
  const time = (p: T) => Date.parse(p.source_updated_at ?? p.source_created_at ?? "") || 0;
  const groups = new Map<string, T[]>();
  for (const post of posts) {
    const key = post.topic_name?.trim() || NO_TOPIC_LABEL;
    const list = groups.get(key);
    if (list) list.push(post);
    else groups.set(key, [post]);
  }
  const newest = (list: T[]) => Math.max(...list.map(time));
  return [...groups.entries()]
    .map(([topic, list]) => ({ topic, posts: [...list].sort((a, b) => time(b) - time(a)) }))
    .sort((a, b) => {
      if (a.topic === NO_TOPIC_LABEL) return 1;
      if (b.topic === NO_TOPIC_LABEL) return -1;
      return newest(b.posts) - newest(a.posts);
    });
}

/** ค้นหาในชื่อ เนื้อหา หัวข้อ และชื่อไฟล์แนบ (ไม่สนตัวพิมพ์เล็ก/ใหญ่) */
export function matchesQuery(post: CoursePost, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [post.title, post.body, post.topic_name ?? "", ...post.materials.map((m) => m.title)]
    .join("\n")
    .toLowerCase();
  return haystack.includes(q);
}
