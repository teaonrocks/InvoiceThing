# Convex migrations

One-off data migrations, and seed scripts for local development.

## Backfill claim summaries

Each invoice stores a summary of its claims: `claimsCount`, `claimsTotal` and `claimsMissingReceipt`. Invoices last saved before those fields existed have no summary, so the invoice list reads their claims instead. That gives the right amounts, but the list fails for an account with about 4,000 or more invoices without a summary, or fewer if they have many claims.

Release in this order, on each deployment:

1. Deploy the Convex functions. The web app that is already live keeps working, because `invoices.getByUser` still returns what it expects.
2. Run the backfill:

   ```bash
   npx convex run migrations/backfillClaimSummaries:backfillClaimSummaries         # development
   npx convex run --prod migrations/backfillClaimSummaries:backfillClaimSummaries  # production
   ```

3. Confirm that it finished, as described below.
4. Deploy the web app.

**Confirm that it finished.** The command returns after the first batch. If it prints `"isDone": true`, everything is done. If it prints `"isDone": false`, the other batches run in the background, each one scheduled by the one before. Watch the logs, with `--prod` for production:

```bash
npx convex logs --prod --history 100
```

The last batch logs `Claim summary backfill finished. Invoices updated: <count>`. That line appears only when every invoice has a summary. If a batch fails, the logs show its error and the line never appears. To check again later, run the backfill once more and wait for `Invoices updated: 0`.

You can run it again at any time. It skips invoices that have a summary, so a run that stopped partway continues with the ones left. People can keep using the app while it runs.

A batch covers up to 100 invoices, and ends early after about 1,000 claims to stay within Convex's read limits. If a batch still fails because it reads too much data, add `'{"batchSize":1}'` to the command to give each invoice its own transaction.

## Seed mock dashboard data

Creates sample clients, invoices, and line items for the signed-in user so the dashboard charts and stats have something to display.

**Prerequisites**

1. Convex dev server running (`npx convex dev`)
2. You have signed into the app at least once (so your Clerk user exists in Convex)

**Find your Clerk user ID**

From the Clerk dashboard, or run in the browser console while signed in:

```js
await window.Clerk?.user?.id
```

**Run the seed**

```bash
npx convex run migrations/seedMockDashboardData:seedMockDashboardData \
  '{"clerkId":"user_REPLACE_ME"}'
```

Re-run safely if data already exists (returns skipped):

```bash
npx convex run migrations/seedMockDashboardData:seedMockDashboardData \
  '{"clerkId":"user_REPLACE_ME","force":true}'
```

Or use the npm script (set `CLERK_ID` first):

```bash
CLERK_ID=user_REPLACE_ME pnpm seed:mock
```

### What gets created

- **2 clients:** Northwind Design Co., Acme Studio
- **7 invoices:** mix of paid, sent, overdue, and draft statuses
- **Line items** for each invoice
- **Settings** updated so the next invoice number starts at `INV-1008`

Issue dates are spread across the last ~7 weeks so the revenue chart populates.

## Seed a full year for Wrapped

`migrations/seedWrappedYear:seedWrappedYear` takes the same `clerkId`. It adds 14 invoices two years ago and 3 the year before that. This keeps both years clear of dashboard samples, even in January. It adds them again each time it runs.
