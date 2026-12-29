"use client";

import { useRouter } from "next/navigation";
import { useRealtimeTable } from "@/lib/client/realtime";

/** Keeps a restoration (or the archive) in step when the other person opens, submits or completes one. State is always re-read, never trusted from the event. */
export default function RestorationLive() {
  const router = useRouter();
  useRealtimeTable({ channel: "restorations", table: "memory_restorations", onSync: () => router.refresh() });
  useRealtimeTable({ channel: "restoration-submissions", table: "restoration_submissions", onSync: () => router.refresh() });
  return null;
}
