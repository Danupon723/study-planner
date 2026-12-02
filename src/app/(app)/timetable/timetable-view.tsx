"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { deleteSlot } from "@/app/actions/timetable";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Dialog } from "@/components/dialog";
import { EmptyState, PageHeader, primaryButton, smallButton } from "@/components/form-bits";
import { useNow } from "@/components/now-provider";
import { safeCourseColor } from "@/lib/colors";
import { DAY_NAMES_TH, getBangkokDayOfWeek } from "@/lib/datetime";
import { getSlotPhase, sortSlotsByTime } from "@/lib/timetable";
import type { Course, TimetableSlot } from "@/lib/types";
import { SlotForm } from "./slot-form";

type Editing = { slot?: TimetableSlot; day?: number } | null;

const PHASE_LABEL = { upcoming: "", ongoing: "กำลังเรียน", finished: "จบแล้ว" } as const;

export function TimetableView({ courses, slots }: { courses: Course[]; slots: TimetableSlot[] }) {
  const now = new Date(useNow());
  const today = getBangkokDayOfWeek(now);
  const [editing, setEditing] = useState<Editing>(null);
  const close = useCallback(() => setEditing(null), []);

  const courseById = new Map(courses.map((c) => [c.id, c]));

  if (courses.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="ตารางเรียน" />
        <EmptyState title="ยังไม่มีวิชาให้จัดตาราง">
          <Link href="/courses" className="font-medium text-indigo-700 underline">
            เพิ่มวิชาก่อน
          </Link>{" "}
          แล้วกลับมาเพิ่มคาบเรียน
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="ตารางเรียน"
        action={
          <button type="button" className={primaryButton} onClick={() => setEditing({ day: today })}>
            + เพิ่มคาบเรียน
          </button>
        }
      />

      {slots.length === 0 && (
        <EmptyState title="ยังไม่มีคาบเรียน">กด &quot;เพิ่มคาบเรียน&quot; เพื่อเริ่มจัดตารางประจำสัปดาห์</EmptyState>
      )}

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {DAY_NAMES_TH.map((dayName, index) => {
          const dow = index + 1;
          const isToday = dow === today;
          const daySlots = sortSlotsByTime(slots.filter((s) => s.day_of_week === dow));

          return (
            <section
              key={dow}
              aria-label={`วัน${dayName}${isToday ? " (วันนี้)" : ""}`}
              aria-current={isToday ? "date" : undefined}
              className={`flex flex-col gap-2 rounded-2xl border p-3 ${
                isToday
                  ? "border-2 border-indigo-600 bg-indigo-50 shadow-md"
                  : "border-zinc-200 bg-white"
              }`}
            >
              <header className="flex items-center justify-between gap-2">
                <h2 className={`font-bold ${isToday ? "text-indigo-900" : "text-zinc-900"}`}>{dayName}</h2>
                {isToday && (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">
                    วันนี้
                  </span>
                )}
              </header>

              {daySlots.length === 0 ? (
                <p className="py-2 text-sm text-zinc-500">ไม่มีคาบเรียน</p>
              ) : (
                <ul className="space-y-2">
                  {daySlots.map((slot) => {
                    const course = courseById.get(slot.course_id);
                    const name = course?.name ?? "ไม่ทราบวิชา";
                    const room = slot.room ?? course?.room;
                    const phase = isToday ? getSlotPhase(slot, now) : "upcoming";
                    return (
                      <li
                        key={slot.id}
                        className={`rounded-xl border border-zinc-200 bg-white p-2.5 text-sm ${
                          phase === "finished" ? "opacity-60" : ""
                        }`}
                        style={{ borderLeftWidth: 5, borderLeftColor: safeCourseColor(course?.color) }}
                      >
                        <p className="font-semibold text-zinc-900">
                          {slot.start_time}–{slot.end_time}
                        </p>
                        <p className="text-zinc-800">{name}</p>
                        {room && <p className="text-xs text-zinc-500">ห้อง {room}</p>}
                        {PHASE_LABEL[phase] && (
                          <p className="mt-1 text-xs font-semibold text-indigo-700">{PHASE_LABEL[phase]}</p>
                        )}
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            className={smallButton}
                            aria-label={`แก้ไขคาบ ${name} วัน${dayName} ${slot.start_time}`}
                            onClick={() => setEditing({ slot })}
                          >
                            แก้ไข
                          </button>
                          <ConfirmDelete
                            triggerAriaLabel={`ลบคาบ ${name} วัน${dayName} ${slot.start_time}`}
                            title="ลบคาบเรียนนี้ ?"
                            onConfirm={() => deleteSlot(slot.id)}
                          >
                            <p>
                              {name} วัน{dayName} {slot.start_time}–{slot.end_time}
                            </p>
                            <p>การลบนี้ย้อนกลับไม่ได้</p>
                          </ConfirmDelete>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <button
                type="button"
                className="mt-auto rounded-lg border border-dashed border-zinc-300 px-2 py-1.5 text-xs font-medium text-zinc-600 hover:bg-white"
                aria-label={`เพิ่มคาบเรียนวัน${dayName}`}
                onClick={() => setEditing({ day: dow })}
              >
                + เพิ่มคาบ
              </button>
            </section>
          );
        })}
      </div>

      <Dialog open={editing !== null} onClose={close} title={editing?.slot ? "แก้ไขคาบเรียน" : "เพิ่มคาบเรียน"}>
        <SlotForm
          key={editing?.slot?.id ?? `new-${editing?.day ?? 0}`}
          courses={courses}
          slot={editing?.slot}
          defaultDay={editing?.day}
          onDone={close}
        />
      </Dialog>
    </div>
  );
}
