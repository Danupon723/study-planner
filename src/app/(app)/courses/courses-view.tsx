"use client";

import { useCallback, useState } from "react";
import { deleteCourse } from "@/app/actions/courses";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Dialog } from "@/components/dialog";
import { EmptyState, PageHeader, primaryButton, smallButton } from "@/components/form-bits";
import { safeCourseColor } from "@/lib/colors";
import type { Course } from "@/lib/types";
import { CourseForm } from "./course-form";

export type CourseWithCounts = Course & { slotCount: number; assignmentCount: number };

export function CoursesView({ courses }: { courses: CourseWithCounts[] }) {
  // "new" = เพิ่มวิชาใหม่, Course = แก้ไขวิชานั้น, null = ปิด
  const [editing, setEditing] = useState<Course | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="วิชา"
        action={
          <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
            + เพิ่มวิชา
          </button>
        }
      />

      {courses.length === 0 ? (
        <EmptyState title="ยังไม่มีวิชา">เริ่มต้นด้วยการเพิ่มวิชาแรก แล้วจึงจัดตารางเรียนและบันทึกงานได้</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <li
              key={course.id}
              className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
              style={{ borderLeftWidth: 6, borderLeftColor: safeCourseColor(course.color) }}
            >
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold text-zinc-900">{course.name}</h2>
                <dl className="mt-1 space-y-0.5 text-sm text-zinc-600">
                  <div className="flex gap-1">
                    <dt className="text-zinc-500">ครู:</dt>
                    <dd className="truncate">{course.teacher ?? "-"}</dd>
                  </div>
                  <div className="flex gap-1">
                    <dt className="text-zinc-500">ห้อง:</dt>
                    <dd className="truncate">{course.room ?? "-"}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-xs text-zinc-500">
                  {course.slotCount} คาบ · {course.assignmentCount} งาน
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={smallButton}
                  aria-label={`แก้ไขวิชา ${course.name}`}
                  onClick={() => setEditing(course)}
                >
                  แก้ไข
                </button>
                <ConfirmDelete
                  triggerAriaLabel={`ลบวิชา ${course.name}`}
                  title={`ลบวิชา "${course.name}" ?`}
                  onConfirm={() => deleteCourse(course.id)}
                >
                  <p>
                    <strong>คาบเรียนทั้งหมดของวิชานี้จะถูกลบด้วย</strong>
                    {course.slotCount > 0 ? ` (${course.slotCount} คาบ)` : ""}
                  </p>
                  <p>
                    งานที่เกี่ยวข้องจะยังอยู่ แต่จะไม่มีวิชากำกับ
                    {course.assignmentCount > 0 ? ` (${course.assignmentCount} งาน)` : ""}
                  </p>
                  <p>การลบนี้ย้อนกลับไม่ได้</p>
                </ConfirmDelete>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={editing !== null}
        onClose={close}
        title={editing && editing !== "new" ? "แก้ไขวิชา" : "เพิ่มวิชา"}
      >
        <CourseForm key={editing === "new" ? "new" : (editing?.id ?? "none")} course={editing && editing !== "new" ? editing : undefined} onDone={close} />
      </Dialog>
    </div>
  );
}
