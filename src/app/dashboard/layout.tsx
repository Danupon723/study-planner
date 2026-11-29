import { Suspense } from "react";
import { Navbar } from "@/components/navbar";
import { requireUser } from "@/lib/auth";

async function UserNavbar() {
  const user = await requireUser();
  return <Navbar displayName={user.name ?? user.email ?? "ผู้ใช้"} />;
}

function NavbarFallback() {
  return <div className="h-14 border-b border-zinc-200 bg-white" aria-hidden="true" />;
}

function ContentFallback() {
  return <p className="text-zinc-500">กำลังโหลด...</p>;
}

// Cache Components: ข้อมูลที่ขึ้นกับ request (cookies/session) ต้องอยู่ใน <Suspense>
export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <Suspense fallback={<NavbarFallback />}>
        <UserNavbar />
      </Suspense>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Suspense fallback={<ContentFallback />}>{children}</Suspense>
      </main>
    </div>
  );
}
