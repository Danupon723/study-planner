/*
 * Study Planner service worker
 * cache เฉพาะไฟล์สถิตที่ไม่ใช่ข้อมูลผู้ใช้: /_next/static (JS/CSS/ฟอนต์ที่ชื่อไฟล์มี hash), /icons และหน้า /offline
 * ไม่แตะคำขอต่อไปนี้เลย (ปล่อยให้เบราว์เซอร์ไปที่เครือข่ายตามปกติ): ไม่ใช่ GET, ข้ามโดเมน (Supabase/Google),
 * /api/*, /auth/* และไฟล์อื่นนอกรายการด้านบน — เอกสาร HTML ของหน้าแอปจึงไม่ถูกเก็บในแคชเด็ดขาด
 * เมื่อเปิดหน้า (navigate) แล้วออฟไลน์ ให้แสดงหน้า /offline แทน
 * เวอร์ชัน: แก้ VERSION เมื่อเปลี่ยนรายการ precache หรือพฤติกรรมในไฟล์นี้ — แคชเวอร์ชันเก่าจะถูกลบตอน activate
 */
const VERSION = "v1";
const STATIC_CACHE = "sp-static-" + VERSION;
const OFFLINE_URL = "/offline";
const PRECACHE_FILES = ["/icons/icon-192.png", "/icons/icon-512.png"];
const DENIED_PREFIXES = ["/api/", "/auth/"];

self.addEventListener("install", (event) => {
  // ไม่เรียก skipWaiting เอง: รอให้ผู้ใช้กด "โหลดใหม่" (ข้อความ SKIP_WAITING) เพื่อไม่ให้หน้าที่เปิดอยู่เปลี่ยนกลางคัน
  event.waitUntil(precache());
});

async function precache() {
  const cache = await caches.open(STATIC_CACHE);
  const response = await fetch(OFFLINE_URL, { cache: "reload" });
  if (!response.ok) throw new Error("offline page unavailable");
  const html = await response.clone().text();
  await cache.put(OFFLINE_URL, response);

  // เก็บไฟล์ JS/CSS ที่หน้า /offline อ้างถึง เพื่อให้หน้าแสดงผลได้ครบเมื่อออฟไลน์
  const assets = new Set(PRECACHE_FILES);
  for (const match of html.matchAll(/\/_next\/static\/[^"'\s\\)<>]+/g)) assets.add(match[0]);
  await Promise.all([...assets].map((url) => cache.add(url).catch(() => undefined)));
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith("sp-static-") && name !== STATIC_CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase, Google และโดเมนอื่น
  const path = url.pathname;
  if (DENIED_PREFIXES.some((prefix) => path.startsWith(prefix))) return; // ล็อกอิน/ซิงก์ ต้องไปเครือข่ายเสมอ

  if (request.mode === "navigate") {
    // ไม่เก็บ HTML ของหน้า: ไปเครือข่ายเสมอ และใช้หน้า /offline เฉพาะตอนที่เปิดหน้าไม่ได้
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(OFFLINE_URL, { cacheName: STATIC_CACHE });
        return cached || Response.error();
      }),
    );
    return;
  }

  if (path.startsWith("/_next/static/") || path.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
  }
});

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") cache.put(request, response.clone());
  return response;
}
