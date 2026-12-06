/** การตั้งค่าธีม: "system" ตามระบบ | "light" | "dark" — เก็บใน localStorage (ห่อ try/catch เสมอ) */
export const THEME_STORAGE_KEY = "sp-theme";
export const THEME_PREFS = ["system", "light", "dark"] as const;
export type ThemePref = (typeof THEME_PREFS)[number];

export function parseThemePref(value: unknown): ThemePref {
  return value === "light" || value === "dark" ? value : "system";
}

/**
 * สคริปต์ที่ฝังใน <head> ให้ทำงานก่อนวาดหน้าจอ (ก่อน hydrate) เพื่อไม่ให้กะพริบผิดธีม
 * ตั้ง data-theme (light|dark ที่ใช้จริง) และ data-theme-pref (ค่าที่ผู้ใช้เลือก) บน <html>
 * ถ้า localStorage ใช้ไม่ได้ (โหมดส่วนตัว/ถูกบล็อก) จะตามระบบ และถ้าทุกอย่างพังจะใช้ธีมสว่าง
 */
export const THEME_INIT_SCRIPT = `(function(){var d=document.documentElement,p="system";try{var v=localStorage.getItem("${THEME_STORAGE_KEY}");if(v==="light"||v==="dark")p=v}catch(e){}var m=false;try{m=window.matchMedia("(prefers-color-scheme: dark)").matches}catch(e){}d.setAttribute("data-theme",p==="dark"||(p==="system"&&m)?"dark":"light");d.setAttribute("data-theme-pref",p)})();`;
