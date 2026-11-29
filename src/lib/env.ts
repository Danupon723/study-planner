import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({
    message: "ไม่พบ NEXT_PUBLIC_SUPABASE_URL หรือรูปแบบไม่ถูกต้อง กรุณาตั้งค่าใน .env.local",
  }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string({ message: "ไม่พบ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY กรุณาตั้งค่าใน .env.local" })
    .min(1, "ไม่พบ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY กรุณาตั้งค่าใน .env.local"),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/**
 * อ่านค่า env ฝั่ง public (ใช้ได้ทั้ง client และ server)
 * ต้องอ้างอิง process.env.NEXT_PUBLIC_* แบบตรงตัว เพื่อให้ Next.js inline ค่าเข้า bundle ได้
 * มีเฉพาะค่าที่เปิดเผยได้เท่านั้น — ห้ามเพิ่ม secret ที่นี่
 */
export function getPublicEnv(): PublicEnv {
  const result = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!result.success) {
    throw new Error(result.error.issues.map((issue) => issue.message).join("\n"));
  }
  return result.data;
}
