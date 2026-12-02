export type Course = {
  id: string;
  name: string;
  teacher: string | null;
  room: string | null;
  color: string | null;
};

export type TimetableSlot = {
  id: string;
  course_id: string;
  day_of_week: number; // 1 = จันทร์ ... 7 = อาทิตย์
  start_time: string; // "HH:mm" เวลาท้องถิ่น Asia/Bangkok
  end_time: string; // "HH:mm"
  room: string | null;
};

export type AssignmentStatus = "todo" | "done";

export type Assignment = {
  id: string;
  course_id: string | null;
  title: string;
  description: string | null;
  due_at: string | null; // ISO UTC
  status: AssignmentStatus;
  created_at: string | null;
};
