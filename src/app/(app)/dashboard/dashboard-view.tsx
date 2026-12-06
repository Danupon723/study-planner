"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { DueBadge } from "@/components/due-badge";
import { useNow } from "@/components/now-provider";
import { getUpcomingAssignments } from "@/lib/assignments";
import { courseStyle } from "@/lib/colors";
import { formatStartsIn } from "@/lib/countdown";
import { dayNameTh, formatThaiDateTime, formatThaiFullDate } from "@/lib/datetime";
import { getNextClass, getSlotPhase, getTodaySlots } from "@/lib/timetable";
import type { Assignment, Course, TimetableSlot } from "@/lib/types";

const PHASE_LABEL = {
  upcoming: "ยังไม่เริ่ม",
  ongoing: "กำลังเรียน",
  finished: "จบแล้ว",
} as const;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <h2 className="mb-3 text-base font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function dayLabel(dayOffset: number, dayOfWeek: number): string {
  if (dayOffset === 0) return "วันนี้";
  if (dayOffset === 1) return "พรุ่งนี้";
  return `วัน${dayNameTh(dayOfWeek)}`;
}

export function DashboardView({
  userName,
  email,
  courses,
  slots,
  assignments,
}: {
  userName: string | null;
  email: string | null;
  courses: Course[];
  slots: TimetableSlot[];
  assignments: Assignment[];
}) {
  const nowMs = useNow();
  const now = new Date(nowMs);
  const courseById = new Map(courses.map((c) => [c.id, c]));

  const next = getNextClass(slots, now);
  const todaySlots = getTodaySlots(slots, now);
  const upcoming = getUpcomingAssignments(assignments, 5);

  const nextCourse = next ? next.slot.course_id ? courseById.get(next.slot.course_id) : undefined : undefined;
  const nextRoom = next ? (next.slot.room ?? nextCourse?.room) : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <p className="text-sm text-ink-3">{formatThaiFullDate(now)}</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">สวัสดี{userName ? ` ${userName}` : ""}</h1>
        {email && <p className="mt-1 text-ink-2">{email}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="คาบถัดไป">
          {next ? (
            <div
              className="course space-y-1 rounded-xl border border-line border-l-[color:var(--course-solid)] p-3"
              style={{ borderLeftWidth: 6, ...courseStyle(nextCourse?.color) }}
            >
              <p className="text-lg font-semibold text-ink">{nextCourse?.name ?? "ไม่ทราบวิชา"}</p>
              <p className="text-sm text-ink-2">
                {dayLabel(next.dayOffset, next.slot.day_of_week)} {next.slot.start_time}–{next.slot.end_time}
                {nextRoom ? ` · ห้อง ${nextRoom}` : ""}
              </p>
              <p className="text-sm font-semibold text-primary">
                <time dateTime={next.startsAt.toISOString()}>{formatStartsIn(next.startsAt.getTime(), nowMs)}</time>
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-3">
              ยังไม่มีคาบเรียนในตาราง{" "}
              <Link href="/timetable" className="-my-2.5 inline-block py-2.5 font-medium text-primary underline">
                จัดตารางเรียน
              </Link>
            </p>
          )}
        </Card>

        <Card title="คาบเรียนวันนี้">
          {todaySlots.length === 0 ? (
            <p className="text-sm text-ink-3">วันนี้ไม่มีคาบเรียน</p>
          ) : (
            <ul className="space-y-2">
              {todaySlots.map((slot) => {
                const course = slot.course_id ? courseById.get(slot.course_id) : undefined;
                const phase = getSlotPhase(slot, now);
                const room = slot.room ?? course?.room;
                return (
                  <li
                    key={slot.id}
                    className={`course flex items-center justify-between gap-3 rounded-xl border border-line border-l-[color:var(--course-solid)] p-2.5 text-sm ${
                      phase === "finished" ? "opacity-60" : ""
                    }`}
                    style={{ borderLeftWidth: 5, ...courseStyle(course?.color) }}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">
                        {slot.start_time}–{slot.end_time} · {course?.name ?? (slot.course_id ? "ไม่ทราบวิชา" : "ไม่ระบุวิชา")}
                      </p>
                      {room && <p className="text-xs text-ink-3">ห้อง {room}</p>}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        phase === "ongoing" ? "bg-primary text-on-primary" : "bg-sunken-2 text-ink-2"
                      }`}
                    >
                      {PHASE_LABEL[phase]}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title="งานใกล้ครบกำหนด (5 อันดับแรก)">
        {upcoming.length === 0 ? (
          <p className="text-sm text-ink-3">
            ไม่มีงานที่รอส่งและมีกำหนดส่ง{" "}
            <Link href="/assignments" className="-my-2.5 inline-block py-2.5 font-medium text-primary underline">
              ไปที่หน้างาน
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {upcoming.map((a) => {
              const course = a.course_id ? courseById.get(a.course_id) : undefined;
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{a.title}</p>
                    <p className="text-xs text-ink-3">
                      {course?.name ?? "ไม่ระบุวิชา"}
                      {a.due_at ? ` · ส่ง ${formatThaiDateTime(new Date(a.due_at))} น.` : ""}
                    </p>
                  </div>
                  <DueBadge assignment={a} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
