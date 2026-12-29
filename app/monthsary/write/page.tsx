import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { milestoneLabel } from "@/lib/monthsary";
import Editor from "./Editor";

export const metadata: Metadata = { title: "Write a monthsary letter" };
export const dynamic = "force-dynamic";

export default async function WritePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/welcome");
  if (me.mode !== "supabase" || me.person !== "saihaj") notFound();

  const raw = Number((await searchParams).m);
  const milestone = Number.isInteger(raw) && raw >= 1 && raw <= 600 ? raw : 1;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("monthsary_letters").select("title, content, publication_status").eq("milestone_number", milestone).maybeSingle();

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-16 sm:py-24">
      <Link href="/monthsary" className="text-sm text-mauve transition hover:text-rose">← Back to the letters</Link>
      <h1 className="mt-8 font-serif text-4xl text-cream">Letter for {milestoneLabel(milestone)}</h1>
      <Editor key={milestone} initial={{
        milestone,
        title: existing?.title ?? "",
        content: existing?.content ?? "",
        published: existing?.publication_status === "published",
      }} />
    </main>
  );
}
