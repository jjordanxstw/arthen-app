# SETUP — from zero to live

Click-by-click. No prior Cloudflare/Neon/LINE knowledge assumed. Do the
sections in order; each produces values you will paste into `.env`,
`wrangler.toml`, or `wrangler secret put`. The checklist table at the end
tracks every value.

Accounts you will create, in order: **GitHub → Cloudflare (Paid) → Neon →
LINE Developers → Resend → Sentry**. You also need your domain registered
(anywhere) and moved onto Cloudflare DNS in §9.

---

## §1 Local development

1. Install Node ≥ 22 (nodejs.org), pnpm 9 (`corepack enable` or
   `npm i -g pnpm@9`), Docker Desktop, and Git.
2. Clone the repo, then:

   ```bash
   pnpm install
   pnpm run setup     # .env from template, Postgres on :5439, migrate, seed
   pnpm dev
   ```
3. Open http://localhost:3000 (shop), http://localhost:5173 (admin — sign in
   with the `ADMIN_EMAIL`/`ADMIN_INITIAL_PASSWORD` from `.env`), and
   http://localhost:8787/v1/health?db=1 (should say `"db":"connected"`).

Everything below is for production.

## §2 Cloudflare account (Workers Paid)

1. Sign up at dash.cloudflare.com.
2. Left sidebar → **Compute (Workers)** → **Plans** → subscribe to
   **Workers Paid ($5/mo)** — needed for cron triggers + Hyperdrive.
3. Note your **Account ID**: any Workers page shows it in the right sidebar
   (or Dashboard → Workers & Pages → Overview, right column). You will use it
   as `CLOUDFLARE_ACCOUNT_ID` (CI) and `R2_ACCOUNT_ID`.
4. Create a deploy token for CI: **My Profile (top-right) → API Tokens →
   Create Token → "Edit Cloudflare Workers" template**. Scope it to your
   account. Copy the token → this is `CLOUDFLARE_API_TOKEN` for GitHub.

## §3 KV namespace (rate limiting)

1. Dashboard → **Storage & Databases → KV** → **Create a namespace**.
2. Name it `arthen-kv`. Copy the **Namespace ID**.
3. Paste it into `apps/api/wrangler.toml` under
   `[[env.production.kv_namespaces]]` as `REPLACE_KV_NAMESPACE_ID`.

## §4 R2 buckets + API token (media, slips, backups)

Two buckets, on purpose. An R2 custom domain serves **every key in its
bucket**, so anything private must live in a bucket that has no domain:

| Bucket          | Contents                             | Exposure                            |
| --------------- | ------------------------------------ | ----------------------------------- |
| `brand-assets`  | `products/` `content/` `media/`      | public via `cdn.REPLACE_DOMAIN.com` |
| `brand-private` | `proofs/` (payment slips) `backups/` | none — read only through the API    |

1. Dashboard → **R2 Object Storage** → **Create bucket** → name
   `brand-assets`, location **APAC**. Create.
2. Public access for media: open the bucket → **Settings → Public access →
   Custom Domains → Connect Domain** → `cdn.REPLACE_DOMAIN.com` (your zone
   must be on Cloudflare first — do §9, come back). This URL is
   `CDN_BASE_URL` / `NEXT_PUBLIC_CDN_BASE_URL`.
   Then zone → **Speed → Optimization → Image Optimization**: enable
   **Image Transformations** for the zone so `/cdn-cgi/image/...` resizing
   works on the CDN host.
   Leave **Public Development URL** (`r2.dev`) **disabled** — it bypasses
   your zone, so no WAF rule can reach it.
   2b. **Create a second bucket** → `brand-private`, location **APAC**. Do
   **not** enable public access and do **not** connect a custom domain.
   Slips and nightly backups go here; admins read slips through the
   authenticated API, never a public URL.
   Customers upload slips straight from the browser with a presigned PUT, so
   this bucket needs its own CORS policy (a new bucket has none): open it →
   **Settings → CORS Policy → Add** with origins `https://REPLACE_DOMAIN.com`
   and `https://www.REPLACE_DOMAIN.com`, method `PUT`, header `content-type`,
   expose `ETag`, max age `3600`. Without it every slip upload fails with a
   CORS error in the browser. (`brand-assets` needs the same plus `GET`,
   `HEAD` and the admin origin — it serves media and takes admin uploads.)
3. S3 credentials for presigned uploads: R2 overview page → **Manage R2 API
   Tokens** (right side) → **Create API Token** → Permissions **Object Read &
   Write**, scope: `brand-assets` **and** `brand-private`. Create, then copy:
   - Access Key ID → `R2_ACCESS_KEY_ID`
   - Secret Access Key → `R2_SECRET_ACCESS_KEY`
   - (Account ID from §2 → `R2_ACCOUNT_ID`)

## §5 Neon Postgres (Singapore)

1. Sign up at neon.tech → **New Project** → name `arthen`, Postgres **17**,
   region **AWS ap-southeast-1 (Singapore)**.
2. Project **Dashboard → Connect** panel: with **Connection pooling ON**,
   copy the string (`...-pooler.ap-southeast-1.aws.neon.tech...`) → this goes
   into **Hyperdrive** (§6).
3. Toggle **Connection pooling OFF** and copy the direct string → this is
   `DATABASE_URL_PROD` (migrations need a direct connection; put it in `.env`
   and in GitHub secrets).

## §6 Hyperdrive

1. Dashboard → **Storage & Databases → Hyperdrive** → **Create configuration**.
2. Name `arthen-db`, paste the **pooled** Neon string from §5.2. Create.
3. Copy the **Configuration ID** → `apps/api/wrangler.toml` →
   `[[env.production.hyperdrive]]` → `REPLACE_HYPERDRIVE_ID`.
4. **Turn the SQL cache off** — required, not a preference:

   ```bash
   cd apps/api && pnpm exec wrangler hyperdrive update <config-id> --caching-disabled
   ```

   Hyperdrive caches read results for 60s by default. The admin writes and then
   rereads, so that cache hands back the row as it was and the save looks lost —
   a switch flicks back, a settings field reverts. It buys little here: the
   storefront's own revalidate windows (`apps/storefront/src/lib/api.ts`) already
   absorb the public reads that would repeat. Re-run this whenever the
   configuration is recreated; `wrangler hyperdrive get <config-id>` should
   report `"caching": { "disabled": true }`.

## §7 LINE Official Account + Messaging API

1. Create a LINE Official Account at manager.line.biz (Create account →
   follow the prompts).
2. Go to developers.line.biz → Console → **Create a new provider** (your
   brand name) → **Create a Messaging API channel** and link it to the OA
   (newer flow: LINE Official Account Manager → Settings → Messaging API →
   Enable, which creates the channel for you).
3. In the channel's **Messaging API** tab:
   - **Channel access token** → Issue → `LINE_CHANNEL_ACCESS_TOKEN`
   - **Basic settings** tab → **Channel secret** → `LINE_CHANNEL_SECRET`
4. **Finding your own userId** (`LINE_ADMIN_USER_ID`) — it is NOT your LINE
   display ID. Easiest reliable way, no extra tools:
   1. In the channel's **Messaging API** tab, set the **Webhook URL** to
      `https://api.REPLACE_DOMAIN.com/v1/webhooks/line-debug` — or, before
      first deploy, use a temporary https://webhook.site URL.
   2. Enable **Use webhook**.
   3. From your personal LINE app, add your OA as a friend (QR code is on the
      Messaging API tab) and send it any message.
   4. Open the webhook inspector (webhook.site or `wrangler tail`): the JSON
      body contains `"source":{"userId":"U4af4980629…"}`. That `U…` string is
      your userId.
   5. Remove the temporary webhook URL and disable "Use webhook" — this
      platform only pushes messages; it does not consume LINE webhooks.

## §8 Resend (email)

1. Sign up at resend.com → **Domains → Add Domain** → `REPLACE_DOMAIN.com`.
2. Resend shows **three DNS records** — add them in Cloudflare (zone → DNS):
   1. TXT `send` (SPF) — value shown by Resend
   2. TXT `resend._domainkey` (DKIM) — value shown by Resend
   3. MX `send` → `feedback-smtp.<region>.amazonses.com`, priority 10
      Wait for "Verified" (minutes).
3. **API Keys → Create API Key** (Full access, or Sending only) →
   `RESEND_API_KEY`. Set `RESEND_FROM=orders@REPLACE_DOMAIN.com`.

## §9 Domain + DNS

1. Cloudflare Dashboard → **Add a domain** → enter `REPLACE_DOMAIN.com` →
   choose the Free plan → Cloudflare shows two nameservers.
2. At your registrar, replace the nameservers with those two. Wait until the
   zone shows **Active**.
3. No manual A/CNAME records needed for the apps — Workers **custom domains**
   (already declared in each `wrangler.toml`) create their own records on
   first deploy. Only `cdn.` (§4.2) and Resend's records (§8.2) are manual.

## §10 Replace every REPLACE_*

Search the repo for `REPLACE_` and substitute:

| File                            | Placeholder                          | Value from  |
| ------------------------------- | ------------------------------------ | ----------- |
| `apps/api/wrangler.toml`        | `REPLACE_DOMAIN.com` (routes + vars) | your domain |
| `apps/api/wrangler.toml`        | `REPLACE_HYPERDRIVE_ID`              | §6.3        |
| `apps/api/wrangler.toml`        | `REPLACE_KV_NAMESPACE_ID`            | §3.2        |
| `apps/storefront/wrangler.toml` | `REPLACE_DOMAIN.com`                 | your domain |
| `apps/admin/wrangler.toml`      | `REPLACE_DOMAIN.com`                 | your domain |
| `apps/admin/public/_headers`    | `REPLACE_DOMAIN.com` (CSP origins)   | your domain |

## §11 Worker secrets

Secrets never go in `wrangler.toml`. From `apps/api/`:

```bash
pnpm exec wrangler secret put BETTER_AUTH_SECRET --env production   # openssl rand -base64 32
pnpm exec wrangler secret put PROMPTPAY_ID --env production          # 0066XXXXXXXXX
pnpm exec wrangler secret put PROMPTPAY_ACCOUNT_NAME --env production
pnpm exec wrangler secret put R2_ACCOUNT_ID --env production
pnpm exec wrangler secret put R2_ACCESS_KEY_ID --env production
pnpm exec wrangler secret put R2_SECRET_ACCESS_KEY --env production
pnpm exec wrangler secret put LINE_CHANNEL_ACCESS_TOKEN --env production
pnpm exec wrangler secret put LINE_CHANNEL_SECRET --env production
pnpm exec wrangler secret put LINE_ADMIN_USER_ID --env production
pnpm exec wrangler secret put RESEND_API_KEY --env production
pnpm exec wrangler secret put RESEND_FROM --env production
pnpm exec wrangler secret put SENTRY_DSN --env production            # §15, optional now
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env production  # §14, REQUIRED in prod
```

GitHub repo → Settings → **Secrets and variables → Actions**:

- Secrets: `CLOUDFLARE_API_TOKEN` (§2.4), `CLOUDFLARE_ACCOUNT_ID` (§2.3),
  `DATABASE_URL_PROD` (§5.3)
- Variables: `NEXT_PUBLIC_API_URL=https://api.REPLACE_DOMAIN.com`,
  `NEXT_PUBLIC_CDN_BASE_URL=https://cdn.REPLACE_DOMAIN.com`,
  `VITE_API_URL=https://api.REPLACE_DOMAIN.com`,
  `STOREFRONT_URL=https://REPLACE_DOMAIN.com`

## §12 First deploy + production data

```bash
pnpm db:migrate:prod                       # schema + SQL functions on Neon
node scripts/upload-media.mjs              # placeholder media → R2 (needs R2_* in .env)
# One-time production seed (uses ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD from .env):
#   ⚠ destructive — only for FIRST-TIME setup on an empty database
DATABASE_URL="<neon pooled string>" SEED_CONFIRM=yes pnpm db:seed
git push origin main                       # CI deploys api → storefront → admin
```

Or deploy manually the first time: `pnpm deploy` from the repo root (needs
`wrangler login` or `CLOUDFLARE_API_TOKEN` in the environment).

Verify: `curl 'https://api.REPLACE_DOMAIN.com/v1/health?db=1'` →
`{"ok":true,"db":"connected"}`, open the storefront and the admin, sign in,
and change the owner password.

## §13a PromptPay privacy — read before going live

Scanning your QR shows customers the **registered account name and a masked
proxy number** — that is PromptPay working as designed (it's how they verify
they're paying you). To keep personal data out of it:

- Use a **dedicated business SIM**, not your personal number, or
- Register **juristic PromptPay** on your company's 13-digit tax ID at your
  bank — customers then see the shop's legal name and no phone number at all.
  The platform already supports 13-digit IDs (`PROMPTPAY_ID` in §11).
- **Never** use a personal national ID as the PromptPay proxy.

## §14 Cloudflare Turnstile (optional, recommended before a hyped drop)

Anti-bot on checkout: stops scripted "awaiting payment" spam from holding
quota. Off by default; two values switch it on.

1. Dashboard → **Turnstile → Add widget** → hostname `REPLACE_DOMAIN.com`,
   mode **Managed**. Copy the **Site Key** and **Secret Key**.
2. Secret: `cd apps/api && pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env production`
3. Site key (build-time, public): GitHub → Settings → Actions → Variables →
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (the deploy workflow already passes it to
   the storefront build).
4. Redeploy. The checkout page now renders the challenge and the API refuses
   checkouts without a passed token. Remove both values to switch it off.

## §15 Sentry (error tracking)

1. Sign up at sentry.io → Create project → Platform "Cloudflare Workers"
   (one project is fine for all three apps at this size).
2. Project → **Settings → SDK setup → Client Keys (DSN)** → copy the DSN.
3. `wrangler secret put SENTRY_DSN --env production` (api). For the deploy
   workflow, also add repo variable `SENTRY_DSN` if you want it in the
   frontends. Empty DSN disables Sentry — local dev needs nothing.

---

## Final checklist — every variable and where it came from

| Value                                                                   | Source                                   | ✔   |
| ----------------------------------------------------------------------- | ---------------------------------------- | --- |
| `DATABASE_URL`                                                          | local default (docker :5439)             | ☐   |
| `DATABASE_URL_PROD`                                                     | Neon direct string — §5.3                | ☐   |
| `BETTER_AUTH_SECRET`                                                    | `openssl rand -base64 32` — §11          | ☐   |
| `BETTER_AUTH_URL`                                                       | `https://api.<domain>` (wrangler var)    | ☐   |
| `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD`                                | you — used by seed §12                   | ☐   |
| `PROMPTPAY_ID`                                                          | your bank's PromptPay registration — §11 | ☐   |
| `PROMPTPAY_ACCOUNT_NAME`                                                | as your bank displays it — §11           | ☐   |
| `R2_ACCOUNT_ID`                                                         | Cloudflare account ID — §2.3             | ☐   |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`                             | R2 API token — §4.3                      | ☐   |
| `R2_BUCKET`                                                             | `brand-assets` — §4.1                    | ☐   |
| `CDN_BASE_URL` / `NEXT_PUBLIC_CDN_BASE_URL`                             | R2 custom domain — §4.2                  | ☐   |
| KV namespace id                                                         | §3.2 → wrangler.toml                     | ☐   |
| Hyperdrive id                                                           | §6.3 → wrangler.toml                     | ☐   |
| `LINE_CHANNEL_ACCESS_TOKEN`                                             | Messaging API tab — §7.3                 | ☐   |
| `LINE_CHANNEL_SECRET`                                                   | Basic settings tab — §7.3                | ☐   |
| `LINE_ADMIN_USER_ID`                                                    | webhook capture — §7.4                   | ☐   |
| `RESEND_API_KEY` / `RESEND_FROM`                                        | Resend — §8                              | ☐   |
| `TURNSTILE_SECRET_KEY` / `NEXT_PUBLIC_TURNSTILE_SITE_KEY`               | Turnstile widget — §14 (optional)        | ☐   |
| `SENTRY_DSN`                                                            | Sentry client keys — §15                 | ☐   |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`                        | §2 → GitHub secrets                      | ☐   |
| `STOREFRONT_URL` / `ADMIN_URL` / `NEXT_PUBLIC_API_URL` / `VITE_API_URL` | your domains — §10/§11                   | ☐   |
| `RESERVATION_TTL_MINUTES` / `MANUAL_ORDER_TTL_HOURS`                    | default 30 min / 24 h (wrangler vars)    | ☐   |

Setup done? Before announcing the first drop, run the
**[PRE-LAUNCH.md](PRE-LAUNCH.md)** checklist — admin lockdown, Turnstile,
PromptPay identity hygiene, and a 20-minute rehearsal drill.
