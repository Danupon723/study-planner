"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setCourseTeacherManual } from "@/app/actions/courses";
import { setPostHidden } from "@/app/actions/posts";
import { DueBadge } from "@/components/due-badge";
import { EmptyState, inputClass, smallButton } from "@/components/form-bits";
import { courseStyle } from "@/lib/colors";
import { displayTeacher } from "@/lib/courses";
import { sortAssignments } from "@/lib/assignments";
import { groupByTopic, matchesQuery, type CoursePost, type PostMaterial } from "@/lib/classroom/posts";
import { formatThaiDateTime } from "@/lib/datetime";
import type { CourseDetail } from "@/lib/data";
import type { Assignment } from "@/lib/types";

type Tab = "assignments" | "stream" | "materials";

const MATERIAL_LABEL: Record<PostMaterial["type"], string> = {
  drive: "Drive",
  youtube: "YouTube",
  link: "ลิงก์",
  form: "ฟอร์ม",
};

const COLLAPSE_AT = 400;

function PostBody({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  const long = text.length > COLLAPSE_AT;
  return (
    <div className="space-y-1">
      {/* ข้อความธรรมดาเท่านั้น (React escape ให้) คงบรรทัดใหม่ด้วย whitespace-pre-line */}
      <p className={`whitespace-pre-line break-words text-sm text-ink-2 ${long && !expanded ? "line-clamp-6" : ""}`}>
        {text}
      </p>
      {long && (
        <button type="button" className="text-xs font-medium text-primary underline" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "ย่อ" : "อ่านเพิ่ม"}
        </button>
      )}
    </div>
  );
}

function MaterialList({ materials }: { materials: PostMaterial[] }) {
  if (materials.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {materials.map((m, i) => (
        <li key={`${m.url ?? m.title}-${i}`} className="min-w-0">
          {m.url ? (
            <a
              href={m.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-sm text-ink hover:bg-sunken"
            >
              <span className="shrink-0 rounded bg-sunken-2 px-1.5 py-0.5 text-xs font-medium text-ink-2">
                {MATERIAL_LABEL[m.type]}
              </span>
              <span className="min-w-0 break-words">{m.title}</span>
              <span className="sr-only"> (เปิดในแท็บใหม่)</span>
            </a>
          ) : (
            <span className="inline-flex max-w-full items-center gap-2 text-sm text-ink-2">
              <span className="shrink-0 rounded bg-sunken-2 px-1.5 py-0.5 text-xs font-medium text-ink-3">
                {MATERIAL_LABEL[m.type]}
              </span>
              <span className="min-w-0 break-words">{m.title}</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function TeacherEditor({ course }: { course: CourseDetail }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(course.teacher_manual ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function save(next: string | null) {
    startTransition(async () => {
      const result = await setCourseTeacherManual(course.id, next);
      if (result?.ok) {
        setError(null);
        setEditing(false);
        if (next === null) setValue("");
      } else {
        setError(result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
      }
    });
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" className={smallButton} onClick={() => setEditing(true)}>
          แก้ไขชื่ออาจารย์
        </button>
        {course.teacher_manual && (
          <button type="button" className={smallButton} disabled={pending} onClick={() => save(null)}>
            ล้างชื่อที่กรอกเอง
          </button>
        )}
        {error && (
          <p role="alert" className="text-xs text-danger-ink">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        save(value.trim() || null);
      }}
    >
      <label className="sr-only" htmlFor="teacher-manual">
        ชื่ออาจารย์
      </label>
      <input
        id="teacher-manual"
        className={`${inputClass} max-w-xs`}
        value={value}
        maxLength={200}
        autoFocus
        placeholder="ชื่ออาจารย์"
        onChange={(event) => setValue(event.target.value)}
      />
      <button type="submit" className={smallButton} disabled={pending}>
        {pending ? "กำลังบันทึก..." : "บันทึก"}
      </button>
      <button type="button" className={smallButton} disabled={pending} onClick={() => setEditing(false)}>
        ยกเลิก
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-danger-ink">
          {error}
        </p>
      )}
    </form>
  );
}

function HidePostButton({ post }: { post: CoursePost }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={smallButton}
        disabled={pending}
        aria-label={`${post.hidden ? "เอากลับมา" : "ซ่อน"}: ${post.title}`}
        onClick={() =>
          startTransition(async () => {
            const result = await setPostHidden(post.id, !post.hidden);
            setError(result?.ok ? null : (result?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง"));
          })
        }
      >
        {pending ? "กำลังบันทึก..." : post.hidden ? "เอากลับมา" : "ซ่อน"}
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-danger-ink">
          {error}
        </p>
      )}
    </>
  );
}

function PostCard({ post, showTopic }: { post: CoursePost; showTopic: boolean }) {
  const when = post.source_updated_at ?? post.source_created_at;
  return (
    <li
      className={`space-y-2 rounded-2xl border border-line bg-surface p-3 shadow-sm sm:p-4 ${post.hidden ? "opacity-70" : ""}`}
    >
      <div className="space-y-0.5">
        <h3 className="break-words font-semibold text-ink">{post.title}</h3>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3">
          {when && <span>{formatThaiDateTime(new Date(when))} น.</span>}
          {showTopic && post.topic_name && (
            <span className="rounded bg-sunken-2 px-1.5 py-0.5 text-ink-2">{post.topic_name}</span>
          )}
          {post.hidden && <span className="font-medium text-ink-2">ซ่อนอยู่</span>}
        </p>
      </div>
      <PostBody text={post.body} />
      <MaterialList materials={post.materials} />
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {post.link_url && (
          <a
            href={post.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className={smallButton}
            aria-label={`เปิดใน Classroom: ${post.title} (แท็บใหม่)`}
          >
            เปิดใน Classroom
          </a>
        )}
        <HidePostButton post={post} />
      </div>
    </li>
  );
}

export function CourseDetailView({
  course,
  assignments,
  posts,
}: {
  course: CourseDetail;
  assignments: Assignment[];
  posts: CoursePost[];
}) {
  const [tab, setTab] = useState<Tab>("assignments");
  const [query, setQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);

  const stream = posts.filter((p) => p.kind === "announcement");
  const materials = posts.filter((p) => p.kind === "material");
  const current = tab === "stream" ? stream : materials;

  const hiddenCount = current.filter((p) => p.hidden).length;
  const filtered = current.filter((p) => (showHidden || !p.hidden) && matchesQuery(p, query));
  const q = query.trim().toLowerCase();
  const sortedAssignments = sortAssignments(assignments.filter((a) => !a.hidden));
  const visibleAssignments = q
    ? sortedAssignments.filter((a) => `${a.title}\n${a.description ?? ""}\n${a.topic_name ?? ""}`.toLowerCase().includes(q))
    : sortedAssignments;

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "assignments", label: "งาน", count: sortedAssignments.length },
    { id: "stream", label: "สตรีม", count: stream.filter((p) => !p.hidden).length },
    { id: "materials", label: "เอกสาร", count: materials.filter((p) => !p.hidden).length },
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href="/courses" className="text-sm text-primary underline">
          ← วิชาทั้งหมด
        </Link>
        <h1 className="flex items-center gap-2 break-words text-2xl font-bold text-ink">
          <span
            className="course bg-[color:var(--course-solid)] h-3 w-3 shrink-0 rounded-full"
            style={courseStyle(course.color)}
            aria-hidden="true"
          />
          <span className="min-w-0 break-words">{course.name}</span>
        </h1>
        <p className="break-words text-sm text-ink-2">
          {[
            displayTeacher(course) && `ครู: ${displayTeacher(course)}`,
            course.room?.trim() && `ห้อง: ${course.room.trim()}`,
            course.section?.trim() && `ตอน: ${course.section.trim()}`,
            course.hidden && "วิชานี้ถูกซ่อนอยู่",
          ]
            .filter(Boolean)
            .join(" · ") || (course.source === "classroom" ? "นำเข้าจาก Google Classroom" : "")}
        </p>
        {course.source === "classroom" && <TeacherEditor course={course} />}
        {course.description?.trim() && (
          <div className="space-y-0.5 pt-1">
            {course.description_heading?.trim() && (
              <p className="break-words text-sm font-medium text-ink-2">{course.description_heading.trim()}</p>
            )}
            <PostBody text={course.description.trim()} />
          </div>
        )}
        {course.link_url && (
          <a
            href={course.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className={`${smallButton} mt-1 inline-block`}
            aria-label={`เปิดวิชา ${course.name} ใน Classroom (แท็บใหม่)`}
          >
            เปิดใน Classroom
          </a>
        )}
      </div>

      <div role="tablist" aria-label="หมวดข้อมูลของวิชา" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${
              tab === t.id
                ? "border-primary bg-primary text-on-primary"
                : "border-line-strong bg-surface text-ink-2 hover:bg-sunken"
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <label htmlFor="course-search" className="sr-only">
            ค้นหาในวิชานี้
          </label>
          <input
            id="course-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ค้นหาในวิชานี้"
            className={inputClass}
          />
        </div>
        {tab !== "assignments" && hiddenCount > 0 && (
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(event) => setShowHidden(event.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            แสดงโพสต์ที่ซ่อน ({hiddenCount})
          </label>
        )}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "assignments" &&
          (visibleAssignments.length === 0 ? (
            <EmptyState title={q ? "ไม่พบงานที่ตรงกับคำค้น" : "ยังไม่มีงานในวิชานี้"}>
              {q ? "ลองเปลี่ยนคำค้นหา" : "ซิงก์จาก Classroom หรือเพิ่มงานที่หน้างาน"}
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <ul className="space-y-3">
                {visibleAssignments.map((a) => (
                  <li key={a.id} className="space-y-1 rounded-2xl border border-line bg-surface p-3 shadow-sm sm:p-4">
                    <h3 className={`break-words font-semibold ${a.status === "done" ? "text-ink-3 line-through" : "text-ink"}`}>
                      {a.title}
                    </h3>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                      {a.due_at && <span>ส่ง {formatThaiDateTime(new Date(a.due_at))} น.</span>}
                      {a.topic_name && <span className="rounded bg-sunken-2 px-1.5 py-0.5 text-xs">{a.topic_name}</span>}
                    </p>
                    <DueBadge assignment={a} />
                  </li>
                ))}
              </ul>
              <Link
                href={`/assignments?course=${encodeURIComponent(course.id)}&status=all`}
                className="inline-block text-sm text-primary underline"
              >
                จัดการงานของวิชานี้ในหน้างาน
              </Link>
            </div>
          ))}

        {tab !== "assignments" &&
          (current.length === 0 ? (
            <EmptyState title={tab === "stream" ? "ยังไม่มีประกาศ" : "ยังไม่มีเอกสารประกอบ"}>
              {course.source === "classroom"
                ? "กด \"ซิงก์จาก Classroom\" ที่หน้างานเพื่อนำเข้า (ต้องอนุญาตสิทธิ์ให้ครบทุกช่อง)"
                : "วิชานี้ไม่ได้นำเข้าจาก Classroom"}
            </EmptyState>
          ) : filtered.length === 0 ? (
            <EmptyState title="ไม่พบรายการ">
              {q ? "ลองเปลี่ยนคำค้นหา" : "รายการทั้งหมดถูกซ่อนไว้ ติ๊ก \"แสดงโพสต์ที่ซ่อน\" เพื่อดู"}
            </EmptyState>
          ) : tab === "stream" ? (
            <ul className="space-y-3">
              {filtered.map((p) => (
                <PostCard key={p.id} post={p} showTopic={false} />
              ))}
            </ul>
          ) : (
            <div className="space-y-5">
              {groupByTopic(filtered).map((group) => (
                <section key={group.topic} aria-label={`หัวข้อ ${group.topic}`} className="space-y-2">
                  <h2 className="break-words text-sm font-semibold text-ink-2">
                    {group.topic} ({group.posts.length})
                  </h2>
                  <ul className="space-y-3">
                    {group.posts.map((p) => (
                      <PostCard key={p.id} post={p} showTopic={false} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ))}
      </div>
    </div>
  );
}
