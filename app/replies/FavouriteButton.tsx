"use client";

import { Heart } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleFavouriteReply } from "@/lib/actions/replies";

export default function FavouriteButton({ replyId, initial }: { replyId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button" aria-pressed={on} aria-label={on ? "Remove from favourites" : "Add to favourites"} disabled={pending}
      onClick={() => { const next = !on; setOn(next); start(async () => { const res = await toggleFavouriteReply(replyId, next); if (!res.ok) setOn(!next); }); }}
      className="rounded-full p-2 transition hover:bg-burgundy/10"
    >
      <Heart className={`h-5 w-5 ${on ? "fill-burgundy text-burgundy" : "text-burgundy/60"}`} aria-hidden />
    </button>
  );
}
