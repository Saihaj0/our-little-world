# Our Little World ❤️ — Shared World: Implementation Report

Branch: `feature/shared-world` (local only: **not pushed, not merged, not deployed**).
Setup instructions: see **README → "Shared world setup"** (one consolidated guide).

## 1. Summary

The site now has an optional second mode. With no Supabase variables it is the
original site (one shared password, static content) and nothing else changes.
With Supabase configured it uses two private accounts (Saihaj = owner, Dumbo =
partner) and seven shared features backed by Postgres Row Level Security,
private storage, realtime, notifications and optional Web Push. The legacy
password does **not** work once Supabase mode is on (verified, see §5).

All existing personal content (photos, letters, memories, stories, December
chapters, animations) is untouched. The only edits to existing content
components are 17 added lines (reply boxes); no line was removed.

## 2. Feature completion

Legend: **Tested here** = automated tests executed in the sandbox (a real
Postgres 16 with a stand-in for Supabase's `auth`/`storage`/`realtime`, plus
unit tests and a dev/production server). **Needs real-Supabase testing** = cannot
be proven without a real project.

| Feature | Built | Tested here | Needs real-Supabase testing |
| --- | --- | --- | --- |
| Foundation: two accounts, legacy fallback, RLS, notifications | yes | RLS, bypass, fallback | GoTrue sign-in, cookie refresh |
| Monthsary letters (server-time unlock 00:00 IST, drafts, nightly job) | yes | unlock/draft/future-content rules, date maths, job | cron call on Vercel |
| Letters from Dumbo (replies, private media) | yes | ownership, drafts, media path rules | signed uploads/URLs, realtime delivery |
| Little taps + notifications + Web Push | yes | dedupe, preferences, concurrency | real push delivery (needs VAPID keys + device) |
| A Day in My Life (diary) | yes | drafts, reactions, kept memories, calendar | media upload end to end |
| Same Sky, Different Places | yes | invitations, sessions, wishes, joins, concurrency | realtime presence feel |
| Memory Restoration Room | yes | answers hidden until both submit, atomic completion, caption concurrency | reveal animation on real data |
| Our Little Characters (customiser, keepsakes, shared room) | yes | locked items, base-character immutability, idempotent rewards, room versioning, concurrency | visual check signed-in |
| Homepage "A Little More of Us", "More of us" menu | yes | rendered (fixture preview), legacy unaffected | signed-in homepage |
| PWA (manifest, icons, push-only service worker, logout cache wipe) | yes | manifest + icons served, SW has no cache | install on a phone |
| CSP allows only your Supabase origin | yes | unit tests | real browser upload/realtime under the policy |

## 3. Results (last full run)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | clean |
| `npx eslint .` | 0 errors, 1 pre-existing warning (`herName` unused in `Footer.tsx`) |
| `npm test` (unit) | 72 / 72 passed |
| `npm run test:db` (security + business logic + concurrency) | 407 checks passed |
| `bash scripts/smoke-legacy-bypass.sh` | PASS |
| `next build` | see §4 |
| Legacy-mode smoke (cookie): `/` 200; every shared page 404; signed-out → `/welcome` | passed |

DB checks by file: 48 foundation/monthsary, 47 replies/media, 11 letter media,
32 taps/push, 42 diary, 54 sky, 65 restorations, 102 characters, plus parallel-session
concurrency checks (two real sessions holding transactions open).

Security cases covered by `supabase/tests`: another person's drafts; premature
access to scheduled letters; restoration answers before both submit; media of
another relationship/owner; impersonation (writing as the other person);
duplicate notifications; duplicate keepsake rewards; locked items; direct writes
to server-controlled tables; anonymous access; a stranger with a valid account.
Mutation checks: deliberately removing key protections made the matching tests
fail (details in the commit messages / §6).

## 4. Production build

`next build` cannot download Google Fonts in the sandbox, so a plain build fails
there for that reason only (it worked before these changes the same way).
Workaround used for **testing only**, with no change to the shipped code or
typography: Next's `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` test hook supplies stand-in
font CSS. With it, `next build` **compiled, type-checked, linted and generated all
routes successfully**, and `next start` served `/`, the manifest and the strict
headers, with `/dev-preview/*` returning 404. This verifies the build, not the
look of the real fonts. Your Vercel build has internet access and uses the real fonts.

## 5. Legacy login and Supabase mode

- No Supabase variables: exactly the original flow.
- Supabase variables set: the middleware and `getCurrentUser()` accept only a
  Supabase session for one of the two configured emails. `scripts/smoke-legacy-bypass.sh`
  logs in with the old password in legacy mode (200 at `/`), then restarts with
  Supabase variables and presents that same valid cookie to 9 pages: all redirect
  to `/welcome`.

## 6. Migrations (apply in order; none deletes data)

| File | Adds |
| --- | --- |
| 0001_foundation | relationships, members, profiles, notifications, RLS helpers, `bootstrap_relationship` (SQL-editor only) |
| 0002_monthsary_letters | letters, unlock rules, read receipts, next-unlock function |
| 0003_replies_media | replies, `media_attachments`, private `media` bucket + storage policies |
| 0004_letter_media | media on monthsary letters |
| 0005_taps_push | taps, push subscriptions, preferences, `notify()` |
| 0006_diary | daily posts, reactions, kept memories |
| 0007_same_sky | sky places, invitations, sessions, wishes |
| 0008_restorations | restorations, questions, private answers, submissions, atomic completion |
| 0009_characters | keepsake catalogue, unlocks, reunions, character profiles, room layouts, rewards |

## 7. Security notes

- No secrets committed; `.env.example` has blanks only. The service-role key is
  read only in server-only code (the nightly job). No public registration.
- Security is enforced by RLS and database functions, never by the front end.
- Future letters and unrevealed restoration answers never reach the client.
- The service worker has no fetch handler and no cache; logout also clears caches.
- CSP: `connect-src`/`img-src`/`media-src` gain only your single Supabase origin
  (https + wss) and only when it is configured.

## 8. Known limitations

- Real Supabase is untested (see §2). The DB tests use a stand-in schema.
- Web Push delivery and the cron endpoint on Vercel are untested; push needs VAPID keys.
- The signed-in UI was checked through dev-only fixture previews (desktop and
  mobile screenshots) and legacy-mode requests, not with two real signed-in accounts.
- Deleting a diary post leaves the other person's reply media orphaned (still private).
- A fulfilled wish does not create a memory automatically (not built).
- Restored memories flagged for the timeline show in "A Little More of Us" and
  the archive, not inside the original story timeline.
- Chapter summaries were intentionally not generated.
- Keepsake and furniture art is drawn in code (SVG), not image files.
- Uploads show per-file status, not byte-level progress.
- In `save_room_layout` the `for update` lock is redundant with the
  `insert … on conflict` serialisation (a mutation test could not detect its
  removal); it is kept as defence in depth.
- The PWA works online only, by design (nothing private is cached).
- Hobby plan: daily crons only (all that is needed).

## 9. Outstanding manual configuration

Everything in README → Shared world setup (A–F): create the Supabase project,
disable sign-ups, create the two users, run the 9 migrations, run
`bootstrap_relationship(..., date '2026-07-01')`, verify the private bucket and
realtime tables, set the Vercel variables, optionally generate VAPID keys, redeploy,
then walk the two-account checklist.

## 10. Files

145 files changed vs `main` (11,964 insertions, 31 deletions). Modified existing
files: `.env.example`, `README.md`, `app/api/auth/{login,logout}/route.ts`,
`app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/welcome/{LockScreen,page}.tsx`,
`components/sections/{DecemberChapter,DecemberGoodbye,Letters,Timeline}.tsx`
(additive only), `components/world/{Navigation,WorldShell}.tsx`, `middleware.ts`,
`package.json`, `package-lock.json`, `tsconfig.json`. Everything else is new:
`supabase/migrations`, `supabase/tests`, `lib/**`, `components/{shared,media,replies,diary,sky,restoration,characters}/**`,
`components/world/MoreOfUs.tsx`, pages under `app/{monthsary,replies,diary,taps,sky,restoration,characters,settings}`,
`app/manifest.ts`, `public/icons/*`, `public/sw.js`, `scripts/smoke-legacy-bypass.sh`,
`tests/*.test.mjs`, dev-only `app/dev-preview/*` (404 in production), `vercel.json`.

## 11. Managing monthsary letters

See README → "How to manage monthsary letters".
