"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { setAssignmentStatus } from "@/app/actions/assignments";
import { ClassroomSyncButton } from "@/app/(app)/assignments/classroom-sync";
import { CurrentClassCard } from "@/components/current-class-card";
import { useNow } from "@/components/now-provider";
import { buttonClass } from "@/components/ui/styles";
import { useToast } from "@/components/ui/toast";
import {
  addBangkokDays,
  buildAgenda,
  formatDayHeading,
  greetingFor,
  startOfBangkokDay,
  summaryText,
} from "@/lib/agenda";
import { courseStyle } from "@/lib/colors";
import { formatThaiFullDate } from "@/lib/datetime";
import type { Assignment, AssignmentStatus, Course, TimetableSlot } from "@/lib/types";
import { AgendaCard } from "./agenda-card";

const PHASE_LABEL = { upcoming: "ยังไม่เริ่ม", ongoing: "กำลังเรียน", finished: "จบแล้ว" } as const;

function Section({ id, title, icon, count, tone, children }: { id: string; title: string; icon?: string; count?: number; tone?: "danger"; children: ReactNode }) {
  const danger = tone === "danger";
  return (
    <section
      aria-labelledby={id}
      className={`space-y-3 ${danger ? "rounded-card border-2 border-danger-line bg-danger-soft p-3 sm:p-4" : ""}`}
    >
      <h2 id={id} className={`flex items-center gap-2 text-lg font-bold ${danger ? "text-danger-ink" : "text-ink"}`}>
        {icon && <span aria-hidden="true">{icon}</span>}
        {title}
        {count !== undefined && <span className={`text-sm font-medium ${danger ? "text-danger-ink" : "text-ink-3"}`}>· {count} ชิ้น</span>}
      </h2>
      {children}
    </section>
  );
}

export function TodayView({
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
  const now = useNow();
  const toast = useToast();
  const [showSubmitted, setShowSubmitted] = useState(false);
  // ค่าที่ผู้ใช้เพิ่งติ๊ก (optimistic) ทับสถานะจากเซิร์ฟเวอร์ทันที — ย้อนกลับถ้าบันทึกไม่สำเร็จ
  const [overrides, setOverrides] = useState<Record<string, AssignmentStatus>>({});
  const [, startTransition] = useTransition();

  const courseById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const effective = useMemo(
    () => assignments.map((a) => (overrides[a.id] ? { ...a, status: overrides[a.id] } : a)),
    [assignments, overrides],
  );
  const agenda = useMemo(() => buildAgenda(effective, slots, now, { showSubmitted }), [effective, slots, now, showSubmitted]);

  function toggle(assignment: Assignment, next: AssignmentStatus) {
    const previous = overrides[assignment.id];
    setOverrides((o) => ({ ...o, [assignment.id]: next }));
    startTransition(async () => {
      const result = await setAssignmentStatus(assignment.id, next);
      if (result && !result.ok) {
        setOverrides((o) => {
          const copy = { ...o };
          if (previous) copy[assignment.id] = previous;
          else delete copy[assignment.id];
          return copy;
        });
        toast({ title: "บันทึกไม่สำเร็จ", description: result.message ?? "กรุณาลองใหม่อีกครั้ง", tone: "danger" });
      }
    });
    if (next === "done") {
      toast({
        title: "ทำเสร็จแล้ว",
        description: assignment.title,
        tone: "success",
        durationMs: 6000,
        action: { label: "เลิกทำ", onClick: () => toggle(assignment, "todo") },
      });
    }
  }

  const list = (items: Assignment[]) => (
    <ul className="space-y-3">
      {items.map((a, i) => (
        <AgendaCard key={a.id} assignment={a} course={a.course_id ? courseById.get(a.course_id) : undefined} now={now} index={i} onToggle={toggle} />
      ))}
    </ul>
  );

  const { summary } = agenda;
  const todayStart = startOfBangkokDay(now);
  const nothingPending = summary.pendingWithDue === 0;
  const hasTodayContent = agenda.today.slots.length > 0 || agenda.today.assignments.length > 0;

  return (
    <div className="space-y-6">
      <CurrentClassCard slots={slots} courses={courses} />

      <header className="stagger-item rounded-card border border-line bg-surface p-4 shadow-card sm:p-6" style={{ "--i": 0 } as CSSProperties}>
        <p className="text-sm text-ink-3">{formatThaiFullDate(new Date(now))}</p>
        <h1 className="mt-1 break-words text-2xl font-bold text-ink">
          {greetingFor(now)}
          {userName ? ` ${userName}` : ""}
        </h1>
        <p className="mt-1 text-ink-2">{summaryText({ classesToday: summary.classesToday, dueToday: summary.dueToday, overdue: summary.overdue })}</p>
        <label className="mt-3 flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-medium text-ink">
          <input
            type="checkbox"
            checked={showSubmitted}
            onChange={(event) => setShowSubmitted(event.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          แสดงที่ส่งแล้ว
        </label>
      </header>

      {nothingPending && (
        <section aria-label="ไม่มีงานค้าง" className="stagger-item rounded-card border border-success-line bg-success-soft p-5 text-center" style={{ "--i": 1 } as CSSProperties}>
          <p className="text-lg font-bold text-success-ink">
            <span aria-hidden="true">✓ </span>ไม่มีงานค้างแล้ว ทำได้ดีมาก
          </p>
          <p className="mt-1 text-sm text-success-ink">
            {summary.pendingNoDue > 0 ? "เหลือเพียงงานที่ยังไม่มีกำหนดส่ง พักสักหน่อยก็ได้" : "พักสักหน่อยก็ได้ หรือดึงงานใหม่เข้ามา"}
          </p>
          <div className="mt-4 flex flex-col items-center justify-center gap-3 sm:flex-row sm:items-start">
            <ClassroomSyncButton email={email} label="ซิงก์จาก Classroom" />
            <Link href="/assignments" className={buttonClass("primary")}>
              เพิ่มงาน
            </Link>
          </div>
        </section>
      )}

      {agenda.overdue.length > 0 && (
        <Section id="sec-overdue" title="เลยกำหนด" icon="⚠" count={agenda.overdue.length} tone="danger">
          {list(agenda.overdue)}
        </Section>
      )}

      <Section id="sec-today" title="วันนี้">
        {!hasTodayContent ? (
          <p className="rounded-card border border-dashed border-line-strong bg-surface p-4 text-sm text-ink-2">วันนี้ไม่มีคาบเรียนและไม่มีงานครบกำหนด</p>
        ) : (
          <>
            {agenda.today.slots.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink-2">คาบเรียน</h3>
                <ul className="space-y-2">
                  {agenda.today.slots.map((slot, i) => {
                    const course = slot.course_id ? courseById.get(slot.course_id) : undefined;
                    const room = slot.room ?? course?.room;
                    return (
                      <li
                        key={slot.id}
                        className={`stagger-item course flex items-center justify-between gap-3 rounded-card border border-line border-l-[color:var(--course-solid)] bg-surface p-3 ${
                          slot.phase === "finished" ? "opacity-70" : ""
                        }`}
                        style={{ borderLeftWidth: 6, "--i": i, ...courseStyle(course?.color) } as CSSProperties}
                      >
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-ink">
                            {slot.start_time}–{slot.end_time} · {course?.name ?? (slot.course_id ? "ไม่ทราบวิชา" : "ไม่ระบุวิชา")}
                          </p>
                          {room && <p className="text-xs text-ink-3">ห้อง {room}</p>}
                        </div>
                        <span
                          className={`shrink-0 rounded-pill px-2.5 py-0.5 text-xs font-semibold ${
                            slot.phase === "ongoing" ? "bg-primary text-on-primary" : "bg-sunken-2 text-ink-2"
                          }`}
                        >
                          {PHASE_LABEL[slot.phase]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {agenda.today.assignments.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-ink-2">งานที่ครบกำหนดวันนี้</h3>
                {list(agenda.today.assignments)}
              </div>
            )}
          </>
        )}
      </Section>

      {agenda.tomorrow.length > 0 && (
        <Section id="sec-tomorrow" title="พรุ่งนี้">
          <p className="-mt-1 text-sm text-ink-3">{formatDayHeading(addBangkokDays(todayStart, 1), now)}</p>
          {list(agenda.tomorrow)}
        </Section>
      )}

      {(agenda.week.length > 0 || agenda.later.length > 0) && (
        <Section id="sec-week" title="7 วันข้างหน้า">
          {agenda.week.map((day) => (
            <div key={day.key} className="space-y-2">
              <h3 className="text-sm font-semibold text-ink-2">
                {day.label} <span className="font-normal text-ink-3">· {day.items.length} ชิ้น</span>
              </h3>
              {list(day.items)}
            </div>
          ))}
          {agenda.later.length > 0 && (
            <p className="text-sm text-ink-2">
              มีงานอีก {agenda.later.length} ชิ้นที่กำหนดส่งหลังจากนี้{" "}
              <Link href="/assignments" className="-my-2.5 inline-block py-2.5 font-medium text-primary underline">
                ดูทั้งหมด
              </Link>
            </p>
          )}
        </Section>
      )}

      {agenda.recentDone.length > 0 && (
        <Section id="sec-done" title="ส่งแล้วล่าสุด">
          {list(agenda.recentDone)}
        </Section>
      )}

      {agenda.noDue.length > 0 && (
        <details className="group rounded-card border border-line bg-surface">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 text-lg font-bold text-ink [&::-webkit-details-marker]:hidden">
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
            ไม่มีกำหนดส่ง
            <span className="text-sm font-medium text-ink-3">· {agenda.noDue.length} ชิ้น</span>
          </summary>
          <div className="px-3 pb-3 sm:px-4 sm:pb-4">{list(agenda.noDue)}</div>
        </details>
      )}
    </div>
  );
}
