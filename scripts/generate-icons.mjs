// สร้างโลโก้ SVG ของแอปและไฟล์ PNG สำหรับ PWA: node scripts/generate-icons.mjs  (หรือ npm run icons)
// โลโก้นี้วาดเองสำหรับ Study Planner (ปฏิทินพร้อมเครื่องหมายถูก) ไม่ได้ใช้โลโก้หรือรูปของแบรนด์อื่น
// ใช้ sharp ที่ติดมากับ Next.js (optional dependency ของ next) — ไม่ได้เพิ่มแพ็กเกจใหม่ให้โปรเจกต์
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const BRAND = "#0b6b5c"; // = --primary ของธีมสว่างใน globals.css
const SHEET = "#ffffff";
const BAND = "#bfe3da";

/**
 * @param {{ rounded: boolean; scale: number }} opts
 * rounded: มุมมน (ไอคอนทั่วไป) / false = เต็มพื้น (maskable และ apple-touch ให้ระบบตัดมุมเอง)
 * scale: ขนาดตัวสัญลักษณ์ในกรอบ (maskable ต้องอยู่ใน safe zone กลางภาพ ~ 80%)
 */
function logoSvg({ rounded, scale }) {
  const t = `translate(256 256) scale(${scale}) translate(-256 -256)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Study Planner">
  <rect width="512" height="512" ${rounded ? 'rx="112" ' : ""}fill="${BRAND}"/>
  <g transform="${t}">
    <rect x="124" y="150" width="264" height="240" rx="36" fill="${SHEET}"/>
    <path d="M124 186a36 36 0 0 1 36-36h192a36 36 0 0 1 36 36v38H124z" fill="${BAND}"/>
    <rect x="188" y="118" width="30" height="72" rx="15" fill="${SHEET}" stroke="${BRAND}" stroke-width="10"/>
    <rect x="294" y="118" width="30" height="72" rx="15" fill="${SHEET}" stroke="${BRAND}" stroke-width="10"/>
    <path d="M190 312l46 46 88-100" fill="none" stroke="${BRAND}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>
`;
}

const targets = [
  { file: "icon-192.png", size: 192, svg: logoSvg({ rounded: true, scale: 1 }) },
  { file: "icon-512.png", size: 512, svg: logoSvg({ rounded: true, scale: 1 }) },
  { file: "icon-maskable-512.png", size: 512, svg: logoSvg({ rounded: false, scale: 0.72 }) },
  { file: "apple-touch-icon.png", size: 180, svg: logoSvg({ rounded: false, scale: 0.9 }) },
];

await mkdir(OUT, { recursive: true });
await writeFile(path.join(OUT, "icon.svg"), logoSvg({ rounded: true, scale: 1 }), "utf8");
for (const { file, size, svg } of targets) {
  await sharp(Buffer.from(svg), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(OUT, file));
  console.log("wrote", file, `${size}x${size}`);
}
console.log("wrote icon.svg");
