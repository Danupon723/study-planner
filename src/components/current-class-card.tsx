"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { useClock } from "@/components/use-clock";
import { Skeleton } from "@/components/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClass } from "@/components/ui/styles";
import { courseStyle } from "@/lib/colors";
import { dayOffsetLabel, getClassStatus } from "@/lib/class-status";
import { formatRemaining, formatStartsIn, MINUTE_MS } from "@/lib/countdown";
import { displayTeacher } from "@/lib/courses";
import type { Course, TimetableSlot } from "@/lib/types";

const CLOCK_INTERVAL_MS = 30_000;

/** ข้อความที่มีค่าจริงเท่านั้น (ตัดช่องว่าง) — ว่างคืน null เพื่อซ่อนแถว ไม่ให้ขึ้น null/undefined */
function clean(value: string | null | undefined): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > 0 ? text : null;
}

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <p className="break-words">
      <span className="text-ink-3">{label} </span>
      {value}
    </p>
  );
}

function Pill({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs font-semibold ${
        active ? "bg-primary text-on-primary" : "border border-line-strong bg-sunken text-ink-2"
      }`}
    >
      {children}
    </span>
  );
}

/**
 * การ์ด "กำลังเรียน / คาบถัดไป" — คำนวณตามนาฬิกาของเบราว์เซอร์ทุก 30 วินาที (และเมื่อแท็บกลับมา)
 * ก่อน mount แสดง skeleton เพื่อให้ HTML ฝั่ง server ตรงกับ client เสมอ
 */
export function CurrentClassCard({ slots, courses }: { slots: TimetableSlot[]; courses: Course[] }) {
  const now = useClock(CLOCK_INTERVAL_MS);

  if (now === null) {
    return <Skeleton className="h-36 rounded-card!" />;
  }

  const status = getClassStatus(slots, now);

  if (status.kind === "empty") {
    return (
      <EmptyState
        title="ยังไม่มีตารางเรียน"
        action={
          <Link href="/timetable" className={buttonClass("primary")}>
            เพิ่มคาบเรียน
          </Link>
        }
      >
        {courses.length === 0 ? "เพิ่มวิชาก่อน แล้วจึงเพิ่มคาบเรียนเพื่อดูว่ากำลังเรียนอะไรอยู่" : "เพิ่มคาบเรียนเพื่อดูว่ากำลังเรียนอะไรอยู่ และคาบถัดไปคืออะไร"}
      </EmptyState>
    );
  }

  const { slot } = status;
  const course = slot.course_id ? courses.find((c) => c.id === slot.course_id) : undefined;
  const name = course?.name ?? (slot.course_id ? "ไม่ทราบวิชา" : "ไม่ระบุวิชา");
  const room = clean(slot.room) ?? clean(course?.room);
  const teacher = course ? clean(displayTeacher(course)) : null;
  const timeRange = `${slot.start_time}–${slot.end_time}`;

  let head: ReactNode;
  let detail: ReactNode = null;
  let timeValue: string;

  if (status.kind === "ongoing") {
    const nearEnd = status.remainingMs < MINUTE_MS;
    timeValue = timeRange;
    head = (
      <Pill active>
        <span className="h-2 w-2 animate-pulse rounded-full bg-on-primary" aria-hidden="true" />
        กำลังเรียน
      </Pill>
    );
    detail = (
      <div className="mt-3 space-y-1.5">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold text-ink">{nearEnd ? "ใกล้หมดคาบ" : `เหลืออีก ${formatRemaining(status.remainingMs)}`}</span>
          <span className="text-ink-3">{Math.round(status.progress * 100)}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="ความคืบหน้าของคาบเรียน"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(status.progress * 100)}
          aria-valuetext={`ผ่านไป ${Math.round(status.progress * 100)} เปอร์เซ็นต์ เหลืออีก ${formatRemaining(status.remainingMs)}`}
          className="h-2 overflow-hidden rounded-pill bg-sunken-2"
        >
          <div
            className="h-full w-full origin-left rounded-pill bg-[color:var(--course-solid)] transition-transform duration-500"
            style={{ transform: `scaleX(${status.progress})` }}
          />
        </div>
        {status.alsoOngoing.length > 0 && (
          <p className="text-xs font-medium text-warning-ink">
            <span aria-hidden="true">⚠ </span>
            มีอีก {status.alsoOngoing.length} คาบที่เวลาซ้อนกัน
          </p>
        )}
      </div>
    );
  } else if (status.kind === "next-today") {
    timeValue = timeRange;
    head = <Pill>คาบถัดไป</Pill>;
    detail = <p className="mt-3 text-sm font-semibold text-ink">เริ่มใน{formatStartsIn(status.startsAt, now)}</p>;
  } else {
    const dayLabel = dayOffsetLabel(status.dayOffset, slot.day_of_week);
    timeValue = `${dayLabel} ${timeRange}`;
    head = <Pill>คาบถัดไป · {dayLabel}</Pill>;
    detail = (
      <div className="mt-3 space-y-0.5 text-sm">
        <p className="text-ink-2">{status.finishedToday ? "วันนี้เรียนครบแล้ว" : "วันนี้ไม่มีคาบเรียน"}</p>
        <p className="font-semibold text-ink">เริ่มใน{formatStartsIn(status.startsAt, now)}</p>
      </div>
    );
  }

  const body = (
    <>
      <div className="flex flex-wrap items-center gap-2">{head}</div>
      <p className="mt-2 break-words text-xl font-bold text-ink">{name}</p>
      <div className="mt-1 space-y-0.5 text-sm text-ink-2">
        <Row label="เวลา" value={timeValue} />
        <Row label="ห้อง" value={room} />
        <Row label="อาจารย์" value={teacher} />
      </div>
      {detail}
    </>
  );

  const className =
    "course block rounded-card border border-line border-l-[color:var(--course-solid)] bg-surface p-4 shadow-card";
  const style = { borderLeftWidth: 6, ...courseStyle(course?.color) } as CSSProperties;

  return course ? (
    <Link href={`/courses/${course.id}`} className={`${className} btn`} style={style}>
      {body}
    </Link>
  ) : (
    <div className={className} style={style}>
      {body}
    </div>
  );
}
