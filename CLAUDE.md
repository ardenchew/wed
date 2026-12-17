# Wed Project Notes

## Working in a worktree

Run every command from the worktree directory, not the repo root. The dev server serves the files of
the folder it starts in, and a worktree without its own `node_modules` silently falls back to the
root's packages.

```bash
cp .env.example .env   # .env.example is tracked, so every worktree already has it
npm install
npm run dev            # http://localhost:5173/
```

Without `.env`, `VITE_CLOUDINARY_CLOUD_NAME` is unset in dev and Cloudinary images won't load
(`cloudinaryUrl` returns the bare public id). Production builds read it, the API URL and the Google
Maps key and map ID from the tracked `.env.production`, so `npm run deploy` works from any worktree.
The Maps key is public by design and restricted to the site's domains; without it the Travel map
silently disappears. To see the map in dev, copy its two lines from `.env.production` into `.env`.

## Secrets

Everything prefixed `VITE_` is inlined into the public JS bundle. Never put a secret in a `VITE_`
variable, and never copy a real `.env` into `.env.example` — that file is committed to a public repo.

## API and database

The API (sign-in, guest profiles, events, RSVPs, admin) is a Cloudflare Worker (`worker/`, config in
`wrangler.jsonc`) using the `wed` D1 database, which holds guests, passwords, events and RSVPs.
Events are no longer in the code: `src/config/events.ts` only holds the venue time zone, and pages
get events from the API (guests only ever receive the ones they're invited to). Run it with
the `wed-api` launch config (`npm run api:dev`), which applies `migrations/` to a local database
under `.wrangler/` — no Cloudflare login needed. Sign-in doesn't work without it. Seeded test
logins (local only) are in `migrations/0003_guests.sql`; Emily and Arden are admins.

Never run `npm run api:migrate`, `npm run api:deploy`, or any `wrangler ... --remote` command
without asking: they change the real database or the live API.

When a change needs both a new API and a new site, they deploy in this order: `npm run api:migrate`,
then `npm run api:deploy`, then `npm run deploy`. The live site calls the live API, so a site that
goes out first breaks for guests until the API catches up.
