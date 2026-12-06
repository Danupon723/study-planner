import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeleton";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getAssignments, getCourses, getTimetableSlots } from "@/lib/data";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "แดชบอร์ด | Study Planner" };

async function DashboardPageContent() {
  const user = await requireUser();
  const now = await getServerNow();
  const [courses, slots, assignments] = await Promise.all([
    getCourses(),
    getTimetableSlots(),
    getAssignments(),
  ]);

  return (
    <NowProvider initialNow={now}>
      <DashboardView
        userName={user.name}
        email={user.email}
        courses={courses}
        slots={slots}
        assignments={assignments}
      />
    </NowProvider>
  );
}

// ส่วนที่อ่านเวลา/session/ข้อมูลของผู้ใช้อยู่ใน <Suspense> ของหน้าเอง (Cache Components: หน้าเปลี่ยนได้ทันที ข้อมูลสตรีมตามมา)
export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardPageContent />
    </Suspense>
  );
}
