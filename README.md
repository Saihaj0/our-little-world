# Our Little World ❤️

A private, password-protected little universe — a gift for my Dumbo.

Cinematic intro · relationship timeline · photo gallery with lightbox ·
Open When… letters · random reasons I love you · songs · a shared bucket
list · a final letter. Built with Next.js (App Router), TypeScript,
Tailwind CSS v4, Framer Motion and Lucide icons.

---

## 1. Prerequisites

- **Node.js 20.9+** (Node 22/24 recommended) — check with `node -v`
- **npm** 10+ (ships with Node)
- A GitHub account and a [Vercel](https://vercel.com) account for deployment

## 2. Install dependencies

```bash
npm install
```

## 3. Create the local environment file

```bash
cp .env.example .env
```

`.env` is git-ignored — never commit it. The site **refuses to authenticate**
(with a clear server-side error) if these values are missing or too weak.

## 4 & 5. Set the password and generate a session secret

Open `.env` and set:

```env
SITE_PASSWORD=a-long-memorable-passphrase
SESSION_SECRET=<32+ random characters>
```

- `SITE_PASSWORD` — at least **8 characters**. A sentence works well and is
  easy to tell her over the phone.
- `SESSION_SECRET` — used to sign session cookies so they can't be forged.
  Generate a strong one:

  ```bash
  # macOS / Linux
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

  # Windows (PowerShell)
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```

  Paste the output as `SESSION_SECRET`. Rotating it invalidates every
  existing session (useful if you suspect a leak).

## 6. Run locally

```bash
npm run dev
```

Open <http://localhost:3000>. You'll land on the lock screen; the correct
password unlocks the site and sets an HTTP-only session cookie (30 days).

Other scripts:

```bash
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm run build      # production build
npm run start      # serve the production build
```

## 7. Replace the sample photos

1. Put your images in `public/photos/` (jpg/webp/png).
2. Open `lib/content/gallery.ts` and point each entry's `src` at your file:

   ```ts
   src: "/photos/our-evening-walk.jpg",
   caption: "that evening walk we never wanted to end",
   date: "April 2025",
   alt: "Us on a rooftop at sunset",   // required — screen readers read this
   shape: "landscape",                  // optional: portrait | landscape | square
   ```

3. Timeline photos work the same way — `lib/content/timeline.ts`, `photo` field.
4. Delete the placeholder `.svg` files when you no longer need them.

> **Privacy note:** the password gate protects the *pages*, but files in
> `public/` are served statically and anyone with the direct URL could load
> them. Only add photos you're both fine with; keep genuinely private ones
> off the site.

## 8. Edit letters, memories, songs and reasons

All personal content lives in **`lib/content/`** — UI code never hard-codes
copy. Search the folder for `PLACEHOLDER` to find everything to replace.

| File | What's in it |
|---|---|
| `site.ts` | Names, hero text, live counters, future plans, the final long-distance letter |
| `timeline.ts` | Relationship timeline entries (date, title, story, photo, location) |
| `gallery.ts` | Photos, captions, dates, alt text |
| `letters.ts` | The ten “Open when…” letters |
| `reasons.ts` | 100 reasons — add as many as you want |
| `songs.ts` | Songs with personal notes and Spotify/YouTube links |
| `bucket-list.ts` | The “things we still have to do together” examples |

TypeScript interfaces for all of it are in `lib/content/types.ts`.

**Live counters (hero):** `site.ts` optionally takes two fields that power a
live-ticking strip under the hero — `togetherSince` ("Together for 2,147
days …") and `anniversary: { label, mode? }` (a recurring countdown to the
next anniversary of `togetherSince`; on the day itself it reads “Happy
Anniversary, my love! ❤️”). `mode` is `"yearly"` (default — 1 July each
year) or `"monthly"` (the 1st of every month). The anniversary date is
always `togetherSince`, so there is only one date to keep in sync. Delete
either field to hide that half.

**Timezone:** the site runs on **Indian Standard Time (UTC+05:30)**. A bare
date like `togetherSince: "2026-07-01"` is read as midnight IST and an
offset-less datetime is read as IST, so counters tick over at midnight
Indian time no matter what timezone the visitor's device is set to.

**Songs:** the site never downloads or embeds copyrighted audio — each song's
button opens the streaming link you provide (Spotify/YouTube/Apple Music).
With no link supplied, the UI honestly says so instead of faking playback.

## 9. Test the password gate

1. Open the site in a private window → you must see the lock screen.
2. Wrong password → generic “That didn't work” 401 (no hint about correctness).
3. Eight wrong attempts → 429 “Too many attempts” for 15 minutes.
4. Right password → the cinematic intro plays, then the site.
5. Try fetching protected content directly:
   `curl -i http://localhost:3000/api/anything` → 401,
   `curl -i http://localhost:3000/` → 307 redirect to `/welcome`.
6. “Leave this world” (nav/footer) → POST `/api/auth/logout` clears the
   cookie and returns you to the lock screen.
7. Sessions expire after 30 days; after expiry the next click re-locks.

## 10 & 11. Deploy to Vercel with environment variables

```bash
npm i -g vercel   # if you don't have it
vercel            # link the project (answer the setup questions)
```

Or push the repo to GitHub and import it at <https://vercel.com/new>.

Then in the Vercel dashboard: **Project → Settings → Environment Variables**
add for *Production* (and Preview if you like):

- `SITE_PASSWORD`
- `SESSION_SECRET`

## 12. Redeploy after configuration changes

Environment variables are read at **runtime**, but to be safe after the
first setup (or after rotating `SESSION_SECRET`):

```bash
vercel --prod
```

or use **Deployments → ··· → Redeploy** in the dashboard.

## Shared world setup (optional)

Everything in this section is **optional**. With no Supabase variables set, the
site behaves exactly as it always has: one shared password, static content,
no database. Setting them switches the site to **two separate private
accounts** (Saihaj and Dumbo) and switches on seven shared features:

| Page | What it is |
| --- | --- |
| `/monthsary` | A letter for every month, unlocking at 00:00 IST on the monthsary |
| `/replies` | Letters from Dumbo: handwritten-style replies to letters and memories |
| `/diary` | A Day in My Life: a scrapbook diary with photos, voice notes and videos |
| `/taps` | A Little Tap From Me: tiny realtime hellos, with optional push |
| `/sky` | Same Sky, Different Places: a shared night sky, stargazing sessions, wishes |
| `/restoration` | Memory Restoration Room: each of you answers privately, then both sides are revealed |
| `/characters` | Our Little Characters: two bears, keepsakes and a shared room |

The homepage gains a section called **A Little More of Us**, and the menu gains
a **More of us** group, only once the backend is on.

> **Keys:** the app supports Supabase's newer publishable/secret keys and the
> legacy anon/service_role keys (`NEXT_PUBLIC_SUPABASE_ANON_KEY`,
> `SUPABASE_SERVICE_ROLE_KEY`). If both are set, the new ones win.

> **Important:** once Supabase is configured, the old shared password **stops
> working** (it is not a back door). Both of you sign in with your own account.
> To go back, remove the Supabase variables and redeploy.

### The whole setup, step by step (beginner friendly)

Nothing here runs automatically. Do the steps in order.

**A. Create the Supabase project**

1. Go to <https://supabase.com>, sign in, and click **New project**. Pick any
   name and a strong database password (store it in a password manager; this
   app never needs it). Choose the region closest to you. Wait until it says
   the project is ready.
2. **Authentication → Providers → Email:** make sure Email is enabled, and turn
   **off** "Allow new users to sign up". There is no public registration.
3. **Authentication → Users → Add user → Create new user.** Create **two** users,
   one for Saihaj and one for Dumbo, each with their own email and strong
   password. Tick **Auto Confirm User**. Write down the two emails exactly.

**B. Create the database**

4. Open **SQL Editor → New query.** For each file below, **in this order**, paste
   the whole file from the `supabase/migrations/` folder and press **Run**.
   Wait for "Success" before the next one:

       0001_foundation.sql
       0002_monthsary_letters.sql
       0003_replies_media.sql
       0004_letter_media.sql
       0005_taps_push.sql
       0006_diary.sql
       0007_same_sky.sql
       0008_restorations.sql
       0009_characters.sql

   These create the tables, the Row Level Security rules (who may read or write
   what), the private `media` storage bucket and its rules, and add the right
   tables to realtime. None of them deletes data.
5. Link the two accounts into one relationship. Open a new query and run this
   **once**, with your two real emails. **1 July 2026 is your real start date**
   and every monthsary and the anniversary count from it:

       select public.bootstrap_relationship('SAIHAJ_EMAIL', 'DUMBO_EMAIL', date '2026-07-01');

   It cannot be called from the website; it only runs from this editor.

**C. Check storage and realtime**

6. **Storage:** you should see a bucket called `media` marked **Private**. If it
   is marked Public, stop and fix that before continuing (it never should be).
7. **Database → Publications → supabase_realtime:** these tables should be
   ticked: `replies`, `notifications`, `little_taps`, `daily_posts`,
   `post_reactions`, `sky_invitations`, `sky_sessions`, `sky_session_joins`,
   `wishes`, `memory_restorations`, `restoration_submissions`,
   `character_profiles`, `unlocked_collectibles`, `room_layouts`. The migrations
   add them; this is only a check. Realtime also needs to be enabled in
   **Project Settings → API** (on by default).

**D. Get your keys**

8. **Project Settings → API Keys** shows the **Project URL**, a **publishable**
   key (`sb_publishable_…`) and a **secret** key (`sb_secret_…`). (Older
   projects show a legacy `anon` and `service_role` key; those still work too.)
   - The URL and publishable key are designed to be public (Row Level Security
     protects the data).
   - The **secret key is a master key. Never put it in the browser, in the
     repository, or in a message.** It is only used by the daily job. The app
     refuses to use a secret key as the public key.
9. Make a random secret for the daily job (16+ characters), e.g. in a terminal:

       node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"

**E. Optional: phone notifications (Web Push)**

10. Generate a key pair once:

        npx web-push generate-vapid-keys

    The **public** key is safe to share. The **private** key is a secret.
    Notifications work without this; they just stay inside the site.

**F. Vercel environment variables**

11. In Vercel → your project → **Settings → Environment Variables**, add these
    for **Production** (see `.env.example`):

    | Variable | Value | Secret? |
    | --- | --- | --- |
    | `SITE_PASSWORD`, `SESSION_SECRET` | keep as they are | yes |
    | `NEXT_PUBLIC_SUPABASE_URL` | Project URL, e.g. `https://bjyaldzhqrfhyyzhxjab.supabase.co` | no |
    | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key `sb_publishable_…` | no |
    | `SAIHAJ_EMAIL`, `DUMBO_EMAIL` | the two emails (must match the users from step 3 exactly) | no |
    | `SUPABASE_SECRET_KEY` | secret key `sb_secret_…` | **YES** |
    | `CRON_SECRET` | the random secret from step 9 | **YES** |
    | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | VAPID public key (optional) | no |
    | `VAPID_PRIVATE_KEY` | VAPID private key (optional) | **YES** |
    | `VAPID_SUBJECT` | `mailto:you@example.com` (optional) | no |

12. **Cron:** `vercel.json` already schedules `/api/cron/release-letters` daily at
    18:30 UTC (= 00:00 IST). Vercel sends `CRON_SECRET` automatically. The
    **Hobby** plan allows daily crons, which is all this needs. Letters are
    readable on time even if the job is late (the database decides); the job
    only sends the "new letter" notification and awards time-based keepsakes.
13. **Redeploy** (Deployments → ··· → Redeploy). Environment variable changes
    only take effect on a new deployment.
14. Open the site, sign in with **your own** email and password. In
    **Settings** (`/settings`) turn on notifications if you set up push.

**G. Local development with Supabase (optional)**

Copy `.env.example` to `.env` and fill the same values. Run `npm run dev`.

### How to manage monthsary letters

Letters belong to calendar monthsaries counted from 1 July 2026 (a month that is
shorter clamps to its last day). Only Saihaj (the owner) sees **Write a letter**
on `/monthsary`. Each letter is a **draft** (visible only to you) until you
**publish** it. Dumbo can read a letter only when it is both published **and**
past its unlock time (00:00 IST on the monthsary, server time). Locked and
draft content is never sent to her browser. You can edit a letter until she
opens it. Write ahead as far as you like.

### Two-account end-to-end checklist

Use two browsers (or one normal, one private window). **A** = Saihaj, **D** = Dumbo.

- [ ] Both sign in with their own accounts; the old shared password is refused.
- [ ] A signed-out visit to any page goes to the lock screen.
- [ ] A writes a monthsary draft: D sees nothing. A publishes a future letter: D still sees it locked, with no text. A publishes a letter whose date has passed: D can open it.
- [ ] D replies to a letter, adds a photo; A sees it without refreshing (realtime).
- [ ] A posts a diary day with a photo and a voice note; D sees it after publish only. A's unpublished draft is invisible to D.
- [ ] A sends a tap: D sees the heart and a notification; with push enabled the phone buzzes once (not twice).
- [ ] Same Sky: A shares a place; D accepts a stargazing invitation; both see the shared sky and wishes.
- [ ] Restoration: A starts one; D sees only the invitation. A submits answers; D cannot see them. D submits; both reveal together.
- [ ] Characters: each dresses their own bear; the other sees it; a locked item cannot be chosen; the room saves for both; two simultaneous saves never lose a change silently.
- [ ] Keepsakes appear once each, and each of you is notified once.
- [ ] Settings: switching a category off stops those notifications.
- [ ] Sign out; go Back: nothing private shows. Install to the home screen on a phone.
- [ ] The original pages (story, December, gallery, letters) are unchanged.

### Tests

    npm test          # unit tests (no setup needed)
    npm run test:db   # applies all migrations to a throw-away local Postgres and
                      # checks the security rules (needs PostgreSQL server binaries)
    bash scripts/smoke-legacy-bypass.sh   # proves the old cookie fails in Supabase mode

`test:db` runs against plain Postgres with a stand-in for Supabase's `auth`,
`storage` and `realtime` schemas. It proves the Row Level Security rules,
atomic operations and concurrency behaviour. **It is not a test of Supabase
itself, the real login flow, realtime delivery, storage, push delivery, or the
deployed site.** Test those with the checklist above.

### Notes for a production build

`next build` downloads Google Fonts. In a network-restricted environment it
fails for that reason only. Your Vercel build has internet access and is
unaffected. Typography is unchanged: the fonts are not removed or swapped.

## 13. Limitations (please read)

- **Sessions are cookies, not accounts.** There's one password, one shared
  secret. Clearing browser data or rotating `SESSION_SECRET` signs everyone
  out. Sessions last 30 days.
- **Rate limiting is per server instance.** On serverless (Vercel) each
  instance has its own memory, so a distributed attacker could evade the
  8-attempts-per-15-min brake. It's a speed bump, not a vault — use a long
  password.
- **localStorage is device-specific.** Bucket-list ticks and custom items
  she adds are saved in *her* browser only — never synced to you, never
  sent to the server, and lost if she clears site data. Auth never uses
  localStorage.
- **Static files in `public/`** (photos) are served without auth checks if
  someone already knows the exact URL.
- **Shared world: what is not covered.** Deleting a diary post leaves the other
  person's reply photos in storage (orphaned, still private). A fulfilled wish
  does not create a memory automatically. Restored memories flagged for the
  timeline appear in "A Little More of Us" and the archive, not inside the
  original story timeline. Uploads show per-file status, not byte-level progress.
  The installed app caches nothing, so it does not work offline by design.
- **Honesty by design:** nothing claims opened letters or added items are
  encrypted or private beyond the site's password gate.

## 14. Test on a mobile phone

**Same Wi-Fi, local dev server:**

```bash
npm run dev -- -H
```

Find your machine's LAN IP (`ipconfig` on Windows, `ifconfig`/`ip addr` on
macOS/Linux), then on the phone visit `http://<that-ip>:3000`.

**Or after deploying:** just open the Vercel URL on her phone — that's the
real experience, including touch gestures in the gallery lightbox and the
mobile nav sheet.

---

## Project structure

```
app/
  page.tsx             Protected homepage (re-verifies the session)
  welcome/             Lock screen
  api/auth/            Login + logout route handlers
  layout.tsx           Fonts, generic metadata (no private details)
  globals.css          Tailwind v4 theme: burgundy/rose/cream palette
components/
  world/               Intro, nav, ambient background, shell, footer, back-to-top
  sections/            Hero, timeline, gallery, letters, reasons, songs,
                       bucket list, final letter, future plans
  ui/                  Reveal-on-scroll, section headings
lib/
  auth/                Session signing (Web Crypto), rate limiting, env checks
  content/             ← ALL personal content lives here
middleware.ts          Server-side gate in front of every route
public/photos/         Placeholder art — replace with your photos
```

## Security notes

- Password verified server-side with a constant-time comparison; the secret
  never reaches the browser bundle.
- Sessions are HMAC-SHA256-signed, HTTP-only, `SameSite=Lax`, `Secure` in
  production, expiring after 30 days — verified in **middleware** *and*
  again in the page itself (defense in depth).
- Login is rate-limited (8 attempts / 15 min / IP) with `Retry-After`.
- Security headers on every response: CSP, HSTS, `X-Frame-Options: DENY`,
  `nosniff`, referrer policy, permissions policy.
- No private data in metadata/OG tags; `noindex` is set.

Made with love, for my Dumbo ♡
