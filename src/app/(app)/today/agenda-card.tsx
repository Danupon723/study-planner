"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { getDueState } from "@/lib/assignments";
import { formatClock, formatDueLabel, formatShortThaiDate } from "@/lib/agenda";
import { courseStyle } from "@/lib/colors";
import type { Assignment, Course } from "@/lib/types";

/** ป้ายสถานะ: มีทั้งไอคอนและข้อความ (ไม่พึ่งสีอย่างเดียว) */
function StatusChip({ assignment, now }: { assignment: Assignment; now: number }) {
  const state = getDueState(assignment, now);
  if (state === "done") {
    return <Chip tone="border-success-line bg-success-soft text-success-ink" icon="✓" text={assignment.submitted ? "ส่งแล้ว" : "ทำเสร็จแล้ว"} />;
  }
  if (state === "overdue") return <Chip tone="border-danger-line bg-danger-soft text-danger-ink" icon="⚠" text="เลยกำหนด" />;
  if (state === "soon") return <Chip tone="border-warning-line bg-warning-soft text-warning-ink" icon="⏰" text="ใกล้ครบกำหนด" />;
  if (state === "none") return <Chip tone="border-line-strong bg-sunken text-ink-2" icon="–" text="ไม่มีกำหนดส่ง" />;
  return <Chip tone="border-line-strong bg-sunken text-ink-2" icon="•" text="รอส่ง" />;
}

function Chip({ tone, icon, text }: { tone: string; icon: string; text: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-xs font-semibold ${tone}`}>
      <span aria-hidden="true">{icon}</span>
      {text}
    </span>
  );
}

/**
 * การ์ดงานของหน้า "วันนี้": ทั้งใบกดไปหน้ารายละเอียดได้ (ลิงก์ที่ชื่องานขยายเต็มการ์ด)
 * ส่วนปุ่ม "ทำเสร็จแล้ว" อยู่เหนือชั้นลิงก์ จึงกดแยกได้โดยไม่เปิดหน้ารายละเอียด
 */
export function AgendaCard({
  assignment,
  course,
  now,
  index,
  onToggle,
}: {
  assignment: Assignment;
  course: Course | undefined;
  now: number;
  index: number;
  onToggle: (assignment: Assignment, next: "todo" | "done") => void;
}) {
  const done = assignment.status === "done";
  const due = assignment.due_at ? Date.parse(assignment.due_at) : NaN;
  const hasDue = !Number.isNaN(due);
  const timeText = !hasDue ? null : done ? `กำหนดส่ง ${formatShortThaiDate(due, now)} ${formatClock(due)}` : formatDueLabel(due, now);
  const lockedByClassroom = assignment.submitted === true;

  return (
    <li
      className="stagger-item course relative rounded-card border border-line border-l-[color:var(--course-solid)] bg-surface p-3 shadow-card has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-[color:var(--focus)]"
      style={{ borderLeftWidth: 6, "--i": index, ...courseStyle(course?.color) } as CSSProperties}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-pill border border-[color:var(--course-solid)] bg-[color:var(--course-soft)] px-2 py-0.5 text-xs font-semibold text-[color:var(--course-ink)]">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--course-solid)]" aria-hidden="true" />
          <span className="truncate">{course?.name ?? "ไม่ระบุวิชา"}</span>
        </span>
        <StatusChip assignment={assignment} now={now} />
      </div>

      <h3 className={`mt-2 break-words font-semibold ${done ? "text-ink-2 line-through decoration-1" : "text-ink"}`}>
        <Link href={`/assignments/${assignment.id}`} className="after:absolute after:inset-0 after:rounded-card after:content-['']">
          {assignment.title}
        </Link>
      </h3>
      {timeText && <p className="mt-0.5 text-sm text-ink-2">{timeText}</p>}

      <div className="relative z-10 mt-2">
        {lockedByClassroom ? (
          <p className="text-xs text-ink-3">ส่งแล้วใน Classroom</p>
        ) : (
          <button
            type="button"
            aria-pressed={done}
            onClick={() => onToggle(assignment, done ? "todo" : "done")}
            className={`btn inline-flex min-h-11 items-center gap-2 rounded-control border px-3 text-sm font-semibold ${
              done ? "border-success-line bg-success-soft text-success-ink" : "border-line-strong bg-surface text-ink"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 items-center justify-center rounded-md border-2 text-xs ${
                done ? "border-success-ink bg-success-ink text-success-soft" : "border-line-strong"
              }`}
            >
              {done ? "✓" : ""}
            </span>
            ทำเสร็จแล้ว (ในแอป)
          </button>
        )}
      </div>
    </li>
  );
}
