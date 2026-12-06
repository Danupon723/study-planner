import type { Metadata } from "next";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { filterAssignments } from "@/lib/assignments";
import { getServerNow } from "@/lib/server-now";
import { getAssignments, getCourses, getHiddenCourses, getTimetableSlots } from "@/lib/data";
import { CoursesView } from "./courses-view";

export const metadata: Metadata = { title: "วิชา | Study Planner" };

export default async function CoursesPage() {
  // อ่านเวลา/session ได้เฉพาะตอนมีคำขอจริง (Cache Components)
  await connection();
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
