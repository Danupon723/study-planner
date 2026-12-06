import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  MAX_ONLY_COURSES,
  SYNC_ARCHIVED_PARAM,
  SYNC_ONLY_PARAM,
  SYNC_PARAM,
  SYNC_PARAM_VALUE,
  SYNC_RUN_PARAM,
  SYNC_TOKEN_COOKIE,
  SYNC_TOKEN_TTL_SECONDS,
} from "@/lib/classroom/constants";
import { parseOnlyParam } from "@/lib/classroom/details";
import { inspectGrantedScopes } from "@/lib/classroom/diagnostics";
import { encodeOutcome, type SyncOutcome } from "@/lib/classroom/outcome";
import { tokenCookieOptions } from "@/lib/classroom/sync-session";
import { getSyncCookieSecret, sealToken } from "@/lib/classroom/token-cookie";
import { getSafeRedirectPath } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

/** รับ code จาก Supabase OAuth (PKCE) แล้วแลกเป็น session จากนั้นพาไปหน้าที่อยู่ใน allowlist */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = getSafeRedirectPath(searchParams.get("next"));

  if (searchParams.get(SYNC_PARAM) === SYNC_PARAM_VALUE) {
    return handleClassroomSync(request, next);
  }

  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  return NextResponse.redirect(new URL("/login?error=auth_callback", origin));
}

function redirectWithOutcome(origin: string, path: string, outcome: SyncOutcome) {
  const url = new URL(path, origin);
  encodeOutcome(outcome, url.searchParams);
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/**
 * Login รอบสองเพื่อขอสิทธิ์อ่าน Classroom แล้ว "ไม่ซิงก์ในคำขอนี้" — เก็บ provider_token ลงคุกกี้เข้ารหัสอายุสั้น
 * (httpOnly, path เฉพาะ route ซิงก์) แล้วพากลับหน้างานเพื่อให้เบราว์เซอร์วนซิงก์ทีละวิชาผ่าน /api/classroom/sync/*
 * โทเค็นไม่ลงฐานข้อมูล ไม่ log ไม่ส่งไป client ไม่อยู่ใน URL และคุกกี้ถูกลบเมื่อซิงก์จบ
 */
async function handleClassroomSync(request: NextRequest, returnPath: string) {
  const { searchParams, origin } = request.nextUrl;
  const includeArchived = searchParams.get(SYNC_ARCHIVED_PARAM) === "1";
  const onlyCourseIds = parseOnlyParam(searchParams.get(SYNC_ONLY_PARAM), MAX_ONLY_COURSES);

  // ผู้ใช้เดิมก่อน exchange — ใช้เทียบว่าบัญชีที่กลับมาเป็นคนเดิม
  const previousUser = await getCurrentUser();
  if (!previousUser) {
    return NextResponse.redirect(new URL("/login?error=auth_callback", origin));
  }

  // ผู้ใช้กดยกเลิก/ไม่อนุญาตที่หน้า Google (ไม่มี code, มี error) — ไม่อ่านรายละเอียด error
  const code = searchParams.get("code");
  if (!code) {
    return redirectWithOutcome(origin, returnPath, { status: "error", reason: "denied" });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) {
    return redirectWithOutcome(origin, returnPath, { status: "error", reason: "unknown" });
  }

  // ต้องเป็นบัญชีเดิมเท่านั้น ถ้าไม่ใช่ห้ามนำเข้าข้อมูล และออกจากระบบ session ใหม่
  // (ไม่ปล่อยให้ผู้ใช้ถูกสลับบัญชีโดยไม่รู้ตัว)
  if (data.session.user.id !== previousUser.id) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=account_mismatch", origin));
  }

  const providerToken = data.session.provider_token;
  if (process.env.NODE_ENV !== "production") {
    // เฉพาะ dev: log แค่ว่ามี/ไม่มี ห้าม log ค่าโทเค็น
    console.warn(`[classroom-dev] provider_token present=${Boolean(providerToken)}`);
  }
  if (!providerToken) {
    return redirectWithOutcome(origin, returnPath, { status: "error", reason: "no_token" });
  }

  // เฉพาะ dev: ตรวจว่าโทเค็นได้ scope ครบจริงไหม (log เฉพาะ scope กับ expires_in)
  await inspectGrantedScopes(providerToken);

  const secret = getSyncCookieSecret();
  if (!secret) {
    console.error("[classroom-sync] SYNC_COOKIE_SECRET ไม่ได้ตั้งค่า (ต้องยาวอย่างน้อย 32 ตัวอักษร)");
    return redirectWithOutcome(origin, returnPath, { status: "error", reason: "unknown" });
  }

  const url = new URL(returnPath, origin);
  url.searchParams.set(SYNC_RUN_PARAM, "1");
  if (includeArchived) url.searchParams.set(SYNC_ARCHIVED_PARAM, "1");
  if (onlyCourseIds) url.searchParams.set(SYNC_ONLY_PARAM, onlyCourseIds.join(","));

  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "private, no-store");
  response.cookies.set(
    SYNC_TOKEN_COOKIE,
    sealToken({ token: providerToken, userId: previousUser.id, ttlSeconds: SYNC_TOKEN_TTL_SECONDS }, secret),
    tokenCookieOptions(),
  );
  return response;
}
