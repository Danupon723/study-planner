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
