# Dashboard

The dashboard shows a signed-in user what they are owed, what is overdue, and their latest invoices.

## Sub-features

- `dashboard-totals` shows outstanding, overdue, and average amounts.
- `dashboard-recent` lists the five latest invoices and opens a preview of each.
- `dashboard-nav` reaches every main page from the top bar.
- `dashboard-search` finds invoices, clients, and pages from anywhere.

## How to get to it (user POV)

- Sign in. The dashboard is the first page.
- Choose `Dashboard` or the logo in the top bar.
- On a phone, choose `Dashboard` in the bottom bar.

## Driving it with control.mjs

Preconditions: the seed data is unchanged.

- **Totals and preview.** Open the dashboard and choose the newest invoice. The totals match the seed table, and a dialog shows the invoice's line item.

```bash
$V drive dashboard/overview <<'JS'
await goto("/dashboard", "Dashboard");
const main = page.getByRole("main");
await expect(main.getByText("$9,490.00")).toBeVisible();
await expect(main.getByText("4 unpaid invoices")).toBeVisible();
await expect(main.getByText("$4,100.00")).toBeVisible();
await expect(main.getByText("$2,365.00")).toBeVisible();
await shot("totals");
await main.getByRole("button", { name: /INV-1007/ }).click();
await expect(page.getByRole("dialog")).toContainText("Consultation session");
JS
```

- **Navigation.** Choose each link in the top bar. Each page shows its own heading.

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

- **Search.** Press Ctrl+K, search for an invoice number, then its amount, and press Enter. The invoice opens. Search is empty when opened again, and Escape returns focus to its button.

```bash
$V drive dashboard/search <<'JS'
await goto("/dashboard", "Dashboard");
const input = page.getByPlaceholder("Search invoices, clients, and pages");
await page.keyboard.press("Control+k");
await input.fill("1002");
await expect(page.getByRole("option")).toHaveCount(1);
await input.fill("$4,500.00");
await expect(page.getByRole("option")).toHaveCount(1);
await expect(page.getByRole("option", { name: /INV-1002/ })).toHaveAttribute("aria-selected", "true");
await shot("results");
await page.keyboard.press("Enter");
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await expect(page.getByRole("main")).toContainText("INV-1002");
const button = page.getByRole("button", { name: "Search or jump to" });
await button.click();
await expect(input).toHaveValue("");
await page.keyboard.press("Escape");
await expect(button).toBeFocused();
JS
```

## Gotchas

- The outstanding total covers sent and overdue invoices, so it includes the overdue total next to it.
- Drafts count towards neither the outstanding total nor the average.
- The chart loads after the totals, so wait for it before taking a screenshot of it.
