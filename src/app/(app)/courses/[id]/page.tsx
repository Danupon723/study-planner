import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getCourseAssignments, getCourseById, getCoursePosts } from "@/lib/data";
import { getServerNow } from "@/lib/server-now";
import { idSchema } from "@/lib/validation";
import { CourseDetailView } from "./course-detail-view";

export const metadata: Metadata = { title: "รายละเอียดวิชา | Study Planner" };

async function CourseDetailPageContent({ params }: PageProps<"/courses/[id]">) {
  await requireUser();
  const now = await getServerNow();
  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const course = await getCourseById(parsedId.data);
  if (!course) notFound();

  const [assignments, posts] = await Promise.all([getCourseAssignments(course.id), getCoursePosts(course.id)]);

  return (
    <NowProvider initialNow={now}>
      <CourseDetailView course={course} assignments={assignments} posts={posts} />
    </NowProvider>
  );
}

// ส่วนที่อ่านเวลา/session/ข้อมูลของผู้ใช้อยู่ใน <Suspense> ของหน้าเอง (Cache Components: หน้าเปลี่ยนได้ทันที ข้อมูลสตรีมตามมา)
export default function CourseDetailPage(props: PageProps<"/courses/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CourseDetailPageContent {...props} />
    </Suspense>
  );
}
