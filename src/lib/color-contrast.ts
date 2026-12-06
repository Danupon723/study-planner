/** คำนวณ contrast ตาม WCAG 2.x — ใช้ทั้งตอนสร้างสีป้ายของวิชาและในเทสต์ตรวจ token */

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`invalid hex color: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** ผสมสี: weight = สัดส่วนของ `top` (0..1) ในพื้นที่ sRGB */
export function mix(top: string, base: string, weight: number): string {
  const t = hexToRgb(top);
  const b = hexToRgb(base);
  return rgbToHex([0, 1, 2].map((i) => b[i] + (t[i] - b[i]) * weight) as Rgb);
}

/**
 * ปรับสี `color` ไปทาง `toward` (ขาว/ดำ) ทีละน้อยจนได้ contrast >= target เทียบกับทุกสีใน `against`
 * ถ้าไม่มีทางถึง (target สูงเกินไป) จะคืนสี `toward` เอง
 */
export function adjustToContrast(color: string, toward: "#ffffff" | "#000000", target: number, against: string[]): string {
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(toward, color, step / 20);
    if (against.every((bg) => contrast(candidate, bg) >= target)) return candidate;
  }
  return toward;
}
