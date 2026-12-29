"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Art, ROOM_SIZE } from "@/components/characters/Art";
import { BearDefs, BearGroup } from "@/components/characters/Bear";
import { useRealtimeTable } from "@/lib/client/realtime";
import { saveRoom } from "@/lib/actions/characters";
import { DEFAULT_ROOM, FURNITURE, KEEPSAKES, roomItemLabel, type Look, type Placed } from "@/lib/characters";

const W = 400, H = 260;

interface Props { saihaj: Look; dumbo: Look; layout: Placed[]; version: number; unlocked: string[] }

/** The shared room. Drag things (or pick one and nudge it with the arrow keys). Saves for both of you, and never overwrites a change you haven't seen. */
export default function RoomEditor({ saihaj, dumbo, layout: serverLayout, version: serverVersion, unlocked }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [layout, setLayout] = useState<Placed[]>(serverLayout);
  const [version, setVersion] = useState(serverVersion);
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);
  const have = new Set(unlocked);

  // Show the latest saved room unless you're in the middle of rearranging it.
  useEffect(() => { if (!editing) { setLayout(serverLayout); setVersion(serverVersion); } }, [serverLayout, serverVersion, editing]);
  useRealtimeTable({ channel: "room-layout", table: "room_layouts", onSync: () => router.refresh() });

  const placedIds = new Set(layout.map((p) => p.item));
  const addable = [
    ...FURNITURE.map((f) => f.id),
    ...KEEPSAKES.filter((k) => k.roomItem && have.has(k.id)).map((k) => k.id),
  ].filter((id) => !placedIds.has(id));

  const move = (item: string, x: number, y: number) =>
    setLayout((l) => l.map((p) => (p.item === item ? { item, x: Math.min(100, Math.max(0, Math.round(x * 10) / 10)), y: Math.min(100, Math.max(0, Math.round(y * 10) / 10)) } : p)));
  function pointerMove(e: React.PointerEvent) {
    if (!drag.current || !svgRef.current) return;
    const r = svgRef.current.getBoundingClientRect();
    move(drag.current, ((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
  }
  function onKey(e: React.KeyboardEvent, p: Placed) {
    const step = e.shiftKey ? 5 : 1.5;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) { e.preventDefault(); move(p.item, p.x + d[e.key][0], p.y + d[e.key][1]); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); setLayout((l) => l.filter((x) => x.item !== p.item)); setSelected(null); }
  }
  function save() {
    start(async () => {
      const res = await saveRoom(version, layout);
      if (res.ok) { setVersion(res.version); setEditing(false); setNote("Saved — you'll both see the same room. 💗"); router.refresh(); }
      else { setNote(res.error); if (res.error.includes("rearranged")) { setEditing(false); router.refresh(); } }
    });
  }

  return (
    <div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Our little room" className="w-full touch-none select-none overflow-hidden rounded-2xl border border-cream/10"
        onPointerMove={pointerMove} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
        <BearDefs />
        <rect width={W} height={H} fill="#f4e4d6" /><rect y={H * 0.72} width={W} height={H * 0.28} fill="#d9b48f" /><rect y={H * 0.72} width={W} height="3" fill="#c49a76" />
        {layout.map((p) => {
          const w = ((ROOM_SIZE[p.item] ?? 12) / 100) * W;
          const cx = (p.x / 100) * W, cy = (p.y / 100) * H;
          const isSel = editing && selected === p.item;
          return (
            <g key={p.item} transform={`translate(${cx - w / 2} ${cy - w / 2}) scale(${w / 100})`} tabIndex={editing ? 0 : -1} role={editing ? "button" : undefined}
              aria-label={editing ? `${roomItemLabel(p.item)}. Use the arrow keys to move it, Delete to put it away.` : undefined}
              onPointerDown={(e) => { if (!editing) return; e.preventDefault(); (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = p.item; setSelected(p.item); }}
              onKeyDown={(e) => editing && onKey(e, p)} onFocus={() => editing && setSelected(p.item)} style={{ cursor: editing ? "grab" : "default", outline: "none" }}>
              <Art id={p.item} />
              {isSel && <rect x="-4" y="-4" width="108" height="108" rx="8" fill="none" stroke="#e0476f" strokeWidth="3" strokeDasharray="6 5" />}
            </g>
          );
        })}
        {/* the two of them, always in the room */}
        <g transform={`translate(118 ${H - 122}) scale(0.44)`}><BearGroup look={{ ...saihaj, background: "none" }} pose="hold_hands" /></g>
        <g transform={`translate(${282 + 0} ${H - 122}) scale(-0.44 0.44)`}><BearGroup look={{ ...dumbo, background: "none" }} pose="hold_hands" /></g>
      </svg>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        {!editing ? (
          <button type="button" onClick={() => { setEditing(true); setNote(null); }} className="rounded-full border border-cream/25 px-5 py-2 text-sm text-cream transition hover:border-rose/60">Rearrange our room</button>
        ) : (
          <>
            <button type="button" onClick={save} disabled={pending} className="rounded-full bg-rose px-5 py-2 text-sm font-medium text-ink disabled:opacity-50">{pending ? "Saving…" : "Save the room"}</button>
            <button type="button" onClick={() => { setEditing(false); setLayout(serverLayout); setSelected(null); }} className="rounded-full border border-cream/25 px-5 py-2 text-sm text-cream">Cancel</button>
            <button type="button" onClick={() => setLayout([...DEFAULT_ROOM])} className="rounded-full border border-cream/25 px-5 py-2 text-sm text-mauve">Start over</button>
            {selected && <button type="button" onClick={() => { setLayout((l) => l.filter((p) => p.item !== selected)); setSelected(null); }} className="rounded-full border border-cream/25 px-5 py-2 text-sm text-mauve">Put away {roomItemLabel(selected)}</button>}
          </>
        )}
      </div>
      {editing && addable.length > 0 && (
        <div className="mt-4 text-center">
          <p className="mb-2 text-xs uppercase tracking-[0.25em] text-mauve">Add to the room</p>
          <div className="flex flex-wrap justify-center gap-2">
            {addable.map((id) => <button key={id} type="button" onClick={() => { setLayout((l) => [...l, { item: id, x: 50, y: 50 }]); setSelected(id); }} className="rounded-full border border-cream/20 px-3 py-1.5 text-sm text-cream hover:border-rose/60">+ {roomItemLabel(id)}</button>)}
          </div>
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-center text-sm text-blush">{note}</p>
    </div>
  );
}
