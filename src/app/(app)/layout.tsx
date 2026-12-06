import { connection } from "next/server";
import { Suspense } from "react";
import { NowProvider } from "@/components/now-provider";
import { AppShell } from "@/components/shell/app-shell";
import { PageSkeleton } from "@/components/skeleton";
import { requireUser } from "@/lib/auth";
import { getLastSyncedAt } from "@/lib/data";
import { getServerNow } from "@/lib/server-now";

async function ShellWithUser({ children }: { children: React.ReactNode }) {
  // ก่อนสร้าง Supabase client/ตรวจ auth (ซึ่งอ่านเวลาเพื่อเช็กวันหมดอายุของ JWT)
  await connection();
  const user = await requireUser();
  const [now, lastSyncedAt] = await Promise.all([getServerNow(), getLastSyncedAt()]);
  return (
    <NowProvider initialNow={now}>
      <AppShell displayName={user.name ?? user.email ?? "ผู้ใช้"} email={user.email} lastSyncedAt={lastSyncedAt}>
        {children}
      </AppShell>
    </NowProvider>
  );
}

/** โครงระหว่างรอข้อมูลผู้ใช้: แถบบนเปล่า + โครงเนื้อหา (ไม่มีข้อมูลส่วนตัว) */
function ShellFallback() {
  return (
    <div className="flex flex-1 flex-col bg-bg">
      <div className="h-14 border-b border-line bg-surface" aria-hidden="true" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">
        <PageSkeleton />
      </main>
    </div>
  );
}

// Cache Components: ข้อมูลที่ขึ้นกับ request (cookies/session) ต้องอยู่ใน <Suspense>
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <ShellWithUser>{children}</ShellWithUser>
    </Suspense>
  );
}
