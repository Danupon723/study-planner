import type { CSSProperties } from "react";
import { adjustToContrast, mix } from "@/lib/color-contrast";

/** สีของวิชา — ใช้ชื่อกำกับเสมอ (ไม่พึ่งสีอย่างเดียว) */
export const COURSE_COLORS = [
  { value: "#4f46e5", label: "คราม" },
  { value: "#0891b2", label: "ฟ้าน้ำทะเล" },
  { value: "#059669", label: "เขียว" },
  { value: "#ca8a04", label: "เหลืองทอง" },
  { value: "#ea580c", label: "ส้ม" },
  { value: "#dc2626", label: "แดง" },
  { value: "#db2777", label: "ชมพู" },
  { value: "#7c3aed", label: "ม่วง" },
] as const;

export const COURSE_COLOR_VALUES: string[] = COURSE_COLORS.map((c) => c.value);

export const DEFAULT_COURSE_COLOR = "#64748b";

/** คืนสีที่ปลอดภัยสำหรับใช้เป็น CSS (ต้องเป็นค่าในรายการเท่านั้น) */
export function safeCourseColor(color: string | null | undefined): string {
  return color && COURSE_COLOR_VALUES.includes(color) ? color : DEFAULT_COURSE_COLOR;
}

// พื้นหลังที่ป้าย/เส้นของวิชาจะวางอยู่ (ต้องตรงกับ --surface และ --bg ใน globals.css — มีเทสต์ตรวจ)
export const COURSE_SURFACES = {
  light: { surface: "#ffffff", bg: "#f2f5f3" },
  dark: { surface: "#141d1a", bg: "#0d1412" },
} as const;

export type CourseTone = { solid: string; soft: string; ink: string };

/**
 * สีของวิชาที่ปรับให้อ่านได้ในแต่ละธีม (คำนวณจากสีที่ผู้ใช้เลือก ไม่แก้ค่าที่เก็บในฐานข้อมูล)
 * - solid: เส้น/จุด/แถบข้างการ์ด — contrast >= 3:1 กับพื้น (WCAG non-text)
 * - soft:  พื้นป้าย
 * - ink:   ตัวอักษรบนป้าย — contrast >= 4.5:1 (AA) กับพื้นป้ายและพื้นการ์ด
 */
export function courseTones(color: string | null | undefined): { light: CourseTone; dark: CourseTone } {
  const base = safeCourseColor(color);
  const light = COURSE_SURFACES.light;
  const dark = COURSE_SURFACES.dark;

  const softLight = mix(base, light.surface, 0.12);
  const softDark = mix(base, dark.surface, 0.24);
  return {
    light: {
      solid: adjustToContrast(base, "#000000", 3, [light.surface, light.bg]),
      soft: softLight,
      ink: adjustToContrast(base, "#000000", 4.5, [softLight, light.surface]),
    },
    dark: {
      solid: adjustToContrast(base, "#ffffff", 3, [dark.surface, dark.bg]),
      soft: softDark,
      ink: adjustToContrast(base, "#ffffff", 4.5, [softDark, dark.surface]),
    },
  };
}

/** ใช้คู่กับ class "course": style={courseStyle(color)} แล้วใช้ var(--course-solid|soft|ink) */
export function courseStyle(color: string | null | undefined): CSSProperties {
  const { light, dark } = courseTones(color);
  return {
    "--cl-solid": light.solid,
    "--cl-soft": light.soft,
    "--cl-ink": light.ink,
    "--cd-solid": dark.solid,
    "--cd-soft": dark.soft,
    "--cd-ink": dark.ink,
  } as CSSProperties;
}
