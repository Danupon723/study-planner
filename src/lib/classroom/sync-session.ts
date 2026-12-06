import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { SYNC_API_BASE, SYNC_TOKEN_COOKIE, SYNC_TOKEN_TTL_SECONDS } from "@/lib/classroom/constants";
import type { ErrorKind } from "@/lib/classroom/errors";
import { getSyncCookieSecret, openToken } from "@/lib/classroom/token-cookie";
import { createClient } from "@/lib/supabase/server";

/** ตัวเลือกคุกกี้โทเค็น: httpOnly, SameSite=Lax, path เฉพาะ route ซิงก์ (Secure เมื่อเป็น production/HTTPS) */
export function tokenCookieOptions(maxAge: number = SYNC_TOKEN_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: SYNC_API_BASE,
    maxAge,
  };
}

export function clearTokenCookie(response: NextResponse): NextResponse {
  response.cookies.set(SYNC_TOKEN_COOKIE, "", tokenCookieOptions(0));
  return response;
}

/** ตอบ error เป็น JSON (มีแค่ชนิด error — ไม่มีข้อความ/ข้อมูลภายใน) ไม่ให้ cache */
export function syncError(kind: ErrorKind, status: number): NextResponse {
  const response = NextResponse.json({ error: kind }, { status });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export function syncJson(body: unknown): NextResponse {
  const response = NextResponse.json(body);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export type SyncAuth =
  | { ok: true; userId: string; token: string; supabase: SupabaseClient }
  | { ok: false; response: NextResponse };

/**
 * ตรวจคำขอซิงก์ทุกครั้ง: คำขอต้องมาจาก origin เดียวกัน, ผู้ใช้ล็อกอินอยู่ (getClaims), และมีคุกกี้โทเค็นที่ถอดรหัสได้
 * โดยเป็นของผู้ใช้คนเดียวกันและยังไม่หมดอายุ — ไม่เช่นนั้นปฏิเสธ
 */
export async function authorizeSyncRequest(request: NextRequest): Promise<SyncAuth> {
  const origin = request.headers.get("origin");
  if (origin !== request.nextUrl.origin) return { ok: false, response: syncError("forbidden", 403) };

  const user = await getCurrentUser();
  if (!user) return { ok: false, response: syncError("unauthorized", 401) };

  const secret = getSyncCookieSecret();
  if (!secret) {
    console.error("[classroom-sync] SYNC_COOKIE_SECRET ไม่ได้ตั้งค่า (ต้องยาวอย่างน้อย 32 ตัวอักษร)");
    return { ok: false, response: syncError("unknown", 500) };
  }

  const token = openToken(request.cookies.get(SYNC_TOKEN_COOKIE)?.value, secret, user.id);
  if (!token) return { ok: false, response: syncError("no_token", 401) };

  return { ok: true, userId: user.id, token, supabase: await createClient() };
}
