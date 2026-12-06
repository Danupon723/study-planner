import type { Metadata } from "next";
import { Suspense } from "react";
import { NowProvider } from "@/components/now-provider";
import { PageSkeleton } from "@/components/skeleton";
import { requireUser } from "@/lib/auth";
import { getAssignments, getCourses, getTimetableSlots } from "@/lib/data";
import { getServerNow } from "@/lib/server-now";
import { TodayView } from "./today-view";

export const metadata: Metadata = { title: "วันนี้ | Study Planner" };

async function TodayPageContent() {
  const user = await requireUser();
  const now = await getServerNow(); // await connection() ข้างใน: ไม่อ่านเวลาตอน prerender
  const [courses, slots, assignments] = await Promise.all([getCourses(), getTimetableSlots(), getAssignments()]);

  return (
    <NowProvider initialNow={now}>
      <TodayView userName={user.name} email={user.email} courses={courses} slots={slots} assignments={assignments} />
    </NowProvider>
  );
}

// ส่วนที่อ่านเวลา/session/ข้อมูลของผู้ใช้อยู่ใน <Suspense> ของหน้าเอง (Cache Components)
export default function TodayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TodayPageContent />
    </Suspense>
  );
}
