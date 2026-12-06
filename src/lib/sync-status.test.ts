import { describe, expect, it } from "vitest";
import { formatAgo, getSyncStatus } from "@/lib/sync-status";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

describe("getSyncStatus", () => {
  it("ยังไม่เคยซิงก์หรือค่าไม่ถูกต้อง", () => {
    expect(getSyncStatus(null, NOW).state).toBe("never");
    expect(getSyncStatus("ไม่ใช่วันที่", NOW).state).toBe("never");
  });

  it("ซิงก์ไม่เกิน 6 วัน = fresh", () => {
    expect(getSyncStatus(ago(3 * H), NOW)).toEqual({ state: "fresh", ago: "3 ชั่วโมงที่แล้ว" });
    expect(getSyncStatus(ago(6 * D), NOW).state).toBe("fresh");
  });

  it("เกิน 6 วัน = stale และครบ 7 วัน = expired", () => {
    expect(getSyncStatus(ago(6 * D + 1), NOW).state).toBe("stale");
    expect(getSyncStatus(ago(6 * D + 23 * H), NOW).state).toBe("stale");
    expect(getSyncStatus(ago(7 * D), NOW).state).toBe("expired");
    expect(getSyncStatus(ago(30 * D), NOW).ago).toBe("30 วันที่แล้ว");
  });

  it("เวลาในอนาคต (นาฬิกาเคลื่อน) ไม่ทำให้ติดลบ", () => {
    expect(getSyncStatus(new Date(NOW + 5 * H).toISOString(), NOW)).toEqual({ state: "fresh", ago: "เมื่อสักครู่" });
  });
});

describe("formatAgo", () => {
  it("หน่วยเวลา", () => {
    expect(formatAgo(10_000)).toBe("เมื่อสักครู่");
    expect(formatAgo(5 * 60_000)).toBe("5 นาทีที่แล้ว");
    expect(formatAgo(23 * H)).toBe("23 ชั่วโมงที่แล้ว");
    expect(formatAgo(2 * D)).toBe("2 วันที่แล้ว");
  });
});
