import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClassroomClient } from "@/lib/classroom/client";
import { MAX_ITEMS_PER_LIST, MAX_ONLY_COURSES, SYNC_DEADLINE_MS } from "@/lib/classroom/constants";
import { ClassroomError } from "@/lib/classroom/errors";
import { createSupabaseSyncRepo } from "@/lib/classroom/repo";
import { classroomCourseSchema, parseItems } from "@/lib/classroom/schemas";
import { saveCourses } from "@/lib/classroom/sync";
import { authorizeSyncRequest, syncError, syncJson } from "@/lib/classroom/sync-session";

export const maxDuration = 60;

const bodySchema = z.object({
  archived: z.boolean(),
  only: z
    .array(z.string().regex(/^[A-Za-z0-9_-]{1,128}$/))
    .max(MAX_ONLY_COURSES)
    .optional(),
});

/** ขั้นที่ 1: ดึงรายการวิชา (ACTIVE และ ARCHIVED ถ้าเลือก) แล้วบันทึกวิชาลงฐานข้อมูล คืนรายการให้เบราว์เซอร์วนซิงก์ทีละวิชา */
export async function POST(request: NextRequest) {
  const auth = await authorizeSyncRequest(request);
  if (!auth.ok) return auth.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return syncError("unknown", 400);
  const { archived, only } = parsed.data;

  try {
    const client = createClassroomClient({
      accessToken: auth.token,
      deadlineAt: Date.now() + SYNC_DEADLINE_MS,
    });
    const raw = await client.listAll(
      "/v1/courses",
      { courseStates: archived ? ["ACTIVE", "ARCHIVED"] : "ACTIVE", studentId: "me", pageSize: 100 },
      "courses",
      MAX_ITEMS_PER_LIST,
    );

    const seen = new Set<string>();
    let courses = parseItems(raw, classroomCourseSchema).filter((c) => !seen.has(c.id) && seen.add(c.id));
    if (only) courses = courses.filter((c) => only.includes(c.id));

    if (courses.length > 0) {
      await saveCourses(createSupabaseSyncRepo(auth.supabase), auth.userId, courses, new Date().toISOString());
    }
    return syncJson({ courses: courses.map((c) => ({ id: c.id, name: c.name })) });
  } catch (error) {
    // log เฉพาะชนิด error — ไม่มี token/ข้อมูลจาก Google
    const kind = error instanceof ClassroomError ? error.kind : "unknown";
    console.error(`[classroom-sync] courses step failed: ${kind}`);
    return syncError(kind, kind === "unauthorized" ? 401 : 502);
  }
}

export function GET() {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405 });
}
