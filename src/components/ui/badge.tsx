import type { HTMLAttributes } from "react";
import { badgeClass, type BadgeTone } from "@/components/ui/styles";
import { courseStyle } from "@/lib/colors";

/** ป้ายสถานะ — มีข้อความกำกับเสมอ (ไม่ใช้สีอย่างเดียวสื่อความหมาย) */
export function Badge({
  tone = "neutral",
  className = "",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return <span className={badgeClass(tone, className)} {...props} />;
}

/** ป้ายชื่อวิชา: จุดสี + ชื่อ บนพื้นอ่อนของสีนั้น (ตัวอักษร >= 4.5:1 ทั้งสองธีม) */
export function CourseBadge({ name, color, className = "" }: { name: string; color: string | null | undefined; className?: string }) {
  return (
    <span
      className={`course inline-flex max-w-full items-center gap-1.5 rounded-pill border border-[color:var(--course-solid)] bg-[color:var(--course-soft)] px-2.5 py-0.5 text-xs font-semibold text-[color:var(--course-ink)] ${className}`}
      style={courseStyle(color)}
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--course-solid)]" aria-hidden="true" />
      <span className="min-w-0 truncate">{name}</span>
    </span>
  );
}
