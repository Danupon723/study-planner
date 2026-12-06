import { describe, expect, it } from "vitest";
import { DEFAULT_REDIRECT_PATH, getSafeRedirectPath } from "@/lib/redirect";

describe("getSafeRedirectPath", () => {
  it("หน้าแรกหลังล็อกอินคือ /today", () => {
    expect(DEFAULT_REDIRECT_PATH).toBe("/today");
    expect(getSafeRedirectPath(null)).toBe("/today");
    expect(getSafeRedirectPath("/today")).toBe("/today");
  });

  it("ยังรับ path ในแอปเดิม (รวมบุ๊กมาร์ก /dashboard) และ sub-path", () => {
    expect(getSafeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(getSafeRedirectPath("/assignments/abc")).toBe("/assignments/abc");
  });

  it("ปฏิเสธ path นอก allowlist / โดเมนอื่น / รูปแบบแปลก", () => {
    for (const bad of ["/admin", "//evil.com", "https://evil.com", "/\evil", "today", "/today/../../etc"]) {
      expect(getSafeRedirectPath(bad)).toBe("/today");
    }
  });
});
