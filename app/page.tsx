import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { isBackendConfigured } from "@/lib/supabase/config";
import MoreOfUs from "@/components/world/MoreOfUs";
import { getMemberContext } from "@/lib/server/context";
import WorldShell from "@/components/world/WorldShell";
import {
  siteProfile,
  timeline,
  gallery,
  openWhenLetters,
  reasons,
  songs,
  bucketItems,
  finalLetter,
  futurePlans,
  decemberChapter,
  decemberGoodbye,
} from "@/lib/content";

export const dynamic = "force-dynamic";

/**
 * The protected homepage.
 *
 * Defense in depth: even though middleware already gates this route, the
 * page re-verifies the session here. If someone deploys with middleware
 * disabled or misconfigured, private content still never renders.
 */
export default async function Home() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/welcome");
  }

  const ctx = user.mode === "supabase" ? await getMemberContext() : null;

  return (
    <WorldShell
      profile={siteProfile}
      timeline={timeline}
      gallery={gallery}
      letters={openWhenLetters}
      reasons={reasons}
      songs={songs}
      bucketItems={bucketItems}
      finalLetter={finalLetter}
      futurePlans={futurePlans}
      december={decemberChapter}
      goodbye={decemberGoodbye}
      sharedWorld={isBackendConfigured() && user.mode === "supabase"}
      person={user.mode === "supabase" ? user.person : null}
      moreOfUs={ctx ? <MoreOfUs ctx={ctx} /> : null}
    />
  );
}
