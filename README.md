# Emily & Arden

Wedding website for Emily & Arden. React 19 + TypeScript, built with Vite, images served from
Cloudinary, hosted on GitHub Pages at https://emilyandarden.com/ (the domain is registered with Cloudflare).

Guests, passwords, events and RSVPs live in a Cloudflare D1 database (`wed`) behind a small
Cloudflare Worker (`wed-api`, at https://wed-api.ardenchew.workers.dev). Emily and Arden manage
guests and events from the site's **Admin** page.

## Run locally

```bash
cp .env.example .env
npm install
npm run api:dev   # API + local database on http://localhost:8787 (no Cloudflare login needed)
npm run dev       # the site, in a second terminal
```

For photo uploads on the admin page, also `cp .dev.vars.example .dev.vars` and fill in the
Cloudinary API key and secret (see [Photo uploads](#photo-uploads)); `.dev.vars` is gitignored.
Everything else works without it.

Then open http://localhost:5173/. Sign-in needs the API running: the guest list and passwords
come from it. The local database is seeded with the original guests by `migrations/0003_guests.sql`
and the original five events by `migrations/0004_events.sql`.

## Deploy

**Site** (after merging to `main`; merging alone does not deploy):

```bash
npm run deploy
```

This builds the site and pushes `dist/` to the `gh-pages` branch, which GitHub Pages serves.
`public/CNAME` (`emilyandarden.com`) is copied into every build, so each deploy keeps the custom
domain set on the Pages site.

**API** (when `worker/`, `migrations/` or the shared `src/*/shared.ts` files changed — guest and
event edits made in the admin page need no deploy):

```bash
npx wrangler login     # once per machine
npm run api:migrate    # apply new files in migrations/ to the real database
npm run api:deploy
```

**API secrets** (once, and again only if a key is rotated). Photo uploads need the Cloudinary
API key and secret as Worker secrets; they are never in the repo, `wrangler.jsonc` or a `VITE_`
variable. In the Cloudinary console, open **Settings (gear icon) → API Keys** and copy the
**API Key** and **API Secret** of the `arden-wed` cloud, then:

```bash
npx wrangler secret put CLOUDINARY_API_KEY      # paste the API Key when asked
npx wrangler secret put CLOUDINARY_API_SECRET   # paste the API Secret when asked
```

`wrangler secret put` takes effect on the live Worker straight away. Without the secrets the
admin page still works; uploads just say they aren't set up and ids can still be typed.

When a change touches both, ship the API first: **`npm run api:migrate`, then `npm run api:deploy`,
then `npm run deploy`**. The site calls the live API, so a site that expects a new route or field
breaks for every guest until the API that serves it is out. (Moving events into the database was
such a change: the site reads them from `GET /events`, which only exists once 0004 is migrated and
the Worker deployed.)

## Custom domain (emilyandarden.com)

The site is served from the root of `emilyandarden.com` by GitHub Pages, so Vite's `base` is `/`.
The API stays at `wed-api.ardenchew.workers.dev`; it allows the origins listed in `SITE_ORIGINS`
in `wrangler.jsonc` (comma-separated), plus any `http://localhost` origin.

**DNS records** (Cloudflare dashboard → emilyandarden.com → DNS). Set every record to
**DNS only** (grey cloud), not proxied, so GitHub can issue the HTTPS certificate:

| Type  | Name  | Content               |
| ----- | ----- | --------------------- |
| A     | `@`   | `185.199.108.153`     |
| A     | `@`   | `185.199.109.153`     |
| A     | `@`   | `185.199.110.153`     |
| A     | `@`   | `185.199.111.153`     |
| AAAA  | `@`   | `2606:50c0:8000::153` |
| AAAA  | `@`   | `2606:50c0:8001::153` |
| AAAA  | `@`   | `2606:50c0:8002::153` |
| AAAA  | `@`   | `2606:50c0:8003::153` |
| CNAME | `www` | `ardenchew.github.io` |

**GitHub Pages** (repo → Settings → Pages): set **Custom domain** to `emilyandarden.com` and
save; once GitHub has issued the certificate, tick **Enforce HTTPS**. Verifying the domain under
your GitHub account's Settings → Pages is recommended, so no one else can claim it for their
Pages site. Once a custom domain is set, `ardenchew.github.io/wed/` redirects to it.

**Switch-over order:**

1. `npm run api:deploy`, so the API accepts the new origins.
2. Add the DNS records above and wait until they resolve (`dig emilyandarden.com +short`).
3. Set the custom domain in GitHub Pages.
4. Merge the custom-domain PR and `npm run deploy` (builds with base `/`). Do this right after
   step 3: until it is out, the domain serves the old build, whose assets point at `/wed/`.
5. Tick **Enforce HTTPS** once the certificate is issued.

## Scripts

| Script                | What it does                                                 |
| --------------------- | ------------------------------------------------------------ |
| `npm run dev`         | Site dev server with hot reload                              |
| `npm run api:dev`     | API with a local D1 database (applies migrations first)      |
| `npm run build`       | Type-check the site and Worker, build the site into `dist/`  |
| `npm run preview`     | Serve the built `dist/` locally                              |
| `npm run lint`        | ESLint, zero warnings allowed                                |
| `npm run deploy`      | Build and publish the site to GitHub Pages                   |
| `npm run api:migrate` | Apply D1 migrations to the real (remote) database            |
| `npm run api:deploy`  | Publish the API Worker                                       |

## Where things live

- `src/pages/` — Landing (sign-in), Home, Schedule, Admin, and a `/splash` preview page
- `src/config/` — nav items and the venue time zone (`events.ts`)
- `src/api/` — the API client (`client.ts`) and guest, event and admin calls (`guests.ts`,
  `events.ts`, `uploads.ts` for signed photo uploads)
- `src/guests/shared.ts`, `src/events/shared.ts`, `src/rsvp/shared.ts`, `src/uploads/shared.ts` — types and validation
  shared by the site and the Worker, so both always agree
- `src/context/EventsProvider.tsx` — loads the signed-in guest's invited events once for the
  Schedule (cached on the device so return visits render at once)
- `src/components/RsvpModal.tsx`, `RsvpStatusButton.tsx` — the RSVP modal and the status
  indicator on Home and Schedule; `src/context/RsvpProvider.tsx` loads RSVPs once and opens the
  modal from anywhere
- `src/components/AdminGuestDialog.tsx`, `AdminEventDialog.tsx` — the admin add / edit forms;
  `AdminPolaroids.tsx` is the guest dialog's polaroid list with photo uploads
- `worker/` — the API: `index.ts` (routes), `guests.ts` (guests + sign-in), `events.ts`, `rsvp.ts`,
  `admin.ts`, `uploads.ts` (Cloudinary upload signatures)
- `migrations/` — D1 schema, applied in order by Wrangler
- `src/utils/cloudinary.ts` — builds Cloudinary image URLs from public ids like `wed/home/...`
- `src/styles/index.css` — all styles

## Guests and admin

- Sign-in starts with a name. The site sends it to `POST /guests/lookup`, which matches it
  against first, last and nicknames (ignoring case, spacing and accents; word order doesn't
  matter; one typo forgiven in words of 5+ letters) and returns at most five names. At least one
  typed word must be a whole name ("Kwan", "emily k"), so short fragments like "a" or "em" return
  nothing and the guest list can't be read from it. Several matches show a "Which one are you?"
  list. The rules live in `src/guests/match.ts`.
- Every guest has a password; sign-in sends it to the API (HTTP Basic auth), which checks it
  against the `guests` table. The site keeps it in the browser's saved session for later calls.
- Guests marked `is_admin` (Emily and Arden) get an **Admin** item in the menu. The admin page
  lists every guest with their party and RSVP (answers, mobile, dietary restrictions), and lets you
  add, edit or remove guests — name, nickname, password, party, invitations, welcome message and
  polaroids (see [Photo uploads](#photo-uploads)). Removing a guest also deletes their RSVP. Admins can't be removed from the page; to
  make someone an admin, set `is_admin = 1` on their row in the D1 console.
- A **party** is everyone sharing a `party_id`; any member can RSVP for the others. In the admin
  form, tick everyone who belongs in a guest's party: the party becomes exactly that guest plus
  the people ticked. Ticking someone from another party moves them over (the form says so), and
  anyone left on their own is simply solo again.

## Photo uploads

- In the guest dialog, **+ Upload photos** (or dropping photos on the Polaroids section) adds a
  row per photo, up to 12 per guest; **Upload photo / Replace photo** on a row (or dropping a
  photo on it) fills that row. Each row shows a thumbnail, upload progress and any error, can be
  moved up or down (the first is the Home polaroid), and still takes a typed Cloudinary id.
  The page waits for uploads to finish before saving.
- Uploads are **signed**: the page asks `POST /admin/uploads/sign` (admins only; others get 403)
  for a signature, then sends the file straight to Cloudinary. The Worker chooses the public id
  (`wed/guests/<guest slug>/<date>_<random>`; `wed/guests/unsorted/…` for a new guest without a
  name yet), only allows JPEG, PNG, WebP and HEIC/HEIF, and has Cloudinary shrink anything larger
  than 2400px on the way in. Cloudinary rejects an upload whose parameters differ from the signed
  ones, and signatures expire after an hour. The page refuses files over 10 MB (the free-plan
  limit; `UPLOAD_MAX_BYTES` in `src/uploads/shared.ts`).
- The API secret exists only as a Worker secret (`.dev.vars` locally); the API key, though not
  secret by itself, is kept there too.
- Removing a photo from a guest (or the guest) doesn't delete it from Cloudinary; tidy up in the
  Cloudinary Media Library if needed.

## Events

- Events live in the `events` table: name, start and optional end time, location, description,
  attire, a Cloudinary image id and a map link. Admins add, edit and delete them in the **Events**
  section of the Admin page, including who's invited (the guest dialog can still set a guest's
  invitations too).
- Times are entered and shown in venue time (`America/Los_Angeles`) and stored in UTC; the
  conversion uses the time zone database, so PDT and PST are both right. An end time earlier than
  the start means the next day. Times that don't exist (the hour skipped in spring) are rejected.
- An event's slug comes from its name when it's created and never changes: invitations
  (`guest_events`) and answers (`event_rsvps`) key on it, with foreign keys to `events`.
- Deleting an event (after a confirm that shows the counts) also deletes its invitations and RSVP
  answers.
- Guests only ever receive the events they're invited to (`GET /events`, `GET /me`); the RSVP
  call also includes events their party members are invited to, so they can answer for them.

## RSVPs

- Each guest answers per event they're invited to. The modal defaults to one answer for all
  events, with an "Event by event" option.
- A phone number is required for every guest attending at least one event; dietary restrictions
  are optional (up to 200 characters).
- The API only lets a guest read or write their own party.

## Environment variables

| Variable                     | Purpose                                              |
| ---------------------------- | ---------------------------------------------------- |
| `VITE_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud for image URLs (public)             |
| `VITE_RSVP_API_URL`          | API Worker URL (`.env` for dev, `.env.production`)   |

`VITE_*` values are inlined into the public bundle, so they must never hold secrets.

The API Worker reads `SITE_ORIGINS` and `CLOUDINARY_CLOUD_NAME` from `vars` in `wrangler.jsonc`
(public), and `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` from Worker secrets (`.dev.vars`
locally, copied from `.dev.vars.example`).

## Security notes

- Passwords are stored in plain text so admins can read them back to guests. Anyone with access to
  the Cloudflare account can see them.
- The seed passwords in `migrations/0003_guests.sql` were already public (they used to ship in the
  JS bundle) — change them from the admin page before sharing the site.
- There's no rate limit on sign-in attempts, so short passwords could be guessed. Use passwords
  that aren't trivially guessable.
