# Dashboard

The dashboard shows a signed-in user what they are owed, what is overdue, and their latest invoices.

## Sub-features

- `dashboard-totals` shows outstanding, overdue, and total invoiced amounts. Each opens the matching invoices.
- `dashboard-follow-ups` lists invoices past their due date, longest overdue first, and marks them paid.
- `dashboard-outlook` shows what is due in the next 30 days and how old unpaid invoices are.
- `dashboard-invoiced` shows amounts by issue date for a chosen period.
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
await expect(main.getByRole("link", { name: /^Outstanding/ })).toContainText("$9,490.004 unpaid invoices");
await expect(main.getByRole("link", { name: /^Overdue/ })).toContainText("$4,100.00");
await expect(main.getByText("$2,365.00")).toBeVisible();
await shot("totals");
await main.getByRole("button", { name: /INV-1007/ }).click();
await expect(page.getByRole("dialog")).toContainText("Consultation session");
JS
```

- **Follow-ups and filtered lists.** Mark an overdue invoice as paid, then undo it. Each total opens the invoices behind it.

```bash
$V drive dashboard/follow-ups <<'JS'
await goto("/dashboard", "Dashboard");
const main = page.getByRole("main");
const markPaid = main.getByRole("button", { name: /Mark paid.*INV-1006/ });
const statusOf = async () => (await db("invoices")).find((invoice) => invoice.invoiceNumber === "INV-1006").status;
await expect(main.getByRole("button", { name: /days late/ }).first()).toContainText("INV-1003");
await markPaid.click();
await expect(markPaid).toHaveCount(0);
expect(await statusOf()).toBe("paid");
await page.getByRole("button", { name: "Undo" }).click();
await expect(markPaid).toBeVisible();
expect(await statusOf()).toBe("overdue");
for (const [name, status] of [["Outstanding", "outstanding"], ["Overdue", "overdue"], ["Total invoiced", "issued"]]) {
	await goto("/dashboard", "Dashboard");
	await main.getByRole("link", { name: new RegExp(`^${name}`) }).click();
	await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`status=${status}`));
}
JS
```

- **Period.** Choose another period, then custom dates. The amounts follow the period.

```bash
$V drive dashboard/period <<'JS'
await goto("/dashboard", "Dashboard");
const main = page.getByRole("main");
const choose = async (name) => {
	await main.getByRole("combobox", { name: "Period" }).click();
	await page.getByRole("option", { name }).click();
};
await choose("All time");
await expect(main.getByRole("img", { name: /Invoiced over time.*\$4,700.00 paid, \$9,490.00 unpaid/ })).toBeVisible();
await choose("Custom dates");
await main.getByRole("button", { name: /Change dates/ }).click();
await page.locator("[data-day]").first().click();
await page.keyboard.press("Escape");
await shot("custom");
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
- Nothing changes a sent invoice to overdue. One past its due date is in the follow-ups as `Marked sent`, but not in the overdue total.
- The chart loads after the totals, so wait for it before taking a screenshot of it.

- **Expand past due.** Include a late invoice still marked sent and exclude an upcoming one.

```bash
$V drive dashboard/expand-past-due <<'JS'
await goto("/invoices", "Invoices");
const setStatus = async (number, status) => {
	const row = page.getByRole("row", { name: new RegExp(number) });
	const select = row.getByRole("combobox", { name: "Invoice status" });
	await select.click();
	await page.getByRole("option", { name: status, exact: true }).click();
	await expect(select).toHaveText(status);
	await expect(select).toBeEnabled();
};
await setStatus("INV-1004", "Sent");
for (const number of ["INV-1001", "INV-1005", "INV-1007"]) {
	await setStatus(number, "Overdue");
}
await goto("/dashboard", "Dashboard");
const actions = page.getByRole("button", { name: /^Mark paid/ });
await expect(actions).toHaveCount(5);
await page.getByRole("button", { name: "View all 6" }).click();
await expect(actions).toHaveCount(6);
await expect(page.getByRole("button", { name: /Mark paid.*INV-1004/ })).toBeVisible();
await expect(page.getByRole("button", { name: /Mark paid.*INV-1002/ })).toHaveCount(0);
await shot("expanded");
await page.getByRole("button", { name: "Show fewer" }).click();
await expect(actions).toHaveCount(5);
JS
```
