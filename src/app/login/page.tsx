import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getSafeRedirectPath } from "@/lib/redirect";
import { GoogleLoginButton } from "./google-login-button";

export const metadata: Metadata = { title: "เข้าสู่ระบบ | Study Planner" };

const ERROR_MESSAGES: Record<string, string> = {
  auth_callback: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
  account_mismatch:
    "บัญชี Google ที่เลือกตอนซิงก์ Classroom ไม่ตรงกับบัญชีที่ใช้เข้าสู่ระบบ จึงไม่มีการนำเข้าข้อมูลใด ๆ และออกจากระบบให้แล้ว กรุณาเข้าสู่ระบบด้วยบัญชีเดิม แล้วเลือกบัญชีเดียวกันตอนซิงก์",
};

type SearchParams = PageProps<"/login">["searchParams"];

async function LoginForm({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const params = await searchParams;
  const next = getSafeRedirectPath(typeof params.next === "string" ? params.next : null);

  const user = await getCurrentUser();
  if (user) redirect(next);

  const errorCode = typeof params.error === "string" ? params.error : null;
  const errorMessage = errorCode
    ? (ERROR_MESSAGES[errorCode] ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง")
    : null;

  return (
    <>
      {errorMessage && (
        <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-center text-sm text-danger-ink">
          {errorMessage}
        </p>
      )}
      <GoogleLoginButton next={next} />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center bg-bg px-4 py-16">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-8 shadow-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-ink">Study Planner</h1>
          <p className="mt-2 text-sm text-ink-2">จัดตารางเรียนและติดตามงาน/กำหนดส่งในที่เดียว</p>
        </div>
        <Suspense fallback={<div className="h-12 animate-pulse rounded-lg bg-sunken-2" />}>
          <LoginForm searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
