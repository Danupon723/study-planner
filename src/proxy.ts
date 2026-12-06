import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // ทุก path ยกเว้นไฟล์ static ของ Next.js, ไฟล์รูป/ไอคอน, service worker และ manifest (ไม่ต้องตรวจ session และห้ามถูกใส่ no-store)
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|manifest\\.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
