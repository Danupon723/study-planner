@AGENTS.md

# Study Planner

เว็บจัดตารางเรียน + ติดตามงาน/กำหนดส่ง สำหรับนักเรียน/นักศึกษา

## Stack
- Next.js 16 (App Router, `src/`) + TypeScript + Tailwind CSS v4
- Supabase: `@supabase/supabase-js` + `@supabase/ssr` (Auth ด้วย Google OAuth อย่างเดียว)
- zod สำหรับ validate ข้อมูล (env, input, claims)
- เขตเวลา `Asia/Bangkok`, locale `th-TH` (ดู `src/lib/datetime.ts`)
- Next.js 16 ใช้ `proxy.ts` แทน `middleware.ts` — อ่านเอกสารใน `node_modules/next/dist/docs/` ก่อนใช้ API ที่ไม่แน่ใจ

## โครงสร้างโฟลเดอร์
```
src/
  proxy.ts                  # refresh session + redirect คนที่ยังไม่ login ไป /login
  app/
    layout.tsx              # root layout (lang="th", ฟอนต์ Noto Sans Thai)
    page.tsx                # redirect ไป /dashboard
    login/                  # หน้า login + ปุ่ม Google (client component)
    auth/callback/route.ts  # แลก OAuth code เป็น session แล้ว redirect (allowlist)
    actions/auth.ts         # server actions เช่น signOut
    dashboard/              # หน้าหลังจาก login (layout มี navbar)
  components/               # UI component ใช้ร่วมกัน
  lib/
    env.ts                  # อ่าน/validate env ฝั่ง public ด้วย zod
    auth.ts                 # getCurrentUser / requireUser (ยืนยัน JWT ด้วย getClaims)
    redirect.ts             # allowlist ของ path ที่ redirect ได้
    datetime.ts             # format วันเวลาเป็นไทย เขตเวลา Asia/Bangkok
    supabase/
      client.ts             # browser client
      server.ts             # server client (สร้างใหม่ทุก request)
      proxy.ts              # updateSession ที่ใช้ใน src/proxy.ts
```

## กฎ (ต้องทำตามเสมอ)
- **ห้ามใส่ secret ในโค้ดฝั่ง client** — ตัวแปรที่ขึ้นต้นด้วย `NEXT_PUBLIC_` จะถูกฝังใน bundle ใช้ได้เฉพาะค่าที่เปิดเผยได้ (URL, publishable key)
- **ห้าม commit `.env.local`** หรือไฟล์ `.env*` อื่นที่มีค่าจริง (commit ได้แค่ `.env.example` ที่ไม่มีค่า)
- **ห้ามใช้ Supabase service role key / secret key** ในโปรเจกต์นี้ ไม่ว่าฝั่งไหน
- **ทุก query ไป Supabase ต้องผ่าน client ที่ผูกกับ session ของผู้ใช้** (`@/lib/supabase/server` หรือ `@/lib/supabase/client`) เพื่อให้ RLS บังคับใช้ ทุกตารางต้องเปิด RLS และมี policy
- ตรวจผู้ใช้ฝั่ง server ด้วย `getClaims()` (ผ่าน `getCurrentUser`/`requireUser`) — ห้ามใช้ `getSession()` ตัดสินสิทธิ์ฝั่ง server
- redirect หลัง login ต้องผ่าน `getSafeRedirectPath()` เท่านั้น (allowlist path ภายใน)
- UI และข้อความ error ที่ผู้ใช้เห็นต้องเป็น **ภาษาไทย** — ห้ามแสดง error ดิบจาก Supabase/ระบบให้ผู้ใช้
- แสดงวัน/เวลาด้วยเขตเวลา `Asia/Bangkok` เสมอ (ใช้ helper ใน `src/lib/datetime.ts`)
- validate input จากผู้ใช้/ภายนอกด้วย zod
- ก่อนจบงาน: `npm run lint` และ `npm run build` ต้องผ่าน

## คำสั่ง
- `npm run dev` — รัน dev server ที่ http://localhost:3000
- `npm run lint` — ESLint
- `npm run build` — build production
