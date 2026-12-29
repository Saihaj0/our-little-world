"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Bear from "@/components/characters/Bear";
import { saveLook } from "@/lib/actions/characters";
import { ACCESSORIES, BACKGROUNDS, EXPRESSIONS, HELD_ITEMS, MAX_ACCESSORIES, OUTFITS, KEEPSAKES, type Look, type Option } from "@/lib/characters";

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return <fieldset className="mt-5"><legend className="mb-2 text-xs uppercase tracking-[0.25em] text-mauve">{legend}</legend><div className="flex flex-wrap gap-2">{children}</div></fieldset>;
}

/** Dress your own little bear. Items from a keepsake you haven't unlocked yet are shown, but can't be chosen. */
export default function Customizer({ initial, unlocked, name }: { initial: Look; unlocked: string[]; name: string }) {
  const router = useRouter();
  const [look, setLook] = useState<Look>(initial);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const have = new Set(unlocked);
  const keepsakeName = (id: string) => KEEPSAKES.find((k) => k.id === id)?.name ?? "a keepsake";

  const chip = (on: boolean, locked: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm transition ${locked ? "cursor-not-allowed border-cream/10 text-mauve/50" : on ? "border-rose bg-rose/15 text-rose" : "border-cream/20 text-cream hover:border-rose/50"}`;
  const pick = (o: Option, on: boolean, toggle: () => void) => {
    const locked = !!o.requires && !have.has(o.requires);
    return (
      <button key={o.id} type="button" aria-pressed={on} disabled={locked} onClick={toggle} className={chip(on, locked)}
        title={locked ? `Unlocks with: ${keepsakeName(o.requires!)}` : undefined}>
        {o.label}{locked ? " 🔒" : ""}
      </button>
    );
  };

  function save() {
    start(async () => {
      const res = await saveLook({ outfit: look.outfit, accessories: look.accessories, held: look.held, expression: look.expression, background: look.background });
      setNote(res.ok ? "Saved — you'll both see it. 💗" : res.error);
      if (res.ok) router.refresh();
    });
  }

  return (
    <section aria-label={`Dress ${name}'s bear`} className="grid gap-8 md:grid-cols-[minmax(0,16rem)_1fr]">
      <div className="mx-auto w-full max-w-[16rem]"><Bear look={look} label={`${name}'s bear, as you've dressed it`} className="w-full" /></div>
      <div>
        <Group legend="Outfit">{OUTFITS.map((o) => pick(o, look.outfit === o.id, () => setLook({ ...look, outfit: o.id })))}</Group>
        <Group legend={`Accessories (up to ${MAX_ACCESSORIES})`}>
          {ACCESSORIES.map((o) => {
            const on = look.accessories.includes(o.id);
            return pick(o, on, () => setLook({ ...look, accessories: on ? look.accessories.filter((a) => a !== o.id) : look.accessories.length < MAX_ACCESSORIES ? [...look.accessories, o.id] : look.accessories }));
          })}
        </Group>
        <Group legend="In hand">
          {pick({ id: "none", label: "Nothing" }, look.held === null, () => setLook({ ...look, held: null }))}
          {HELD_ITEMS.map((o) => pick(o, look.held === o.id, () => setLook({ ...look, held: o.id })))}
        </Group>
        <Group legend="Expression">{EXPRESSIONS.map((o) => pick(o, look.expression === o.id, () => setLook({ ...look, expression: o.id })))}</Group>
        <Group legend="Background">{BACKGROUNDS.map((o) => pick(o, look.background === o.id, () => setLook({ ...look, background: o.id })))}</Group>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="button" onClick={save} disabled={pending} className="rounded-full bg-rose px-6 py-2.5 text-sm font-medium text-ink shadow transition hover:bg-blush disabled:opacity-50">{pending ? "Saving…" : "Save how I look"}</button>
          <p role="status" aria-live="polite" className="text-sm text-blush">{note}</p>
        </div>
      </div>
    </section>
  );
}
