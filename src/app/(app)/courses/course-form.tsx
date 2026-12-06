"use client";

import { useActionState, useEffect } from "react";
import { saveCourse } from "@/app/actions/courses";
import { Field, FormMessage, inputClass, primaryButton, secondaryButton } from "@/components/form-bits";
import { COURSE_COLORS } from "@/lib/colors";
import type { Course } from "@/lib/types";

export function CourseForm({ course, onDone }: { course?: Course; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveCourse, null);

  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  const v = state?.values;
  const errors = state?.fieldErrors ?? {};
  const selectedColor = v ? (v.color ?? "") : (course?.color ?? "");

  return (
    <form action={action} className="space-y-4">
      {course && <input type="hidden" name="id" value={course.id} />}

      <Field label="ชื่อวิชา *" htmlFor="course-name" error={errors.name}>
        <input
          id="course-name"
          name="name"
          required
          maxLength={100}
          defaultValue={v?.name ?? course?.name ?? ""}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "course-name-error" : undefined}
          className={inputClass}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ครูผู้สอน" htmlFor="course-teacher" error={errors.teacher}>
          <input
            id="course-teacher"
            name="teacher"
            maxLength={100}
            defaultValue={v?.teacher ?? course?.teacher ?? ""}
            className={inputClass}
          />
        </Field>
        <Field label="ห้องเรียน" htmlFor="course-room" error={errors.room}>
          <input
            id="course-room"
            name="room"
            maxLength={50}
            defaultValue={v?.room ?? course?.room ?? ""}
            className={inputClass}
          />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">สี</legend>
        <div className="flex flex-wrap gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-2.5 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:focus-visible]:outline-2">
            <input type="radio" name="color" value="" defaultChecked={selectedColor === ""} className="sr-only" />
            <span className="h-4 w-4 rounded-full border border-dashed border-line-strong" aria-hidden="true" />
            ไม่ระบุ
          </label>
          {COURSE_COLORS.map((color) => (
            <label
              key={color.value}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-2.5 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:focus-visible]:outline-2"
            >
              <input
                type="radio"
                name="color"
                value={color.value}
                defaultChecked={selectedColor === color.value}
                className="sr-only"
              />
              <span className="h-4 w-4 rounded-full" style={{ backgroundColor: color.value }} aria-hidden="true" />
              {color.label}
            </label>
          ))}
        </div>
        {errors.color && <p className="text-xs font-medium text-danger-ink">{errors.color}</p>}
      </fieldset>

      <FormMessage state={state} />

      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onDone} disabled={pending}>
          ยกเลิก
        </button>
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "กำลังบันทึก..." : course ? "บันทึกการแก้ไข" : "เพิ่มวิชา"}
        </button>
      </div>
    </form>
  );
}
