import type { Metadata } from "next";
import { connection } from "next/server";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { MAX_ONLY_COURSES, SYNC_ARCHIVED_PARAM, SYNC_ONLY_PARAM, SYNC_RUN_PARAM } from "@/lib/classroom/constants";
import { parseOnlyParam } from "@/lib/classroom/details";
import { decodeOutcome } from "@/lib/classroom/outcome";
import { getServerNow } from "@/lib/server-now";
import type { CourseFilter, StatusFilter } from "@/lib/assignments";
import { getAssignments, getCourses, getHiddenAssignments } from "@/lib/data";
import { AssignmentsView } from "./assignments-view";

export const metadata: Metadata = { title: "งาน | Study Planner" };

export default async function AssignmentsPage({ searchParams }: PageProps<"/assignments">) {
  // อ่านเวลา/session ได้เฉพาะตอนมีคำขอจริง (Cache Components)
  await connection();
  const user = await requireUser();
  const now = await getServerNow();
  const [courses, assignments, hiddenAssignments, params] = await Promise.all([
    getCourses(),
    getAssignments(),
    getHiddenAssignments(),
    searchParams,
  ]);

  // ค่าเริ่มต้นของตัวกรองมาจาก URL (ลิงก์จากหน้าวิชา) — ตรวจค่าก่อนใช้เสมอ
  const rawStatus = typeof params.status === "string" ? params.status : "";
  const initialStatus: StatusFilter = (["todo", "overdue", "done", "all", "hidden"] as const).includes(
    rawStatus as StatusFilter,
  )
    ? (rawStatus as StatusFilter)
    : "todo";
  const rawCourse = typeof params.course === "string" ? params.course : "";
  const initialCourse: CourseFilter = courses.some((c) => c.id === rawCourse) ? rawCourse : "all";

  const syncOutcome = decodeOutcome(params);
  // callback พากลับมาพร้อม syncrun=1 เมื่อได้โทเค็นแล้ว — เบราว์เซอร์จะวนซิงก์ทีละวิชาต่อ
  const syncRun =
    params[SYNC_RUN_PARAM] === "1"
      ? {
          archived: params[SYNC_ARCHIVED_PARAM] === "1",
          only: parseOnlyParam(typeof params[SYNC_ONLY_PARAM] === "string" ? params[SYNC_ONLY_PARAM] : null, MAX_ONLY_COURSES),
        }
      : null;

  return (
    <NowProvider initialNow={now}>
      <AssignmentsView
        courses={courses}
        assignments={assignments}
        hiddenAssignments={hiddenAssignments}
        email={user.email}
        initialStatus={initialStatus}
        initialCourse={initialCourse}
        syncOutcome={syncOutcome}
        syncRun={syncRun}
      />
    </NowProvider>
  );
}
