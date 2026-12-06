import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { requireUser } from "@/lib/auth";
import { filterAssignments } from "@/lib/assignments";
import { getServerNow } from "@/lib/server-now";
import { getAssignments, getCourses, getHiddenCourses, getTimetableSlots } from "@/lib/data";
import { CoursesView } from "./courses-view";

export const metadata: Metadata = { title: "วิชา | Study Planner" };

async function CoursesPageContent() {
  await requireUser();
  const now = await getServerNow();
  const [courses, hiddenCourses, slots, assignments] = await Promise.all([
    getCourses(),
    getHiddenCourses(),
    getTimetableSlots(),
    getAssignments(),
  ]);

  const withCounts = courses.map((course) => ({
    ...course,
    slotCount: slots.filter((s) => s.course_id === course.id).length,
    // นับด้วยตัวกรองเดียวกับหน้ารายการงาน (สถานะ "ทั้งหมด" + วิชานี้) จากข้อมูลชุดเดียวกัน
    assignmentCount: filterAssignments(assignments, { status: "all", course: course.id }, now).length,
  }));

  return <CoursesView courses={withCounts} hiddenCourses={hiddenCourses} />;
}

// ส่วนที่อ่านเวลา/session/ข้อมูลของผู้ใช้อยู่ใน <Suspense> ของหน้าเอง (Cache Components: หน้าเปลี่ยนได้ทันที ข้อมูลสตรีมตามมา)
export default function CoursesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CoursesPageContent />
    </Suspense>
  );
}
