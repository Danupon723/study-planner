"use client";

import { displayTeacher } from "@/lib/courses";
import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { deleteCourse, setCourseHidden } from "@/app/actions/courses";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Dialog } from "@/components/dialog";
import { EmptyState, PageHeader, primaryButton, smallButton } from "@/components/form-bits";
import { Fab } from "@/components/ui/fab";
import { courseStyle } from "@/lib/colors";
import type { Course } from "@/lib/types";
import { CourseForm } from "./course-form";

export type CourseWithCounts = Course & { slotCount: number; assignmentCount: number };

function HideCourseButton({ course, hide }: { course: Course; hide: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={smallButton}
        disabled={pending}
        aria-label={`${hide ? "ซ่อนวิชา" : "เอาวิชากลับมา"} ${course.name}`}
        onClick={() =>
          startTransition(async () => {
            const result = await setCourseHidden(course.id, hide);
            setError(result?.ok ? null : (result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"));
          })
        }
      >
        {pending ? "กำลังบันทึก..." : hide ? "ซ่อนวิชา" : "เอากลับมา"}
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-danger-ink">
          {error}
        </p>
      )}
    </>
  );
}

export function CoursesView({
  courses,
  hiddenCourses,
}: {
  courses: CourseWithCounts[];
  hiddenCourses: Course[];
}) {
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
      <Fab label="เพิ่มวิชา" onClick={() => setEditing("new")} />

      {courses.length === 0 ? (
        <EmptyState
          title="ยังไม่มีวิชา"
          action={
            <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
              เพิ่มวิชาแรก
            </button>
          }
        >
          เพิ่มวิชาแรก แล้วจึงจัดตารางเรียนและบันทึกงานได้ หรือซิงก์วิชาจาก Google Classroom จากการ์ดซิงก์ที่แถบด้านข้าง (บนมือถืออยู่ในเมนู &quot;เพิ่มเติม&quot;)
        </EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <li
              key={course.id}
              className="course flex flex-col gap-3 rounded-2xl border border-line border-l-[color:var(--course-solid)] bg-surface p-4 shadow-sm"
              style={{ borderLeftWidth: 6, ...courseStyle(course.color) }}
            >
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-lg font-semibold text-ink">
                  <Link href={`/courses/${course.id}`} className="hover:underline">
                    {course.name}
                  </Link>
                </h2>
                {/* แถวที่ไม่มีข้อมูลจะไม่แสดง (ไม่ขึ้น "-" หรือ null) */}
                <dl className="mt-1 space-y-0.5 text-sm text-ink-2">
                  {[
                    ["ครู", displayTeacher(course)],
                    ["ห้อง", course.room],
                    ["ตอน", course.section],
                  ].map(
                    ([label, value]) =>
                      value?.trim() && (
                        <div key={label} className="flex gap-1">
                          <dt className="shrink-0 text-ink-3">{label}:</dt>
                          <dd className="break-words">{value}</dd>
                        </div>
                      ),
                  )}
                </dl>
                <p className="mt-2 text-xs text-ink-3">
                  {course.slotCount} คาบ ·{" "}
                  {course.assignmentCount > 0 ? (
                    <Link
                      href={`/assignments?course=${encodeURIComponent(course.id)}&status=all`}
                      className="font-medium text-primary underline"
                    >
                      {course.assignmentCount} งาน
                    </Link>
                  ) : (
                    "0 งาน"
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={smallButton}
                  aria-label={`แก้ไขวิชา ${course.name}`}
                  onClick={() => setEditing(course)}
                >
                  แก้ไข
                </button>
                {course.source === "classroom" && <HideCourseButton course={course} hide />}
                <ConfirmDelete
                  triggerAriaLabel={`ลบวิชา ${course.name}`}
                  title={`ลบวิชา "${course.name}" ?`}
                  onConfirm={() => deleteCourse(course.id)}
                >
                  <p>
                    คาบเรียนของวิชานี้จะยังอยู่ แต่กลายเป็นคาบ &quot;ไม่ระบุวิชา&quot; (แก้ไขเพื่อเลือกวิชาใหม่ได้)
                    {course.slotCount > 0 ? ` (${course.slotCount} คาบ)` : ""}
                  </p>
                  <p>
                    งานที่เกี่ยวข้องจะยังอยู่ แต่จะไม่มีวิชากำกับ
                    {course.assignmentCount > 0 ? ` (${course.assignmentCount} งาน)` : ""}
                  </p>
                  <p>ประกาศและเอกสารประกอบของวิชานี้จะถูกลบ การลบนี้ย้อนกลับไม่ได้</p>
                </ConfirmDelete>
              </div>
            </li>
          ))}
        </ul>
      )}

      {hiddenCourses.length > 0 && (
        <section className="space-y-2 border-t border-line pt-4" aria-label="วิชาที่ซ่อน">
          <h2 className="text-sm font-semibold text-ink">วิชาที่ซ่อน ({hiddenCourses.length})</h2>
          <p className="text-xs text-ink-3">
            วิชาที่ซ่อนจะไม่แสดงในตารางเรียนและรายการงาน และการซิงก์ครั้งต่อไปจะไม่ทำให้กลับมา
          </p>
          <ul className="space-y-2">
            {hiddenCourses.map((course) => (
              <li
                key={course.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2"
              >
                <span className="min-w-0 break-words text-sm text-ink-2">{course.name}</span>
                <HideCourseButton course={course} hide={false} />
              </li>
            ))}
          </ul>
        </section>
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
