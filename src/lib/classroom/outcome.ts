import { z } from "zod";
import { describeErrorKind, ERROR_KINDS, type ErrorKind } from "@/lib/classroom/errors";
import { SYNC_PARAM } from "@/lib/classroom/constants";

/**
 * ผลสรุปการซิงก์ที่ส่งกลับหน้า /assignments ผ่าน search param
 * มีแค่สถานะ ตัวเลข และชนิด error — ไม่มีข้อมูลอ่อนไหว (token, ชื่อวิชา, อีเมล)
 */
export type SyncOutcome =
  | { status: "ok"; courses: number; assignments: number; hiddenOld?: number }
  | {
      status: "partial";
      courses: number;
      assignments: number;
      failed: number;
      reason: ErrorKind;
      hiddenOld?: number;
    }
  | { status: "error"; reason: ErrorKind };

const count = z.coerce.number().int().min(0).max(100_000);
const reason = z.enum(ERROR_KINDS);

const outcomeSchema = z.discriminatedUnion("sync", [
  z.object({ sync: z.literal("ok"), c: count, a: count, h: count.optional() }),
  z.object({ sync: z.literal("partial"), c: count, a: count, f: count, r: reason, h: count.optional() }),
  z.object({ sync: z.literal("error"), r: reason }),
]);

export function encodeOutcome(outcome: SyncOutcome, params = new URLSearchParams()): URLSearchParams {
  params.set(SYNC_PARAM, outcome.status);
  if (outcome.status === "ok") {
    params.set("c", String(outcome.courses));
    params.set("a", String(outcome.assignments));
    if (outcome.hiddenOld) params.set("h", String(outcome.hiddenOld));
  } else if (outcome.status === "partial") {
    params.set("c", String(outcome.courses));
    params.set("a", String(outcome.assignments));
    params.set("f", String(outcome.failed));
    params.set("r", outcome.reason);
    if (outcome.hiddenOld) params.set("h", String(outcome.hiddenOld));
  } else {
    params.set("r", outcome.reason);
  }
  return params;
}

/** อ่านผลจาก search param — ค่าที่ไม่ถูกต้องคืน null (ไม่แสดงอะไร) */
export function decodeOutcome(params: Record<string, string | string[] | undefined>): SyncOutcome | null {
  if (params[SYNC_PARAM] === undefined) return null;
  const first = (key: string) => {
    const v = params[key];
    return Array.isArray(v) ? v[0] : v;
  };
  const parsed = outcomeSchema.safeParse({
    sync: first(SYNC_PARAM),
    c: first("c"),
    a: first("a"),
    f: first("f"),
    r: first("r"),
    h: first("h"),
  });
  if (!parsed.success) return null;

  const d = parsed.data;
  if (d.sync === "ok") {
    return { status: "ok", courses: d.c, assignments: d.a, ...(d.h ? { hiddenOld: d.h } : {}) };
  }
  if (d.sync === "partial") {
    return {
      status: "partial",
      courses: d.c,
      assignments: d.a,
      failed: d.f,
      reason: d.r,
      ...(d.h ? { hiddenOld: d.h } : {}),
    };
  }
  return { status: "error", reason: d.r };
}

export type OutcomeMessage = { tone: "success" | "warning" | "error"; text: string };

export function describeOutcome(outcome: SyncOutcome): OutcomeMessage {
  if (outcome.status === "ok") {
    if (outcome.courses === 0) {
      return { tone: "warning", text: "ไม่พบวิชาที่กำลังเรียนอยู่ใน Google Classroom" };
    }
    return {
      tone: "success",
      text: `ซิงก์สำเร็จ: นำเข้า ${outcome.courses} วิชา, ${outcome.assignments} งาน, ซ่อน ${outcome.hiddenOld ?? 0} งานเก่า`,
    };
  }
  if (outcome.status === "partial") {
    return {
      tone: "warning",
      text: `ซิงก์ได้บางส่วน: นำเข้า ${outcome.courses} วิชา, ${outcome.assignments} งาน, ซ่อน ${outcome.hiddenOld ?? 0} งานเก่า แต่ ${outcome.failed} วิชาซิงก์ไม่สำเร็จ — ${describeErrorKind(outcome.reason)}`,
    };
  }
  return { tone: "error", text: describeErrorKind(outcome.reason) };
}
