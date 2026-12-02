import type { Metadata } from "next";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getAssignments, getCourses, getTimetableSlots } from "@/lib/data";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "แดชบอร์ด | Study Planner" };

export default async function DashboardPage() {
  const user = await requireUser();
  const [courses, slots, assignments] = await Promise.all([
    getCourses(),
    getTimetableSlots(),
    getAssignments(),
  ]);

  return (
    <NowProvider initialNow={getServerNow()}>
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
