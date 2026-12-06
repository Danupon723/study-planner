import type { ClassroomClient } from "@/lib/classroom/client";
import {
  MAX_ANNOUNCEMENTS_PER_COURSE,
  MAX_ITEMS_PER_LIST,
  MAX_MATERIALS_PER_COURSE,
} from "@/lib/classroom/constants";
import { ClassroomError, type ErrorKind } from "@/lib/classroom/errors";
import { joinTeacherNames, parseOwnerId, parseProfileName, parseTeacherNames } from "@/lib/classroom/teachers";
import {
  buildAnnouncementRows,
  buildMaterialRows,
  buildTopicMap,
  type PostRow,
} from "@/lib/classroom/posts";
import { fetchCourseAssignments, saveAssignments, type SyncRepo } from "@/lib/classroom/sync";

/** ชั้นเก็บของโพสต์ + การหาวิชาในฐานข้อมูล — แยกไว้เพื่อเทสต์โดยไม่ต้องใช้ฐานข้อมูลจริง */
export type PostsRepo = {
  upsertPosts(rows: PostRow[]): Promise<void>;
  /** id ของวิชา (source=classroom) ในฐานข้อมูลจาก id ของ Classroom — null ถ้ายังไม่มี */
  findCourseDbId(externalId: string): Promise<string | null>;
  /** เขียนทับ courses.teacher ด้วยชื่อที่ซิงก์มา (เรียกเฉพาะเมื่อได้ชื่ออย่างน้อยหนึ่งคน — ไม่ลบชื่อเดิมด้วยค่าว่าง) */
  updateCourseTeacher(dbCourseId: string, teacher: string): Promise<void>;
};

export type TeacherFetch = {
  /** จำนวนชื่อครูที่ได้ (0 = ไม่ได้) */
  count: number;
  via?: "teachers" | "profile";
  /** เหตุผลที่ไม่ได้ชื่อ (ถ้า count = 0) */
  reason?: ErrorKind;
  http?: number;
};

export type CourseSyncResult = {
  ok: boolean;
  /** error แรกที่เจอ (ถ้ามี) */
  kind?: ErrorKind;
  http?: number;
  assignments: number;
  announcements: number;
  materials: number;
  autoHidden: number;
  /** ผลดึงชื่ออาจารย์ (ไม่ทำให้ ok เปลี่ยน — ซิงก์ไม่ล้มเพราะชื่อครู) */
  teachers: TeacherFetch;
  /** จำนวนงาน (courseWork) ที่ Google ส่งมา — ใช้หักโควตาโดยรวมของการซิงก์ */
  workReceived: number;
  /** จำนวนที่ Google ส่งมา (ใช้ log ตอน dev เทียบกับที่เขียนลงฐานข้อมูล) */
  received?: { topics: number; announcements: number; materials: number };
};

/**
 * ดึงชื่ออาจารย์ของวิชา: courses.teachers.list (วนทุกหน้า) -> ถ้าไม่ได้ชื่อ ลอง courses.get เอา ownerId แล้ว userProfiles.get
 * เก็บเฉพาะ profile.name.fullName; ล้มทั้งสองทาง = ไม่มีชื่อ + เหตุผล (ไม่ throw)
 */
export async function fetchTeacherNames(
  client: ClassroomClient,
  courseId: string,
): Promise<{ names: string[]; fetch: TeacherFetch }> {
  const base = `/v1/courses/${encodeURIComponent(courseId)}`;
  let reason: ErrorKind | undefined;
  let http: number | undefined;
  const note = (error: unknown) => {
    const f = failure(error);
    reason ??= f.kind;
    http ??= f.http;
  };

  try {
    const names = parseTeacherNames(await client.listAll(`${base}/teachers`, { pageSize: 100 }, "teachers", 100));
    if (names.length > 0) return { names, fetch: { count: names.length, via: "teachers" } };
  } catch (error) {
    note(error);
  }

  // สำรอง: เจ้าของวิชา (ownerId) จาก courses.get
  try {
    const ownerId = parseOwnerId(await client.get(base));
    if (ownerId) {
      const names = parseProfileName(await client.get(`/v1/userProfiles/${encodeURIComponent(ownerId)}`));
      if (names.length > 0) return { names, fetch: { count: names.length, via: "profile" } };
    }
  } catch (error) {
    note(error);
  }

  return { names: [], fetch: { count: 0, reason: reason ?? "no_teacher", http } };
}

function failure(error: unknown): { kind: ErrorKind; http?: number } {
  return error instanceof ClassroomError
    ? { kind: error.kind, http: error.status }
    : error instanceof Error && error.message === "storage"
      ? { kind: "storage" }
      : { kind: "unknown" };
}

/**
 * ซิงก์ "หนึ่งวิชา": หัวข้อ → งาน → ประกาศ → เอกสารประกอบ
 * แต่ละส่วนมี try/catch ของตัวเอง ส่วนที่ล้มไม่ทำให้ส่วนอื่นพัง (ผลรวมถือว่าวิชานี้ไม่สำเร็จถ้ามีส่วนใดล้ม)
 * - หัวข้อล้ม: ไม่ถือเป็นความล้มเหลว (แค่ไม่มีชื่อหัวข้อ)
 */
export async function syncOneCourse(args: {
  client: ClassroomClient;
  repo: SyncRepo & PostsRepo;
  userId: string;
  /** id ของวิชาใน Classroom */
  courseId: string;
  /** id ของวิชาในฐานข้อมูลเรา */
  dbCourseId: string;
  now?: Date;
  /** โควตางานที่เหลือของการซิงก์ทั้งรอบ */
  workBudget: number;
}): Promise<CourseSyncResult> {
  const { client, repo, userId, courseId, dbCourseId } = args;
  const now = args.now ?? new Date();
  const syncedAt = now.toISOString();
  const base = `/v1/courses/${encodeURIComponent(courseId)}`;

  const result: CourseSyncResult = {
    ok: true,
    assignments: 0,
    announcements: 0,
    materials: 0,
    autoHidden: 0,
    teachers: { count: 0 },
    workReceived: 0,
    received: { topics: 0, announcements: 0, materials: 0 },
  };
  const fail = (error: unknown) => {
    const f = failure(error);
    if (result.ok) {
      result.ok = false;
      result.kind = f.kind;
      result.http = f.http;
    }
  };

  // ชื่ออาจารย์ → courses.teacher (ล้มก็ไม่กระทบส่วนอื่น; ไม่ได้ชื่อ = ไม่แตะค่าเดิม)
  try {
    const { names, fetch } = await fetchTeacherNames(client, courseId);
    result.teachers = fetch;
    if (names.length > 0) await repo.updateCourseTeacher(dbCourseId, joinTeacherNames(names));
  } catch (error) {
    result.teachers = { count: 0, reason: failure(error).kind };
  }

  // หัวข้อ (ชื่ออย่างเดียว)
  let topicNames: Map<string, string> | undefined;
  try {
    const rawTopics = await client.listAll(`${base}/topics`, { pageSize: 100 }, "topic", MAX_ITEMS_PER_LIST);
    result.received!.topics = rawTopics.length;
    topicNames = buildTopicMap(rawTopics);
  } catch {
    topicNames = undefined; // ไม่มีสิทธิ์/ล้ม: ข้ามชื่อหัวข้อ (ไม่ทับค่าเดิมในฐานข้อมูล)
  }

  // งาน
  try {
    const budget = { remaining: Math.max(0, args.workBudget) };
    const fetched = await fetchCourseAssignments(
      client,
      userId,
      courseId,
      new Map([[courseId, dbCourseId]]),
      syncedAt,
      now.getTime(),
      "ACTIVE",
      budget,
      topicNames,
    );
    result.workReceived = fetched.stats.received;
    if (fetched.rows.length > 0) result.autoHidden = await saveAssignments(repo, fetched.rows);
    result.assignments = fetched.rows.length;
  } catch (error) {
    fail(error);
  }

  const ctx = { userId, dbCourseId, courseId, syncedAt };

  // ประกาศ (สตรีม)
  try {
    const raw = await client.listAll(
      `${base}/announcements`,
      { announcementStates: "PUBLISHED", orderBy: "updateTime desc", pageSize: 100 },
      "announcements",
      MAX_ANNOUNCEMENTS_PER_COURSE,
    );
    result.received!.announcements = raw.length;
    const rows = buildAnnouncementRows(raw, ctx, now.getTime());
    if (rows.length > 0) await repo.upsertPosts(rows);
    result.announcements = rows.length;
  } catch (error) {
    fail(error);
  }

  // เอกสารประกอบ
  try {
    const raw = await client.listAll(
      `${base}/courseWorkMaterials`,
      { courseWorkMaterialStates: "PUBLISHED", orderBy: "updateTime desc", pageSize: 100 },
      "courseWorkMaterial",
      MAX_MATERIALS_PER_COURSE,
    );
    result.received!.materials = raw.length;
    const rows = buildMaterialRows(raw, topicNames, ctx);
    if (rows.length > 0) await repo.upsertPosts(rows);
    result.materials = rows.length;
  } catch (error) {
    fail(error);
  }

  return result;
}
