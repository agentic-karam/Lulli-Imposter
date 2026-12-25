"use client";

import { useState } from "react";
import { toast } from "sonner";
import { apiRetry } from "@/lib/client/api";

/** Runs one host action at a time, then pulls the new state whatever happened. */
export function useAction(refresh: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  async function run<T>(path: string, body: unknown): Promise<T | undefined> {
    if (busy) return;
    setBusy(true);
    let result: T | undefined;
    try {
      result = await apiRetry<T>(path, body);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await refresh();
    setBusy(false);
    return result;
  }
  return { run, busy };
}
