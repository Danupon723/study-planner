"use client";

import { useActionState, useEffect } from "react";
import { saveAssignment } from "@/app/actions/assignments";
import { Field, FormMessage, inputClass, primaryButton, secondaryButton } from "@/components/form-bits";
import { utcToLocalInput } from "@/lib/datetime";
import type { Assignment, Course } from "@/lib/types";

export function AssignmentForm({
  courses,
  assignment,
  onDone,
}: {
  courses: Course[];
  assignment?: Assignment;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveAssignment, null);

  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  const v = state?.values;
  const errors = state?.fieldErrors ?? {};
  // กำหนดส่งเก็บเป็น UTC แสดงในช่องกรอกเป็นเวลา Asia/Bangkok
  const dueDefault = v?.due_at ?? (assignment?.due_at ? utcToLocalInput(assignment.due_at) : "");

  return (
    <form action={action} className="space-y-4">
      {assignment && <input type="hidden" name="id" value={assignment.id} />}

      <Field label="ชื่องาน *" htmlFor="asg-title" error={errors.title}>
        <input
          id="asg-title"
          name="title"
          required
          maxLength={200}
          defaultValue={v?.title ?? assignment?.title ?? ""}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? "asg-title-error" : undefined}
          className={inputClass}
        />
      </Field>

      <Field label="รายละเอียด" htmlFor="asg-desc" error={errors.description}>
        <textarea
          id="asg-desc"
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={v?.description ?? assignment?.description ?? ""}
          className={inputClass}
        />
      </Field>

      <Field label="วิชา" htmlFor="asg-course" error={errors.course_id}>
        <select
          id="asg-course"
          name="course_id"
          defaultValue={v?.course_id ?? assignment?.course_id ?? ""}
          className={inputClass}
        >
          <option value="">ไม่ระบุวิชา</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.name}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="กำหนดส่ง"
        htmlFor="asg-due"
        error={errors.due_at}
        hint="เวลาประเทศไทย (Asia/Bangkok) — เว้นว่างได้ถ้าไม่มีกำหนดส่ง"
      >
        <input
          id="asg-due"
          name="due_at"
          type="datetime-local"
          defaultValue={dueDefault}
          aria-invalid={Boolean(errors.due_at)}
          aria-describedby={errors.due_at ? "asg-due-error" : undefined}
          className={inputClass}
        />
      </Field>

      <FormMessage state={state} />

      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onDone} disabled={pending}>
          ยกเลิก
        </button>
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "กำลังบันทึก..." : assignment ? "บันทึกการแก้ไข" : "เพิ่มงาน"}
        </button>
      </div>
    </form>
  );
}
