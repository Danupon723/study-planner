import type { MetadataRoute } from "next";

// สีพื้น/สีธีมของ manifest ใช้สีหลักของแบรนด์ (--primary ธีมสว่าง) เพื่อให้หน้าจอ splash ของ Android
// (พื้นสี + ไอคอน) กลมกลืนกับไอคอนและดูเข้ากันทั้งเครื่องที่ใช้ธีมสว่างและมืด
// ส่วนแถบสีของเบราว์เซอร์แยกตามธีมผ่าน viewport.themeColor ใน layout.tsx
const BRAND = "#0b6b5c";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/today",
    name: "Study Planner — ตารางเรียนและงาน",
    short_name: "Study Planner",
    description: "จัดตารางเรียนและติดตามงาน/กำหนดส่ง สำหรับนักเรียนและนักศึกษา",
    lang: "th",
    dir: "ltr",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    background_color: BRAND,
    theme_color: BRAND,
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
