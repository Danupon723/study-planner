import type { Metadata } from "next";
import { connection } from "next/server";
import { NowProvider } from "@/components/now-provider";
import { requireUser } from "@/lib/auth";
import { getServerNow } from "@/lib/server-now";
import { getCourses, getTimetableSlots } from "@/lib/data";
import { TimetableView } from "./timetable-view";

export const metadata: Metadata = { title: "ตารางเรียน | Study Planner" };

export default async function TimetablePage() {
  // อ่านเวลา/session ได้เฉพาะตอนมีคำขอจริง (Cache Components)
  await connection();
  await requireUser();
  const now = await getServerNow();
  const [courses, slots] = await Promise.all([getCourses(), getTimetableSlots()]);

  return (
    <NowProvider initialNow={now}>
      <TimetableView courses={courses} slots={slots} />
    </NowProvider>
  );
}
