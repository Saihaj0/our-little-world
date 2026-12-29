import { notFound } from "next/navigation";
import CalendarGrid from "@/components/diary/CalendarGrid";
import Composer from "@/components/diary/Composer";
import PostCard from "@/components/diary/PostCard";
import type { PostView } from "@/lib/server/diary";

/**
 * DEV-ONLY visual preview with obviously-fake fixture data, so the diary's look
 * can be checked without a Supabase project. It does not exist in production
 * builds (404) and is not linked from anywhere.
 */
export const dynamic = "force-dynamic";

const base: Omit<PostView, "id" | "authorPerson" | "authorName" | "content" | "mood" | "location" | "publishedAt"> = { mine: false, published: true, attachments: [], myReaction: null, theirReaction: null, replyCount: 0, favourite: false, kept: null };
const fixtures: PostView[] = [
  { ...base, id: "00000000-0000-4000-8000-000000000001", authorPerson: "dumbo", authorName: "Dumbo", content: "[FIXTURE] Sample words so the layout can be checked.", mood: "missing_you", location: "Sample place", publishedAt: "2026-12-29T05:30:00Z", theirReaction: "hug", replyCount: 2 },
  { ...base, id: "00000000-0000-4000-8000-000000000002", authorPerson: "saihaj", authorName: "Saihaj", mine: true, content: "[FIXTURE] A second sample moment, written by the other person, to show the alternating tilt and accent colour.", mood: "happy", location: null, publishedAt: "2026-12-29T11:10:00Z", myReaction: "love", favourite: true, kept: { title: null } },
  { ...base, id: "00000000-0000-4000-8000-000000000003", authorPerson: "dumbo", authorName: "Dumbo", published: false, content: "[FIXTURE] An unfinished draft.", mood: null, location: null, publishedAt: "2026-12-29T12:00:00Z" },
];

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-5 py-16">
      <p className="text-center text-xs uppercase tracking-[0.3em] text-mauve">Dev preview — fixture data, not real content</p>
      <Composer otherName="Dumbo" />
      {fixtures.map((p, i) => <PostCard otherName="Dumbo" key={p.id} post={p} index={i} showDayLink day="2026-12-29" />)}
      <CalendarGrid month="2026-12" withPosts={new Set(["2026-12-03", "2026-12-14", "2026-12-29"])} today="2026-12-29" hrefForMonth={() => "#"} />
    </main>
  );
}
