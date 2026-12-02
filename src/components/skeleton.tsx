export function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <span className="sr-only">กำลังโหลด...</span>
      <div className="h-8 w-48 animate-pulse rounded-lg bg-zinc-200" />
      <div className="h-24 animate-pulse rounded-2xl bg-zinc-200" />
      <div className="h-24 animate-pulse rounded-2xl bg-zinc-200" />
      <div className="h-24 animate-pulse rounded-2xl bg-zinc-200" />
    </div>
  );
}
