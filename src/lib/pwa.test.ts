// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { isPublicPath } from "@/lib/supabase/proxy";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel));

describe("manifest", () => {
  const m = manifest();

  it("เริ่มที่ /today แบบ standalone ทั้งแอป และเป็นภาษาไทย", () => {
    expect(m.start_url).toBe("/today");
    expect(m.scope).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("th");
    expect(m.name).toMatch(/[฀-๿]/);
    expect(m.description).toMatch(/[฀-๿]/);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("มีไอคอน 192, 512 และ maskable 512 ที่ไฟล์มีอยู่จริงและขนาดตรงกับที่ประกาศ", () => {
    const find = (sizes: string, purpose: string) => m.icons?.find((i) => i.sizes === sizes && i.purpose === purpose);
    for (const [sizes, purpose] of [["192x192", "any"], ["512x512", "any"], ["512x512", "maskable"]] as const) {
      const icon = find(sizes, purpose);
      expect(icon, `${sizes} ${purpose}`).toBeDefined();
      const png = read(`public${icon!.src}`);
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)]; // IHDR
      expect(`${w}x${h}`).toBe(sizes);
    }
  });

  it("apple-touch-icon เป็น PNG 180x180", () => {
    const png = read("public/icons/apple-touch-icon.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
  });
});

describe("proxy: path สาธารณะของ PWA", () => {
  it("ปล่อย manifest, sw.js และ /offline โดยไม่ต้องล็อกอิน", () => {
    for (const p of ["/manifest.webmanifest", "/sw.js", "/offline", "/login", "/auth/callback"]) expect(isPublicPath(p)).toBe(true);
  });
  it("หน้าแอปและ API ยังต้องล็อกอิน", () => {
    for (const p of ["/today", "/assignments", "/api/classroom/sync/course", "/offline-secret", "/sw.json"]) expect(isPublicPath(p)).toBe(false);
  });
});

// รัน public/sw.js จริงใน sandbox แล้วยิง fetch event ปลอมเข้าไป
function loadServiceWorker(options: { online: boolean }) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const store = new Map<string, Response>();
  const putCalls: string[] = [];
  const cache = {
    match: async (req: string | { url: string }) => store.get(typeof req === "string" ? req : new URL(req.url).pathname),
    put: async (req: string | { url: string }, res: Response) => {
      const key = typeof req === "string" ? req : new URL(req.url).pathname;
      putCalls.push(key);
      store.set(key, res);
    },
    add: async () => undefined,
  };
  store.set("/offline", new Response("offline-page"));
  const fetchCalls: string[] = [];
  const sandbox = {
    self: {
      location: { origin: "https://app.example" },
      addEventListener: (type: string, fn: (event: unknown) => void) => (handlers[type] = fn),
      skipWaiting: () => undefined,
      clients: { claim: async () => undefined },
    },
    caches: { open: async () => cache, match: async () => store.get("/offline"), keys: async () => [], delete: async () => true },
    fetch: async (req: { url: string } | string) => {
      fetchCalls.push(typeof req === "string" ? req : req.url);
      if (!options.online) throw new TypeError("offline");
      const res = new Response("network", { status: 200 });
      Object.defineProperty(res, "type", { value: "basic" }); // เหมือน fetch จริงของไฟล์ same-origin
      return res;
    },
    URL,
    Response,
    Promise,
    Set,
  };
  vm.runInNewContext(readFileSync(path.join(root, "public/sw.js"), "utf8"), sandbox);

  /** ส่งคำขอเข้า handler: คืน undefined ถ้า SW ไม่รับเรื่อง (ปล่อยให้เบราว์เซอร์ไปเครือข่ายเอง) */
  async function dispatch(url: string, init: { method?: string; mode?: string } = {}) {
    let responded: Promise<Response> | undefined;
    const request = { method: init.method ?? "GET", url, mode: init.mode ?? "no-cors" };
    handlers.fetch({ request, respondWith: (p: Promise<Response>) => (responded = p) });
    return responded ? await responded : undefined;
  }
  return { dispatch, putCalls, fetchCalls };
}

describe("service worker (public/sw.js)", () => {
  const A = "https://app.example";

  it("ไม่แตะ /api/*, /auth/*, ข้ามโดเมน (Supabase/Google) และคำขอที่ไม่ใช่ GET", async () => {
    const sw = loadServiceWorker({ online: true });
    expect(await sw.dispatch(`${A}/api/classroom/sync/course`)).toBeUndefined();
    expect(await sw.dispatch(`${A}/api/classroom/sync/course`, { mode: "navigate" })).toBeUndefined();
    expect(await sw.dispatch(`${A}/auth/callback?code=x`, { mode: "navigate" })).toBeUndefined();
    expect(await sw.dispatch("https://abc.supabase.co/rest/v1/courses")).toBeUndefined();
    expect(await sw.dispatch("https://accounts.google.com/o/oauth2/v2/auth", { mode: "navigate" })).toBeUndefined();
    expect(await sw.dispatch(`${A}/today`, { method: "POST" })).toBeUndefined();
    expect(sw.fetchCalls).toEqual([]);
    expect(sw.putCalls).toEqual([]);
  });

  it("ไม่เก็บ HTML ของหน้าแอปลงแคช (ออนไลน์: ส่งต่อจากเครือข่าย ไม่เรียก cache.put)", async () => {
    const sw = loadServiceWorker({ online: true });
    const res = await sw.dispatch(`${A}/assignments`, { mode: "navigate" });
    expect(await res!.text()).toBe("network");
    expect(sw.putCalls).toEqual([]);
  });

  it("ไม่รับคำขอ RSC/ข้อมูลของหน้าที่ไม่ใช่ navigate และไฟล์นอกรายการสถิต", async () => {
    const sw = loadServiceWorker({ online: true });
    expect(await sw.dispatch(`${A}/today?_rsc=abc`)).toBeUndefined();
    expect(await sw.dispatch(`${A}/manifest.webmanifest`)).toBeUndefined();
    expect(await sw.dispatch(`${A}/sw.js`)).toBeUndefined();
  });

  it("ออฟไลน์เปิดหน้าไม่ได้ -> แสดงหน้า /offline", async () => {
    const sw = loadServiceWorker({ online: false });
    const res = await sw.dispatch(`${A}/today`, { mode: "navigate" });
    expect(await res!.text()).toBe("offline-page");
  });

  it("เก็บเฉพาะ /_next/static และ /icons แบบ cache-first", async () => {
    const sw = loadServiceWorker({ online: true });
    await sw.dispatch(`${A}/_next/static/chunks/app.abc123.js`);
    await sw.dispatch(`${A}/icons/icon-192.png`);
    expect(sw.putCalls).toEqual(["/_next/static/chunks/app.abc123.js", "/icons/icon-192.png"]);
  });
});
