"use client";

import { useState } from "react";
import { PenLine } from "lucide-react";
import ReplyBox from "@/components/replies/ReplyBox";
import { useSharedWorld } from "@/components/shared/SharedWorldProvider";
import type { ReplyTarget } from "@/lib/actions/replies";

/** A quiet "write back" link that opens the reply stationery in place.
 *  Renders nothing at all until the shared-world backend is set up. */
export default function ReplyToggle({ target, label = "Write back" }: { target: ReplyTarget; label?: string }) {
  const { enabled } = useSharedWorld();
  const [open, setOpen] = useState(false);
  if (!enabled) return null;
  return (
    <div className="mt-6 text-left">
      {open ? (
        <ReplyBox target={target} />
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 text-sm text-rose/90 underline-offset-4 transition hover:text-rose hover:underline">
          <PenLine className="h-4 w-4" aria-hidden /> {label}
        </button>
      )}
    </div>
  );
}
