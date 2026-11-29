import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().optional(),
  user_metadata: z
    .object({
      full_name: z.string().optional(),
      name: z.string().optional(),
      avatar_url: z.string().optional(),
    })
    .loose()
    .optional(),
});

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
};

/**
 * ดึงผู้ใช้ปัจจุบันฝั่ง server โดยยืนยัน JWT ด้วย getClaims()
 * (ห้ามใช้ getSession() ฝั่ง server เพื่อตัดสินสิทธิ์ เพราะไม่ได้ยืนยัน JWT)
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;

  const parsed = claimsSchema.safeParse(data.claims);
  if (!parsed.success) return null;

  const { sub, email, user_metadata: meta } = parsed.data;
  return {
    id: sub,
    email: email ?? null,
    name: meta?.full_name ?? meta?.name ?? null,
    avatarUrl: meta?.avatar_url ?? null,
  };
}

/** ใช้ในหน้าที่ต้อง login — ถ้ายังไม่ login จะ redirect ไป /login */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
