# DEPLOY

Production only — there is no staging (deliberate, see ARCHITECTURE.md).
The compensating controls are: everything verifies in CI before anything
ships, migrations rehearse on a Neon branch, and rollback is one command.

## Normal deploy

Push to `main`. `.github/workflows/deploy.yml` runs, in order:

install → lint → typecheck → test (unit + db + api against a Postgres 17
service) → **migrate prod** → deploy **api** → **storefront** → **admin** →
**health check** (fails the run if `/v1/health?db=1` is not `ok+connected`).

That order matters: the API must understand the new schema before the new
frontends ship, and frontends are backwards-compatible with the previous API
for the seconds between steps.

Manual equivalent (first deploy, or CI down):

```bash
pnpm db:migrate:prod
pnpm --filter @arthen/api deploy
pnpm --filter @arthen/storefront deploy
pnpm --filter @arthen/admin deploy
curl -s 'https://api.REPLACE_DOMAIN.com/v1/health?db=1'
```

## Pre-deploy checklist

- [ ] `pnpm typecheck && pnpm lint && pnpm test` green locally
- [ ] If the diff includes `packages/db/migrations/**`: rehearsed on a Neon
      branch (below) and the migration is **additive** (new tables/columns/
      defaults — never dropping or renaming something the live API reads)
- [ ] If env/bindings changed: secrets updated (`wrangler secret put`,
      SETUP.md §11) _before_ pushing
- [ ] `pnpm build && pnpm check:secrets` clean

## Safe production migration (Neon branch first)

1. Neon Console → your project → **Branches → Create branch** (from `main`,
   include data). Copy the branch's **direct** connection string.
2. Rehearse: `DATABASE_URL_PROD="<branch-string>" pnpm db:migrate:prod`
3. Sanity-check the branch (Neon SQL editor or `psql`): row counts, a
   `SELECT` through any rewritten view of the data.
4. Delete the branch, push to `main` — CI applies the same migration to real
   prod, then deploys.

Migrations are forward-only. To undo a bad _schema_ change, write a new
migration that reverses it — never edit an applied file (the ledger in
`drizzle.__drizzle_migrations` will disagree).

## Rollback (bad deploy, schema fine)

Workers keep previous versions. Fastest path, per app:

```bash
cd apps/api        # or apps/storefront / apps/admin
pnpm exec wrangler deployments list --env production
pnpm exec wrangler rollback --env production          # interactive pick
```

Or redeploy a known-good commit: `git checkout <sha> && pnpm deploy`.
Roll back the API last if frontends depend on its newer surface, first if the
API itself is the problem.

## Watching production

```bash
cd apps/api && pnpm exec wrangler tail --env production          # live logs
cd apps/storefront && pnpm exec wrangler tail --env production
```

Plus Sentry for exceptions and the Cloudflare dashboard (Workers →
observability) for invocation errors/latency. Cron runs appear in the api
tail — the expiry job logs only when it releases something.

## Rotating a secret

1. Create the new credential at the provider (new Resend key, new R2 token,
   `openssl rand -base64 32` for `BETTER_AUTH_SECRET`, …).
2. `cd apps/api && pnpm exec wrangler secret put <NAME> --env production`
   (takes effect on the currently deployed Worker within seconds — no
   redeploy needed).
3. Verify (health check, or the affected feature: send a test email, open a
   proof URL).
4. Revoke the old credential at the provider.
5. Note: rotating `BETTER_AUTH_SECRET` signs everyone out — do it in a quiet
   hour. Update GitHub secrets too if CI holds a copy
   (`DATABASE_URL_PROD`, `CLOUDFLARE_API_TOKEN`).
