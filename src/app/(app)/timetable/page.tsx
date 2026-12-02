import type { Metadata } from "next";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getCourses, getTimetableSlots } from "@/lib/data";
import { TimetableView } from "./timetable-view";

export const metadata: Metadata = { title: "ตารางเรียน | Study Planner" };

export default async function TimetablePage() {
  await requireUser();
  const [courses, slots] = await Promise.all([getCourses(), getTimetableSlots()]);

  return (
    <NowProvider initialNow={getServerNow()}>
      <TimetableView courses={courses} slots={slots} />
    </NowProvider>
  );
}
