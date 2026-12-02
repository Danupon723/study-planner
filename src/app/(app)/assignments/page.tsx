import type { Metadata } from "next";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getAssignments, getCourses } from "@/lib/data";
import { AssignmentsView } from "./assignments-view";

export const metadata: Metadata = { title: "งาน | Study Planner" };

export default async function AssignmentsPage() {
  await requireUser();
  const [courses, assignments] = await Promise.all([getCourses(), getAssignments()]);

  return (
    <NowProvider initialNow={getServerNow()}>
      <AssignmentsView courses={courses} assignments={assignments} />
    </NowProvider>
  );
}
