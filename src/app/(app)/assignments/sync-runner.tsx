"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { SYNC_API_BASE, SYNC_RUN_CONCURRENCY, MAX_WORK_PER_SYNC } from "@/lib/classroom/constants";
import type { SyncDetails } from "@/lib/classroom/details";
import { ERROR_KINDS, isErrorKind, type ErrorKind } from "@/lib/classroom/errors";
import type { SyncOutcome } from "@/lib/classroom/outcome";
import { buildRunOutcome, type CourseRunResult } from "@/lib/classroom/run";

const courseListSchema = z.object({
  courses: z.array(z.object({ id: z.string(), name: z.string().max(100) })).max(500),
});

const courseResultSchema = z.object({
  ok: z.boolean(),
  kind: z.enum(ERROR_KINDS).optional(),
  assignments: z.number().int().min(0),
  announcements: z.number().int().min(0),
  materials: z.number().int().min(0),
  autoHidden: z.number().int().min(0),
  teachers: z.object({ count: z.number().int().min(0), reason: z.enum(ERROR_KINDS).optional() }),
  workReceived: z.number().int().min(0),
});

async function post(path: string, body: unknown): Promise<{ status: number; data: unknown }> {
  try {
    const response = await fetch(`${SYNC_API_BASE}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { status: 0, data: null }; // เครือข่ายล้ม
  }
}

function errorKindOf(res: { status: number; data: unknown }): ErrorKind {
  const kind = (res.data as { error?: unknown } | null)?.error;
  if (isErrorKind(kind)) return kind;
  return res.status === 0 ? "network" : "unknown";
}

export type RunResult = { outcome: SyncOutcome; details: SyncDetails | null };

/**
 * วนซิงก์ทีละวิชาจากเบราว์เซอร์ (พร้อมกันไม่เกิน 3) ผ่าน /api/classroom/sync/* — โทเค็นอยู่ในคุกกี้ httpOnly
 * เบราว์เซอร์ไม่เคยเห็นโทเค็น; จบแล้วเรียก finish เพื่อลบคุกกี้ทันที
 */
export function SyncRunner({
  archived,
  only,
  onDone,
}: {
  archived: boolean;
  only: string[] | null;
  onDone: (result: RunResult) => void;
}) {
  const started = useRef(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    if (started.current) return; // กันรันซ้ำจาก StrictMode ตอน dev
    started.current = true;

    (async () => {
      const finish = () => post("finish", {});

      const list = await post("courses", { archived, ...(only ? { only } : {}) });
      const parsedList = list.status === 200 ? courseListSchema.safeParse(list.data) : null;
      if (!parsedList?.success) {
        await finish();
        onDone({ outcome: { status: "error", reason: errorKindOf(list) }, details: null });
        return;
      }

      const courses = parsedList.data.courses;
      const results: CourseRunResult[] = new Array(courses.length);
      let next = 0;
      let done = 0;
      let workBudget = MAX_WORK_PER_SYNC;
      setProgress({ done: 0, total: courses.length });

      async function worker() {
        while (next < courses.length) {
          const index = next++;
          const course = courses[index];
          const res = await post("course", { courseId: course.id, name: course.name, workBudget });
          const parsed = res.status === 200 ? courseResultSchema.safeParse(res.data) : null;

          if (parsed?.success) {
            workBudget = Math.max(0, workBudget - parsed.data.workReceived);
            results[index] = { id: course.id, name: course.name, ...parsed.data };
          } else {
            results[index] = {
              id: course.id,
              name: course.name,
              ok: false,
              kind: errorKindOf(res),
              assignments: 0,
              announcements: 0,
              materials: 0,
              autoHidden: 0,
              teachers: { count: 0, reason: errorKindOf(res) },
            };
          }
          done++;
          setProgress({ done, total: courses.length });
        }
      }
      await Promise.all(Array.from({ length: Math.min(SYNC_RUN_CONCURRENCY, courses.length) }, worker));

      await finish(); // ลบคุกกี้โทเค็นทันที
      onDone({ ...buildRunOutcome(results, { archived, only: only !== null }) });
    })();
  }, [archived, only, onDone]);

  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-2 rounded-xl border border-primary-line bg-primary-soft px-4 py-3 text-sm text-primary-soft-ink"
    >
      <p className="break-words font-medium">
        {progress ? `กำลังซิงก์วิชา ${progress.done}/${progress.total}` : "กำลังดึงรายการวิชาจาก Google Classroom..."}
      </p>
      <div
        role="progressbar"
        aria-label="ความคืบหน้าการซิงก์"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 w-full overflow-hidden rounded-full bg-primary-soft"
      >
        <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-xs text-primary">กรุณาอย่าปิดหรือรีเฟรชหน้านี้จนกว่าจะซิงก์เสร็จ</p>
    </div>
  );
}
