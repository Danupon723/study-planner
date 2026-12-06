import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PostsRepo } from "@/lib/classroom/course-sync";
import { logStorageError } from "@/lib/classroom/diagnostics";
import type { PostRow } from "@/lib/classroom/posts";
import { applyAutoHideToNewRowsOnly, partitionCoursesByRoom, type AssignmentRow, type CourseRow, type SyncRepo } from "@/lib/classroom/sync";

const CONFLICT_KEY = "user_id,source,external_id";
const CHUNK = 200;

/**
 * ชั้นเก็บข้อมูลจริงบน Supabase — ใช้ client ที่ผูกกับ session ของผู้ใช้ (ผ่าน RLS เสมอ)
 * upsert ตามคีย์ (user_id, source, external_id) แถว source='manual' จึงไม่ถูกแตะ
 * ไม่ส่งคอลัมน์ hidden ไปด้วย ผลคือ upsert ไม่เขียนทับค่า hidden ที่ผู้ใช้ตั้งไว้
 */
export function createSupabaseSyncRepo(supabase: SupabaseClient): SyncRepo & PostsRepo {
  return {
    async findCourseDbId(externalId: string) {
      const { data, error } = await supabase
        .from("courses")
        .select("id")
        .eq("source", "classroom")
        .eq("external_id", externalId)
        .maybeSingle();
      if (error) {
        logStorageError("find course", error);
        throw new Error("storage");
      }
      return data?.id ?? null;
    },

    async updateCourseTeacher(dbCourseId: string, teacher: string) {
      const { error } = await supabase.from("courses").update({ teacher }).eq("id", dbCourseId);
      if (error) {
        logStorageError("update teacher", error);
        throw new Error("storage");
      }
    },

    // ไม่ส่งคอลัมน์ hidden — upsert จึงไม่ทับโพสต์ที่ผู้ใช้ซ่อนไว้
    async upsertPosts(rows: PostRow[]) {
      for (let i = 0; i < rows.length; i += CHUNK) {
        const { error } = await supabase
          .from("course_posts")
          .upsert(rows.slice(i, i + CHUNK), { onConflict: CONFLICT_KEY });
        if (error) {
          logStorageError("upsert posts", error);
          throw new Error("storage");
        }
      }
    },

    async upsertCourses(rows: CourseRow[]) {
      const map = new Map<string, string>();
      // วิชาที่ Google ไม่มีห้อง: ไม่ส่งคอลัมน์ room (ไม่เขียนทับห้องที่ผู้ใช้พิมพ์เองด้วย null)
      for (const group of partitionCoursesByRoom(rows)) {
        for (let i = 0; i < group.length; i += CHUNK) {
          const { data, error } = await supabase
            .from("courses")
            .upsert(group.slice(i, i + CHUNK), { onConflict: CONFLICT_KEY })
            .select("id, external_id");
          if (error) {
            logStorageError("upsert courses", error);
            throw new Error("storage");
          }
          for (const row of data ?? []) if (row.external_id) map.set(row.external_id, row.id);
        }
      }
      return map;
    },

    async upsertAssignments(rows: AssignmentRow[]) {
      // งานที่จะซ่อนอัตโนมัติ: ซ่อนเฉพาะแถวที่ยังไม่เคยมีในฐานข้อมูล (ไม่ทับที่ผู้ใช้เอากลับมาแล้ว)
      const candidates = rows.filter((r) => r.hidden).map((r) => r.external_id);
      const existing = new Set<string>();
      for (let i = 0; i < candidates.length; i += CHUNK) {
        const { data, error } = await supabase
          .from("assignments")
          .select("external_id")
          .eq("source", "classroom")
          .in("external_id", candidates.slice(i, i + CHUNK));
        if (error) {
          logStorageError("read assignments", error);
          throw new Error("storage");
        }
        for (const row of data ?? []) if (row.external_id) existing.add(row.external_id);
      }
      const [prepared, autoHidden] = applyAutoHideToNewRowsOnly(rows, existing);

      // แยกสองกลุ่มเพราะ upsert ต้องมีคอลัมน์เท่ากันทุกแถว: กลุ่มที่ไม่มี hidden (ไม่แตะค่า hidden เดิม) กับกลุ่ม hidden=true (แถวใหม่เท่านั้น)
      const groups = [prepared.filter((r) => !r.hidden), prepared.filter((r) => r.hidden)];
      for (const group of groups) {
        await upsertChunks(group);
      }
      return { autoHidden };
    },
  };

  async function upsertChunks(rows: AssignmentRow[]) {
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await supabase
        .from("assignments")
        .upsert(rows.slice(i, i + CHUNK), { onConflict: CONFLICT_KEY });
      if (error) {
        logStorageError("upsert assignments", error);
        throw new Error("storage");
      }
    }
  }
}
