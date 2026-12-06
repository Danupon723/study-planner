import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getAssignmentById, getCourseById } from "@/lib/data";
import { getServerNow } from "@/lib/server-now";
import { idSchema } from "@/lib/validation";
import { AssignmentDetailView } from "./assignment-detail-view";

export const metadata: Metadata = { title: "รายละเอียดงาน | Study Planner" };

export default async function AssignmentDetailPage({ params }: PageProps<"/assignments/[id]">) {
  // อ่านเวลา/session ได้เฉพาะตอนมีคำขอจริง (Cache Components)
  await connection();
  await requireUser();
  const now = await getServerNow();
  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const assignment = await getAssignmentById(parsedId.data);
  if (!assignment) notFound();
  const course = assignment.course_id ? await getCourseById(assignment.course_id) : null;

  return (
    <NowProvider initialNow={now}>
      <AssignmentDetailView assignment={assignment} course={course} />
    </NowProvider>
  );
}
