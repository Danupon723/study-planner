import "server-only";

/**
 * เวลา ณ ตอน server render (ms) — ส่งเป็นค่าเริ่มต้นให้ NowProvider
 * เพื่อให้ HTML จาก server กับ hydrate ฝั่ง client ตรงกัน แล้ว client จะอัปเดตเองทุกนาที
 */
export function getServerNow(): number {
  return Date.now();
}
