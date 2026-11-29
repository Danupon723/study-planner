/** เขตเวลาหลักของแอป — ใช้ทุกครั้งที่แสดงวัน/เวลา */
export const APP_TIME_ZONE = "Asia/Bangkok";
export const APP_LOCALE = "th-TH";

const fullDateFormatter = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** เช่น "วันอาทิตย์ที่ 29 พฤศจิกายน 2569" */
export function formatThaiFullDate(date: Date): string {
  return fullDateFormatter.format(date);
}
