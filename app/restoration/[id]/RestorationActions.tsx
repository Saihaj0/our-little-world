"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteRestoration, openRestoration } from "@/lib/actions/restorations";

/** Draft: invite the other person. Open: take it back (delete) while it is unfinished. */
export default function RestorationActions({ id, otherName, mode }: { id: string; otherName: string; mode: "draft" | "open" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <div className="mt-10 text-center">
      {mode === "draft" && (
        <div className="mx-auto max-w-md">
          <p className="mb-4 font-serif italic text-blush">This is a draft — only you can see it. Invite {otherName} when you&apos;re ready.</p>
          <button type="button" disabled={pending} onClick={() => start(async () => { const r = await openRestoration(id); if (!r.ok) setNote(r.error); else router.refresh(); })}
            className="rounded-full bg-rose px-6 py-2.5 text-sm font-medium text-ink shadow disabled:opacity-40">Invite {otherName} to remember 📷</button>
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm text-blush">{note}</p>
      {!confirmDelete ? (
        <button type="button" onClick={() => setConfirmDelete(true)} className="mt-2 text-xs text-mauve underline underline-offset-4">Remove this memory</button>
      ) : (
        <div role="alertdialog" aria-label="Remove this memory" className="mx-auto mt-2 max-w-sm text-sm text-cream">
          <p>Remove this unfinished memory{mode === "open" ? ` and anything ${otherName} has written for it` : ""}? This can&apos;t be undone.</p>
          <div className="mt-3 flex justify-center gap-3">
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-cream/25 px-4 py-1.5">Keep it</button>
            <button type="button" disabled={pending} onClick={() => start(async () => { const r = await deleteRestoration(id); if (!r.ok) setNote(r.error); else router.push("/restoration"); })} className="rounded-full bg-rose px-4 py-1.5 text-ink">Remove</button>
          </div>
        </div>
      )}
    </div>
  );
}
