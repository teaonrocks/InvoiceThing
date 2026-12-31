# Pare Invoice verification map

This directory is the maintained source for verifying what users can do in Pare Invoice. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Run everything from the repository root with `V=.devin/skills/verify-invoicething/scripts/control.mjs`.
- `$V start` has printed `Ready:` and `$V doctor` reports `ok` on every line.
- Run `$V reseed` before each journey. It empties the local database, except for the test user, and restores the seed.
- The seed has two clients, one settings record, and seven invoices. All amounts have no tax.

| Invoice  | Client               | Status  | Total     |
| -------- | -------------------- | ------- | --------- |
| INV-1001 | Northwind Design Co. | paid    | $3,200.00 |
| INV-1002 | Acme Studio          | sent    | $4,500.00 |
| INV-1003 | Northwind Design Co. | overdue | $2,800.00 |
| INV-1004 | Acme Studio          | paid    | $1,500.00 |
| INV-1005 | Northwind Design Co. | sent    | $890.00   |
| INV-1006 | Acme Studio          | overdue | $1,300.00 |
| INV-1007 | Northwind Design Co. | draft   | $500.00   |

Dates are relative to the day of seeding, so never assert a literal date.

## Driving conventions

- Each `$V drive <feature>/<step>` block is a complete journey. Run it as written.
- Prefer roles and accessible names. Use an `id` only where the label is not linked to its control.
- Wait with `expect`, never with a fixed sleep. Data arrives over a websocket after the page loads.
- Desktop is 1440 px wide. Below 768 px the app shows a different navigation, invoice list, and action bar. Start a mobile journey with `await page.setViewportSize({ width: 390, height: 844 })`. It applies to that journey only.

## Proof and skip reporting

- Assert the visible result, then confirm it with `db("<table>")` or by loading the page again.
- Call `shot("<label>")` after the action. The helper also captures the final state and any failure.
- Report the feature ID and entry point with every artifact.
- Report an unreachable path with the command you tried and the condition that was not met. Do not count it as verified through a different path.

## Feature entry contract

Each feature file has an H1, one paragraph, and exactly four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with control.mjs`, and `Gotchas`. Keep implementation details out.

## Features

Sweep in this order:

- [Dashboard](./dashboard.md) covers the totals, recent invoices, and navigation.
- [Clients](./clients.md) covers adding, editing, and deleting clients.
- [Create and edit an invoice](./invoice-editor.md) covers the invoice form, inline client creation, saved line items, and validation.
- [Manage invoices](./invoice-management.md) covers the list, status changes, PDFs, and deletion.
- [Receipts and expenses](./receipts.md) covers the mobile receipt form and receipt uploads.
- [Onboarding](./onboarding.md) covers what new and existing users see before their first page.
- [Settings](./settings.md) covers invoice defaults and how they reach new invoices.
- [Wrapped](./wrapped.md) covers the year in review, hiding amounts, and the image to share.
- [Analytics](./analytics.md) covers page views and errors sent to PostHog.

## Not mapped yet

- **Calendar** (`/calendar`) needs a Google account connected through Clerk. The test user has none, so only the `Connect Google Calendar` state can be reached.
- **Sign-in and sign-up forms** cannot be completed here. See the login notes in [`SKILL.md`](../SKILL.md).
- **Landing page** (`/`) redirects to the dashboard while signed in.
