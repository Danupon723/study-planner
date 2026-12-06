import { connection } from "next/server";
import { Suspense } from "react";
import { Navbar } from "@/components/navbar";
import { PageSkeleton } from "@/components/skeleton";
import { requireUser } from "@/lib/auth";

async function UserNavbar() {
  // ก่อนสร้าง Supabase client/ตรวจ auth (ซึ่งอ่านเวลาเพื่อเช็กวันหมดอายุของ JWT)
  await connection();
  const user = await requireUser();
  return <Navbar displayName={user.name ?? user.email ?? "ผู้ใช้"} />;
}

function NavbarFallback() {
  return <div className="h-14 border-b border-line bg-surface" aria-hidden="true" />;
}

// Cache Components: ข้อมูลที่ขึ้นกับ request (cookies/session) ต้องอยู่ใน <Suspense>
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-bg">
      <Suspense fallback={<NavbarFallback />}>
        <UserNavbar />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
      </main>
    </div>
  );
}
