"use client";

/**
 * The little bears. One original, hand-built SVG character, split into
 * independent layers (fur, face, outfit, accessories, held item, backdrop) so a
 * look can change without redrawing the whole bear. Nothing here is borrowed
 * from any existing character.
 *
 * Animations are plain CSS classes (see globals.css) that only run when the
 * visitor hasn't asked for reduced motion; without them the bear simply holds
 * its pose.
 */

import { useId } from "react";
import type { Look, Pose } from "@/lib/characters";

const FUR = {
  brown_bear: { main: "#a8744f", light: "#dcb88f", dark: "#6b4430", ear: "#e6b79c" },
  cream_bear: { main: "#f2dfc4", light: "#fff4e1", dark: "#c9a77c", ear: "#f3c3c0" },
} as const;
const INK = "#3a2218";
const BLUSH = "#f08fa8";

const OUTFIT_COLORS: Record<string, { brown_bear: [string, string]; cream_bear: [string, string] }> = {
  casual: { brown_bear: ["#8fb5c9", "#dbe9f1"], cream_bear: ["#f2a9bf", "#fde4ec"] },
  hoodie: { brown_bear: ["#7e9a8a", "#c9dccf"], cream_bear: ["#c5b3e3", "#ece4f8"] },
  pyjamas: { brown_bear: ["#aebfe0", "#eef2fb"], cream_bear: ["#f7c6d4", "#fff0f4"] },
  sweater: { brown_bear: ["#d9a066", "#f3dcbd"], cream_bear: ["#e9b1a5", "#f9e1db"] },
  date_night: { brown_bear: ["#5d4a7d", "#e7dff2"], cream_bear: ["#8a3e58", "#f2d4de"] },
  matching: { brown_bear: ["#c4b1e0", "#efe8fb"], cream_bear: ["#c4b1e0", "#efe8fb"] },
};

const ARM_ANGLES: Record<Pose, { l: number; r: number }> = {
  idle: { l: 10, r: -10 }, greet: { l: 10, r: -145 }, wave: { l: 10, r: -145 }, sleep: { l: -10, r: 10 },
  hug: { l: 10, r: -100 }, hold_hands: { l: 10, r: -38 }, celebrate: { l: 150, r: -150 }, stargaze: { l: 10, r: -140 }, look: { l: 10, r: -25 },
};

function Heart({ x, y, s = 1, fill = BLUSH }: { x: number; y: number; s?: number; fill?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 3 C-9 -5 -4 -11 0 -6 C4 -11 9 -5 0 3 Z" fill={fill} />;
}

function Eyes({ expression, pose }: { expression: string; pose: Pose }) {
  const closed = expression === "sleepy" || pose === "sleep";
  if (closed) {
    return <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round"><path d="M72 86 Q80 93 88 86" /><path d="M112 86 Q120 93 128 86" /></g>;
  }
  const shift = pose === "look" ? { x: 2.5, y: -2 } : pose === "stargaze" ? { x: 1.5, y: -3 } : { x: 0, y: 0 };
  if (expression === "loving") return <g><Heart x={80} y={86} s={1.5} fill="#e0476f" /><Heart x={120} y={86} s={1.5} fill="#e0476f" /></g>;
  const r = expression === "excited" ? 7 : 5.5;
  const dy = expression === "shy" ? 2 : 0;
  return (
    <g className="bear-eyes">
      <circle cx={80 + shift.x} cy={84 + dy + shift.y} r={r} fill={INK} /><circle cx={120 + shift.x} cy={84 + dy + shift.y} r={r} fill={INK} />
      <circle cx={82 + shift.x} cy={82 + dy + shift.y} r="2" fill="#fff" /><circle cx={122 + shift.x} cy={82 + dy + shift.y} r="2" fill="#fff" />
    </g>
  );
}
function Mouth({ expression, pose }: { expression: string; pose: Pose }) {
  if (expression === "excited" || pose === "celebrate") return <g><path d="M90 108 Q100 126 110 108 Z" fill={INK} /><path d="M95 115 Q100 122 105 115 Z" fill="#f08fa8" /></g>;
  if (expression === "sleepy" || pose === "sleep") return <path d="M95 110 Q100 113 105 110" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />;
  return <path d="M91 108 Q100 117 109 108" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />;
}

function Outfit({ look, clip }: { look: Look; clip: string }) {
  const [main, accent] = (OUTFIT_COLORS[look.outfit] ?? OUTFIT_COLORS.casual)[look.base];
  const dark = look.outfit === "date_night" ? main : "rgba(0,0,0,.12)";
  return (
    <g clipPath={`url(#${clip})`}>
      {look.outfit !== "date_night" && <rect x="40" y="146" width="120" height="110" fill={main} />}
      {look.outfit === "date_night" && (<g><rect x="40" y="146" width="120" height="110" fill={accent} /><path d="M56 146 L100 206 L100 256 L40 256 Z" fill={main} /><path d="M144 146 L100 206 L100 256 L160 256 Z" fill={main} /></g>)}
      {look.outfit === "casual" && <path d="M52 146 Q100 168 148 146" fill="none" stroke={accent} strokeWidth="5" />}
      {look.outfit === "hoodie" && (<g><path d="M60 148 Q100 175 140 148" fill="none" stroke={accent} strokeWidth="6" /><rect x="68" y="198" width="64" height="26" rx="10" fill={dark} opacity=".5" /><path d="M92 158 L90 184 M108 158 L110 184" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></g>)}
      {look.outfit === "pyjamas" && (<g stroke={accent} strokeWidth="6"><path d="M40 170 H160 M40 192 H160 M40 214 H160 M40 236 H160" /><circle cx="100" cy="164" r="3" fill={accent} stroke="none" /><circle cx="100" cy="190" r="3" fill={accent} stroke="none" /></g>)}
      {look.outfit === "sweater" && (<g><path d="M56 150 Q100 176 144 150" fill="none" stroke={accent} strokeWidth="9" /><path d="M40 238 H160" stroke={accent} strokeWidth="12" />{[...Array(8)].map((_, i) => <path key={i} d={`M${58 + i * 12} 176 v14`} stroke={accent} strokeWidth="3" opacity=".7" />)}</g>)}
      {look.outfit === "matching" && <Heart x={100} y={196} s={2.2} fill="#f6a6bf" />}
      {look.outfit === "date_night" && <g><path d="M88 150 L100 158 L88 166 Z M112 150 L100 158 L112 166 Z" fill="#e0476f" /><circle cx="100" cy="158" r="4" fill="#c2335a" /></g>}
    </g>
  );
}

function Accessory({ id }: { id: string }) {
  switch (id) {
    case "scarf": return <g><path d="M58 136 Q100 160 142 136 L138 152 Q100 176 62 152 Z" fill="#d9677f" /><path d="M118 156 L134 202 L116 198 Z" fill="#c4526a" /><path d="M72 148 L80 156 M96 156 L104 164" stroke="#f3b2c0" strokeWidth="3" /></g>;
    case "glasses": return <g fill="rgba(255,255,255,.18)" stroke={INK} strokeWidth="2.6"><circle cx="80" cy="84" r="14" /><circle cx="120" cy="84" r="14" /><path d="M94 84 Q100 80 106 84" fill="none" /><path d="M66 82 L56 78 M134 82 L144 78" fill="none" /></g>;
    case "bow": return <g><path d="M140 40 L162 28 L162 52 Z M140 40 L118 28 L118 52 Z" fill="#f08fa8" /><circle cx="140" cy="40" r="6" fill="#d9677f" /></g>;
    case "flower_crown": return <g>{[[62, 54, "#f7c6d4"], [78, 44, "#fff0b8"], [100, 40, "#cdb8ee"], [122, 44, "#f7c6d4"], [138, 54, "#fff0b8"]].map(([x, y, c], i) => (
      <g key={i}>{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={(x as number) + 5 * Math.cos((a * Math.PI) / 180)} cy={(y as number) + 5 * Math.sin((a * Math.PI) / 180)} r="4.5" fill={c as string} />)}<circle cx={x as number} cy={y as number} r="3" fill="#f2b441" /></g>))}<path d="M56 60 Q100 30 144 60" fill="none" stroke="#7fa37a" strokeWidth="3" /></g>;
    case "beanie": return <g><path d="M52 72 Q56 6 100 8 Q144 6 148 72 Z" fill="#9db7d6" /><rect x="48" y="64" width="104" height="16" rx="8" fill="#7f9bbd" /><circle cx="100" cy="6" r="9" fill="#f3e3b6" /></g>;
    case "heart_pin": return <Heart x={124} y={158} s={1.6} fill="#f2b441" />;
    default: return null;
  }
}

function Held({ id }: { id: string }) {
  switch (id) {
    case "balloon": return <g><path d="M152 204 Q158 160 160 118" stroke="#c9a4ad" strokeWidth="1.8" fill="none" /><ellipse cx="160" cy="98" rx="17" ry="21" fill="#f08fa8" /><ellipse cx="154" cy="90" rx="4" ry="7" fill="#fff" opacity=".5" /><path d="M160 119 l-4 6 h8 z" fill="#d9677f" /></g>;
    case "book": return <g transform="rotate(-8 150 206)"><rect x="128" y="190" width="44" height="32" rx="3" fill="#7a8cc4" /><rect x="132" y="193" width="36" height="26" rx="2" fill="#fff6e6" /><path d="M150 193 V219" stroke="#c9b99a" /></g>;
    case "flower": return <g><path d="M152 206 Q150 190 152 170" stroke="#6f9a68" strokeWidth="3" fill="none" /><g>{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={152 + 8 * Math.cos((a * Math.PI) / 180)} cy={164 + 8 * Math.sin((a * Math.PI) / 180)} r="6.5" fill="#f7a8c0" />)}<circle cx="152" cy="164" r="5" fill="#f2b441" /></g></g>;
    case "mug": return <g><rect x="134" y="196" width="28" height="26" rx="6" fill="#f3e3d3" stroke="#c9a77c" /><path d="M162 202 q12 2 0 14" fill="none" stroke="#c9a77c" strokeWidth="4" /><path className="bear-steam" d="M142 190 q-4 -8 0 -14 M152 190 q-4 -8 0 -14" fill="none" stroke="#fff" opacity=".6" strokeWidth="2.4" strokeLinecap="round" /></g>;
    case "camera": return <g><rect x="128" y="190" width="46" height="32" rx="6" fill="#f6efe6" stroke="#c9b99a" strokeWidth="2" /><rect x="128" y="190" width="46" height="9" rx="4" fill="#e9a0b7" /><circle cx="151" cy="208" r="9" fill="#5a4a60" /><circle cx="151" cy="208" r="5" fill="#8fb5c9" /><rect x="162" y="194" width="8" height="4" rx="2" fill="#fff3b0" /></g>;
    case "suitcase": return <g><path d="M142 192 v-6 h18 v6" fill="none" stroke="#8a5a3a" strokeWidth="3" /><rect x="128" y="192" width="46" height="34" rx="6" fill="#c98b5f" /><path d="M128 206 H174 M138 192 V226 M164 192 V226" stroke="#a86f45" strokeWidth="2.4" /></g>;
    default: return null;
  }
}

function Backdrop({ id }: { id: string }) {
  if (id === "none") return null;
  const fill = { dawn: "url(#bg-dawn)", night: "url(#bg-night)", blossom: "url(#bg-blossom)", cosy: "url(#bg-cosy)" }[id] ?? "none";
  return (
    <g>
      <rect x="2" y="2" width="196" height="256" rx="26" fill={fill} />
      {id === "night" && [[30, 30], [160, 24], [150, 80], [40, 90], [90, 14]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#fff6d6" className="bear-twinkle" style={{ animationDelay: `${i * 0.5}s` }} />)}
      {id === "blossom" && [[26, 40], [170, 60], [40, 150], [172, 170], [100, 20]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="5" ry="3" fill="#fbd0dc" transform={`rotate(${i * 40} ${x} ${y})`} />)}
    </g>
  );
}

/** Gradients shared by every bear on the page (render once). */
export function BearDefs() {
  return (
    <defs>
      <linearGradient id="bg-dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7c6b5" /><stop offset="1" stopColor="#fbe7d0" /></linearGradient>
      <linearGradient id="bg-night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d1a3d" /><stop offset="1" stopColor="#3b2a5a" /></linearGradient>
      <linearGradient id="bg-blossom" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde9ef" /><stop offset="1" stopColor="#f8d3df" /></linearGradient>
      <linearGradient id="bg-cosy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6dcc0" /><stop offset="1" stopColor="#e9bf9a" /></linearGradient>
    </defs>
  );
}

interface Props { look: Look; pose?: Pose; /** draw the optional backdrop */ backdrop?: boolean; label?: string }

/** One bear as an SVG <g> (200 × 260 box), to be placed inside a parent <svg>. */
export function BearGroup({ look, pose = "idle", backdrop = false }: Props) {
  const clip = `torso-${useId().replace(/:/g, "")}`;
  const fur = FUR[look.base];
  const arms = ARM_ANGLES[pose];
  const [hoodMain] = (OUTFIT_COLORS.hoodie)[look.base];
  const expression = pose === "celebrate" ? "excited" : look.expression;
  const poseClass = pose === "sleep" ? "bear-sleeping" : pose === "celebrate" ? "bear-bounce" : "";
  const waving = pose === "wave" || pose === "greet";
  const armFill = fur.main;
  return (
    <g>
      {backdrop && <Backdrop id={look.background} />}
      <g className={poseClass}>
        <g className="bear-breathe">
          {/* legs */}
          <ellipse cx="72" cy="226" rx="21" ry="17" fill={fur.main} /><ellipse cx="128" cy="226" rx="21" ry="17" fill={fur.main} />
          <ellipse cx="72" cy="232" rx="11" ry="8" fill={fur.light} /><ellipse cx="128" cy="232" rx="11" ry="8" fill={fur.light} />
          {look.outfit === "hoodie" && <ellipse cx="100" cy="122" rx="54" ry="24" fill={hoodMain} />}
          {/* arms (behind body) */}
          <g transform="translate(58 144)"><g transform={`rotate(${arms.l})`} className={pose === "celebrate" ? "bear-cheer-l" : ""}><ellipse cx="0" cy="30" rx="14" ry="32" fill={armFill} /><ellipse cx="0" cy="56" rx="8" ry="6" fill={fur.light} /></g></g>
          {/* torso */}
          <ellipse cx="100" cy="176" rx="47" ry="54" fill={fur.main} />
          <ellipse cx="100" cy="184" rx="28" ry="34" fill={fur.light} />
          <Outfit look={look} clip={clip} />
          <clipPath id={clip}><ellipse cx="100" cy="176" rx="47" ry="54" /></clipPath>
          {look.accessories.includes("scarf") && <Accessory id="scarf" />}
          {look.accessories.includes("heart_pin") && <Accessory id="heart_pin" />}
          {/* head */}
          <g className={pose === "sleep" ? "bear-nod" : ""}>
            <circle cx="58" cy="48" r="20" fill={fur.main} /><circle cx="142" cy="48" r="20" fill={fur.main} />
            <circle cx="58" cy="48" r="11" fill={fur.ear} /><circle cx="142" cy="48" r="11" fill={fur.ear} />
            <circle cx="100" cy="88" r="51" fill={fur.main} />
            <ellipse cx="100" cy="106" rx="23" ry="17" fill={fur.light} />
            <ellipse cx="68" cy="104" rx="10" ry="6.5" fill={BLUSH} opacity={look.expression === "shy" ? 0.8 : 0.5} /><ellipse cx="132" cy="104" rx="10" ry="6.5" fill={BLUSH} opacity={look.expression === "shy" ? 0.8 : 0.5} />
            <Eyes expression={expression} pose={pose} />
            <ellipse cx="100" cy="97" rx="8.5" ry="6" fill={INK} /><ellipse cx="98" cy="95.5" rx="2.4" ry="1.4" fill="#fff" opacity=".6" />
            <path d="M100 103 V108" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
            <Mouth expression={expression} pose={pose} />
            {["glasses", "bow", "flower_crown", "beanie"].filter((a) => look.accessories.includes(a)).map((a) => <Accessory key={a} id={a} />)}
          </g>
          {/* front arm */}
          <g transform="translate(142 144)"><g transform={`rotate(${arms.r})`} className={waving ? "bear-wave" : pose === "celebrate" ? "bear-cheer-r" : ""}><ellipse cx="0" cy="30" rx="14" ry="32" fill={armFill} /><ellipse cx="0" cy="56" rx="8" ry="6" fill={fur.light} /></g></g>
          {look.held && <Held id={look.held} />}
        </g>
      </g>
      {pose === "sleep" && <g className="bear-zzz" fill="#cdb8ee" fontFamily="serif" fontStyle="italic"><text x="150" y="40" fontSize="22">z</text><text x="166" y="22" fontSize="16">z</text></g>}
    </g>
  );
}

/** A single bear on its own (profile cards, customiser preview). */
export default function Bear({ look, pose = "idle", backdrop = true, label, className = "" }: Props & { className?: string }) {
  return (
    <svg viewBox="0 0 200 260" role="img" aria-label={label ?? "A little bear"} className={className}>
      <BearDefs />
      <BearGroup look={look} pose={pose} backdrop={backdrop} />
    </svg>
  );
}
