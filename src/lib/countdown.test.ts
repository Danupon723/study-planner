import { describe, expect, it } from "vitest";
import { DAY_MS, HOUR_MS, MINUTE_MS, formatDueCountdown, formatRemaining, formatStartsIn } from "@/lib/countdown";

describe("formatRemaining", () => {
  it("วัน + ชั่วโมง", () => {
    expect(formatRemaining(2 * DAY_MS + 3 * HOUR_MS)).toBe("2 วัน 3 ชม.");
  });
  it("ปัดลง ไม่แสดงนาทีเมื่อมีวัน", () => {
    expect(formatRemaining(2 * DAY_MS + 3 * HOUR_MS + 59 * MINUTE_MS)).toBe("2 วัน 3 ชม.");
  });
  it("ครบวันพอดีไม่แสดงชั่วโมง 0", () => {
    expect(formatRemaining(3 * DAY_MS)).toBe("3 วัน");
  });
  it("ชั่วโมง + นาที", () => {
    expect(formatRemaining(5 * HOUR_MS + 20 * MINUTE_MS)).toBe("5 ชม. 20 นาที");
    expect(formatRemaining(5 * HOUR_MS)).toBe("5 ชม.");
  });
  it("นาที และน้อยกว่า 1 นาที", () => {
    expect(formatRemaining(12 * MINUTE_MS)).toBe("12 นาที");
    expect(formatRemaining(59_000)).toBe("ไม่ถึง 1 นาที");
    expect(formatRemaining(0)).toBe("ไม่ถึง 1 นาที");
  });
  it("ใช้ค่าสัมบูรณ์กับค่าติดลบ", () => {
    expect(formatRemaining(-(2 * HOUR_MS))).toBe("2 ชม.");
  });
});

describe("formatDueCountdown", () => {
  const now = Date.parse("2026-12-02T00:00:00Z");

  it('"เหลือ 2 วัน 3 ชม."', () => {
    expect(formatDueCountdown(now + 2 * DAY_MS + 3 * HOUR_MS, now)).toBe("เหลือ 2 วัน 3 ชม.");
  });
  it("เกินกำหนด", () => {
    expect(formatDueCountdown(now - DAY_MS, now)).toBe("เกินกำหนด 1 วัน");
    expect(formatDueCountdown(now - 90 * MINUTE_MS, now)).toBe("เกินกำหนด 1 ชม. 30 นาที");
  });
  it("ไม่ถึง 1 นาที ไม่มีช่องว่างคั่น", () => {
    expect(formatDueCountdown(now + 30_000, now)).toBe("เหลือไม่ถึง 1 นาที");
    expect(formatDueCountdown(now - 30_000, now)).toBe("เกินกำหนดไม่ถึง 1 นาที");
  });
  it("อัปเดตตามเวลาที่ผ่านไปทีละนาที", () => {
    const due = now + 10 * MINUTE_MS;
    expect(formatDueCountdown(due, now)).toBe("เหลือ 10 นาที");
    expect(formatDueCountdown(due, now + MINUTE_MS)).toBe("เหลือ 9 นาที");
  });
});

describe("formatStartsIn", () => {
  const now = Date.parse("2026-12-02T00:00:00Z");
  it("นับถอยหลังก่อนคาบเริ่ม", () => {
    expect(formatStartsIn(now + 2 * HOUR_MS + 10 * MINUTE_MS, now)).toBe("อีก 2 ชม. 10 นาที");
    expect(formatStartsIn(now + 20_000, now)).toBe("อีกไม่ถึง 1 นาที");
  });
  it("เริ่มแล้ว", () => {
    expect(formatStartsIn(now - 1, now)).toBe("เริ่มแล้ว");
  });
});
