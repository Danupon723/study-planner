import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";

/**
 * Supabase client สำหรับ Server Components, Server Actions และ Route Handlers
 * สร้างใหม่ทุก request เสมอ (ห้ามเก็บเป็นตัวแปร global) — ผูกกับ session ของผู้ใช้ จึงอยู่ภายใต้ RLS
 */
export async function createClient() {
  // อ่าน cookies() ก่อน เพื่อให้ Next.js รู้ว่าเป็น dynamic request (ไม่ prerender ตอน build)
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // เรียกจาก Server Component จะเขียน cookie ไม่ได้ — ไม่เป็นไร เพราะ proxy refresh session ให้แล้ว
        }
      },
    },
  });
}
