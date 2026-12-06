/** path ภายในที่อนุญาตให้ redirect ไปหลัง login (กัน open redirect) */
export const ALLOWED_REDIRECT_PATHS = ["/today", "/dashboard", "/courses", "/timetable", "/assignments"] as const;

export const DEFAULT_REDIRECT_PATH = "/today";

/**
 * คืน path ที่ปลอดภัยสำหรับ redirect: ต้องเป็น path ภายใน และอยู่ใน allowlist
 * (ตรงตัว หรือเป็น sub-path เช่น /dashboard/xxx) — ไม่เช่นนั้นคืนค่า default
 */
export function getSafeRedirectPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return DEFAULT_REDIRECT_PATH;
  }

  const base = "http://internal.invalid";
  let url: URL;
  try {
    url = new URL(next, base);
  } catch {
    return DEFAULT_REDIRECT_PATH;
  }
  if (url.origin !== base) return DEFAULT_REDIRECT_PATH;

  const allowed = ALLOWED_REDIRECT_PATHS.some(
    (path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
  );
  return allowed ? url.pathname : DEFAULT_REDIRECT_PATH;
}
