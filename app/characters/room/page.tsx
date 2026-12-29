import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import RoomEditor from "@/components/characters/RoomEditor";
import { getCurrentUser } from "@/lib/auth/current";
import { getMemberContext } from "@/lib/server/context";
import { loadCharacters } from "@/lib/server/characters";

export const metadata: Metadata = { title: "Our little room" };
export const dynamic = "force-dynamic";

export default async function RoomPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const data = await loadCharacters(ctx);
  return (
    <>
      <p className="mx-auto mb-6 max-w-md text-center text-sm text-mauve">A small room for the two of you. Keepsakes you unlock can be placed here, and you can both arrange it however you like.</p>
      <RoomEditor saihaj={data.looks.saihaj} dumbo={data.looks.dumbo} layout={data.room.layout} version={data.room.version} unlocked={Object.keys(data.unlocked)} />
    </>
  );
}
