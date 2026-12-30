# Convex migrations

One-off data migrations, and seed scripts for local development.

## Backfill claim summaries

Each invoice stores a summary of its claims: `claimsCount`, `claimsTotal` and `claimsMissingReceipt`. Invoices last saved before those fields existed have no summary, so the invoice list reads their claims instead. Amounts are correct before the backfill, but the list still fails near 4,000 invoices without a summary.

Run the backfill once on each deployment, after deploying the functions:

```bash
npx convex run migrations/backfillClaimSummaries:backfillClaimSummaries         # development
npx convex run --prod migrations/backfillClaimSummaries:backfillClaimSummaries  # production
```

The command returns after the first batch of 100 invoices. If it prints `"isDone": false`, the other batches run in the background, each one scheduled by the one before. The last batch logs `Claim summary backfill finished. Invoices updated: <count>`. Look for it in `npx convex logs`, or in the dashboard's logs.

You can run it again at any time. It skips invoices that have a summary, so a run that stopped partway continues with the ones left, and a second full run logs `Invoices updated: 0`. People can keep using the app while it runs.

If a batch fails because it reads too much data, run it again with smaller batches by adding `'{"batchSize":10}'` to the command.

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

`migrations/seedWrappedYear:seedWrappedYear` takes the same `clerkId`. It adds 14 invoices to last year and 3 to the year before, so every Wrapped slide has something to show. It adds them again each time it runs.
