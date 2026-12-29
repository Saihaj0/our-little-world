import { notFound } from "next/navigation";
import Bear from "@/components/characters/Bear";
import { CharacterPairView } from "@/components/characters/CharacterPair";
import Customizer from "@/components/characters/Customizer";
import RoomEditor from "@/components/characters/RoomEditor";
import { KeepsakeIcon } from "@/components/characters/Art";
import { DEFAULT_ROOM, KEEPSAKES, defaultLook, type Look, type Pose } from "@/lib/characters";

/** DEV-ONLY: shows every look and pose with fixture settings so the artwork can be checked. 404 in production. */
export const dynamic = "force-dynamic";

const s: Look = { ...defaultLook("saihaj"), outfit: "hoodie", accessories: ["glasses", "scarf"], held: "camera", expression: "happy", background: "dawn" };
const d: Look = { ...defaultLook("dumbo"), outfit: "sweater", accessories: ["flower_crown", "heart_pin"], held: "flower", expression: "loving", background: "blossom" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  const outfits = ["casual", "hoodie", "pyjamas", "sweater", "date_night", "matching"];
  const poses: [Pose, ("cake" | "balloons" | "moon" | "photo" | "hearts" | "suitcase")[]][] = [
    ["greet", []], ["sleep", []], ["hug", ["hearts"]], ["hold_hands", []], ["celebrate", ["cake", "balloons"]], ["stargaze", ["moon"]], ["look", ["photo"]], ["hold_hands", ["suitcase", "hearts"]],
  ];
  return (
    <main className="mx-auto max-w-5xl space-y-10 px-5 py-12">
      <p className="text-center text-xs uppercase tracking-[0.3em] text-mauve">Dev preview — artwork check</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {outfits.map((o, i) => <Bear key={o} look={{ ...(i % 2 ? d : s), outfit: o, accessories: [], held: null, expression: ["happy", "shy", "sleepy", "loving", "excited", "happy"][i], background: "none" }} backdrop={false} className="w-full" />)}
      </div>
      <div className="grid grid-cols-2 gap-6"><Bear look={s} className="w-full max-w-xs justify-self-center" /><Bear look={d} className="w-full max-w-xs justify-self-center" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        {poses.map(([p, ex], i) => <CharacterPairView key={i} saihaj={{ ...s, held: null, background: "none" }} dumbo={{ ...d, held: null, background: "none" }} pose={p} extras={ex} className="w-full" />)}
      </div>
      <section className="space-y-4"><h2 className="text-center font-serif text-2xl text-cream">Room (fixture)</h2>
        <RoomEditor saihaj={s} dumbo={d} layout={[...DEFAULT_ROOM, { item: "golden_star", x: 80, y: 18 }, { item: "moon_decoration", x: 20, y: 18 }, { item: "framed_photograph", x: 30, y: 36 }]} version={3} unlocked={["golden_star", "moon_decoration", "framed_photograph", "polaroid_camera"]} /></section>
      <section><h2 className="mb-4 text-center font-serif text-2xl text-cream">Keepsake art</h2>
        <ul className="grid grid-cols-4 gap-4">{KEEPSAKES.map((k, i) => <li key={k.id} className="glass rounded-xl p-3 text-center"><KeepsakeIcon id={k.id} locked={i > 4} className="mx-auto h-20 w-20" /><p className="mt-2 text-xs text-cream">{k.name}</p></li>)}</ul></section>
      <section><h2 className="mb-4 text-center font-serif text-2xl text-cream">Customiser (fixture)</h2><Customizer initial={s} unlocked={["polaroid_camera"]} name="Saihaj" /></section>
    </main>
  );
}
