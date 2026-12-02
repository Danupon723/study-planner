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
  const { data, error } = await supabase
    .from("assignments")
    .update({ status: parsedStatus.data })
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
