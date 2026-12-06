"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { GENERIC_ERROR, rawFormValues, type ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";
import { courseSchema, fieldErrorsFrom, idSchema, teacherManualSchema } from "@/lib/validation";

export async function saveCourse(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const values = rawFormValues(formData);

  const parsed = courseSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), values };
  }
  const { id, ...fields } = parsed.data;

  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase.from("courses").update(fields).eq("id", id).select("id");
    if (error) {
      console.error("[saveCourse] update", error);
      return { ok: false, message: GENERIC_ERROR, values };
    }
    if (!data?.length) return { ok: false, message: "ไม่พบวิชานี้ อาจถูกลบไปแล้ว", values };
  } else {
    const { error } = await supabase.from("courses").insert(fields);
    if (error) {
      console.error("[saveCourse] insert", error);
      return { ok: false, message: GENERIC_ERROR, values };
    }
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/** ลบวิชา: คาบเรียนและงานคงอยู่ แต่ course_id เป็น null (FK แบบ SET NULL ตั้งแต่ migration 005) */
export async function setCourseHidden(id: string, hidden: boolean): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success || typeof hidden !== "boolean") return { ok: false, message: "ข้อมูลไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .update({ hidden })
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[setCourseHidden]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบวิชานี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCourse(id: string): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, message: "รหัสวิชาไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data, error } = await supabase.from("courses").delete().eq("id", parsedId.data).select("id");
  if (error) {
    console.error("[deleteCourse]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบวิชานี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * ตั้ง/ล้างชื่ออาจารย์ที่ผู้ใช้กรอกเอง (courses.teacher_manual) — ซิงก์ไม่เขียนคอลัมน์นี้
 * ผู้ใช้มาจาก session (RLS ให้แก้ได้เฉพาะวิชาของตัวเอง); value = null หรือ "" คือล้างค่า
 */
export async function setCourseTeacherManual(id: string, value: string | null): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsedValue = teacherManualSchema.safeParse(value);
  if (!parsedId.success) return { ok: false, message: "ข้อมูลไม่ถูกต้อง" };
  if (!parsedValue.success) {
    return { ok: false, message: parsedValue.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .update({ teacher_manual: parsedValue.data })
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[setCourseTeacherManual]", error.code);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบวิชานี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}
