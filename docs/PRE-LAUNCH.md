# PRE-LAUNCH — security & readiness checklist

Do this once, in order, in the days before your first drop. Everything here is
configuration or rehearsal — no code. Budget ~1 hour total. The two items
marked **REQUIRED** are the difference between "solid" and "ready for a
100K-follower drop"; the rest is cheap insurance.

Context for each item lives in the linked docs; this page is just the list.

---

## 1 · Lock the admin down — REQUIRED

The admin login is the crown jewels. Two steps:

- [ ] **Change the seeded owner password.** Sign in at
      `https://admin.yourdomain.com` with `ADMIN_EMAIL` /
      `ADMIN_INITIAL_PASSWORD`, then set a long, unique password from a
      password manager. If you ever shared the initial one, rotate it now.
- [ ] **Put Cloudflare Access in front of the admin.** Dashboard →
      **Zero Trust → Access → Applications → Add an application** →
      Self-hosted → domain `admin.yourdomain.com` → policy *Allow* → Include →
      Emails → your email(s). Choose One-time PIN (or Google) as the login
      method. Free for small teams, ~5 minutes.
      Result: even a phished admin password alone gets an attacker nothing —
      they hit Cloudflare's gate before the app exists.

## 2 · Turn on Turnstile (anti-bot checkout) — REQUIRED

Built in, off by default. At 100K followers you will see scripted checkouts;
this is the layer that stops them (the in-app caps only slow them down).

- [ ] Dashboard → **Turnstile → Add widget** → hostname `yourdomain.com`,
      mode Managed → copy both keys.
- [ ] `cd apps/api && pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --env production`
- [ ] GitHub → repo → Settings → Actions → Variables →
      `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = the site key → push/redeploy.
- [ ] Verify: the checkout page shows the challenge, and an order still goes
      through. (Full steps: [SETUP.md](SETUP.md) §14.)

## 3 · PromptPay identity hygiene

Whatever you register is shown (name + masked proxy) in every customer's
banking app when they scan — that's the protocol, so choose what it reveals:

- [ ] `PROMPTPAY_ID` is a **dedicated business SIM** or, better, **juristic
      PromptPay on the company's 13-digit tax ID** (customers then see the
      shop's legal name and no phone number).
- [ ] It is **not** your personal number, and **never** a personal national ID.
- [ ] `PROMPTPAY_ACCOUNT_NAME` matches exactly what banking apps display —
      customers are told to compare it.
      (Background: [SETUP.md](SETUP.md) §13a.)

## 4 · The rehearsal drill (~20 minutes)

Do each of these once so the first time is not during the drop:

- [ ] **Scan the real QR with your real banking app.** Place a test order on
      production, scan, confirm your account name and the exact amount appear.
      Transfer ฿1 if you want the full loop, then cancel/refund the test order
      in admin.
- [ ] **Walk the money path end-to-end**: upload a slip → approve it in admin
      → confirm the customer status page flips to *Confirmed* → reject a slip
      on a second test order → confirm the rejection email link opens the pay
      page directly.
- [ ] **Restore a backup once.** Take yesterday's `backups/YYYY-MM-DD.json.gz`
      from R2 and restore it to a throwaway Neon branch following
      [RUNBOOK.md](RUNBOOK.md) → *Restore from backup*. Delete the branch
      after. If this works once calmly, it will work at 2 a.m.
- [ ] **Read the RUNBOOK's first three incidents** (site down · paid-but-unpaid
      · QR not scannable) so the playbook is familiar, not new.

## 5 · Zone-level backstops (5 minutes, optional but cheap)

App-level rate limits are abuse *protection*; the zone gives you a bigger
hammer if a drop gets ugly:

- [ ] Zone → **Security → WAF → Managed rules**: enable the Cloudflare
      Managed Ruleset (free tier is fine).
- [ ] Zone → **Security → WAF → Rate limiting rules**: add one rule,
      e.g. `(http.request.uri.path eq "/v1/checkout")` on host
      `api.yourdomain.com` → 10 requests / 1 minute per IP → Block. This
      backstops the KV limiter at the network edge.
- [ ] Know where **Under Attack Mode** lives (zone overview, one toggle) —
      you probably won't need it, but find the button before you do.

## 6 · Notifications & eyes-on for drop day

- [ ] Send yourself a test LINE push (place a test order — the "New order"
      message should arrive) and a test email (approve/reject a slip).
- [ ] `SENTRY_DSN` set and receiving events (throw a test error or check the
      project shows the deploy).
- [ ] During the drop window keep one terminal on
      `cd apps/api && pnpm exec wrangler tail --env production` and the admin
      dashboard open — *Slips to review* is your queue.

## 7 · Day-before sanity

- [ ] `curl 'https://api.yourdomain.com/v1/health?db=1'` → `{"ok":true,"db":"connected"}`
- [ ] Quotas per size are what you intend (Admin → Inventory), MOQ and
      pre-order close date are correct (Admin → Products).
- [ ] Policies read correctly (refund/minimum-quantity wording is a promise
      you're making — [RUNBOOK.md](RUNBOOK.md) covers honouring it).
- [ ] `RESERVATION_TTL_MINUTES` is where you want it (30 default; shorter =
      quota recycles faster during heavy demand). It is a var in
      `apps/api/wrangler.toml` under `[env.production.vars]`: change it there
      and push to main. Admin-created orders use `MANUAL_ORDER_TTL_HOURS` (24).

---

## Standing discipline (not one-time)

- **Verify every slip against your actual bank notification, not the image.**
  The image is customer-supplied; your bank app is the truth. Amount must
  match to the satang.
- Rotate any secret the moment you suspect exposure
  ([DEPLOY.md](DEPLOY.md) → *Rotating a secret*).
- Add a second admin only via `scripts/create-admin.mjs`, and remove people
  who leave (RUNBOOK → *locked out* section works in reverse too).

## Known accepted risks (so nothing here surprises you)

- Determined scalper rings with many devices + phone numbers can still hold
  *some* quota even with Turnstile; holds self-expire, and the RUNBOOK's
  *inventory-hold attack* playbook is the escalation path.
- Unknown product URLs return HTTP 200 with a `noindex` meta and a 404 page
  (Next 16 streaming behaviour) — cosmetic, crawler-safe.
- Presigned uploads don't enforce file size at the R2 layer; uploads are
  rate-limited and only admins ever view proof files.
- 2FA in the app itself was deliberately deferred (Better Auth supports it as
  an additive plugin later) — Cloudflare Access in §1 is the equivalent
  control at this team size.
