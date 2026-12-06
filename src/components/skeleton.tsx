/** กล่องโครงระหว่างโหลด: กะพริบด้วย opacity เท่านั้น (ปิดเองเมื่อผู้ใช้ตั้งลดการเคลื่อนไหว) */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-control bg-sunken-2 ${className}`} aria-hidden="true" />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <span className="sr-only">กำลังโหลด...</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 rounded-card!" />
      <Skeleton className="h-24 rounded-card!" />
      <Skeleton className="h-24 rounded-card!" />
    </div>
  );
}
