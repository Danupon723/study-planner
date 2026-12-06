"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { GENERIC_ERROR, rawFormValues, type ActionState } from "@/lib/action-state";
import { normalizeTime } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";
import { findOverlappingSlot } from "@/lib/timetable";
import { fieldErrorsFrom, idSchema, slotSchema } from "@/lib/validation";

export async function saveSlot(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const values = rawFormValues(formData);

  const parsed = slotSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), values };
  }
  const { id, ...fields } = parsed.data;

  const supabase = await createClient();

  // ตรวจเวลาซ้อนทับฝั่ง server (คาบอื่นในวันเดียวกันของผู้ใช้คนนี้ — RLS กรองให้แล้ว)
  const { data: sameDay, error: loadError } = await supabase
    .from("timetable_slots")
    .select("id, course_id, day_of_week, start_time, end_time")
    .eq("day_of_week", fields.day_of_week);
  if (loadError) {
    console.error("[saveSlot] load", loadError);
    return { ok: false, message: GENERIC_ERROR, values };
  }

  const existing = (sameDay ?? []).map((s) => ({
    ...s,
    start_time: normalizeTime(s.start_time) ?? s.start_time,
    end_time: normalizeTime(s.end_time) ?? s.end_time,
  }));
  const clash = findOverlappingSlot(fields, existing, id);
  if (clash) {
    const { data: course } = clash.course_id
      ? await supabase.from("courses").select("name").eq("id", clash.course_id).maybeSingle()
      : { data: null };
    const who = course?.name ? `วิชา ${course.name} ` : "";
    return {
      ok: false,
      message: `เวลาซ้อนทับกับ${who}(${clash.start_time}–${clash.end_time}) ในวันเดียวกัน`,
      fieldErrors: { start_time: "เวลาซ้อนทับกับคาบอื่น" },
      values,
    };
  }

  if (id) {
    const { data, error } = await supabase
      .from("timetable_slots")
      .update(fields)
      .eq("id", id)
      .select("id");
    if (error) {
      console.error("[saveSlot] update", error);
      return { ok: false, message: GENERIC_ERROR, values };
    }
    if (!data?.length) return { ok: false, message: "ไม่พบคาบเรียนนี้ อาจถูกลบไปแล้ว", values };
  } else {
    const { error } = await supabase.from("timetable_slots").insert(fields);
    if (error) {
      console.error("[saveSlot] insert", error);
      // 42501 = RLS ปฏิเสธ (เช่น course_id ไม่ใช่ของผู้ใช้), 23503 = วิชาไม่มีอยู่
      const missingCourse = error.code === "42501" || error.code === "23503";
      return { ok: false, message: missingCourse ? "ไม่พบวิชาที่เลือก" : GENERIC_ERROR, values };
    }
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteSlot(id: string): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, message: "รหัสคาบเรียนไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("timetable_slots")
    .delete()
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[deleteSlot]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบคาบเรียนนี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}
