import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getAssignments, getCourses, getTimetableSlots } from "@/lib/data";
import { CoursesView } from "./courses-view";

export const metadata: Metadata = { title: "วิชา | Study Planner" };

export default async function CoursesPage() {
  await requireUser();
  const [courses, slots, assignments] = await Promise.all([
    getCourses(),
    getTimetableSlots(),
    getAssignments(),
  ]);

  const withCounts = courses.map((course) => ({
    ...course,
    slotCount: slots.filter((s) => s.course_id === course.id).length,
    assignmentCount: assignments.filter((a) => a.course_id === course.id).length,
  }));

  return <CoursesView courses={withCounts} />;
}
