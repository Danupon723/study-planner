export type NavItem = { href: string; label: string; icon: string };

// เมนูหลักที่ใช้ร่วมกันทั้ง sidebar (เดสก์ท็อป) และแถบเมนูล่าง (มือถือ)
export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "วันนี้", icon: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { href: "/courses", label: "วิชา", icon: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M9 7h6" },
  { href: "/timetable", label: "ตารางเรียน", icon: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4" },
  { href: "/assignments", label: "งาน", icon: "M9 11l2 2 4-4M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" },
];

export const MORE_ICON = "M5 12h.01M12 12h.01M19 12h.01";

/** ชื่อหน้าใน header: ใช้ชื่อหมวดของเส้นทางปัจจุบัน (รวมหน้ารายละเอียดของหมวดนั้น) */
export function titleForPath(pathname: string): string {
  const item = NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  return item?.label ?? "Study Planner";
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavIcon({ d, className = "h-6 w-6" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
