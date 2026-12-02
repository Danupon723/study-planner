"use client";

import { ErrorView } from "@/components/error-view";

export default function RootError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <ErrorView error={error} retry={retry} />
    </main>
  );
}
