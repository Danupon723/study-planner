import "server-only";
import { normalizeTime } from "@/lib/datetime";
import { sanitizeClassroomCourseLink, sanitizeGoogleLink } from "@/lib/classroom/mapping";
import { parseStoredMaterials, type CoursePost, type PostMaterial } from "@/lib/classroom/posts";
import { createClient } from "@/lib/supabase/server";
import type { Assignment, Course, TimetableSlot } from "@/lib/types";

// ทุก query ใช้ client ที่ผูกกับ session ผู้ใช้ — RLS บังคับใช้เสมอ
// error ดิบจาก Supabase ถูก log ฝั่ง server เท่านั้น ผู้ใช้เห็นแค่ข้อความไทย
/** ค่า hidden ของวิชาที่ embed มากับแถว (PostgREST อาจส่งเป็น object หรือ array) */
function embeddedHidden(embedded: unknown): boolean {
  const course = Array.isArray(embedded) ? embedded[0] : embedded;
  return typeof course === "object" && course !== null && (course as { hidden?: unknown }).hidden === true;
}

function fail(what: string, error: unknown): never {
  console.error(`[data] load ${what} failed`, error);
  throw new Error("โหลดข้อมูลไม่สำเร็จ");
}

async function loadCourses(hidden: boolean): Promise<Course[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id, name, teacher, teacher_manual, room, color, source, section")
    .eq("hidden", hidden)
    .order("name", { ascending: true });
  if (error) fail("courses", error);
  return (data ?? []).map((c) => ({ ...c, source: c.source === "classroom" ? "classroom" : "manual" }));
}

/** วิชาที่แสดงตามปกติ (ไม่รวมวิชาที่ซ่อน) */
export const getCourses = () => loadCourses(false);

/** วิชาที่ผู้ใช้ซ่อนไว้ */
export const getHiddenCourses = () => loadCourses(true);

export async function getTimetableSlots(): Promise<TimetableSlot[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("timetable_slots")
    .select("id, course_id, day_of_week, start_time, end_time, room, courses(hidden)")
    .order("day_of_week", { ascending: true })
    .order("start_time", { ascending: true });
  if (error) fail("timetable_slots", error);
  return (data ?? [])
    .filter((slot) => !embeddedHidden(slot.courses)) // คาบของวิชาที่ซ่อนไม่แสดง
    .map((slot) => ({
    id: slot.id,
    course_id: slot.course_id,
    day_of_week: slot.day_of_week,
    room: slot.room,
    start_time: normalizeTime(slot.start_time) ?? slot.start_time,
    end_time: normalizeTime(slot.end_time) ?? slot.end_time,
  }));
}

const ASSIGNMENT_COLUMNS =
  "id, course_id, title, description, due_at, status, created_at, source, submission_state, topic_name, is_done_local";

type AssignmentDbRow = {
  id: string;
  course_id: string | null;
  title: string;
  description: string | null;
  due_at: string | null;
  status: string;
  created_at: string | null;
  source: string | null;
  submission_state: string | null;
  topic_name: string | null;
  is_done_local: boolean | null;
};

function toAssignment(a: AssignmentDbRow, hidden: boolean): Assignment {
  return {
    id: a.id,
    course_id: a.course_id,
    title: a.title,
    description: a.description,
    due_at: a.due_at,
    created_at: a.created_at,
    hidden,
    // เสร็จ = Classroom บอกว่าส่งแล้ว หรือผู้ใช้ติ๊กเองในแอป
    status: a.status === "done" || a.is_done_local === true ? "done" : "todo",
    submitted: a.status === "done",
    is_done_local: a.is_done_local === true,
    submission_state: a.submission_state ?? null,
    topic_name: a.topic_name ?? null,
    source: a.source === "classroom" ? "classroom" : "manual",
  };
}

async function loadAssignments(hidden: boolean): Promise<Assignment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select(`${ASSIGNMENT_COLUMNS}, courses(hidden)`)
    .eq("hidden", hidden) // งานที่ซ่อนไว้ไม่แสดงในรายการปกติ (และซิงก์ไม่เขียนทับค่านี้)
    .order("due_at", { ascending: true, nullsFirst: false });
  if (error) fail("assignments", error);
  return (data ?? [])
    // งานของวิชาที่ซ่อนไม่แสดงในรายการปกติ
    .filter((a) => hidden || !embeddedHidden(a.courses))
    .map((a) => toAssignment(a as unknown as AssignmentDbRow, hidden));
}

/** งานที่แสดงตามปกติ (ไม่รวมงานที่ซ่อน) */
export const getAssignments = () => loadAssignments(false);

/** งานที่ผู้ใช้ซ่อนไว้ */
export const getHiddenAssignments = () => loadAssignments(true);

/** งานทั้งหมดของวิชาเดียว (รวมงานที่ซ่อน) สำหรับหน้ารายละเอียดวิชา */
export async function getCourseAssignments(courseId: string): Promise<Assignment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select(`${ASSIGNMENT_COLUMNS}, hidden`)
    .eq("course_id", courseId)
    .order("due_at", { ascending: true, nullsFirst: false });
  if (error) fail("course assignments", error);
  return (data ?? []).map((a) => toAssignment(a as unknown as AssignmentDbRow, a.hidden === true));
}

export type CourseDetail = Course & { hidden: boolean };

/** วิชาเดียว (รวมวิชาที่ซ่อน) — null ถ้าไม่พบหรือไม่ใช่ของผู้ใช้ (RLS) */
export async function getCourseById(id: string): Promise<CourseDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("id, name, teacher, teacher_manual, room, color, source, hidden, section, description_heading, description, link_url")
    .eq("id", id)
    .maybeSingle();
  if (error) fail("course", error);
  if (!data) return null;
  return {
    ...data,
    source: data.source === "classroom" ? "classroom" : "manual",
    link_url: sanitizeClassroomCourseLink(data.link_url ?? undefined),
    hidden: data.hidden === true,
  };
}

/** ประกาศและเอกสารประกอบของวิชา (รวมที่ซ่อน) — ข้อมูลที่อ่านมาผ่านการตรวจรูปแบบก่อนใช้เสมอ */
export async function getCoursePosts(courseId: string): Promise<CoursePost[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course_posts")
    .select("id, course_id, kind, title, body, materials, topic_name, link_url, source_created_at, source_updated_at, hidden")
    .eq("course_id", courseId)
    .order("source_updated_at", { ascending: false, nullsFirst: false })
    .limit(400);
  if (error) fail("course_posts", error);
  return (data ?? []).map((p) => ({
    id: p.id,
    course_id: p.course_id,
    kind: p.kind === "material" ? "material" : "announcement",
    title: typeof p.title === "string" ? p.title : "",
    body: typeof p.body === "string" ? p.body : "",
    materials: parseStoredMaterials(p.materials),
    topic_name: typeof p.topic_name === "string" ? p.topic_name : null,
    link_url: sanitizeGoogleLink(p.link_url ?? undefined),
    source_created_at: p.source_created_at,
    source_updated_at: p.source_updated_at,
    hidden: p.hidden === true,
  }));
}

export type AssignmentDetail = Assignment & {
  materials: PostMaterial[];
  max_points: number | null;
  assigned_grade: number | null;
  work_type: string | null;
  link_url: string | null;
  source_updated_at: string | null;
};

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** งานเดียวพร้อมรายละเอียด (รวมงานที่ซ่อน) — null ถ้าไม่พบหรือไม่ใช่ของผู้ใช้ (RLS) */
export async function getAssignmentById(id: string): Promise<AssignmentDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assignments")
    .select(`${ASSIGNMENT_COLUMNS}, hidden, materials, max_points, assigned_grade, work_type, link_url, source_updated_at`)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("assignment", error);
  if (!data) return null;
  return {
    ...toAssignment(data as unknown as AssignmentDbRow, data.hidden === true),
    // ข้อมูลที่อ่านกลับมาถูกตรวจรูปแบบและกรอง url ซ้ำอีกครั้งเสมอ
    materials: parseStoredMaterials(data.materials),
    max_points: num(data.max_points),
    assigned_grade: num(data.assigned_grade),
    work_type: typeof data.work_type === "string" ? data.work_type : null,
    link_url: sanitizeGoogleLink(data.link_url ?? undefined),
    source_updated_at: data.source_updated_at ?? null,
  };
}

/** เวลาซิงก์ Classroom ล่าสุดของผู้ใช้ (ISO) — null ถ้ายังไม่เคยซิงก์ */
export async function getLastSyncedAt(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courses")
    .select("last_synced_at")
    .eq("source", "classroom")
    .not("last_synced_at", "is", null)
    .order("last_synced_at", { ascending: false })
    .limit(1);
  if (error) {
    // แถบสถานะซิงก์ไม่ควรทำให้ทั้งหน้าพัง
    console.error("[data] load last sync failed", error);
    return null;
  }
  return data?.[0]?.last_synced_at ?? null;
}
