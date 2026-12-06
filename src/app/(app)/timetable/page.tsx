import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getCourses, getTimetableSlots } from "@/lib/data";
import { TimetableView } from "./timetable-view";

export const metadata: Metadata = { title: "ตารางเรียน | Study Planner" };

async function TimetablePageContent() {
  await requireUser();
  const now = await getServerNow();
  const [courses, slots] = await Promise.all([getCourses(), getTimetableSlots()]);

  return (
    <NowProvider initialNow={now}>
      <TimetableView courses={courses} slots={slots} />
    </NowProvider>
  );
}

// ส่วนที่อ่านเวลา/session/ข้อมูลของผู้ใช้อยู่ใน <Suspense> ของหน้าเอง (Cache Components: หน้าเปลี่ยนได้ทันที ข้อมูลสตรีมตามมา)
export default function TimetablePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TimetablePageContent />
    </Suspense>
  );
}
