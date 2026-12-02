"use client";

import { useActionState, useEffect } from "react";
import { saveSlot } from "@/app/actions/timetable";
import { Field, FormMessage, inputClass, primaryButton, secondaryButton } from "@/components/form-bits";
import { DAY_NAMES_TH } from "@/lib/datetime";
import type { Course, TimetableSlot } from "@/lib/types";

export function SlotForm({
  courses,
  slot,
  defaultDay,
  onDone,
}: {
  courses: Course[];
  slot?: TimetableSlot;
  defaultDay?: number;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(saveSlot, null);

  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  const v = state?.values;
  const errors = state?.fieldErrors ?? {};
  const day = v?.day_of_week ?? String(slot?.day_of_week ?? defaultDay ?? 1);

  return (
    <form action={action} className="space-y-4">
      {slot && <input type="hidden" name="id" value={slot.id} />}

      <Field label="วิชา *" htmlFor="slot-course" error={errors.course_id}>
        <select
          id="slot-course"
          name="course_id"
          required
          defaultValue={v?.course_id ?? slot?.course_id ?? ""}
          aria-invalid={Boolean(errors.course_id)}
          aria-describedby={errors.course_id ? "slot-course-error" : undefined}
          className={inputClass}
        >
          <option value="" disabled>
            เลือกวิชา
          </option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="วัน *" htmlFor="slot-day" error={errors.day_of_week}>
        <select id="slot-day" name="day_of_week" required defaultValue={day} className={inputClass}>
          {DAY_NAMES_TH.map((name, index) => (
            <option key={name} value={index + 1}>
              วัน{name}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="เวลาเริ่ม *" htmlFor="slot-start" error={errors.start_time}>
          <input
            id="slot-start"
            name="start_time"
            type="time"
            required
            defaultValue={v?.start_time ?? slot?.start_time ?? "08:30"}
            aria-invalid={Boolean(errors.start_time)}
            aria-describedby={errors.start_time ? "slot-start-error" : undefined}
            className={inputClass}
          />
        </Field>
        <Field label="เวลาสิ้นสุด *" htmlFor="slot-end" error={errors.end_time}>
          <input
            id="slot-end"
            name="end_time"
            type="time"
            required
            defaultValue={v?.end_time ?? slot?.end_time ?? "09:30"}
            aria-invalid={Boolean(errors.end_time)}
            aria-describedby={errors.end_time ? "slot-end-error" : undefined}
            className={inputClass}
          />
        </Field>
      </div>

      <Field
        label="ห้อง"
        htmlFor="slot-room"
        error={errors.room}
        hint="เว้นว่างเพื่อใช้ห้องของวิชา"
      >
        <input
          id="slot-room"
          name="room"
          maxLength={50}
          defaultValue={v?.room ?? slot?.room ?? ""}
          className={inputClass}
        />
      </Field>

      <FormMessage state={state} />

      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onDone} disabled={pending}>
          ยกเลิก
        </button>
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "กำลังบันทึก..." : slot ? "บันทึกการแก้ไข" : "เพิ่มคาบเรียน"}
        </button>
      </div>
    </form>
  );
}
