import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";

/**
 * คุกกี้เก็บ provider_token ชั่วคราวระหว่างซิงก์หลายรอบ (เข้ารหัส AES-256-GCM จึงทั้งอ่านไม่ได้และแก้ไม่ได้)
 * - ผูกกับ user id และมีเวลาหมดอายุในตัว (ตรวจซ้ำตอนอ่าน ไม่พึ่ง maxAge ของเบราว์เซอร์อย่างเดียว)
 * - ไม่เก็บ refresh token; ห้าม log ค่านี้หรือโทเค็นข้างใน
 * โมดูลนี้ไม่แตะ process.env เอง (รับ secret เป็นพารามิเตอร์) เพื่อให้เทสต์ได้
 */

const VERSION = "v1";
const AAD = Buffer.from("classroom-sync-token-v1");

const payloadSchema = z.object({
  t: z.string().min(1).max(4096), // access token
  u: z.string().min(1).max(128), // user id
  exp: z.number().int(), // หมดอายุ (epoch ms)
});

function deriveKey(secret: string): Buffer {
  return createHash("sha256").update(`classroom-sync-token:${secret}`).digest();
}

export function sealToken(
  input: { token: string; userId: string; ttlSeconds: number; nowMs?: number },
  secret: string,
): string {
  const now = input.nowMs ?? Date.now();
  const payload = JSON.stringify({ t: input.token, u: input.userId, exp: now + input.ttlSeconds * 1000 });
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), Buffer.concat([ciphertext, tag]).toString("base64url")].join(".");
}

/** คืน null เมื่อรูปแบบผิด ถูกแก้ไข ใช้ secret ผิด หมดอายุ หรือเป็นของผู้ใช้อื่น */
export function openToken(
  sealed: string | undefined,
  secret: string,
  expectedUserId: string,
  nowMs: number = Date.now(),
): string | null {
  if (!sealed) return null;
  const parts = sealed.split(".");
  if (parts.length !== 3 || parts[0] !== VERSION) return null;

  try {
    const iv = Buffer.from(parts[1], "base64url");
    const blob = Buffer.from(parts[2], "base64url");
    if (iv.length !== 12 || blob.length < 17) return null;

    const decipher = createDecipheriv("aes-256-gcm", deriveKey(secret), iv);
    decipher.setAAD(AAD);
    decipher.setAuthTag(blob.subarray(blob.length - 16));
    const plain = Buffer.concat([decipher.update(blob.subarray(0, blob.length - 16)), decipher.final()]);

    const parsed = payloadSchema.safeParse(JSON.parse(plain.toString("utf8")));
    if (!parsed.success) return null;
    if (parsed.data.exp <= nowMs || parsed.data.u !== expectedUserId) return null;
    return parsed.data.t;
  } catch {
    return null;
  }
}

const secretSchema = z.string().min(32);

/** อ่าน SYNC_COOKIE_SECRET (ฝั่ง server เท่านั้น ห้ามขึ้นต้นด้วย NEXT_PUBLIC_) — ไม่มี/สั้นไป = null */
export function getSyncCookieSecret(): string | null {
  const parsed = secretSchema.safeParse(process.env.SYNC_COOKIE_SECRET);
  return parsed.success ? parsed.data : null;
}
