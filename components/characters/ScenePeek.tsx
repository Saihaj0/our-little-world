import { CharacterScene } from "@/components/characters/CharacterPair";
import type { SceneEvent } from "@/lib/characters";
import type { MemberContext } from "@/lib/server/context";
import { loadCharacters } from "@/lib/server/characters";

/** A small, quiet appearance by the two bears on another page. Purely decorative — if anything fails, the page just goes without. */
export default async function ScenePeek({ ctx, event, photoUrl, className = "" }: { ctx: MemberContext; event: SceneEvent; photoUrl?: string | null; className?: string }) {
  try {
    const d = await loadCharacters(ctx);
    return <CharacterScene saihaj={d.looks.saihaj} dumbo={d.looks.dumbo} event={event} photoUrl={photoUrl} className={`mx-auto w-full max-w-xs ${className}`} />;
  } catch {
    return null;
  }
}
