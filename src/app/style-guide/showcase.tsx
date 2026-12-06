"use client";

import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, CourseBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented, Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { BottomSheet, Dialog } from "@/components/dialog";
import { Skeleton } from "@/components/skeleton";
import { COURSE_COLORS } from "@/lib/colors";

const SWATCHES = [
  ["bg", "bg-bg"],
  ["surface", "bg-surface"],
  ["sunken", "bg-sunken"],
  ["sunken-2", "bg-sunken-2"],
  ["line", "bg-line"],
  ["ink", "bg-ink"],
  ["ink-2", "bg-ink-2"],
  ["ink-3", "bg-ink-3"],
  ["primary", "bg-primary"],
  ["primary-soft", "bg-primary-soft"],
  ["success", "bg-success"],
  ["warning", "bg-warning"],
  ["danger", "bg-danger"],
  ["info", "bg-info"],
  ["mark", "bg-mark"],
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Panel({ theme }: { theme: "light" | "dark" }) {
  const toast = useToast();
  const [tab, setTab] = useState("work");
  const [seg, setSeg] = useState("todo");
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <div data-theme={theme} className="space-y-8 rounded-sheet border border-line bg-bg p-4 text-ink sm:p-6">
      <h2 className="text-2xl font-bold">ธีม{theme === "light" ? "สว่าง (กระดาษ)" : "มืด (กระดานเขียว)"}</h2>

      <Section title="สี">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {SWATCHES.map(([name, cls]) => (
            <li key={name} className="text-xs text-ink-2">
              <div className={`h-10 rounded-control border border-line ${cls}`} />
              {name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="ตัวอักษร">
        <div className="space-y-1">
          <p className="text-3xl font-bold">หัวเรื่องใหญ่ จัดตารางเรียน</p>
          <p className="text-xl font-semibold">หัวข้อรอง งานที่ต้องส่งสัปดาห์นี้</p>
          <p className="text-base">เนื้อความปกติ: ส่งรายงานวิทยาศาสตร์ภายในวันศุกร์ เวลา 23:59 น. ตัวอักษรไทยต้องไม่ทับสระและวรรณยุกต์</p>
          <p className="text-sm text-ink-2">ข้อความรอง ขนาด 15px: ห้อง 4/2 อาคาร 3 ชั้น 2</p>
          <p className="text-xs text-ink-3">ข้อความเล็ก 13px: ซิงก์ล่าสุดเมื่อ 5 นาทีที่แล้ว</p>
        </div>
      </Section>

      <Section title="ปุ่ม">
        <div className="flex flex-wrap items-center gap-3">
          <Button>บันทึก</Button>
          <Button variant="secondary">ยกเลิก</Button>
          <Button variant="ghost">ข้าม</Button>
          <Button variant="danger">ลบงาน</Button>
          <Button size="sm" variant="secondary">
            ปุ่มเล็ก
          </Button>
          <Button disabled>ปิดใช้งาน</Button>
          <Button
            loading={loading}
            loadingLabel="กำลังบันทึก..."
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          >
            กดเพื่อดูสถานะกำลังโหลด
          </Button>
        </div>
      </Section>

      <Section title="ป้าย">
        <div className="flex flex-wrap gap-2">
          <Badge>ทั่วไป</Badge>
          <Badge tone="primary">ตรวจแล้ว</Badge>
          <Badge tone="success">ส่งแล้ว</Badge>
          <Badge tone="warning">ใกล้ครบกำหนด</Badge>
          <Badge tone="danger">เกินกำหนด</Badge>
          <Badge tone="info">พรุ่งนี้</Badge>
          <Badge tone="mark">วันนี้</Badge>
        </div>
      </Section>

      <Section title="สีประจำวิชา (ป้าย และแถบข้างการ์ด)">
        <div className="flex flex-wrap gap-2">
          {COURSE_COLORS.map((c) => (
            <CourseBadge key={c.value} name={c.label} color={c.value} />
          ))}
          <CourseBadge name="ไม่ได้ตั้งสี" color={null} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Card courseColor="#4f46e5">
            <p className="font-semibold">คณิตศาสตร์ ม.4</p>
            <p className="text-sm text-ink-2">ส่ง พฤ. 14:00 น.</p>
          </Card>
          <Card courseColor="#ca8a04">
            <p className="font-semibold">ภาษาไทย</p>
            <p className="text-sm text-ink-2">ส่ง ศ. 23:59 น.</p>
          </Card>
        </div>
      </Section>

      <Section title="ฟอร์ม">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="ชื่องาน" placeholder="เช่น รายงานวิทยาศาสตร์" hint="ไม่เกิน 200 ตัวอักษร" />
          <Input label="ชื่ออาจารย์" defaultValue="" error="ชื่ออาจารย์ต้องไม่เกิน 200 ตัวอักษร" />
          <Select label="วิชา" defaultValue="math">
            <option value="math">คณิตศาสตร์</option>
            <option value="thai">ภาษาไทย</option>
          </Select>
          <Input label="ปิดใช้งาน" disabled defaultValue="แก้ไขไม่ได้" />
          <div className="sm:col-span-2">
            <Textarea label="คำอธิบาย" placeholder="รายละเอียดเพิ่มเติม" />
          </div>
          <Checkbox label="ทำเสร็จแล้ว (ในแอป)" defaultChecked />
          <Checkbox label="รวมวิชาที่เก็บถาวร" error="ต้องเลือกอย่างน้อยหนึ่งวิชา" />
        </div>
      </Section>

      <Section title="แท็บ และตัวเลือกแบบแบ่งช่วง">
        <div className="space-y-3">
          <Tabs
            label="ส่วนของวิชา"
            value={tab}
            onChange={setTab}
            items={[
              { value: "work", label: "งาน", count: 12 },
              { value: "stream", label: "สตรีม", count: 4 },
              { value: "docs", label: "เอกสาร", count: 0 },
            ]}
          />
          <div role="tabpanel" className="text-sm text-ink-2">
            กำลังดูแท็บ: {tab}
          </div>
          <Segmented
            label="สถานะ"
            value={seg}
            onChange={setSeg}
            items={[
              { value: "todo", label: "ยังไม่ส่ง" },
              { value: "late", label: "ขาดส่ง" },
              { value: "done", label: "ส่งแล้ว" },
              { value: "all", label: "ทั้งหมด" },
            ]}
          />
        </div>
      </Section>

      <Section title="กล่องโต้ตอบ แผ่นล่าง และการแจ้งผล">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialog(true)}>
            เปิด Dialog
          </Button>
          <Button variant="secondary" onClick={() => setSheet(true)}>
            เปิด BottomSheet
          </Button>
          <Button variant="secondary" onClick={() => toast({ title: "บันทึกแล้ว", tone: "success" })}>
            Toast สำเร็จ
          </Button>
          <Button variant="secondary" onClick={() => toast({ title: "ซิงก์ไม่สำเร็จ", description: "ลองใหม่อีกครั้งในอีกสักครู่", tone: "danger" })}>
            Toast ผิดพลาด
          </Button>
        </div>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="ลบงานนี้ ?">
          <p className="text-sm text-ink-2">การลบนี้ย้อนกลับไม่ได้</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(false)}>
              ยกเลิก
            </Button>
            <Button variant="danger" onClick={() => setDialog(false)}>
              ลบงาน
            </Button>
          </div>
        </Dialog>
        <BottomSheet open={sheet} onClose={() => setSheet(false)} title="ตัวกรองงาน">
          <p className="text-sm text-ink-2">บนมือถือเลื่อนขึ้นจากขอบล่าง บนจอกว้างเป็นกล่องกลางจอ</p>
        </BottomSheet>
      </Section>

      <Section title="โครงระหว่างโหลด และหน้าว่าง">
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-20 rounded-card!" />
        </div>
        <EmptyState title="ยังไม่มีงาน" action={<Button>เพิ่มงานแรก</Button>}>
          เพิ่มงานเอง หรือซิงก์จาก Google Classroom
        </EmptyState>
      </Section>
    </div>
  );
}

export function Showcase() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">Style guide</h1>
        <p className="text-sm text-ink-2">
          แสดงคอมโพเนนต์ทั้งหมดในสองธีมคู่กัน (เฉพาะ development) สองกล่องด้านล่างถูกล็อกธีมไว้ จึงไม่เปลี่ยนตามปุ่มนี้
          ปุ่มนี้เปลี่ยนธีมของทั้งแอป (พื้นหลังหน้านี้)
        </p>
        <ThemeToggle />
      </header>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel theme="light" />
        <Panel theme="dark" />
      </div>
    </main>
  );
}
