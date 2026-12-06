import type { ClassroomClient } from "@/lib/classroom/client";
import {
  MAX_ITEMS_PER_LIST,
  MAX_WORK_PER_SYNC,
  OLD_OVERDUE_DAYS,
  SOURCE_CLASSROOM,
  SYNC_CONCURRENCY,
} from "@/lib/classroom/constants";
import { logCourseDiagnostics, type CourseDiagnosticRow } from "@/lib/classroom/diagnostics";
import { ClassroomError, type ErrorKind } from "@/lib/classroom/errors";
import {
  classroomDueToUtcIso,
  mapSubmissionState,
  sanitizeClassroomCourseLink,
  sanitizeGoogleLink,
} from "@/lib/classroom/mapping";
import { cleanText, normalizeMaterials, type PostMaterial } from "@/lib/classroom/posts";
import type { FailedCourse, SyncDetails } from "@/lib/classroom/details";
import type { SyncOutcome } from "@/lib/classroom/outcome";
import {
  classroomCourseSchema,
  classroomSubmissionSchema,
  classroomWorkSchema,
  parseItems,
  type ClassroomSubmission,
} from "@/lib/classroom/schemas";
import type { AssignmentStatus } from "@/lib/types";

// แถวที่เขียนลงฐานข้อมูล — ตั้งใจ "ไม่มี" คอลัมน์ hidden, color, teacher
// เพื่อให้ upsert ไม่เขียนทับสิ่งที่ผู้ใช้ตั้งเอง (ON CONFLICT DO UPDATE แตะเฉพาะคอลัมน์ที่ส่งมา)
export type CourseRow = {
  user_id: string;
  source: typeof SOURCE_CLASSROOM;
  external_id: string;
  name: string;
  room?: string;
  // ฟิลด์เพิ่มเติมของวิชา: ส่งทุกครั้ง (null = Google ไม่มีค่านี้แล้ว) เพื่อให้ซิงก์ซ้ำเขียนทับค่าเดิม
  // หมายเหตุ: ตั้งใจ "ไม่มี" teacher ที่นี่ — ชื่อครูถูกอัปเดตแยกต่อวิชา (ไม่เขียนทับด้วยค่าว่าง)
  section: string | null;
  description_heading: string | null;
  description: string | null;
  link_url: string | null;
  last_synced_at: string;
};

export type AssignmentRow = {
  user_id: string;
  source: typeof SOURCE_CLASSROOM;
  external_id: string;
  course_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  status: AssignmentStatus;
  submission_state: string | null;
  is_late: boolean;
  link_url: string | null;
  /** ไฟล์แนบ (เฉพาะลิงก์ที่ผ่าน allowlist) — ส่งทุกครั้ง; ไม่มี is_done_local/hidden ตั้งใจให้ผู้ใช้เป็นเจ้าของ */
  materials: PostMaterial[];
  max_points: number | null;
  /** คะแนนที่ได้ (studentSubmissions.assignedGrade) */
  assigned_grade: number | null;
  work_type: string | null;
  source_created_at: string | null;
  source_updated_at: string | null;
  last_synced_at: string;
  /** ชื่อหัวข้อ — ใส่เฉพาะเมื่อดึงรายการหัวข้อสำเร็จ (ถ้าไม่ใส่ upsert จะไม่ทับค่าเดิม) */
  topic_name?: string | null;
  /** ใส่เฉพาะงานขาดส่งเก่ามาก (ซ่อนอัตโนมัติ) — repo จะใช้ค่านี้เฉพาะตอน insert แถวใหม่เท่านั้น */
  hidden?: true;
};

/** ชั้นเก็บข้อมูล — แยกออกมาเพื่อเทสต์โดยไม่ต้องใช้ฐานข้อมูลจริง */
export type SyncRepo = {
  /** upsert ด้วย (user_id, source, external_id) แล้วคืน map external_id -> id */
  upsertCourses(rows: CourseRow[]): Promise<Map<string, string>>;
  /** คืนจำนวนงานที่ถูกซ่อนอัตโนมัติจริง (เฉพาะแถวใหม่) */
  upsertAssignments(rows: AssignmentRow[]): Promise<{ autoHidden: number } | void>;
};

export type SyncResult = {
  outcome: SyncOutcome;
  /** รายละเอียดสำหรับหน้าผลซิงก์ (ไม่มีเมื่อซิงก์ล้มก่อนรู้จำนวนวิชา) */
  details?: SyncDetails;
};

/** รันงานแบบจำกัดจำนวนพร้อมกัน */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * งานที่ติดธง hidden แต่มีอยู่ในฐานข้อมูลแล้ว ต้องตัดธงทิ้ง เพื่อไม่ทับ hidden ที่ผู้ใช้ตั้ง/เอากลับมาเอง
 * คืน [แถวที่เหลือ, จำนวนที่ซ่อนอัตโนมัติจริง]
 */
export function applyAutoHideToNewRowsOnly(
  rows: AssignmentRow[],
  existingExternalIds: ReadonlySet<string>,
): [AssignmentRow[], number] {
  let autoHidden = 0;
  const out = rows.map((row) => {
    if (!row.hidden) return row;
    if (existingExternalIds.has(row.external_id)) {
      const rest = { ...row };
      delete rest.hidden;
      return rest;
    }
    autoHidden++;
    return row;
  });
  return [out, autoHidden];
}

type CourseStats = Omit<CourseDiagnosticRow, "course">;
type FetchStats = Omit<CourseStats, "result" | "http" | "ms">;

function toKind(error: unknown): ErrorKind {
  return error instanceof ClassroomError ? error.kind : "unknown";
}

/**
 * ซิงก์วิชาและงานจาก Classroom (อ่านอย่างเดียว) ลงฐานข้อมูลของผู้ใช้
 * - วิชาที่ซิงก์ล้มเหลวเป็นรายวิชา: ข้ามไปทำวิชาอื่นต่อ แล้วรายงานเป็น "บางส่วน"
 * - ถ้า courses.list ล้ม หรือบันทึกลงฐานข้อมูลไม่ได้ = ล้มทั้งหมด
 */
/**
 * @remarks ตัวประสานแบบครั้งเดียวจบ (วิชา + งาน ไม่รวมโพสต์) — แอปจริงซิงก์ทีละวิชาผ่าน route
 * `/api/classroom/sync/*` และ `course-sync.ts` เพื่อทนเวลาจำกัดของ Vercel; ฟังก์ชันนี้ยังใช้เป็นตัวอ้างอิง/เทสต์
 */
export async function syncClassroom(args: {
  client: ClassroomClient;
  repo: SyncRepo;
  userId: string;
  now?: Date;
  /** รวมวิชาที่เก็บถาวร (ARCHIVED) ด้วย; ค่าเริ่มต้นคือเฉพาะ ACTIVE */
  includeArchived?: boolean;
  /** ซิงก์เฉพาะวิชาที่มีรหัสเหล่านี้ (ใช้ตอน "ลองซิงก์เฉพาะวิชาที่ล้มเหลว") */
  onlyCourseIds?: readonly string[];
  /** เวลาสิ้นสุด (epoch ms): เลยแล้วไม่เริ่มวิชาใหม่ วิชาที่เหลือรายงานเป็นชนิด deadline */
  deadlineAt?: number;
  nowMs?: () => number;
}): Promise<SyncResult> {
  const { client, repo, userId, includeArchived = false, onlyCourseIds, deadlineAt } = args;
  const clock = args.nowMs ?? Date.now;
  const syncedAt = (args.now ?? new Date()).toISOString();

  try {
    // นำเข้าทุกวิชา ACTIVE (แม้ไม่มีงาน) เพื่อให้ผูกกับตารางเรียนได้
    const rawCourses = await client.listAll(
      "/v1/courses",
      {
        courseStates: includeArchived ? ["ACTIVE", "ARCHIVED"] : "ACTIVE",
        studentId: "me",
        pageSize: 100,
      },
      "courses",
      MAX_ITEMS_PER_LIST,
    );
    const allCourses = dedupeBy(parseItems(rawCourses, classroomCourseSchema), (c) => c.id);
    const only = onlyCourseIds ? new Set(onlyCourseIds) : null;
    const courses = only ? allCourses.filter((c) => only.has(c.id)) : allCourses;

    const baseDetails = { archived: includeArchived, only: only !== null };
    if (courses.length === 0) {
      return {
        outcome: { status: "ok", courses: 0, assignments: 0 },
        details: { received: 0, imported: 0, failed: [], ...baseDetails },
      };
    }

    const courseIdMap = await saveCourses(repo, userId, courses, syncedAt);

    // เพดานงานรวมทุกวิชา: ใช้ร่วมกันทุกวิชาที่ดึงพร้อมกัน
    const budget = { remaining: MAX_WORK_PER_SYNC };

    const perCourse = await mapLimit(courses, SYNC_CONCURRENCY, async (course) => {
      const startedAt = clock();
      // ใกล้หมดเวลา: ไม่เริ่มวิชาใหม่ (หยุดอย่างปลอดภัย) แล้วรายงานว่ายังไม่ได้ซิงก์
      if (deadlineAt !== undefined && startedAt >= deadlineAt) {
        return { ok: false as const, kind: "deadline" as ErrorKind, http: undefined, ms: 0 };
      }
      try {
        const fetched = await fetchCourseAssignments(
          client,
          userId,
          course.id,
          courseIdMap,
          syncedAt,
          Date.parse(syncedAt),
          course.courseState ?? "ACTIVE",
          budget,
        );
        return { ok: true as const, rows: fetched.rows, stats: fetched.stats, ms: clock() - startedAt };
      } catch (error) {
        return {
          ok: false as const,
          kind: toKind(error),
          http: error instanceof ClassroomError ? error.status : undefined,
          ms: clock() - startedAt,
        };
      }
    });

    const failures = perCourse.filter((r) => !r.ok);
    const rows = dedupeBy(
      perCourse.flatMap((r) => (r.ok ? r.rows : [])),
      (row) => row.external_id,
    ).slice(0, MAX_WORK_PER_SYNC); // เพดานรวมต่อการซิงก์

    const autoHidden = rows.length > 0 ? await saveAssignments(repo, rows) : 0;

    logCourseDiagnostics(
      courses.map((course, i) => {
        const result = perCourse[i];
        const stats: CourseStats = result.ok
          ? { ...result.stats, result: "ok", http: 200, ms: result.ms }
          : {
              courseState: course.courseState ?? "ACTIVE",
              result: `ล้ม: ${result.kind}`,
              http: result.http ?? "-",
              ms: result.ms,
              received: 0,
              submissions: 0,
              imported: 0,
              dropped: 0,
              droppedReasons: "-",
              alreadyDone: 0,
              noDueDate: 0,
              autoHidden: 0,
            };
        return { course: course.name, ...stats };
      }),
    );

    const failed: FailedCourse[] = [];
    courses.forEach((course, i) => {
      const result = perCourse[i];
      if (!result.ok) failed.push({ id: course.id, name: course.name, reason: result.kind });
    });
    const details: SyncDetails = {
      received: courses.length,
      imported: courses.length - failed.length,
      failed,
      ...baseDetails,
    };

    if (failures.length === courses.length) {
      // ทุกวิชาล้ม (มักเป็นปัญหาสิทธิ์/บริการ) — รายงานเป็นข้อผิดพลาด ไม่ใช่ "บางส่วน"
      return { outcome: { status: "error", reason: failures[0].ok ? "unknown" : failures[0].kind }, details };
    }
    if (failures.length > 0) {
      const first = failures[0];
      return {
        outcome: {
          status: "partial",
          courses: courses.length - failures.length,
          assignments: rows.length,
          failed: failures.length,
          reason: first.ok ? "unknown" : first.kind,
          ...(autoHidden > 0 ? { hiddenOld: autoHidden } : {}),
        },
        details,
      };
    }
    return {
      outcome: {
        status: "ok",
        courses: courses.length,
        assignments: rows.length,
        ...(autoHidden > 0 ? { hiddenOld: autoHidden } : {}),
      },
      details,
    };
  } catch (error) {
    // log เฉพาะชนิด error (ไม่มี token/ข้อมูลจาก Google)
    const kind = toKind(error);
    console.error(`[classroom-sync] failed: ${kind}`);
    return { outcome: { status: "error", reason: kind } };
  }
}

/**
 * แยกแถววิชาเป็นสองกลุ่มตามว่ามี room หรือไม่ — bulk upsert ต้องมีคอลัมน์เท่ากันทุกแถว และคอลัมน์ที่ขาด
 * จะถูกเขียนเป็น null; กลุ่ม "ไม่มี room" จึงไม่ส่งคอลัมน์ room เลย เพื่อคงห้องที่ผู้ใช้พิมพ์เองไว้
 */
export function partitionCoursesByRoom(rows: CourseRow[]): [withRoom: CourseRow[], withoutRoom: CourseRow[]] {
  return [rows.filter((r) => r.room !== undefined), rows.filter((r) => r.room === undefined)];
}

function toIsoOrNull(value: string | undefined): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export async function saveCourses(
  repo: SyncRepo,
  userId: string,
  courses: {
    id: string;
    name: string;
    room: string | null;
    section?: string | null;
    descriptionHeading?: string | null;
    description?: string | null;
    alternateLink?: string;
  }[],
  syncedAt: string,
): Promise<Map<string, string>> {
  const rows: CourseRow[] = courses.map((c) => ({
    user_id: userId,
    source: SOURCE_CLASSROOM,
    external_id: c.id,
    name: c.name,
    ...(c.room ? { room: c.room } : {}),
    section: cleanText(c.section ?? "", 100) || null,
    description_heading: cleanText(c.descriptionHeading ?? "", 300) || null,
    description: cleanText(c.description ?? "", 5000) || null,
    link_url: sanitizeClassroomCourseLink(c.alternateLink),
    last_synced_at: syncedAt,
  }));
  try {
    return await repo.upsertCourses(rows);
  } catch {
    throw new ClassroomError("storage");
  }
}

export async function saveAssignments(repo: SyncRepo, rows: AssignmentRow[]): Promise<number> {
  try {
    const result = await repo.upsertAssignments(rows);
    return result?.autoHidden ?? 0;
  } catch {
    throw new ClassroomError("storage");
  }
}

export async function fetchCourseAssignments(
  client: ClassroomClient,
  userId: string,
  courseId: string,
  courseIdMap: Map<string, string>,
  syncedAt: string,
  nowMs: number,
  courseState: string,
  budget: { remaining: number },
  topicNames?: ReadonlyMap<string, string>,
): Promise<{ rows: AssignmentRow[]; stats: FetchStats }> {
  const dbCourseId = courseIdMap.get(courseId);
  if (!dbCourseId) throw new ClassroomError("storage");

  const base = `/v1/courses/${encodeURIComponent(courseId)}/courseWork`;
  // ไม่จองโควตาล่วงหน้า (จะทำให้วิชาที่ดึงพร้อมกันถูกข้าม) — ตัดยอดรวมอีกครั้งตอนรวมผลลัพธ์
  const workCap = Math.max(0, budget.remaining);
  const [rawWork, rawSubmissions] = await Promise.all([
    workCap > 0
      ? client.listAll(base, { orderBy: "dueDate asc", pageSize: 100 }, "courseWork", workCap)
      : Promise.resolve([] as unknown[]),
    // courseWorkId=- คือทุกงานในวิชา, userId=me คือของตัวเอง
    client.listAll(
      `${base}/-/studentSubmissions`,
      { userId: "me", pageSize: 100 },
      "studentSubmissions",
      MAX_WORK_PER_SYNC,
    ),
  ]);
  budget.remaining = Math.max(0, budget.remaining - rawWork.length);

  const submissions = new Map<string, ClassroomSubmission>();
  for (const s of parseItems(rawSubmissions, classroomSubmissionSchema)) {
    submissions.set(s.courseWorkId, s);
  }

  const parsedWork = parseItems(rawWork, classroomWorkSchema);
  const published = parsedWork.filter((work) => work.state === undefined || work.state === "PUBLISHED");
  const oldCutoff = nowMs - OLD_OVERDUE_DAYS * 86_400_000;

  const rows = published.map((work): AssignmentRow => {
      const submission = submissions.get(work.id);
      const status = mapSubmissionState(submission?.state);
      const dueAt = classroomDueToUtcIso(work.dueDate, work.dueTime);
      const veryOld = status === "todo" && dueAt !== null && Date.parse(dueAt) < oldCutoff;
      return {
        user_id: userId,
        source: SOURCE_CLASSROOM,
        // รวม courseId กันรหัสงานชนข้ามวิชา
        external_id: `${courseId}:${work.id}`,
        course_id: dbCourseId,
        title: work.title,
        description: work.description,
        due_at: dueAt,
        status,
        submission_state: submission?.state ?? null,
        is_late: submission?.late ?? false,
        link_url: sanitizeGoogleLink(work.alternateLink),
        materials: normalizeMaterials(work.materials),
        max_points: work.maxPoints ?? null,
        assigned_grade: submission?.assignedGrade ?? null,
        work_type: work.workType ?? null,
        source_created_at: toIsoOrNull(work.creationTime),
        source_updated_at: toIsoOrNull(work.updateTime),
        last_synced_at: syncedAt,
        // ขาดส่งเก่ามาก: ซ่อนโดยค่าเริ่มต้น (repo ใช้เฉพาะแถวใหม่ จึงไม่ทับสิ่งที่ผู้ใช้เลือกไว้)
        ...(topicNames ? { topic_name: work.topicId ? (topicNames.get(work.topicId) ?? null) : null } : {}),
        ...(veryOld ? { hidden: true as const } : {}),
      };
    });

  const dropped = {
    notPublished: parsedWork.length - published.length,
    invalid: rawWork.length - parsedWork.length,
    capped: workCap === 0 || rawWork.length >= workCap,
  };
  const reasons = [
    dropped.notPublished > 0 ? `ไม่ใช่งานที่เผยแพร่ (draft/deleted) ${dropped.notPublished}` : "",
    dropped.invalid > 0 ? `รูปแบบข้อมูลเสีย ${dropped.invalid}` : "",
    dropped.capped ? `ชนเพดาน ${MAX_WORK_PER_SYNC} งานต่อการซิงก์ (อาจมีงานที่ไม่ได้ดึง)` : "",
  ].filter(Boolean);

  return {
    rows,
    stats: {
      courseState,
      received: rawWork.length,
      submissions: rawSubmissions.length,
      imported: rows.length,
      dropped: dropped.notPublished + dropped.invalid,
      droppedReasons: reasons.join(", ") || "-",
      alreadyDone: rows.filter((r) => r.status === "done").length,
      noDueDate: rows.filter((r) => r.due_at === null).length,
      autoHidden: rows.filter((r) => r.hidden).length,
    },
  };
}

function dedupeBy<T>(items: T[], key: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const item of items) map.set(key(item), item);
  return [...map.values()];
}
