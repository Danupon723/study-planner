import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { notFound } from "next/navigation";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getAssignmentById, getCourseById } from "@/lib/data";
import { getServerNow } from "@/lib/server-now";
import { idSchema } from "@/lib/validation";
import { AssignmentDetailView } from "./assignment-detail-view";

export const metadata: Metadata = { title: "รายละเอียดงาน | Study Planner" };

async function AssignmentDetailPageContent({ params }: PageProps<"/assignments/[id]">) {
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

// ส่วนที่อ่านเวลา/session/ข้อมูลของผู้ใช้อยู่ใน <Suspense> ของหน้าเอง (Cache Components: หน้าเปลี่ยนได้ทันที ข้อมูลสตรีมตามมา)
export default function AssignmentDetailPage(props: PageProps<"/assignments/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AssignmentDetailPageContent {...props} />
    </Suspense>
  );
}
