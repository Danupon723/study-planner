import { redirect } from "next/navigation";

// หน้าแดชบอร์ดเดิมถูกแทนด้วย /today (คงทางเข้าเก่าไว้ให้บุ๊กมาร์ก)
export default function DashboardPage() {
  redirect("/today");
}
