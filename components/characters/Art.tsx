/** Small original illustrations for keepsakes and room furniture. Each is drawn in a 100 × 100 box. */

const INK = "#3a2218";

export function Art({ id }: { id: string }) {
  switch (id) {
    case "polaroid_camera": return <g><rect x="12" y="30" width="76" height="52" rx="10" fill="#f6efe6" stroke="#c9b99a" strokeWidth="3" /><rect x="12" y="30" width="76" height="14" rx="7" fill="#e9a0b7" /><circle cx="50" cy="62" r="16" fill="#5a4a60" /><circle cx="50" cy="62" r="9" fill="#8fb5c9" /><rect x="68" y="36" width="12" height="6" rx="3" fill="#fff3b0" /><rect x="26" y="20" width="22" height="10" rx="3" fill="#d9c9b0" /></g>;
    case "little_mailbox": return <g><rect x="46" y="58" width="8" height="38" fill="#8a5a3a" /><path d="M18 58 V40 Q18 20 50 20 Q82 20 82 40 V58 Z" fill="#8fb5c9" stroke="#6f95aa" strokeWidth="3" /><rect x="34" y="40" width="32" height="6" rx="3" fill="#3f5e70" /><rect x="76" y="26" width="6" height="22" fill="#d9677f" /><rect x="76" y="22" width="16" height="9" rx="2" fill="#d9677f" /></g>;
    case "framed_photograph": return <g><rect x="14" y="14" width="72" height="72" rx="4" fill="#d9a066" /><rect x="22" y="22" width="56" height="56" fill="#fdf3e6" /><circle cx="38" cy="40" r="8" fill="#f3d7de" /><path d="M22 78 L42 54 L56 68 L66 58 L78 72 V78 Z" fill="#b9d3b1" /><circle cx="66" cy="38" r="5" fill="#f9dc8a" /></g>;
    case "moon_decoration": return <g><path d="M50 8 V26" stroke="#c9b99a" strokeWidth="2" /><path d="M62 28 a30 30 0 1 0 0 56 a24 24 0 1 1 0 -56 z" fill="#fff3c4" stroke="#e9d9a0" strokeWidth="2" /><path d="M72 56 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" fill="#f9dc8a" /></g>;
    case "golden_star": return <path d="M50 8 L62 36 L92 38 L69 58 L77 88 L50 71 L23 88 L31 58 L8 38 L38 36 Z" fill="#f4c542" stroke="#d99f1f" strokeWidth="3" strokeLinejoin="round" />;
    case "matching_outfit": return <g><path d="M10 40 L28 24 H40 Q50 36 60 24 H72 L90 40 L80 52 L72 46 V84 H28 V46 L20 52 Z" fill="#c4b1e0" stroke="#a48cc8" strokeWidth="3" strokeLinejoin="round" /><path d="M50 74 C40 66 44 58 50 63 C56 58 60 66 50 74 Z" fill="#f6a6bf" /></g>;
    case "golden_heart": return <path d="M50 88 C10 56 14 22 34 20 C44 19 50 28 50 28 C50 28 56 19 66 20 C86 22 90 56 50 88 Z" fill="#f4c542" stroke="#d99f1f" strokeWidth="3" strokeLinejoin="round" />;
    case "travel_suitcase": return <g><path d="M38 28 v-10 h24 v10" fill="none" stroke="#8a5a3a" strokeWidth="5" /><rect x="14" y="28" width="72" height="56" rx="9" fill="#c98b5f" stroke="#a86f45" strokeWidth="3" /><path d="M14 50 H86 M32 28 V84 M68 28 V84" stroke="#a86f45" strokeWidth="3" /><rect x="44" y="46" width="12" height="9" rx="2" fill="#f4c542" /></g>;
    // ---- furniture ----
    case "window": return <g><rect x="8" y="8" width="84" height="84" rx="6" fill="#e9d9c0" /><rect x="16" y="16" width="68" height="68" fill="#bfd9ee" /><path d="M50 16 V84 M16 50 H84" stroke="#e9d9c0" strokeWidth="5" /><circle cx="68" cy="34" r="6" fill="#fff3b0" /></g>;
    case "sofa": return <g><rect x="6" y="38" width="88" height="42" rx="14" fill="#e9a8b8" /><rect x="14" y="20" width="72" height="30" rx="12" fill="#f0bccb" /><rect x="2" y="42" width="18" height="38" rx="9" fill="#d996a8" /><rect x="80" y="42" width="18" height="38" rx="9" fill="#d996a8" /><rect x="14" y="80" width="6" height="10" fill="#8a5a3a" /><rect x="80" y="80" width="6" height="10" fill="#8a5a3a" /></g>;
    case "bookshelf": return <g><rect x="12" y="4" width="76" height="92" rx="4" fill="#a8744f" /><rect x="18" y="10" width="64" height="24" fill="#6b4430" /><rect x="18" y="38" width="64" height="24" fill="#6b4430" /><rect x="18" y="66" width="64" height="24" fill="#6b4430" />{[[22, 12, 8, 22, "#d9677f"], [32, 16, 7, 18, "#7a8cc4"], [41, 12, 9, 22, "#f4c542"], [60, 14, 8, 20, "#8fb59a"], [22, 40, 9, 22, "#cdb8ee"], [34, 44, 7, 18, "#f2a9bf"], [56, 40, 8, 22, "#7a8cc4"], [68, 46, 7, 16, "#d9a066"], [24, 68, 8, 22, "#8fb5c9"], [48, 72, 9, 18, "#d9677f"]].map(([x, y, w, h, c], i) => <rect key={i} x={x as number} y={y as number} width={w as number} height={h as number} rx="1.5" fill={c as string} />)}</g>;
    case "bed": return <g><rect x="4" y="30" width="10" height="56" rx="3" fill="#a8744f" /><rect x="14" y="52" width="82" height="26" rx="6" fill="#c8d8ee" /><rect x="14" y="44" width="82" height="16" rx="6" fill="#f7c6d4" /><rect x="18" y="38" width="26" height="14" rx="7" fill="#fff6ee" /><rect x="86" y="62" width="8" height="26" fill="#a8744f" /></g>;
    case "rug": return <g><ellipse cx="50" cy="50" rx="48" ry="24" fill="#d9b7e8" /><ellipse cx="50" cy="50" rx="36" ry="16" fill="#f3d7de" /><ellipse cx="50" cy="50" rx="22" ry="8" fill="#fff3e6" /></g>;
    case "plant": return <g><path d="M50 58 Q30 40 34 14 Q50 30 50 58 Z M50 58 Q70 38 68 12 Q50 28 50 58 Z M50 58 Q50 30 50 8 Q56 32 50 58 Z" fill="#6f9a68" /><path d="M28 58 H72 L66 92 H34 Z" fill="#d9a066" /></g>;
    case "tall_plant": return <g><path d="M50 70 C20 60 20 20 40 6 C40 34 50 44 50 70 Z M50 70 C80 60 80 24 62 8 C60 36 50 46 50 70 Z M50 70 C44 50 46 26 50 4 C58 26 56 50 50 70 Z" fill="#5f8f5a" /><path d="M32 70 H68 L62 96 H38 Z" fill="#c9806f" /></g>;
    case "lamp": return <g><path d="M30 8 H70 L82 40 H18 Z" fill="#f9dc8a" stroke="#e9c15a" strokeWidth="2" /><rect x="47" y="40" width="6" height="44" fill="#8a5a3a" /><ellipse cx="50" cy="88" rx="20" ry="6" fill="#8a5a3a" /></g>;
    case "fairy_lights": return <g><path d="M2 30 Q25 60 50 30 Q75 60 98 30" fill="none" stroke="#8a7a6a" strokeWidth="1.5" />{[[12, 44, "#f9dc8a"], [26, 50, "#f2a9bf"], [38, 42, "#cdb8ee"], [50, 30, "#f9dc8a"], [62, 42, "#f2a9bf"], [74, 50, "#cdb8ee"], [88, 44, "#f9dc8a"]].map(([x, y, c], i) => <g key={i}><circle cx={x as number} cy={(y as number) + 4} r="5" fill={c as string} /><circle cx={x as number} cy={(y as number) + 4} r="9" fill={c as string} opacity=".25" /></g>)}</g>;
    default: return <circle cx="50" cy="50" r="30" fill="none" stroke={INK} />;
  }
}

/** A keepsake icon as a standalone SVG. */
export function KeepsakeIcon({ id, locked = false, className = "" }: { id: string; locked?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className} style={locked ? { filter: "grayscale(1) brightness(.5)", opacity: 0.55 } : undefined}>
      <Art id={id} />
    </svg>
  );
}

/** How wide each thing is in the room, as a percentage of the room's width. */
export const ROOM_SIZE: Record<string, number> = {
  window: 22, sofa: 34, bookshelf: 18, bed: 34, rug: 40, plant: 10, tall_plant: 11, lamp: 8, fairy_lights: 64,
  golden_star: 8, moon_decoration: 10, little_mailbox: 9, framed_photograph: 12, golden_heart: 8, polaroid_camera: 10, travel_suitcase: 12,
};
