"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { GENERIC_ERROR, rawFormValues, type ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";
import {
  assignmentSchema,
  assignmentStatusSchema,
  fieldErrorsFrom,
  idSchema,
} from "@/lib/validation";

function courseRefError(code: string | undefined) {
  // 42501 = RLS ปฏิเสธ (วิชาไม่ใช่ของผู้ใช้), 23503 = วิชาไม่มีอยู่
  return code === "42501" || code === "23503" ? "ไม่พบวิชาที่เลือก" : GENERIC_ERROR;
}

export async function saveAssignment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const values = rawFormValues(formData);

  const parsed = assignmentSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error), values };
  }
  const { id, ...fields } = parsed.data;

  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase
      .from("assignments")
      .update(fields)
      .eq("id", id)
      .select("id");
    if (error) {
      console.error("[saveAssignment] update", error);
      return { ok: false, message: courseRefError(error.code), values };
    }
    if (!data?.length) return { ok: false, message: "ไม่พบงานนี้ อาจถูกลบไปแล้ว", values };
  } else {
    const { error } = await supabase.from("assignments").insert(fields);
    if (error) {
      console.error("[saveAssignment] insert", error);
      return { ok: false, message: courseRefError(error.code), values };
    }
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setAssignmentStatus(id: string, status: string): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  const parsedStatus = assignmentStatusSchema.safeParse(status);
  if (!parsedId.success || !parsedStatus.success) {
    return { ok: false, message: "ข้อมูลไม่ถูกต้อง" };
  }

  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("assignments")
    .select("source, status")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) {
    console.error("[setAssignmentStatus] read", readError);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!current) return { ok: false, message: "ไม่พบงานนี้ อาจถูกลบไปแล้ว" };

  // งานจาก Classroom: ซิงก์เขียนทับ status ทุกครั้ง จึงเก็บที่ติ๊กเองใน is_done_local (ซิงก์ไม่แตะ)
  // และถ้า Classroom บอกว่าส่งแล้ว ยกเลิกในแอปไม่ได้
  const fromClassroom = current.source === "classroom";
  if (fromClassroom && current.status === "done" && parsedStatus.data === "todo") {
    return { ok: false, message: "งานนี้ส่งแล้วใน Classroom จึงยกเลิกในแอปไม่ได้" };
  }
  const changes = fromClassroom
    ? { is_done_local: parsedStatus.data === "done" }
    : { status: parsedStatus.data };

  const { data, error } = await supabase
    .from("assignments")
    .update(changes)
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[setAssignmentStatus]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบงานนี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setAssignmentHidden(id: string, hidden: boolean): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success || typeof hidden !== "boolean") return { ok: false, message: "ข้อมูลไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .update({ hidden })
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[setAssignmentHidden]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบงานนี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}

/** ลบข้อมูลที่นำเข้าจาก Classroom ทั้งหมดของผู้ใช้นี้ (source ไม่ใช่ manual) — RLS จำกัดเฉพาะแถวของตัวเอง */
export async function deleteClassroomData(): Promise<ActionState> {
  const user = await requireUser();
  const supabase = await createClient();

  // ลบโพสต์ (ประกาศ/เอกสารประกอบ) ก่อน แล้วลบงาน แล้วค่อยลบวิชา (งาน manual ที่ผูกกับวิชาที่นำเข้าจะถูกตั้งเป็น "ไม่ระบุวิชา")
  const posts = await supabase.from("course_posts").delete().eq("user_id", user.id).neq("source", "manual");
  if (posts.error) {
    console.error("[deleteClassroomData] posts", posts.error);
    return { ok: false, message: GENERIC_ERROR };
  }
  const assignments = await supabase
    .from("assignments")
    .delete()
    .eq("user_id", user.id)
    .neq("source", "manual");
  if (assignments.error) {
    console.error("[deleteClassroomData] assignments", assignments.error);
    return { ok: false, message: GENERIC_ERROR };
  }
  const courses = await supabase.from("courses").delete().eq("user_id", user.id).neq("source", "manual");
  if (courses.error) {
    console.error("[deleteClassroomData] courses", courses.error);
    return { ok: false, message: GENERIC_ERROR };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteAssignment(id: string): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, message: "รหัสงานไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .delete()
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[deleteAssignment]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบงานนี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}
