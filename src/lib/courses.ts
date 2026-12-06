/** ชื่ออาจารย์ที่ใช้แสดง: ที่ผู้ใช้กรอกเอง (teacher_manual) ก่อน ไม่มีจึงใช้ที่ซิงก์จาก Classroom */
export function displayTeacher(course: { teacher: string | null; teacher_manual?: string | null }): string | null {
  return course.teacher_manual?.trim() || course.teacher?.trim() || null;
}
