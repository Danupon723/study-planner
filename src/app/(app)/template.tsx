export default function AppTemplate({ children }: { children: React.ReactNode }) {
  // template ถูกสร้างใหม่ทุกครั้งที่เปลี่ยนหน้า: เล่นอนิเมชันเข้า (opacity/transform เบา ๆ) ครั้งเดียวต่อการเปลี่ยนหน้า
  return <div className="page-enter">{children}</div>;
}
