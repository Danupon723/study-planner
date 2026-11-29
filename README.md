# Study Planner

เว็บจัดตารางเรียนและติดตามงาน/กำหนดส่ง สำหรับนักเรียน/นักศึกษา (UI ภาษาไทย, เขตเวลา Asia/Bangkok)

## เทคโนโลยี
- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- Supabase (Auth ด้วย Google, ฐานข้อมูลพร้อม RLS) ผ่าน `@supabase/ssr`
- zod สำหรับตรวจสอบข้อมูล

## ความสามารถปัจจุบัน
- เข้าสู่ระบบด้วย Google / ออกจากระบบ
- ป้องกันหน้าที่ต้อง login (redirect ไป `/login`)
- หน้าแดชบอร์ดแสดงชื่อและอีเมลผู้ใช้

## ตัวแปร env ที่ต้องใช้
คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ค่าจาก Supabase Dashboard (Project Settings → API Keys)

| ตัวแปร | คำอธิบาย |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL ของโปรเจกต์ Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (ห้ามใช้ secret / service role key) |

> ห้าม commit `.env.local`

## การตั้งค่า Supabase
1. Authentication → Providers → เปิด **Google** และใส่ Client ID/Secret จาก Google Cloud
2. Authentication → URL Configuration → เพิ่ม `http://localhost:3000/auth/callback` ใน Redirect URLs
3. ใน Google Cloud OAuth Client ใส่ redirect URI เป็น `https://<project-ref>.supabase.co/auth/v1/callback`

## วิธีรัน
```bash
npm install
npm run dev      # เปิด http://localhost:3000
npm run lint     # ตรวจโค้ด
npm run build    # build production
```
