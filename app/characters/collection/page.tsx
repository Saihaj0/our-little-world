import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { KeepsakeIcon } from "@/components/characters/Art";
import ReunionForm from "@/components/characters/ReunionForm";
import { getCurrentUser } from "@/lib/auth/current";
import { KEEPSAKES, todayIST } from "@/lib/characters";
import { getMemberContext } from "@/lib/server/context";
import { loadCharacters } from "@/lib/server/characters";

export const metadata: Metadata = { title: "Keepsakes" };
export const dynamic = "force-dynamic";

const when = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function CollectionPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  const ctx = await getMemberContext();
  if (!ctx) notFound();
  const data = await loadCharacters(ctx);
  const t = todayIST(new Date());
  const max = `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
  const count = KEEPSAKES.filter((k) => data.unlocked[k.id]).length;
  return (
    <>
      <p className="mx-auto mb-8 max-w-md text-center text-sm text-mauve">Little keepsakes that gather by themselves as real moments happen. There&apos;s nothing to complete and no hurry — {count} of {KEEPSAKES.length} so far.</p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {KEEPSAKES.map((k) => {
          const at = data.unlocked[k.id];
          return (
            <li key={k.id} className={`glass flex gap-4 rounded-2xl p-4 ${at ? "" : "opacity-90"}`}>
              <KeepsakeIcon id={k.id} locked={!at} className="h-20 w-20 shrink-0" />
              <div>
                <h3 className="font-serif text-lg text-cream">{at ? k.name : `${k.name}`}{at ? "" : " 🔒"}</h3>
                <p className="mt-1 text-sm text-blush">{k.description}</p>
                <p className="mt-2 text-xs text-mauve">{at ? `Unlocked ${when(at)}` : k.unlock}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <ReunionForm max={max} min={ctx.startDate} past={data.reunions} />
    </>
  );
}
