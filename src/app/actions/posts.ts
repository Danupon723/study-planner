"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { GENERIC_ERROR, type ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";

/** ซ่อน/เอาโพสต์กลับมา — ซิงก์ไม่ทับค่า hidden (repo ไม่ส่งคอลัมน์นี้) */
export async function setPostHidden(id: string, hidden: boolean): Promise<ActionState> {
  await requireUser();
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success || typeof hidden !== "boolean") return { ok: false, message: "ข้อมูลไม่ถูกต้อง" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course_posts")
    .update({ hidden })
    .eq("id", parsedId.data)
    .select("id");
  if (error) {
    console.error("[setPostHidden]", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  if (!data?.length) return { ok: false, message: "ไม่พบโพสต์นี้ อาจถูกลบไปแล้ว" };

  revalidatePath("/", "layout");
  return { ok: true };
}
