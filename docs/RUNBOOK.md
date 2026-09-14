# RUNBOOK — for 2 a.m.

Every procedure assumes only this file, a terminal, and the repo. Commands
run from the repo root unless noted. `<POOLED>` = the Neon pooled connection
string (SETUP.md §5.2), `<DIRECT>` = the direct one (§5.3).

## Site down

1. Scope it: `curl -s https://api.REPLACE_DOMAIN.com/v1/health`
   - `{"ok":true,"db":"connected"}` → API+DB fine; problem is a frontend.
     Check the storefront URL directly, then
     `cd apps/storefront && pnpm exec wrangler tail --env production`.
   - `{"ok":false,"db":"error"}` → database: Neon status page
     (neonstatus.com), then Neon console → project → is compute suspended or
     at connection limit? Hyperdrive config still pointing at the right
     branch?
   - No response at all → Cloudflare: cloudflarestatus.com, then
     `cd apps/api && pnpm exec wrangler tail --env production` while hitting
     the URL.
2. Recent deploy suspect? Roll back (DEPLOY.md → Rollback).
3. Nothing obvious → check Sentry for a new exception spike; the first stack
   trace usually names the culprit.

## Homepage gate hurting conversion

The full-viewport gate (with its pixel room behind the panel) is a brand
statement, not a funnel step. If analytics show homepage bounce above ~60%
after a drop announcement, turn it off — no deploy needed:

1. Admin → Homepage → the **Gate (intro panel)** section → toggle **Inactive**
   (or Edit → set Effect to "None (static panel)" to keep the panel but drop
   the room behind it).
2. The storefront reflects it on the next request.

Data-saver visitors never get the room at all, reduced-motion visitors get one
still of it, and weak mobile hardware freezes to that same still
automatically. The shop link inside the gate panel is always visible without
scrolling.

Which room the gate opens on is a code change, not an admin one — see the gate
section of `docs/UI-HANDOFF.md`. The default room (the temple, like the
atelier) draws the menu's frame itself, so with the effect set to "None" — or
for data-saver visitors — the panel's own bordered box is what shows; that is
expected.

## Customer paid but order shows unpaid

Usually: they transferred but never uploaded the slip, or uploaded to an
expired order.

1. Admin → Orders → search the order number.
   - Status `payment_submitted` → it IS in the review queue; approve it.
   - Status `pending_payment` → ask the customer for the slip image on LINE;
     you can extend their window by rejecting nothing — the reservation
     expiry is `orders.expires_at`. To extend manually:
     ```bash
     psql "<POOLED>" -c "UPDATE orders SET expires_at = now() + interval '24 hours' WHERE order_number = 'PO-XXXXXX-XXXX' AND status = 'pending_payment';"
     psql "<POOLED>" -c "UPDATE reservations SET expires_at = now() + interval '24 hours' WHERE order_id = (SELECT id FROM orders WHERE order_number = 'PO-XXXXXX-XXXX') AND released = false;"
     ```
   - Status `expired` but the money is real → re-create their order: ask them
     to order again (quota was released back, so it will succeed), then
     approve against the existing transfer; or treat it as an over-transfer
     refund if the size is gone.
2. Verify the transfer amount matches `total_minor / 100` exactly before
   approving — partial transfers get rejected with a reason, which emails
   them a fresh upload link.

## QR not scannable

1. Confirm the payload renders: open `/pay/<orderNumber>` yourself — the QR
   is generated client-side from `payment.qrPayload`.
2. `qrPayload` null? The order is past `expires_at` or already settled — the
   page will say so. That is correct behaviour, not a bug.
3. Scannable but the bank rejects it → almost always a malformed
   `PROMPTPAY_ID` secret. It must be `0066` + your number without the leading
   zero (e.g. `0812345678` → `0066812345678`). Fix:
   `cd apps/api && pnpm exec wrangler secret put PROMPTPAY_ID --env production`.
   Verify with your own banking app immediately.
4. The amount is also printed under the QR — customers can always transfer
   manually to the account name shown.

## Inventory discrepancy (claimed/stock looks wrong)

The movements ledger is the truth; counters are its sum plus starting level.

```bash
# What does the ledger say this variant's claimed should be?
psql "<POOLED>" -c "
SELECT v.sku, v.claimed, v.quota,
       COALESCE(SUM(m.delta) FILTER (WHERE m.mode = 'quota'), 0) AS ledger_delta
FROM variants v LEFT JOIN inventory_movements m ON m.variant_id = v.id
GROUP BY v.id ORDER BY v.sku;"
```

1. Counter ≠ ledger → find when: `SELECT * FROM inventory_movements WHERE
   variant_id = '<id>' ORDER BY created_at DESC LIMIT 30;` and cross-check
   with `admin_actions` for manual edits.
2. Correct it through **Admin → Inventory → Adjust** (reason `adjust`, with a
   note) — never raw SQL on `variants` — so the fix itself is in the ledger.
3. Recurring drift = a code path mutating counters outside the SQL functions.
   That is a bug; grep for `SET claimed` / `SET reserved` outside
   `migrations/0001` and `repo/`.

## Restore from backup

Nightly gzip JSON dumps: R2 bucket `brand-private` (never publicly served),
key `backups/YYYY-MM-DD.json.gz` (03:00 ICT). The cron keeps 30 days and
deletes older dumps. Restore into a FRESH database and swap, never over live:

```bash
# 1. Fetch (Cloudflare dash → R2 → brand-private → backups → download, or:)
pnpm exec wrangler r2 object get brand-private/backups/2026-08-24.json.gz --file backup.json.gz --remote
gunzip backup.json.gz

# 2. New Neon branch (console → Branches → New branch, EMPTY/schema-only) →
#    copy its DIRECT string, then apply schema:
DATABASE_URL_PROD="<new-branch-direct>" pnpm db:migrate:prod

# 3. Load the data (script reads backup.json, inserts in FK-safe order):
DATABASE_URL="<new-branch-direct>" pnpm --filter @arthen/db exec tsx -e "
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
const dump = JSON.parse(readFileSync('../../backup.json','utf8'));
const sql = postgres(process.env.DATABASE_URL);
for (const [table, rows] of Object.entries(dump.tables)) {
  for (const row of rows) await sql\`INSERT INTO \${sql(table)} \${sql(row)}\`;
  console.log(table, rows.length);
}
await sql.end();"

# 4. Point Hyperdrive at the restored branch: dash → Hyperdrive → arthen-db →
#    edit connection string (use the branch's POOLED string). Takes effect in
#    seconds. Verify /v1/health + spot-check orders in admin.
```

## Quota being held hostage (checkout spam / inventory-hold attack)

Symptom: sizes show sold out on the storefront but Admin → Orders is full of
`Awaiting payment` orders that never pay.

Built-in limits already bounding this: ≤10 units/order, ≤3 open unpaid orders
per email/phone, 5 checkouts per 10 min per IP. Escalation, in order:

1. **Shorten the hold window**: `cd apps/api && pnpm exec wrangler secret put
   RESERVATION_TTL_HOURS --env production` → e.g. `2`. New orders now expire
   in 2 h; the cron frees quota every 5 minutes.
2. **Expire the attacker's existing holds now** (they keep their original TTL):
   ```bash
   psql "<POOLED>" -c "UPDATE orders SET expires_at = now() WHERE status = 'pending_payment' AND email LIKE '%suspicious%';"
   psql "<POOLED>" -c "UPDATE reservations SET expires_at = now() WHERE released = false AND order_id IN (SELECT id FROM orders WHERE status = 'pending_payment' AND email LIKE '%suspicious%');"
   ```
   The next cron pass (≤5 min) releases them, or cancel individually in
   Admin → Orders (also returns quota immediately).
3. **Turn on Turnstile** (SETUP.md §14) — blocks scripted checkouts outright.
4. Cloudflare zone → Security → WAF rate-limiting rules on
   `api.<domain>/v1/checkout` for network-level throttling beyond the app.

## Close the pre-order early

Admin → Products → Varuna Pants → set **Pre-order closes** to a past time →
Save. Checkout now returns `SELLING_CLOSED`; the PDP shows "Pre-order is
closed"; existing unpaid orders keep their payment window. (To also stop new
*views*, unpublish instead — but closed-with-visible-page reads better.)

## Issue a refund

Money moves by bank transfer (there is no gateway to reverse):

1. Transfer the amount back to the customer's account (verify the account
   name matches the payer on their slip).
2. Admin → Orders → the order → transition **Refunded** (legal from
   `confirmed`/`in_production`). This releases the pre-order claim back to
   quota and marks the payment refunded — the ledger gets a `cancel` row.
3. The audit log records who did it; add an internal note with the transfer
   reference.

## Both admins locked out

Password reset email flow is deliberately not enabled, so recovery is by
database access (Neon credentials are the real root):

```bash
# Creates a fresh owner login against production:
DATABASE_URL="<POOLED>" node scripts/create-admin.mjs you@example.com "a-new-strong-pass" owner
```

Sign in, then delete/repair the stuck accounts in the `user` table if needed
(`psql "<POOLED>" -c "DELETE FROM \"user\" WHERE email = '...'"`) — sessions
die with their user. If you suspect compromise rather than amnesia, also
rotate `BETTER_AUTH_SECRET` (DEPLOY.md → Rotating a secret) to invalidate
every session at once.

## Lost the authenticator phone (2FA reset)

TOTP is mandatory for admins in production. First try a **backup code** on the
login screen — that is what they are for. If those are gone too, the other
admin (or anyone with the Neon credentials) clears the enrolment; the next
sign-in walks through setup again:

```bash
psql "<POOLED>" -c "DELETE FROM two_factor WHERE user_id = (SELECT id FROM \"user\" WHERE email = 'them@example.com')"
psql "<POOLED>" -c "UPDATE \"user\" SET two_factor_enabled = false WHERE email = 'them@example.com'"
```

If the phone was lost rather than replaced, also rotate `BETTER_AUTH_SECRET`
(DEPLOY.md → Rotating a secret) so any session on that device dies.

## Useful one-liners

```bash
cd apps/api && pnpm exec wrangler tail --env production        # live API logs
psql "<POOLED>" -c "SELECT status, count(*) FROM orders GROUP BY 1;"
psql "<POOLED>" -c "SELECT sku, quota, claimed, stock, reserved FROM variants;"
curl -s https://api.REPLACE_DOMAIN.com/v1/health
```
