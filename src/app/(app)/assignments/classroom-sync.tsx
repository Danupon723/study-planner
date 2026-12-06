"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { secondaryButton } from "@/components/form-bits";
import {
  CLASSROOM_SCOPE_STRING,
  SYNC_ARCHIVED_PARAM,
  SYNC_ONLY_PARAM,
  SYNC_PARAM,
  SYNC_PARAM_VALUE,
  SYNC_RETURN_PATH,
} from "@/lib/classroom/constants";
import type { SyncDetails } from "@/lib/classroom/details";
import { describeErrorKindShort } from "@/lib/classroom/errors";
import { describeOutcome, type SyncOutcome } from "@/lib/classroom/outcome";
import { createClient } from "@/lib/supabase/client";

/** เริ่ม Google OAuth รอบสองเพื่อขอสิทธิ์อ่าน Classroom (อ่านอย่างเดียว) */
export function ClassroomSyncButton({
  email,
  label = "ซิงก์จาก Classroom",
  onlyCourseIds,
  archived = false,
  showArchivedOption = false,
  fullWidth = false,
}: {
  email: string | null;
  label?: string;
  /** ซิงก์เฉพาะวิชาเหล่านี้ (ใช้ตอนลองใหม่เฉพาะวิชาที่ล้มเหลว) */
  onlyCourseIds?: string[];
  archived?: boolean;
  /** แสดงตัวเลือก "รวมวิชาที่เก็บถาวร" */
  showArchivedOption?: boolean;
  /** ปุ่มเต็มความกว้างของกล่อง (ใช้ในการ์ดสถานะ) */
  fullWidth?: boolean;
}) {
  const [includeArchived, setIncludeArchived] = useState(archived);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const redirectTo = new URL("/auth/callback", window.location.origin);
      redirectTo.searchParams.set("next", SYNC_RETURN_PATH);
      redirectTo.searchParams.set(SYNC_PARAM, SYNC_PARAM_VALUE);
      if (includeArchived) redirectTo.searchParams.set(SYNC_ARCHIVED_PARAM, "1");
      if (onlyCourseIds?.length) redirectTo.searchParams.set(SYNC_ONLY_PARAM, onlyCourseIds.join(","));

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectTo.toString(),
          scopes: CLASSROOM_SCOPE_STRING,
          // prompt=consent บังคับให้หน้าขอสิทธิ์ขึ้นใหม่ทุกครั้ง; ไม่ขอ offline access / refresh token;
          // login_hint ช่วยให้เลือกบัญชีเดิม
          queryParams: { prompt: "consent", ...(email ? { login_hint: email } : {}) },
        },
      });
      if (error) throw error;
      if (process.env.NODE_ENV !== "production" && data?.url) {
        // เฉพาะ dev: ดูว่า scopes ที่ส่งไปให้ Supabase ถูกต้อง (ติ๊ก "Preserve log" ใน DevTools เพราะหน้าจะเปลี่ยนทันที)
        console.info("[classroom-dev] scopes sent:", new URL(data.url).searchParams.get("scopes"));
      }
    } catch {
      setError("ไม่สามารถเริ่มการเชื่อมต่อ Google Classroom ได้ กรุณาลองใหม่อีกครั้ง");
      setLoading(false);
    }
  }

  return (
    <div className={`flex flex-col gap-1 ${fullWidth ? "items-stretch" : "items-end"}`}>
      <button type="button" className={secondaryButton} onClick={handleClick} disabled={loading}>
        {loading ? "กำลังพาไปหน้า Google..." : label}
      </button>
      {showArchivedOption && (
        <label className="flex min-h-11 items-center gap-2 text-xs text-ink-2">
          <input
            type="checkbox"
            checked={includeArchived}
            disabled={loading}
            onChange={(event) => setIncludeArchived(event.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          รวมวิชาที่เก็บถาวร
        </label>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

const TONE_CLASS = {
  success: "border-success-line bg-success-soft text-success-ink",
  warning: "border-warning-line bg-warning-soft text-warning-ink",
  error: "border-danger-line bg-danger-soft text-danger-ink",
} as const;

const TONE_PREFIX = { success: "✓", warning: "⚠", error: "✕" } as const;

export function SyncBanner({
  outcome,
  details,
  email,
}: {
  outcome: SyncOutcome;
  details: SyncDetails | null;
  email: string | null;
}) {
  const router = useRouter();
  const [visible, setVisible] = useState(true);
  const message = describeOutcome(outcome);
  if (!visible) return null;

  return (
    <div
      role={message.tone === "error" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${TONE_CLASS[message.tone]}`}
    >
      <div className="flex flex-col items-start gap-2">
        <p>
          <span aria-hidden="true">{TONE_PREFIX[message.tone]} </span>
          {message.text}
        </p>
        {details && (details.received > 0 || details.failed.length > 0) && (
          <div className="space-y-2">
            <p className="font-medium">
              {details.only ? "ลองซิงก์ " : "Google ส่งมา "}
              {details.received} วิชา, นำเข้าสำเร็จ {details.imported} วิชา, ล้มเหลว {details.failed.length} วิชา
              {details.posts ? ` · ประกาศและเอกสารประกอบ ${details.posts} รายการ` : ""}
              {details.failed.some((f) => f.reason === "deadline") &&
                ` (เหลือ ${details.failed.filter((f) => f.reason === "deadline").length} วิชาที่ยังไม่ได้ซิงก์เพราะใกล้หมดเวลา)`}
            </p>
            {details.teachers && (
              <p>
                ชื่ออาจารย์: ได้ {details.teachers.found} วิชา
                {details.teachers.missing > 0 &&
                  `, ไม่ได้ ${details.teachers.missing} วิชา (${details.teachers.reasons
                    .map((r) => `${describeErrorKindShort(r.reason)} ${r.count}`)
                    .join(", ")})`}
              </p>
            )}
            {details.failed.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5">
                {details.failed.map((f) => (
                  <li key={f.id} className="break-words">
                    {f.name} — {describeErrorKindShort(f.reason)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {details && details.failed.length > 0 ? (
          <ClassroomSyncButton
            email={email}
            label="ลองซิงก์เฉพาะวิชาที่ล้มเหลว"
            onlyCourseIds={details.failed.map((f) => f.id)}
            archived={details.archived}
          />
        ) : (
          message.tone !== "success" && <ClassroomSyncButton email={email} label="ลองใหม่" />
        )}
      </div>
      <button
        type="button"
        className="shrink-0 font-medium underline"
        onClick={() => {
          setVisible(false);
          router.replace(SYNC_RETURN_PATH); // เอา search param ผลซิงก์ออกจาก URL
        }}
      >
        ปิด
      </button>
    </div>
  );
}
