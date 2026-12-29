"use client";

import { useRouter } from "next/navigation";
import { useRealtimeTable } from "@/lib/client/realtime";

/** Quietly refreshes the diary when the other person shares a moment or reacts (both devices stay in sync). */
export default function DiaryLive() {
  const router = useRouter();
  useRealtimeTable({ channel: "diary-posts", table: "daily_posts", onSync: () => router.refresh() });
  useRealtimeTable({ channel: "diary-reactions", table: "post_reactions", onSync: () => router.refresh() });
  return null;
}
