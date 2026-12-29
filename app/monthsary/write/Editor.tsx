"use client";

import { useState, useTransition } from "react";
import { saveLetter } from "../actions";

interface Props { initial: { milestone: number; title: string; content: string; published: boolean } }

export default function Editor({ initial }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.content);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(publish: boolean) {
    setMessage(null);
    start(async () => {
      const res = await saveLetter({ milestone: initial.milestone, title, content, publish });
      setMessage(res.ok ? (publish ? "Published. It will unlock for her at midnight IST on the day." : "Saved as a draft — only you can see it.") : res.error);
    });
  }

  return (
    <form className="mt-8 space-y-5" onSubmit={(e) => e.preventDefault()}>
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-mauve">Title (optional)</span>
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)}
          className="mt-2 w-full rounded-xl border border-cream/15 bg-transparent px-4 py-3 text-cream outline-none focus:border-rose/60" />
      </label>
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-mauve">Your letter</span>
        <textarea value={content} maxLength={20000} rows={16} onChange={(e) => setContent(e.target.value)}
          className="mt-2 w-full rounded-xl border border-cream/15 bg-transparent px-4 py-3 font-serif text-lg leading-8 text-blush outline-none focus:border-rose/60" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={() => submit(false)}
          className="rounded-full border border-cream/20 px-6 py-2.5 text-sm text-cream transition hover:border-rose/50 disabled:opacity-50">Save draft</button>
        <button type="button" disabled={pending || content.trim().length === 0} onClick={() => submit(true)}
          className="rounded-full bg-rose px-6 py-2.5 text-sm font-medium text-ink transition hover:bg-blush disabled:opacity-50">
          {initial.published ? "Update published letter" : "Publish"}
        </button>
        {message && <p role="status" className="text-sm text-mauve">{message}</p>}
      </div>
    </form>
  );
}
