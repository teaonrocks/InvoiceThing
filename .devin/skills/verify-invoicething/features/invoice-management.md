# Manage invoices

The invoice list and invoice page let a user find an invoice, track its status, download it as a PDF, and delete it.

## Sub-features

- `invoice-filter` narrows the list by client.
- `invoice-preview` shows an invoice in a dialog.
- `invoice-status` changes one invoice's status, or several at once.
- `invoice-pdf` downloads one PDF, or several at once.
- `invoice-delete` removes one invoice, or several at once.
- `invoice-selection` keeps each tick with its invoice when the list changes.

## How to get to it (user POV)

- Choose `Invoices` in the top bar, or in the bottom bar on a phone.
- Choose a row to preview it, then `Open invoice`.
- Change status, download, or delete from the row, its menu, or the invoice page.
- Tick rows to use `Set status`, `Download PDFs`, and `Delete` above the table.
- Choose an invoice under `Recent invoices` on the dashboard.

## Driving it with control.mjs

Preconditions: the seed data is unchanged.

- **Filter and preview.** Filter for Acme and choose a row. Three rows remain, and the dialog shows both line items.

```bash
$V drive invoice-management/preview <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("textbox", { name: "Filter by client" }).fill("acme");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(3);
await page.getByRole("cell", { name: "#INV-1002" }).click();
const dialog = page.getByRole("dialog", { name: /INV-1002/ });
await expect(dialog).toContainText("Website copywriting");
await expect(dialog).toContainText("SEO audit");
await shot("preview");
await dialog.getByRole("link", { name: "Open invoice" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
JS
```

- **Tablet widths.** From 768 px to 1440 px the table never scrolls sideways, and each row's status and menu stay in view. At 768 px the issue date sits under the due date and can still be sorted.

```bash
$V drive invoice-management/tablet <<'JS'
await page.setViewportSize({ width: 768, height: 1024 });
await goto("/invoices", "Invoices");
const row = page.getByRole("row", { name: /INV-1005/ });
await expect(row).toBeVisible();
for (const width of [768, 900, 1023, 1024, 1440]) {
	await page.setViewportSize({ width, height: 1024 });
	const overflow = await page.locator('[data-slot="table-container"]').evaluate((el) => el.scrollWidth - el.clientWidth);
	expect(overflow).toBe(0);
	await expect(row.getByRole("combobox")).toBeInViewport({ ratio: 1 });
	await expect(row.getByRole("button", { name: /^Actions for/ })).toBeInViewport({ ratio: 1 });
	await shot(`w${width}`);
}
await page.setViewportSize({ width: 768, height: 1024 });
await page.getByRole("button", { name: "Issued" }).click();
await expect(page.getByRole("checkbox", { name: /^Select invoice/ }).first()).toHaveAccessibleName("Select invoice INV-1003");
await page.getByRole("textbox", { name: "Filter by client" }).fill("acme");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(3);
JS
```

- **Client names on a tablet.** Add clients with similar and very long names, a long invoice number, and a large total. Below 1024 px each full name and number shows without choosing anything, and the table still fits. Both headings sort from the keyboard. From 1024 px names stay on one line.

```bash
$V drive invoice-management/tablet-names <<'JS'
const names = [
	"Northwind Design Collective Singapore East",
	"Northwind Design Collective Singapore West",
	"Bartholomew Featherstonehaugh International Conservatory of Contemporary Music and Performing Arts",
	"Konzertveranstaltungsgesellschaftsverwaltung",
];
const numbers = ["INV-1008", "INV-1009", "FEST-2026-SUMMER-000123456789", "INV-1011"];
for (const [i, name] of names.entries()) {
	await goto("/invoices/new", "New invoice");
	await expect(page.getByLabel("Invoice number *")).not.toHaveValue("");
	await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
	await page.getByPlaceholder("Search clients").fill(name);
	await page.getByRole("button", { name: `Add "${name}"` }).click();
	const modal = page.getByRole("dialog", { name: "Add client" });
	await modal.getByLabel("Email").fill(`accounts${i}@a-long-client-domain.example`);
	await modal.getByRole("button", { name: "Add client" }).click();
	await expect(page.getByRole("combobox").filter({ hasText: name })).toBeVisible();
	await page.getByLabel("Invoice number *").fill(numbers[i]);
	await page.getByPlaceholder("Service or product description").fill("Festival production");
	await page.getByLabel("Rate").fill(i === 2 ? "1234567.89" : "150");
	await page.getByRole("button", { name: "Create invoice" }).click();
	await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}
await page.setViewportSize({ width: 768, height: 1024 });
await goto("/invoices", "Invoices");
for (const width of [768, 820, 900, 1023, 1024, 1440]) {
	await page.setViewportSize({ width, height: 1024 });
	if (width < 1024) expect(await page.locator('[data-slot="table-container"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
	for (const [i, name] of names.entries()) {
		const row = page.getByRole("row", { name: new RegExp(numbers[i]) });
		const text = row.getByText(name, { exact: true });
		await expect(text).toBeVisible();
		const size = await text.evaluate((el) => ({ hidden: el.scrollWidth - el.clientWidth, width: el.clientWidth, height: el.clientHeight }));
		if (width >= 1024) {
			expect(size.height).toBeLessThan(24);
		} else {
			expect(size.hidden).toBe(0);
			expect(size.width).toBeGreaterThan(160);
			const number = row.getByText(`#${numbers[i]}`, { exact: true }).filter({ visible: true });
			expect(await number.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
		}
		for (const control of [row.getByRole("combobox"), row.getByRole("button", { name: /^Actions for/ })]) {
			await control.scrollIntoViewIfNeeded();
			await expect(control).toBeInViewport({ ratio: 1 });
		}
	}
	await page.getByText("$1,234,567.89", { exact: true }).scrollIntoViewIfNeeded();
	await expect(page.getByText("$1,234,567.89", { exact: true })).toBeInViewport({ ratio: 1 });
	await shot(`w${width}`);
}
await page.setViewportSize({ width: 768, height: 1024 });
await page.getByRole("button", { name: "Invoice", exact: true }).focus();
await page.keyboard.press("Enter");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ }).first()).toHaveAccessibleName(`Select invoice ${numbers[2]}`);
await page.getByRole("button", { name: "Client", exact: true }).focus();
await page.keyboard.press("Enter");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ }).first()).toHaveAccessibleName("Select invoice INV-1006");
await page.getByRole("textbox", { name: "Filter by client" }).fill("singapore w");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(1);
await page.getByText(names[1], { exact: true }).click();
await expect(page.getByRole("dialog")).toContainText(names[1]);
JS
```

- **Long values on desktop.** Create an invoice with a long number, a long client name, and a total of $1,234,567.00. From 1024 px up the table never scrolls sideways and no cell spills over. At 1024 px every heading still sorts, and the row's status and menu still work.

```bash
$V drive invoice-management/desktop-long-values <<'JS'
const number = "INV-2026-INTERNATIONAL-000123";
const client = "Northwind International Touring Productions Ltd";
await goto("/invoices/new", "New invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByLabel("Invoice number *").fill(number);
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByPlaceholder("Search clients").fill(client);
await page.getByRole("button", { name: /^Add "/ }).click();
await page.getByRole("dialog", { name: "Add client" }).getByRole("button", { name: "Add client" }).click();
await page.getByPlaceholder("Service or product description").fill("World tour");
await page.getByLabel("Rate").fill("1234567");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: client, level: 1 })).toBeVisible();
await goto("/invoices", "Invoices");
const row = page.getByRole("row", { name: new RegExp(number) });
const status = row.getByRole("combobox", { name: "Invoice status" });
const actions = row.getByRole("button", { name: /^Actions for/ });
await expect(row).toContainText("$1,234,567.00");
for (const width of [1024, 1025, 1151, 1152, 1280, 1440, 1920]) {
	await page.setViewportSize({ width, height: 1024 });
	const overflow = await page.locator('[data-slot="table-container"]').evaluate((el) => el.scrollWidth - el.clientWidth);
	expect(overflow).toBe(0);
	for (const cell of await row.getByRole("cell").all()) {
		expect(await cell.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
	}
	await expect(status).toBeInViewport({ ratio: 1 });
	await expect(actions).toBeInViewport({ ratio: 1 });
	await shot(`w${width}`);
}
await page.setViewportSize({ width: 1024, height: 1024 });
const boxes = page.getByRole("checkbox", { name: /^Select invoice/ });
for (const [heading, first] of [["Invoice", "INV-1001"], ["Client", "INV-1006"], ["Issued", "INV-1003"], ["Due", "INV-1003"], ["Total", "INV-1007"]]) {
	await page.getByRole("button", { name: heading, exact: true }).click();
	await expect(boxes.first()).toHaveAccessibleName(`Select invoice ${first}`);
}
await page.getByRole("button", { name: "Total", exact: true }).click();
await expect(boxes.first()).toHaveAccessibleName(`Select invoice ${number}`);
await status.click();
await page.getByRole("option", { name: "Sent" }).click();
await expect(status).toHaveText("Sent");
await expect(status).toBeEnabled();
expect((await db("invoices")).find((i) => i.invoiceNumber === number).status).toBe("sent");
await actions.click();
await page.getByRole("menuitem", { name: "Open invoice" }).click();
await expect(page.getByRole("heading", { name: client, level: 1 })).toBeVisible();
JS
```

- **Change one status.** Mark `INV-1005` as paid from its row. The dashboard's outstanding total drops by $890.00.

```bash
$V drive invoice-management/status <<'JS'
await goto("/invoices", "Invoices");
const status = page.getByRole("row", { name: /INV-1005/ }).getByRole("combobox", { name: "Invoice status" });
await status.click();
await page.getByRole("option", { name: "Paid" }).click();
await expect(status).toHaveText("Paid");
await expect(status).toBeEnabled();
expect((await db("invoices")).find((i) => i.invoiceNumber === "INV-1005").status).toBe("paid");
await shot("list");
await goto("/dashboard", "Dashboard");
await expect(page.getByText("3 unpaid invoices", { exact: true })).toBeVisible();
await expect(page.getByRole("definition").filter({ hasText: "$8,600.00" })).toBeVisible();
JS
```

- **Change several.** Mark both overdue invoices as paid.

```bash
$V drive invoice-management/bulk-status <<'JS'
await goto("/invoices", "Invoices");
for (const number of ["INV-1003", "INV-1006"]) {
	await page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
}
await page.getByRole("button", { name: "Set status" }).click();
await page.getByRole("menuitem", { name: "Paid" }).click();
await expect(page.getByText("2 invoices marked as paid", { exact: true })).toBeVisible();
expect((await db("invoices")).filter((i) => i.status === "overdue")).toHaveLength(0);
JS
```

- **Download a PDF.** Download from the invoice page. The file is a PDF named after the invoice. Open the saved file and check its contents.

```bash
$V drive invoice-management/pdf <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1002/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Open invoice" }).click();
const download = page.waitForEvent("download", { timeout: 60_000 });
await page.getByRole("button", { name: "Download PDF" }).click();
const file = await save(await download);
const { readFileSync } = await import("node:fs");
const pdf = readFileSync(file);
expect(file).toContain("invoice-INV-1002.pdf");
expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
log("saved", file, pdf.length, "bytes");
JS
```

- **Delete.** Delete `INV-1007` from its page. The list has six rows, and its line item is gone too.

```bash
$V drive invoice-management/delete <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1007/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Open invoice" }).click();
await page.getByRole("button", { name: "Delete" }).click();
await page.getByRole("alertdialog", { name: "Delete invoice #INV-1007?" }).getByRole("button", { name: "Delete" }).click();
await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(6);
expect(await db("invoices")).toHaveLength(6);
expect((await db("lineItems")).some((l) => l.description === "Consultation session")).toBe(false);
JS
```

- **Nothing ticked after deleting several.** Delete `INV-1007` with its tick. No other row becomes ticked. Then tick `INV-1005`, mark it as draft, and delete it. Only that invoice changes.

```bash
$V drive invoice-management/selection-bulk <<'JS'
await goto("/invoices", "Invoices");
const ticked = page.getByRole("checkbox", { name: /^Select invoice/, checked: true });
const expectGone = (tab, number) => expect(tab.getByText(`#${number}`, { exact: true })).toHaveCount(0);
const expectNothingTicked = async () => {
	await expect(page.getByRole("checkbox", { name: "Select all", checked: false })).toBeVisible();
	await expect(ticked).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeHidden();
};
const tick = (number) => page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
const remove = async () => {
	await page.getByRole("button", { name: "Delete", exact: true }).click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
};
await tick("INV-1007");
await remove();
await expectGone(page, "INV-1007");
await expectNothingTicked();
await shot("nothing-ticked");
await tick("INV-1005");
await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
await page.getByRole("button", { name: "Set status" }).click();
await page.getByRole("menuitem", { name: "Draft" }).click();
await expect(page.getByRole("row", { name: /INV-1005/ }).getByRole("combobox")).toHaveText("Draft");
await expect(page.getByRole("button", { name: "Set status" })).toBeEnabled();
await expect(ticked).toHaveCount(1);
expect((await db("invoices")).filter((i) => i.status === "draft").map((i) => i.invoiceNumber)).toEqual(["INV-1005"]);
await remove();
await expectGone(page, "INV-1005");
await expectNothingTicked();
expect((await db("invoices")).map((i) => i.invoiceNumber).sort()).toEqual(["INV-1001", "INV-1002", "INV-1003", "INV-1004", "INV-1006"]);
JS
```

- **Keep the right invoice ticked.** Tick `INV-1005`, then delete one invoice from its menu and another in a second tab. Sort and filter the list. Only `INV-1005` is ever ticked, and it is not counted while the filter hides it. Deleting `INV-1002` under the filter keeps `INV-1005` and clears every tick.

```bash
$V drive invoice-management/selection-rows <<'JS'
await goto("/invoices", "Invoices");
const ticked = page.getByRole("checkbox", { name: /^Select invoice/, checked: true });
const expectGone = (tab, number) => expect(tab.getByText(`#${number}`, { exact: true })).toHaveCount(0);
const expectNothingTicked = async () => {
	await expect(page.getByRole("checkbox", { name: "Select all", checked: false })).toBeVisible();
	await expect(ticked).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeHidden();
};
const expectOnly1005 = async () => {
	await expect(ticked).toHaveCount(1);
	await expect(ticked).toHaveAccessibleName("Select invoice INV-1005");
	await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
};
const deleteFromMenu = async (tab, number) => {
	await tab.getByRole("row", { name: new RegExp(number) }).getByRole("button").click();
	await tab.getByRole("menuitem", { name: "Delete" }).click();
	await tab.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
	await expectGone(tab, number);
};
await page.getByRole("checkbox", { name: "Select invoice INV-1005" }).click();
await deleteFromMenu(page, "INV-1007");
await expectOnly1005();
const other = await context.newPage();
await other.goto(page.url());
await deleteFromMenu(other, "INV-1006");
await other.close();
await expectGone(page, "INV-1006");
await expectOnly1005();
await shot("after-deletes");
await page.getByRole("button", { name: "Total" }).click();
await expectOnly1005();
const filter = page.getByRole("main").getByRole("textbox");
await filter.fill("acme");
await expect(page.getByRole("row", { name: /INV-1002/ })).toBeVisible();
await expectNothingTicked();
await filter.fill("");
await expectOnly1005();
await filter.fill("acme");
await page.getByRole("checkbox", { name: "Select invoice INV-1002" }).click();
await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await expectGone(page, "INV-1002");
await filter.fill("");
await expect(page.getByRole("row", { name: /INV-1005/ })).toBeVisible();
await expectNothingTicked();
expect((await db("invoices")).map((i) => i.invoiceNumber).sort()).toEqual(["INV-1001", "INV-1003", "INV-1004", "INV-1005"]);
JS
```

## Gotchas

- Desktop and phone actions are both in the page, with one set hidden. Role locators skip the hidden set. CSS and text locators do not.
- Status changes show straight away, before they are saved. Wait for the control to be enabled again, then check the database.
- The first PDF takes longer because its code loads on demand.
- On a touch device the PDF opens the share menu instead of downloading. This browser has a mouse, so it always downloads.
- A closing dialog or an open menu hides the page from role locators, so a check that a row or tick is gone can pass too early. Check with text, or check something visible first.
