import type { NextRequest } from "next/server";
import { z } from "zod";
import { createClassroomClient } from "@/lib/classroom/client";
import { MAX_WORK_PER_SYNC, SYNC_DEADLINE_MS } from "@/lib/classroom/constants";
import { syncOneCourse } from "@/lib/classroom/course-sync";
import { logCourseDiagnostics } from "@/lib/classroom/diagnostics";
import { ClassroomError } from "@/lib/classroom/errors";
import { createSupabaseSyncRepo } from "@/lib/classroom/repo";
import { authorizeSyncRequest, syncError, syncJson } from "@/lib/classroom/sync-session";

export const maxDuration = 60;

const bodySchema = z.object({
  courseId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  /** ชื่อวิชา ใช้แสดงใน log ตอน dev เท่านั้น */
  name: z.string().max(100).optional(),
  /** โควตางานที่เหลือของการซิงก์ทั้งรอบ (เบราว์เซอร์นับสะสม) */
  workBudget: z.number().int().min(0).max(MAX_WORK_PER_SYNC),
});

/** ขั้นที่ 2: ซิงก์หนึ่งวิชา (หัวข้อ งาน ประกาศ เอกสารประกอบ) — เรียกซ้ำต่อวิชา ล้มวิชาไหนก็ไม่กระทบวิชาอื่น */
export async function POST(request: NextRequest) {
  const auth = await authorizeSyncRequest(request);
  if (!auth.ok) return auth.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return syncError("unknown", 400);
  const { courseId, name, workBudget } = parsed.data;

  const startedAt = Date.now();
  try {
    const repo = createSupabaseSyncRepo(auth.supabase);
    const dbCourseId = await repo.findCourseDbId(courseId);
    if (!dbCourseId) return syncError("not_found", 404);

    const result = await syncOneCourse({
      client: createClassroomClient({ accessToken: auth.token, deadlineAt: startedAt + SYNC_DEADLINE_MS }),
      repo,
      userId: auth.userId,
      courseId,
      dbCourseId,
      workBudget,
    });

    logCourseDiagnostics([
      {
        course: name ?? courseId,
        courseState: "-",
        result: result.ok ? "ok" : `ล้ม: ${result.kind}`,
        http: result.http ?? (result.ok ? 200 : "-"),
        ms: Date.now() - startedAt,
        received: result.workReceived,
        submissions: 0,
        imported: result.assignments,
        dropped: 0,
        droppedReasons:
          `ประกาศ ได้ ${result.received?.announcements ?? "?"} → เขียน ${result.announcements}` +
          ` | เอกสาร ได้ ${result.received?.materials ?? "?"} → เขียน ${result.materials}` +
          ` | หัวข้อ ${result.received?.topics ?? "?"}`,
        teachers:
          result.teachers.count > 0
            ? `ได้ ${result.teachers.count} คน (via ${result.teachers.via})`
            : `ไม่ได้: ${result.teachers.reason ?? "?"}${result.teachers.http ? ` HTTP ${result.teachers.http}` : ""}`,
        alreadyDone: 0,
        noDueDate: 0,
        autoHidden: result.autoHidden,
      },
    ]);

    return syncJson(result);
  } catch (error) {
    const kind = error instanceof ClassroomError ? error.kind : "storage";
    console.error(`[classroom-sync] course step failed: ${kind}`);
    return syncJson({
      ok: false,
      kind,
      assignments: 0,
      announcements: 0,
      materials: 0,
      autoHidden: 0,
      workReceived: 0,
      teachers: { count: 0, reason: kind },
    });
  }
}
