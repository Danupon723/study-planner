"use client";

import { useCallback, useState, useTransition } from "react";
import { deleteAssignment, setAssignmentStatus } from "@/app/actions/assignments";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Dialog } from "@/components/dialog";
import { DueBadge } from "@/components/due-badge";
import { EmptyState, PageHeader, inputClass, primaryButton, smallButton } from "@/components/form-bits";
import { useNow } from "@/components/now-provider";
import {
  filterAssignments,
  getDueState,
  sortAssignments,
  type CourseFilter,
  type StatusFilter,
} from "@/lib/assignments";
import { safeCourseColor } from "@/lib/colors";
import { formatThaiDateTime } from "@/lib/datetime";
import type { Assignment, Course } from "@/lib/types";
import { AssignmentForm } from "./assignment-form";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "ทั้งหมด" },
  { value: "todo", label: "ยังไม่ส่ง" },
  { value: "done", label: "ส่งแล้ว" },
  { value: "overdue", label: "เกินกำหนด" },
];

function StatusToggle({ assignment }: { assignment: Assignment }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = assignment.status === "done";

  return (
    <div>
      <input
        type="checkbox"
        checked={done}
        disabled={pending}
        aria-label={`${done ? "ยกเลิกการส่ง" : "ส่งแล้ว"}: ${assignment.title}`}
        onChange={() =>
          startTransition(async () => {
            const result = await setAssignmentStatus(assignment.id, done ? "todo" : "done");
            setError(result?.ok ? null : (result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"));
          })
        }
        className="mt-1 h-5 w-5 cursor-pointer accent-indigo-600 disabled:cursor-wait"
      />
      {error && (
        <p role="alert" className="mt-1 max-w-24 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function AssignmentsView({
  courses,
  assignments,
}: {
  courses: Course[];
  assignments: Assignment[];
}) {
  const now = useNow();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [course, setCourse] = useState<CourseFilter>("all");
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);

  const courseById = new Map(courses.map((c) => [c.id, c]));
  const sorted = sortAssignments(assignments);
  const visible = filterAssignments(sorted, { status, course }, now);

  const counts: Record<StatusFilter, number> = {
    all: assignments.length,
    todo: assignments.filter((a) => a.status === "todo").length,
    done: assignments.filter((a) => a.status === "done").length,
    overdue: assignments.filter((a) => getDueState(a, now) === "overdue").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="งานและกำหนดส่ง"
        action={
          <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
            + เพิ่มงาน
          </button>
        }
      />

      {assignments.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={status === f.value}
                onClick={() => setStatus(f.value)}
                className={`rounded-full border px-3 py-1 text-sm font-medium ${
                  status === f.value
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {f.label} ({counts[f.value]})
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="course-filter" className="text-sm text-zinc-700">
              วิชา
            </label>
            <select
              id="course-filter"
              value={course}
              onChange={(event) => setCourse(event.target.value)}
              className={`${inputClass} w-auto`}
            >
              <option value="all">ทุกวิชา</option>
              <option value="none">ไม่ระบุวิชา</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {assignments.length === 0 ? (
        <EmptyState title="ยังไม่มีงาน">กด &quot;เพิ่มงาน&quot; เพื่อบันทึกงานและกำหนดส่งชิ้นแรก</EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState title="ไม่พบงานตามตัวกรองที่เลือก">ลองเปลี่ยนตัวกรองสถานะหรือวิชา</EmptyState>
      ) : (
        <ul className="space-y-3">
          {visible.map((a) => {
            const c = a.course_id ? courseById.get(a.course_id) : undefined;
            const state = getDueState(a, now);
            const done = a.status === "done";
            return (
              <li
                key={a.id}
                className={`flex gap-3 rounded-2xl border bg-white p-4 shadow-sm ${
                  state === "overdue"
                    ? "border-red-300"
                    : state === "soon"
                      ? "border-amber-400"
                      : "border-zinc-200"
                }`}
              >
                <StatusToggle assignment={a} />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className={`font-semibold ${done ? "text-zinc-500 line-through" : "text-zinc-900"}`}>
                    {a.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-600">
                    {c ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: safeCourseColor(c.color) }}
                          aria-hidden="true"
                        />
                        {c.name}
                      </span>
                    ) : (
                      <span className="text-zinc-500">ไม่ระบุวิชา</span>
                    )}
                    {a.due_at && <span>ส่ง {formatThaiDateTime(new Date(a.due_at))} น.</span>}
                  </div>
                  <div>
                    <DueBadge assignment={a} />
                  </div>
                  {a.description && (
                    <p className="whitespace-pre-line text-sm text-zinc-600">{a.description}</p>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      className={smallButton}
                      aria-label={`แก้ไขงาน ${a.title}`}
                      onClick={() => setEditing(a)}
                    >
                      แก้ไข
                    </button>
                    <ConfirmDelete
                      triggerAriaLabel={`ลบงาน ${a.title}`}
                      title="ลบงานนี้ ?"
                      onConfirm={() => deleteAssignment(a.id)}
                    >
                      <p>&quot;{a.title}&quot;</p>
                      <p>การลบนี้ย้อนกลับไม่ได้</p>
                    </ConfirmDelete>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={editing !== null}
        onClose={close}
        title={editing && editing !== "new" ? "แก้ไขงาน" : "เพิ่มงาน"}
      >
        <AssignmentForm
          key={editing === "new" ? "new" : (editing?.id ?? "none")}
          courses={courses}
          assignment={editing && editing !== "new" ? editing : undefined}
          onDone={close}
        />
      </Dialog>
    </div>
  );
}
