import { describe, expect, it } from "vitest";
import {
  getBangkokDayOfWeek,
  getBangkokMinutesOfDay,
  getZonedParts,
  localInputToUtcIso,
  normalizeTime,
  timeToMinutes,
  utcToLocalInput,
  zonedPartsToUtc,
} from "@/lib/datetime";

describe("แปลงเขตเวลา Asia/Bangkok", () => {
  it("datetime-local (Bangkok) -> UTC ลบ 7 ชั่วโมง", () => {
    expect(localInputToUtcIso("2026-12-05T14:30")).toBe("2026-12-05T07:30:00.000Z");
  });

  it("ข้ามเที่ยงคืน: 01:00 Bangkok = 18:00 UTC ของวันก่อนหน้า", () => {
    expect(localInputToUtcIso("2026-12-05T01:00")).toBe("2026-12-04T18:00:00.000Z");
  });

  it("UTC -> ค่า datetime-local เป็นเวลา Bangkok", () => {
    expect(utcToLocalInput("2026-12-05T07:30:00.000Z")).toBe("2026-12-05T14:30");
    expect(utcToLocalInput("2026-12-31T20:00:00Z")).toBe("2027-01-01T03:00");
  });

  it("แปลงไป-กลับได้ค่าเดิม", () => {
    const local = "2027-03-09T23:59";
    const iso = localInputToUtcIso(local);
    expect(iso).not.toBeNull();
    expect(utcToLocalInput(iso!)).toBe(local);
  });

  it("ปฏิเสธรูปแบบผิดและวันที่ที่ไม่มีจริง", () => {
    expect(localInputToUtcIso("")).toBeNull();
    expect(localInputToUtcIso("2026-12-05")).toBeNull();
    expect(localInputToUtcIso("2026-02-30T10:00")).toBeNull();
    expect(localInputToUtcIso("2026-12-05T25:00")).toBeNull();
    expect(localInputToUtcIso("abc")).toBeNull();
  });

  it("utcToLocalInput คืนสตริงว่างเมื่อ ISO ไม่ถูกต้อง", () => {
    expect(utcToLocalInput("not-a-date")).toBe("");
  });

  it("getZonedParts / zonedPartsToUtc เป็นผกผันกัน", () => {
    const date = new Date("2026-06-15T17:45:10Z");
    const parts = getZonedParts(date);
    expect(parts).toEqual({ year: 2026, month: 6, day: 16, hour: 0, minute: 45, second: 10 });
    expect(zonedPartsToUtc(parts).toISOString()).toBe(date.toISOString());
  });
});

describe("วันและนาทีของวันตามเวลา Bangkok", () => {
  it("วันในสัปดาห์ 1=จันทร์ ... 7=อาทิตย์", () => {
    // 2026-12-07 เป็นวันจันทร์ (เวลา Bangkok)
    expect(getBangkokDayOfWeek(new Date("2026-12-07T03:00:00Z"))).toBe(1);
    expect(getBangkokDayOfWeek(new Date("2026-12-13T03:00:00Z"))).toBe(7);
  });

  it("22:00 UTC ของวันอาทิตย์ = วันจันทร์ 05:00 ใน Bangkok", () => {
    const d = new Date("2026-12-06T22:00:00Z");
    expect(getBangkokDayOfWeek(d)).toBe(1);
    expect(getBangkokMinutesOfDay(d)).toBe(5 * 60);
  });
});

describe("เวลาคาบเรียน (time)", () => {
  it("normalizeTime ตัดวินาทีออก", () => {
    expect(normalizeTime("08:30:00")).toBe("08:30");
    expect(normalizeTime("08:30")).toBe("08:30");
    expect(normalizeTime("24:00")).toBeNull();
    expect(normalizeTime("8:30")).toBeNull();
    expect(normalizeTime("")).toBeNull();
  });

  it("timeToMinutes", () => {
    expect(timeToMinutes("00:00")).toBe(0);
    expect(timeToMinutes("09:15:00")).toBe(555);
    expect(timeToMinutes("xx")).toBeNaN();
  });
});
