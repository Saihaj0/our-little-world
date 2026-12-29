"use client";
import { useEffect } from "react";
import { markTapsRead } from "@/lib/actions/taps";

/** Opening the page marks what was shown as read. */
export default function MarkSeen({ ids }: { ids: string[] }) {
  useEffect(() => { if (ids.length) void markTapsRead(ids); }, [ids]);
  return null;
}
