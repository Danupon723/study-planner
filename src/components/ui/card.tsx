import type { CSSProperties, ElementType, HTMLAttributes } from "react";
import { cardClass } from "@/components/ui/styles";
import { courseStyle } from "@/lib/colors";

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  /** ใส่สีวิชา = มีแถบสีที่ขอบซ้ายเหมือนสันสมุด (สีปรับตามธีมให้ contrast พอ) */
  courseColor?: string | null;
  style?: CSSProperties;
};

/** การ์ด: พื้นผิว + ขอบบาง + เงาเบา; รัศมี/ระยะห่างมาจาก token (rounded-card, p-card) */
export function Card({ as: Tag = "div", courseColor, className = "", style, ...props }: CardProps) {
  const spine = courseColor !== undefined;
  return (
    <Tag
      className={`${cardClass} ${spine ? "course border-l-[6px] border-l-[color:var(--course-solid)]" : ""} ${className}`.trim()}
      style={spine ? { ...courseStyle(courseColor), ...style } : style}
      {...props}
    />
  );
}
