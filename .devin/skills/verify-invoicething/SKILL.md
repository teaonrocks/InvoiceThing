---
name: verify-invoicething
description: Launch Pare Invoice (the InvoiceThing web app) in isolation, drive it in a real browser as a signed-in user, and capture proof. Use after changing anything under src/ or convex/, when asked to verify, test, or screenshot the app, or to reproduce a UI bug in invoices, clients, receipts, PDFs, or settings.
---

# Verify Pare Invoice

Pare Invoice is a TanStack Start web app with a Convex backend and Clerk login. One script launches all three, signs in a test user, and drives a headless Chrome.

Run every command from the repository root:

```bash
V=.devin/skills/verify-invoicething/scripts/control.mjs
```

## Launch

```bash
pnpm install --frozen-lockfile   # once per checkout
$V start                         # add --empty to skip the seed data
```

`Ready: http://localhost:<port>` means the test user is signed in, the dashboard has rendered, and the seed is loaded. The app hot-reloads changes in `src/`, and Convex pushes changes in `convex/`.

Each run has its own:

- **Convex**: a local deployment with its own database. It never reads the checkout's `CONVEX_DEPLOYMENT`, so it cannot reach the shared one.
- **Clerk**: a separate keyless Clerk instance, created on first use and cached in `~/.cache/verify-invoicething/clerk.json`. The project's own Clerk keys and users are not used.
- **Browser and ports**: a new Chrome profile and free ports. PostHog is turned off.

There is one run per checkout. Different worktrees can run side by side. `start` refuses to start a second run in the same checkout.

It needs Node 22 or later, npm, Chrome or Chromium (set `VERIFY_CHROME` if it is not on the `PATH`), and internet access for Clerk. The first run also downloads Playwright and the Convex backend.

## Doctor

```bash
$V doctor
```

This changes nothing. It checks that the processes are ours, the commit is the one that was started, Convex is local and its last push succeeded, and the test user is still signed in. Run it before driving, and whenever something looks wrong. If any line says `FAIL`, run `$V stop` and `$V start`.

## Drive

Open [`features/README.md`](features/README.md), find the files that match the change, and run their journeys. For a change they do not cover, write a new journey in the same form:

```bash
$V reseed
$V drive invoices/open <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("cell", { name: "#INV-1002" }).click();
await expect(page.getByRole("dialog")).toContainText("SEO audit");
await shot("preview");
JS
```

The script is the body of an async function. It can use:

| Name                   | Purpose                                                        |
| ---------------------- | -------------------------------------------------------------- |
| `page`, `context`      | The signed-in Playwright page and its context                  |
| `expect`               | Playwright's assertions, which wait up to 15 seconds           |
| `goto(path, heading)`  | Opens a page and waits for its main heading                    |
| `shot(label)`          | Saves a screenshot and an accessibility snapshot               |
| `await db(table)`      | Reads the rows of a table, such as `invoices` or `clients`     |
| `await addYear()`      | Adds a full year of invoices for Wrapped, and returns the year |
| `await makeNew()`      | Empties the account, as if the user has just signed up         |
| `await makeOld()`      | Removes the invoice design, as if saved before designs existed |
| `await save(download)` | Saves a downloaded file with the evidence and returns its path |
| `log(...values)`       | Adds a line to the log                                         |

Other commands:

- `$V reseed` empties the database, except for the test user, and restores the seed.
- `$V db <table>` prints a table as JSON lines.

### Mobile WebKit

`$V drive --webkit <feature>/<step>` runs a script in Playwright's WebKit as an emulated iPhone with touch, signed in as the same test user. The first run downloads WebKit. On Linux it needs system libraries. If they are missing, Playwright prints the command that installs them. To use another build or a launcher script, set `VERIFY_WEBKIT` to its path.

Report these results as WebKit emulation, never as Safari or iPhone results. See [Limits](#limits).

### Run the written journeys

```bash
.devin/skills/verify-invoicething/scripts/journeys.mjs invoice-editor/number invoice-management
```

This reseeds and drives each matching journey in `features/`, and exits with an error if any fails. Name a feature or one step. `.github/workflows/browser.yml` runs the invoice, Wrapped and analytics journeys this way on every pull request, so a journey added to those files runs there too. Its evidence and server logs are in the run's `browser-evidence` artifact.

Chrome journeys time out after two minutes. WebKit journeys have four minutes to cover all phone sizes.

## Evidence

Each `drive` saves to `/tmp/verify-invoicething/evidence/<run>/<feature>/<step>/`, and prints the path:

- `script.js`, the exact steps
- `log.txt`, with the result, browser alerts, and console errors
- `final.png` and `final.aria.txt`, or `failure.*` when it fails
- anything from `shot` and `save`

A proof must:

- Use the path a user takes. Do not call Convex functions or set app state to reach a result.
- Show the action and the result, not only the final screen.
- Confirm what was saved with `db`, or by loading the page again.
- Look at the screenshots. A passing assertion does not prove the layout is right.

Running the same step again replaces its evidence. Everything is in the system's temporary folder, so copy what must last.

## Cleanup

```bash
$V stop
```

This stops only the processes that `start` created, deletes the test user, and removes the run's database, logs, and browser profile. Evidence and the caches stay. Always run it, including after a failed start.

## Limits

- **Login is not covered.** The project's Clerk instance offers only Google, which cannot be automated. The verification instance rejects the app's Clerk SDK version on its sign-in form. `start` therefore signs in with a Clerk Agent Task. The session and its tokens are real, but the sign-in and sign-up forms are never submitted.
- **WebKit is not Safari.** `--webkit` has no on-screen keyboard, browser toolbars, safe areas, or iOS zoom and scrolling. A short viewport only approximates an open keyboard. On an iPhone the keyboard covers the page without shrinking the layout viewport. Check those on a real device or an iOS Simulator.
- **Clerk settings can differ.** The verification instance has its own `convex` token template. A change to the project's own Clerk settings is not tested.
- **This is the development build.** Vercel routing, caching headers, and the production bundle need `pnpm build` or a preview deployment.
- **Clerk limits new instances.** `start` retries for 90 seconds. If it still reports `too_many_requests`, wait a minute and try again. Do not delete the cached instance.
