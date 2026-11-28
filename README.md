# humannewell-site

humannewell.org — Astro static site + Cloudflare Pages Functions API backed by D1.

## Stack

- **Site:** Astro 7 (static output, `dist/`), Bricolage Grotesque + Hanken Grotesk, "Warm Civic Pop" colorway system (`src/design/tokens.ts`).
- **API:** Pages Functions in `functions/api/` — contact, newsletter (+confirm), intake, donate, stripe/webhook.
- **DB:** Cloudflare D1 (`humannewell-db`), schema in `migrations/`.
- **Tests:** Vitest (`pnpm test`) over functions + schemas + tokens.

## Scripts

| Command | Action |
| --- | --- |
| `pnpm install` | Install dependencies |
| `pnpm dev` | Astro dev server at localhost:4321 |
| `pnpm build` | Build static site to `dist/` |
| `pnpm preview` | Preview the built site |
| `pnpm test` | Vitest suite |
| `pnpm check` | `astro check` (types + diagnostics) |
| `npx wrangler pages dev dist` | Full-stack local preview (static + Functions + local D1) |

## Local development (full stack)

```sh
pnpm install
pnpm build
npx wrangler d1 execute humannewell-db --local --file migrations/0001_init.sql
npx wrangler d1 execute humannewell-db --local --file migrations/0002_rate_limits.sql
npx wrangler pages dev dist --d1 D1_DB
```

`wrangler pages dev` serves the built site plus the Functions at http://localhost:8788.
It picks the D1 binding up from `wrangler.toml` — do NOT pass `--d1 D1_DB` on the
command line, that creates a second, separate local database and the Functions will
find no tables. With no secrets set, Turnstile runs in dev-pass mode and `/api/donate`
returns the 503 `donations_disabled` envelope — both expected locally.

Smoke the endpoints:

```sh
curl -s -X POST http://localhost:8788/api/contact -H 'content-type: application/json' \
  -d '{"name":"Test","email":"t@example.com","message":"Hello from the smoke test."}'

curl -s -X POST http://localhost:8788/api/donate -H 'content-type: application/json' \
  -d '{"amountCents":2500,"mode":"one-time"}'
```

## Deploy

1. **Create the Pages project** (once): `npx wrangler pages project create humannewell-site` — production branch `main`, build `pnpm build`, output `dist`.
2. **Create the D1 database** (once): `npx wrangler d1 create humannewell-db`, then paste the returned UUID into `wrangler.toml` (`database_id`) — the placeholder is intentionally empty.
3. **Apply migrations** (remote): `npx wrangler d1 execute humannewell-db --remote --file migrations/0001_init.sql` and again for `0002_rate_limits.sql`. Re-run new migrations on each schema change.
4. **Deploy:** `npx wrangler pages deploy dist` (CI runs checks only — it does not deploy; deploys go through wrangler or the dashboard).
5. **Bind D1** if not already picked up from `wrangler.toml`: Pages project → Settings → Functions → D1 bindings → `D1_DB` → `humannewell-db`.

## Secrets (never in the repo)

Set via `npx wrangler pages secret put <NAME>` or the dashboard (Pages → Settings → Environment variables). Production and preview are set separately.

| Secret | Purpose |
| --- | --- |
| `TURNSTILE_SECRET` | Turnstile server key; unset = dev-pass mode (forms accept all tokens) |
| `NTFY_URL` | ntfy topic URL for contact/intake/newsletter pings; unset = notify no-ops |
| `STRIPE_SECRET_KEY` | `sk_live_...` / `sk_test_...`; unset = donations return 503 `donations_disabled` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` for the webhook below; unset = webhook returns 503 `donations_disabled` |
| `WELL_SMTP_USER` | login for the `well@humannewell.org` Mailcow mailbox (submission 587/STARTTLS); unset = newsletter confirm links go to ntfy only, no subscriber email |
| `WELL_SMTP_PASS` | password for the same mailbox; both must be set for subscriber confirm emails to send |

Public (non-secret) vars live in `wrangler.toml` `[vars]`: `TURNSTILE_SITE_KEY`, `STRIPE_PUBLISHABLE_KEY` — fill both after the resources exist.

## Security notes

- **CSP `script-src 'unsafe-inline'`:** Astro inlines hoisted module scripts on most
  built pages, so a `script-src 'self'`-only policy ships dead JS sitewide. For a
  fully static CF Pages site there is no per-request nonce/hash mechanism available
  through `_headers`, so `'unsafe-inline'` is the pragmatic tradeoff (with
  `frame-ancestors 'none'`, `object-src 'none'`, and a locked-down default-src still
  in force). `_headers` does not support directive-level comments, so the tradeoff
  is documented here instead.
- **Turnstile:** the widget renders on every form path (contact, newsletter standalone
  and footer, donate, intake) only when `PUBLIC_TURNSTILE_SITE_KEY` is set at build
  time; the server enforces verification only when `TURNSTILE_SECRET` is configured.
  Unset on both sides = clean dev experience, no verification.

## Stripe webhook

Dashboard → Developers → Webhooks → add endpoint:

- **URL:** `https://humannewell.org/api/stripe/webhook`
- **Events:** `checkout.session.completed`, `invoice.paid`

Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.

## Environment variables

| Name | Where | Required | Notes |
| --- | --- | --- | --- |
| `D1_DB` | binding (wrangler.toml) | yes | D1 database binding used by all Functions |
| `TURNSTILE_SITE_KEY` | wrangler.toml vars | for forms | public widget key |
| `STRIPE_PUBLISHABLE_KEY` | wrangler.toml vars | for donations | public key |
| `TURNSTILE_SECRET` | Pages secret | for forms | unset = dev-pass |
| `NTFY_URL` | Pages secret | optional | unset = notifications skipped |
| `STRIPE_SECRET_KEY` | Pages secret | for donations | unset = 503 disabled |
| `STRIPE_WEBHOOK_SECRET` | Pages secret | for webhooks | unset = 503 disabled |
| `WELL_SMTP_USER` / `WELL_SMTP_PASS` | Pages secrets | for newsletter email | Mailcow SMTP creds for `well@humannewell.org`; unset = confirm link goes to ntfy only |
| `SITE_ORIGIN` | wrangler.toml vars | yes | origin used to build newsletter confirm URLs |
| `SMTP_HOST` / `SMTP_PORT` | optional overrides | no | default `mail.jordannewell.com:587`; never put credentials here |

## Colorways

`src/design/tokens.ts` holds the approved sampled hexes (generated from brand PNGs via
`scripts/extract-colorways.py`). The `--cw-*` block in `src/styles/global.css` is
regenerated between `cw:generated:start/end` markers — don't hand-edit inside them.
