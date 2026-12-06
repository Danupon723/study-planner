/**
 * ปุ่มลอยเดียวต่อหน้า (เฉพาะมือถือ) วางเหนือแถบเมนูล่างเสมอ:
 * m-0!: กัน space-y-* ของกล่องแม่ใส่ margin-bottom ให้ปุ่ม (ทำให้ลอยสูงเกิน)
 * (ห้ามใส่ class .btn: มันตั้ง position:relative ทับ fixed)
 * ระยะล่าง = ความสูงแถบเมนู (--tabbar-h) + safe-area ของเครื่อง + ช่องว่าง
 */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="m-0! fixed right-4 z-30 inline-flex h-14 items-center gap-2 rounded-pill bg-primary px-5 text-base font-semibold text-on-primary shadow-lg transition-transform active:scale-95 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+1rem)] md:hidden"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      {label}
    </button>
  );
}
