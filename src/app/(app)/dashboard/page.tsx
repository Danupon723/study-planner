import type { Metadata } from "next";
import { connection } from "next/server";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getAssignments, getCourses, getTimetableSlots } from "@/lib/data";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "แดชบอร์ด | Study Planner" };

export default async function DashboardPage() {
  // อ่านเวลา/session ได้เฉพาะตอนมีคำขอจริง (Cache Components)
  await connection();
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
