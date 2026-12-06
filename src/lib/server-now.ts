import "server-only";
import { connection } from "next/server";

/**
 * เวลา ณ ตอน server render (ms) — ส่งเป็นค่าเริ่มต้นให้ NowProvider
 * เพื่อให้ HTML จาก server กับ hydrate ฝั่ง client ตรงกัน แล้ว client จะอัปเดตเองทุกนาที
 *
 * ต้อง await connection() ก่อนอ่าน Date.now(): ภายใต้ Cache Components (และ partialPrefetching)
 * Next จะ prerender หน้าเป็น shell/prefetch ซึ่งค่าเวลาเปลี่ยนทุกครั้ง จึงห้ามอ่านตอน prerender —
 * connection() บอกว่าส่วนนี้ต้องเรนเดอร์ตอนมีคำขอจริง (หน้าเหล่านี้อยู่ใน <Suspense> ของ layout อยู่แล้ว)
 */
export async function getServerNow(): Promise<number> {
  await connection();
  return Date.now();
}
