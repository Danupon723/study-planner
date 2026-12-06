export type Course = {
  id: string;
  name: string;
  /** ชื่อครูที่ซิงก์จาก Classroom (ถูกเขียนทับทุกครั้งที่ซิงก์) */
  teacher: string | null;
  /** ชื่อครูที่ผู้ใช้กรอกเอง — ซิงก์ไม่แตะ; ใช้ displayTeacher() เพื่อเลือกค่าที่แสดง */
  teacher_manual?: string | null;
  room: string | null;
  color: string | null;
  source?: "manual" | "classroom";
  /** ตอน/กลุ่มเรียน (จาก Classroom) */
  section?: string | null;
  description_heading?: string | null;
  description?: string | null;
  /** ลิงก์เปิดวิชาใน Classroom */
  link_url?: string | null;
};

export type TimetableSlot = {
  id: string;
  /** null = คาบที่วิชาถูกลบไปแล้ว (แก้ไขเพื่อเลือกวิชาใหม่ได้) */
  course_id: string | null;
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
  /** ชื่อหัวข้อ (topic) จาก Classroom */
  topic_name?: string | null;
  /** สถานะดิบจาก Classroom เช่น RETURNED (ใช้แสดง "ตรวจแล้ว") */
  submission_state?: string | null;
  /** ซ่อนโดยผู้ใช้หรือถูกซ่อนอัตโนมัติ (งานขาดส่งเก่ามาก) */
  hidden?: boolean;
  /** manual = ผู้ใช้เพิ่มเอง, classroom = นำเข้าจาก Google Classroom */
  source?: "manual" | "classroom";
  /** Classroom บอกว่าส่งแล้ว (ล็อกปุ่มติ๊ก "ทำเสร็จในแอป" ไม่ให้ยกเลิก) */
  submitted?: boolean;
  /** ผู้ใช้ติ๊กเองในแอป (ซิงก์ไม่แตะ) — status ที่ส่งออกมารวมค่านี้แล้ว */
  is_done_local?: boolean;
};
