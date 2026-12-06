import type { NextRequest } from "next/server";
import { clearTokenCookie, syncError, syncJson } from "@/lib/classroom/sync-session";

/**
 * ขั้นสุดท้าย: ลบคุกกี้โทเค็นทันที — ไม่ต้องตรวจโทเค็น (แค่ลบของตัวเอง) แต่ยังบังคับ origin เดียวกัน
 * ถ้าเบราว์เซอร์ปิดไปก่อนเรียกขั้นนี้ คุกกี้จะหมดอายุเองตาม SYNC_TOKEN_TTL_SECONDS
 */
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return syncError("forbidden", 403);
  return clearTokenCookie(syncJson({ ok: true }));
}
