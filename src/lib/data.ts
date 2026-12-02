import "server-only";
import { normalizeTime } from "@/lib/datetime";
import { createClient } from "@/lib/supabase/server";
import type { Assignment, Course, TimetableSlot } from "@/lib/types";

// ทุก query ใช้ client ที่ผูกกับ session ผู้ใช้ — RLS บังคับใช้เสมอ
// error ดิบจาก Supabase ถูก log ฝั่ง server เท่านั้น ผู้ใช้เห็นแค่ข้อความไทย
function fail(what: string, error: unknown): never {
  console.error(`[data] load ${what} failed`, error);
  throw new Error("โหลดข้อมูลไม่สำเร็จ");
}

export async function getCourses(): Promise<Course[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id, name, teacher, room, color")
    .order("name", { ascending: true });
  if (error) fail("courses", error);
  return data ?? [];
}

export async function getTimetableSlots(): Promise<TimetableSlot[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("timetable_slots")
    .select("id, course_id, day_of_week, start_time, end_time, room")
    .order("day_of_week", { ascending: true })
    .order("start_time", { ascending: true });
  if (error) fail("timetable_slots", error);
  return (data ?? []).map((slot) => ({
    ...slot,
    start_time: normalizeTime(slot.start_time) ?? slot.start_time,
    end_time: normalizeTime(slot.end_time) ?? slot.end_time,
  }));
}

export async function getAssignments(): Promise<Assignment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select("id, course_id, title, description, due_at, status, created_at")
    .order("due_at", { ascending: true, nullsFirst: false });
  if (error) fail("assignments", error);
  return (data ?? []).map((a) => ({ ...a, status: a.status === "done" ? "done" : "todo" }));
}
