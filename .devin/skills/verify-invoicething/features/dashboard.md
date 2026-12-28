# Dashboard

The dashboard shows a signed-in user what they are owed, what is overdue, and their latest invoices.

## Sub-features

- `dashboard-totals` shows outstanding, overdue, and average amounts.
- `dashboard-recent` lists the five latest invoices and opens a preview of each.
- `dashboard-nav` reaches every main page from the sidebar.

## How to get to it (user POV)

- Sign in. The dashboard is the first page.
- Choose `Dashboard` or the logo in the sidebar.
- On a phone, choose `Home` in the bottom bar.

## Driving it with control.mjs

Preconditions: the seed data is unchanged.

- **Totals and preview.** Open the dashboard and choose the newest invoice. The totals match the seed table, and a dialog shows the invoice's line item.

```bash
$V drive dashboard/overview <<'JS'
await goto("/dashboard", "Dashboard");
const main = page.getByRole("main");
await expect(main.getByText("$5,390.00")).toBeVisible();
await expect(main.getByText("2 sent invoices")).toBeVisible();
await expect(main.getByText("$4,100.00")).toBeVisible();
await expect(main.getByText("$2,365.00")).toBeVisible();
await shot("totals");
await main.getByRole("button", { name: /INV-1007/ }).click();
await expect(page.getByRole("dialog")).toContainText("Consultation session");
JS
```

- **Navigation.** Choose each sidebar link. Each page shows its own heading.

```bash
$V drive dashboard/navigation <<'JS'
await goto("/dashboard", "Dashboard");
for (const name of ["Clients", "Invoices", "Calendar", "Settings", "Dashboard"]) {
	await page.getByRole("link", { name, exact: true }).click();
	await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
	log("reached", name, page.url());
}
JS
```

## Gotchas

- Drafts count towards neither the outstanding total nor the average.
- The chart loads after the totals, so wait for it before taking a screenshot of it.
