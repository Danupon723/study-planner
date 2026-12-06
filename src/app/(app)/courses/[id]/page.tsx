import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getCourseAssignments, getCourseById, getCoursePosts } from "@/lib/data";
import { getServerNow } from "@/lib/server-now";
import { idSchema } from "@/lib/validation";
import { CourseDetailView } from "./course-detail-view";

export const metadata: Metadata = { title: "รายละเอียดวิชา | Study Planner" };

export default async function CourseDetailPage({ params }: PageProps<"/courses/[id]">) {
  // อ่านเวลา/session ได้เฉพาะตอนมีคำขอจริง (Cache Components)
  await connection();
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
