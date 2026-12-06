"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setAssignmentStatus } from "@/app/actions/assignments";
import { DueBadge } from "@/components/due-badge";
import { secondaryButton } from "@/components/form-bits";
import { courseStyle } from "@/lib/colors";
import type { PostMaterial } from "@/lib/classroom/posts";
import { formatThaiDateTime } from "@/lib/datetime";
import type { AssignmentDetail, CourseDetail } from "@/lib/data";

const MATERIAL_LABEL: Record<PostMaterial["type"], string> = {
  drive: "Drive",
  youtube: "YouTube",
  link: "ลิงก์",
  form: "ฟอร์ม",
};

const WORK_TYPE_LABEL: Record<string, string> = {
  ASSIGNMENT: "งาน",
  SHORT_ANSWER_QUESTION: "คำถามตอบสั้น",
  MULTIPLE_CHOICE_QUESTION: "คำถามปรนัย",
};

const formatPoints = (n: number) => new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 }).format(n);

/** คะแนน: "ได้ 8 / 10 คะแนน", "เต็ม 10 คะแนน" หรือ null ถ้าไม่มีข้อมูล */
export function describePoints(grade: number | null, max: number | null): string | null {
  if (grade !== null && max !== null) return `${formatPoints(grade)} / ${formatPoints(max)} คะแนน`;
  if (grade !== null) return `${formatPoints(grade)} คะแนน`;
  if (max !== null) return `เต็ม ${formatPoints(max)} คะแนน`;
  return null;
}

function DoneToggle({ assignment }: { assignment: AssignmentDetail }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = assignment.status === "done";
  const locked = assignment.source === "classroom" && assignment.submitted === true;

  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-pressed={done}
        disabled={pending || locked}
        className={`${secondaryButton} ${done ? "border-success-line bg-success-soft text-success-ink" : ""}`}
        onClick={() =>
          startTransition(async () => {
            const result = await setAssignmentStatus(assignment.id, done ? "todo" : "done");
            setError(result?.ok ? null : (result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"));
          })
        }
      >
        {done ? "✓ ทำเสร็จแล้ว (ในแอป)" : "ทำเสร็จแล้ว (ในแอป)"}
      </button>
      {locked && <p className="text-xs text-ink-2">ส่งแล้วใน Classroom จึงยกเลิกในแอปไม่ได้</p>}
      {error && (
        <p role="alert" className="text-xs text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

export function AssignmentDetailView({
  assignment,
  course,
}: {
  assignment: AssignmentDetail;
  course: CourseDetail | null;
}) {
  const points = describePoints(assignment.assigned_grade, assignment.max_points);
  const workType = assignment.work_type ? (WORK_TYPE_LABEL[assignment.work_type] ?? null) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/assignments" className="text-sm font-medium text-primary underline">
        ← กลับไปรายการงาน
      </Link>

      <header className="space-y-2">
        <h1 className="break-words text-2xl font-bold text-ink">{assignment.title}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
          {course ? (
            <Link href={`/courses/${course.id}`} className="inline-flex items-center gap-1.5 underline">
              <span
                className="course bg-[color:var(--course-solid)] h-2.5 w-2.5 rounded-full"
                style={courseStyle(course.color)}
                aria-hidden="true"
              />
              {course.name}
            </Link>
          ) : (
            <span className="text-ink-3">ไม่ระบุวิชา</span>
          )}
          {workType && <span>{workType}</span>}
          {assignment.topic_name && <span>หัวข้อ: {assignment.topic_name}</span>}
        </div>
      </header>

      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface p-4 text-sm">
        <dt className="text-ink-3">กำหนดส่ง</dt>
        <dd>{assignment.due_at ? `${formatThaiDateTime(new Date(assignment.due_at))} น.` : "ไม่มีกำหนดส่ง"}</dd>
        <dt className="text-ink-3">สถานะ</dt>
        <dd className="flex flex-wrap items-center gap-2">
          <DueBadge assignment={assignment} />
          {assignment.submission_state === "RETURNED" && (
            <span className="rounded-md border border-success-line bg-success-soft px-2 py-0.5 text-xs font-semibold text-success-ink">
              ตรวจแล้ว
            </span>
          )}
          {assignment.hidden && (
            <span className="rounded-md border border-line-strong bg-sunken px-2 py-0.5 text-xs font-semibold text-ink-2">
              ซ่อนอยู่
            </span>
          )}
        </dd>
        {points && (
          <>
            <dt className="text-ink-3">คะแนน</dt>
            <dd>{points}</dd>
          </>
        )}
      </dl>

      {assignment.description && (
        <section aria-labelledby="desc-h" className="space-y-1">
          <h2 id="desc-h" className="text-sm font-semibold text-ink-2">
            คำอธิบาย
          </h2>
          {/* ข้อความธรรมดาเท่านั้น (React escape ให้) คงบรรทัดใหม่ ไม่ใช้ dangerouslySetInnerHTML */}
          <p className="whitespace-pre-line break-words text-sm text-ink">{assignment.description}</p>
        </section>
      )}

      {assignment.materials.length > 0 && (
        <section aria-labelledby="mat-h" className="space-y-1.5">
          <h2 id="mat-h" className="text-sm font-semibold text-ink-2">
            ไฟล์แนบ ({assignment.materials.length})
          </h2>
          <ul className="flex flex-col gap-1.5">
            {assignment.materials.map((m, i) => (
              <li key={`${m.url}-${i}`} className="min-w-0">
                {m.url && (
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-sm text-ink hover:bg-sunken"
                  >
                    <span className="shrink-0 rounded bg-sunken-2 px-1.5 py-0.5 text-xs font-medium text-ink-2">
                      {MATERIAL_LABEL[m.type]}
                    </span>
                    <span className="min-w-0 break-words">{m.title}</span>
                    <span className="sr-only"> (เปิดในแท็บใหม่)</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-start gap-3">
        <DoneToggle assignment={assignment} />
        {assignment.link_url && (
          <a
            href={assignment.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className={secondaryButton}
            aria-label={`เปิดงาน ${assignment.title} ใน Classroom (แท็บใหม่)`}
          >
            เปิดใน Classroom
          </a>
        )}
      </div>
    </div>
  );
}
