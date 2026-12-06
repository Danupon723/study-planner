"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import {
  deleteAssignment,
  deleteClassroomData,
  setAssignmentHidden,
  setAssignmentStatus,
} from "@/app/actions/assignments";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Dialog } from "@/components/dialog";
import { DueBadge } from "@/components/due-badge";
import { EmptyState, PageHeader, inputClass, primaryButton, smallButton } from "@/components/form-bits";
import { useNow } from "@/components/now-provider";
import { Fab } from "@/components/ui/fab";
import {
  filterAssignments,
  getDueDay,
  getDueState,
  sortAssignments,
  type CourseFilter,
  type StatusFilter,
} from "@/lib/assignments";
import { courseStyle } from "@/lib/colors";
import { formatThaiDateTime } from "@/lib/datetime";
import type { Assignment, Course } from "@/lib/types";
import { maskEmail } from "@/lib/classroom/mask";
import type { SyncOutcome } from "@/lib/classroom/outcome";
import { AssignmentForm } from "./assignment-form";
import { useRouter } from "next/navigation";
import { SyncBanner } from "./classroom-sync";
import { SyncRunner, type RunResult } from "./sync-runner";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "todo", label: "ยังไม่ส่ง" },
  { value: "overdue", label: "ขาดส่ง" },
  { value: "done", label: "ส่งแล้ว" },
  { value: "all", label: "ทั้งหมด" },
  { value: "hidden", label: "งานที่ซ่อน" },
];

function HideButton({ assignment, hide }: { assignment: Assignment; hide: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        className={smallButton}
        disabled={pending}
        aria-label={`${hide ? "ซ่อนงาน" : "เอางานกลับมา"} ${assignment.title}`}
        onClick={() =>
          startTransition(async () => {
            const result = await setAssignmentHidden(assignment.id, hide);
            setError(result?.ok ? null : (result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"));
          })
        }
      >
        {pending ? "กำลังบันทึก..." : hide ? "ซ่อน" : "เอากลับมา"}
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-danger-ink">
          {error}
        </p>
      )}
    </>
  );
}

const OLD_OVERDUE_MS = 60 * 86_400_000; // ตรงกับ OLD_OVERDUE_DAYS ในตัวซิงก์

const DAY_BADGE = {
  today: "border-mark-line bg-mark text-mark-ink",
  tomorrow: "border-info-line bg-info-soft text-info-ink",
} as const;

function StatusToggle({ assignment }: { assignment: Assignment }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const done = assignment.status === "done";
  // Classroom บอกว่าส่งแล้ว: ยกเลิกในแอปไม่ได้
  const locked = assignment.source === "classroom" && assignment.submitted === true;

  return (
    <div>
      <input
        type="checkbox"
        checked={done}
        disabled={pending || locked}
        title={locked ? "ส่งแล้วใน Classroom" : undefined}
        aria-label={`${done ? "ยกเลิกการส่ง" : "ส่งแล้ว"}: ${assignment.title}`}
        onChange={() =>
          startTransition(async () => {
            const result = await setAssignmentStatus(assignment.id, done ? "todo" : "done");
            setError(result?.ok ? null : (result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"));
          })
        }
        className="mt-1 h-5 w-5 cursor-pointer accent-primary disabled:cursor-wait"
      />
      {error && (
        <p role="alert" className="mt-1 max-w-24 text-xs text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

export function AssignmentsView({
  courses,
  assignments,
  hiddenAssignments,
  email,
  syncOutcome,
  syncRun,
  initialStatus,
  initialCourse,
}: {
  courses: Course[];
  assignments: Assignment[];
  hiddenAssignments: Assignment[];
  email: string | null;
  syncOutcome: SyncOutcome | null;
  syncRun: { archived: boolean; only: string[] | null } | null;
  initialStatus: StatusFilter;
  initialCourse: CourseFilter;
}) {
  const now = useNow();
  const router = useRouter();
  // ผลของการซิงก์ที่เพิ่งวิ่งเสร็จในหน้านี้ (ค้างไว้หลังล้าง ?syncrun ออกจาก URL)
  const [liveResult, setLiveResult] = useState<RunResult | null>(null);
  const handleRunDone = useCallback(
    (result: RunResult) => {
      setLiveResult(result);
      router.replace("/assignments");
      router.refresh(); // โหลดข้อมูลที่เพิ่งซิงก์
    },
    [router],
  );
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [course, setCourse] = useState<CourseFilter>(initialCourse);
  const [showOld, setShowOld] = useState(false);
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const close = useCallback(() => setEditing(null), []);

  const courseById = new Map(courses.map((c) => [c.id, c]));
  const showingHidden = status === "hidden";
  // งานขาดส่งเก่ามากที่ถูกซ่อนไว้ — แสดงปนในรายการหลักได้ด้วยตัวเลือก "แสดงงานเก่า"
  const oldHidden = hiddenAssignments.filter(
    (a) => a.status === "todo" && a.due_at !== null && Date.parse(a.due_at) < now - OLD_OVERDUE_MS,
  );
  const base = showingHidden ? hiddenAssignments : showOld ? [...assignments, ...oldHidden] : assignments;
  const sorted = sortAssignments(base);
  const visible = filterAssignments(sorted, { status, course }, now);
  const groups = [
    { key: "due", title: null, items: visible.filter((a) => a.due_at) },
    { key: "nodue", title: "ไม่มีกำหนดส่ง", items: visible.filter((a) => !a.due_at) },
  ];

  const counts: Record<StatusFilter, number> = {
    all: assignments.length,
    todo: assignments.filter((a) => a.status === "todo").length,
    done: assignments.filter((a) => a.status === "done").length,
    overdue: assignments.filter((a) => getDueState(a, now) === "overdue").length,
    hidden: hiddenAssignments.length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="งานและกำหนดส่ง"
        action={
          <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
            + เพิ่มงาน
          </button>
        }
      />
      <Fab label="เพิ่มงาน" onClick={() => setEditing("new")} />

      <p className="text-xs text-ink-3">
        การซิงก์จาก Classroom อ่านข้อมูลอย่างเดียว ไม่แก้ไขอะไรใน Classroom ของคุณ ไม่เก็บ refresh token
        และไม่ส่งข้อมูลของคุณให้ใคร ข้อมูลที่เก็บคือวิชา (รวมตอนและคำอธิบาย) ชื่ออาจารย์ งาน ประกาศ เอกสารประกอบ
        (เฉพาะชื่อและลิงก์ ไม่เก็บตัวไฟล์) และชื่อหัวข้อ ไม่เก็บอีเมลและรูปโปรไฟล์ของใคร
        ระหว่างซิงก์โทเค็นอยู่ในคุกกี้เข้ารหัสชั่วคราวและถูกลบทันทีเมื่อซิงก์เสร็จ
        {maskEmail(email) && (
          <>
            {" "}
            ซิงก์ด้วยบัญชี: <span className="break-all font-medium text-ink-2">{maskEmail(email)}</span>{" "}
            — ต้องเป็นบัญชีเดียวกับที่ล็อกอิน ถ้าวิชาอยู่ในบัญชีอื่น ให้ออกจากระบบแล้วล็อกอินด้วยบัญชีนั้น
          </>
        )}
      </p>

      {syncRun && !liveResult && (
        <SyncRunner archived={syncRun.archived} only={syncRun.only} onDone={handleRunDone} />
      )}
      {liveResult ? (
        <SyncBanner outcome={liveResult.outcome} details={liveResult.details} email={email} />
      ) : (
        syncOutcome && !syncRun && <SyncBanner outcome={syncOutcome} details={null} email={email} />
      )}

      {(assignments.length > 0 || hiddenAssignments.length > 0) && (
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="กรองตามสถานะ" className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={status === f.value}
                onClick={() => setStatus(f.value)}
                className={`btn min-h-11 rounded-full border px-4 py-1 text-sm font-medium ${
                  status === f.value
                    ? "border-primary bg-primary text-on-primary"
                    : "border-line-strong bg-surface text-ink-2 hover:bg-sunken"
                }`}
              >
                {f.label} ({counts[f.value]})
              </button>
            ))}
          </div>
          {!showingHidden && oldHidden.length > 0 && (
            <label className="flex items-center gap-2 text-sm text-ink-2">
              <input
                type="checkbox"
                checked={showOld}
                onChange={(event) => setShowOld(event.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              แสดงงานเก่า ({oldHidden.length})
            </label>
          )}
          <div className="flex items-center gap-2">
            <label htmlFor="course-filter" className="text-sm text-ink-2">
              วิชา
            </label>
            <select
              id="course-filter"
              value={course}
              onChange={(event) => setCourse(event.target.value)}
              className={`${inputClass} w-auto`}
            >
              <option value="all">ทุกวิชา</option>
              <option value="none">ไม่ระบุวิชา</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {showingHidden && hiddenAssignments.length === 0 ? (
        <EmptyState title="ไม่มีงานที่ซ่อนไว้">งานที่คุณกด &quot;ซ่อน&quot; จะมาอยู่ที่นี่</EmptyState>
      ) : !showingHidden && assignments.length === 0 ? (
        <EmptyState
          title="ยังไม่มีงาน"
          action={
            hiddenAssignments.length === 0 ? (
              <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
                เพิ่มงานแรก
              </button>
            ) : undefined
          }
        >
          {hiddenAssignments.length > 0
            ? "งานทั้งหมดถูกซ่อนไว้ ดูได้ที่แท็บ \"งานที่ซ่อน\""
            : "เพิ่มงานเอง หรือซิงก์จาก Google Classroom จากการ์ดซิงก์ที่แถบด้านข้าง (บนมือถืออยู่ในเมนู \"เพิ่มเติม\")"}
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState title="ไม่พบงานตามตัวกรองที่เลือก">ลองเปลี่ยนตัวกรองสถานะหรือวิชา</EmptyState>
      ) : (
        <div className="space-y-6">
          {groups.map(
            (group) =>
              group.items.length > 0 && (
                <section key={group.key} className="space-y-3" aria-label={group.title ?? "มีกำหนดส่ง"}>
                  {group.title && (
                    <h2 className="text-sm font-semibold text-ink-2">
                      {group.title} ({group.items.length})
                    </h2>
                  )}
                  <ul className="space-y-3">
          {group.items.map((a) => {
            const c = a.course_id ? courseById.get(a.course_id) : undefined;
            const state = getDueState(a, now);
            const done = a.status === "done";
            const dueDay = showingHidden ? null : getDueDay(a, now);
            return (
              <li
                key={a.id}
                className={`flex gap-3 rounded-2xl border border-l-4 bg-surface p-3 shadow-sm sm:p-4 ${
                  showingHidden
                    ? "border-line opacity-80"
                    : state === "overdue"
                      ? "border-danger-line border-l-danger"
                      : state === "soon"
                        ? "border-warning-line border-l-warning"
                        : "border-line"
                }`}
              >
                {!showingHidden && <StatusToggle assignment={a} />}
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className={`break-words font-semibold ${done ? "text-ink-3 line-through" : "text-ink"}`}>
                    <Link href={`/assignments/${a.id}`} className="hover:underline focus-visible:underline">
                      {a.title}
                    </Link>
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                    {c ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="course bg-[color:var(--course-solid)] h-2.5 w-2.5 rounded-full"
                          style={courseStyle(c.color)}
                          aria-hidden="true"
                        />
                        {c.name}
                      </span>
                    ) : (
                      <span className="text-ink-3">ไม่ระบุวิชา</span>
                    )}
                    {a.due_at && <span>ส่ง {formatThaiDateTime(new Date(a.due_at))} น.</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {dueDay && (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${DAY_BADGE[dueDay]}`}
                      >
                        {dueDay === "today" ? "วันนี้" : "พรุ่งนี้"}
                      </span>
                    )}
                    <DueBadge assignment={a} />
                    {a.submission_state === "RETURNED" && (
                      <span className="rounded-md border border-success-line bg-success-soft px-2 py-0.5 text-xs font-semibold text-success-ink">
                        ตรวจแล้ว
                      </span>
                    )}
                  </div>
                  {a.description && (
                    <p className="whitespace-pre-line text-sm text-ink-2">{a.description}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {!showingHidden && (
                      <button
                        type="button"
                        className={smallButton}
                        aria-label={`แก้ไขงาน ${a.title}`}
                        onClick={() => setEditing(a)}
                      >
                        แก้ไข
                      </button>
                    )}
                    {a.source === "classroom" && <HideButton assignment={a} hide={!(showingHidden || a.hidden)} />}
                    <ConfirmDelete
                      triggerAriaLabel={`ลบงาน ${a.title}`}
                      title="ลบงานนี้ ?"
                      onConfirm={() => deleteAssignment(a.id)}
                    >
                      <p>&quot;{a.title}&quot;</p>
                      <p>การลบนี้ย้อนกลับไม่ได้</p>
                    </ConfirmDelete>
                  </div>
                </div>
              </li>
            );
          })}
                  </ul>
                </section>
              ),
          )}
        </div>
      )}

      <section className="space-y-2 border-t border-line pt-4">
        <h2 className="text-sm font-semibold text-ink">ข้อมูลจาก Google Classroom</h2>
        <p className="text-xs text-ink-3">
          ลบวิชาและงานที่นำเข้าจาก Classroom ออกจากแอปนี้ (งานและวิชาที่คุณเพิ่มเองจะไม่ถูกลบ)
        </p>
        <ConfirmDelete
          triggerLabel="ลบข้อมูลที่นำเข้าจาก Classroom ทั้งหมด"
          triggerAriaLabel="ลบข้อมูลที่นำเข้าจาก Classroom ทั้งหมด"
          title="ลบข้อมูลที่นำเข้าจาก Classroom ทั้งหมด ?"
          onConfirm={deleteClassroomData}
        >
          <p>จะลบวิชา (รวมชื่ออาจารย์ ตอน และคำอธิบาย) งาน ประกาศ และเอกสารประกอบที่นำเข้าจาก Classroom ของคุณทั้งหมด รวมถึงที่ซ่อนไว้</p>
          <p>คาบเรียนและงานที่คุณเพิ่มเองจะไม่ถูกลบ คาบที่ผูกกับวิชาที่นำเข้าจะกลายเป็นคาบ &quot;ไม่ระบุวิชา&quot; (แก้ไขเพื่อเลือกวิชาใหม่ได้)</p>
          <p>การลบนี้ย้อนกลับไม่ได้ (ซิงก์ใหม่ภายหลังจะนำเข้ามาอีกครั้งได้)</p>
        </ConfirmDelete>
      </section>

      <Dialog
        open={editing !== null}
        onClose={close}
        title={editing && editing !== "new" ? "แก้ไขงาน" : "เพิ่มงาน"}
      >
        <AssignmentForm
          key={editing === "new" ? "new" : (editing?.id ?? "none")}
          courses={courses}
          assignment={editing && editing !== "new" ? editing : undefined}
          onDone={close}
        />
      </Dialog>
    </div>
  );
}
