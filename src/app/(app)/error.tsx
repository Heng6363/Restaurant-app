"use client";

import { Button, Notice } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-10">
      <Notice tone="error">
        <p className="font-semibold">មានបញ្ហាក្នុងការផ្ទុកទំព័រ</p>
        <p className="mt-1 break-words text-xs opacity-80">{error.message}</p>
      </Notice>
      <Button onClick={reset}>ព្យាយាមម្តងទៀត</Button>
    </div>
  );
}
