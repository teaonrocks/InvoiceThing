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

Preconditions: the seed data is unchanged. Run `$V reseed` before each journey.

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
const outstanding = page.getByRole("link", { name: /^Outstanding/ });
await expect(outstanding).toContainText("3 unpaid invoices");
await expect(outstanding).toContainText("$8,600.00");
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

- **Nothing ticked after deleting several.** Delete `INV-1007` with its tick. No other row becomes ticked. Then tick `INV-1005`, mark it as draft, tick it again, and delete it. Only that invoice changes.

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
await expectNothingTicked();
await tick("INV-1005");
await expect(ticked).toHaveAccessibleName("Select invoice INV-1005");
expect((await db("invoices")).filter((i) => i.status === "draft").map((i) => i.invoiceNumber)).toEqual(["INV-1005"]);
await remove();
await expectGone(page, "INV-1005");
await expectNothingTicked();
expect((await db("invoices")).map((i) => i.invoiceNumber).sort()).toEqual(["INV-1001", "INV-1002", "INV-1003", "INV-1004", "INV-1006"]);
JS
```

- **Keep the right invoice ticked.** Tick `INV-1005`, then delete one invoice from its menu and another in a second tab. Sorting keeps the selection. Filtering clears it even after the filter is removed. Deleting `INV-1002` under the filter keeps `INV-1005` and clears every tick.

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
await expect(page.getByRole("row", { name: /INV-1005/ })).toBeVisible();
await expectNothingTicked();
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

- **Change several on a tablet.** At 768 px, tick `INV-1002` and `INV-1006`. Closing the menu with Escape changes nothing. Each of the four statuses reaches those two only, and lasts after a reload.

```bash
$V drive invoice-management/tablet-bulk-status <<'JS'
await page.setViewportSize({ width: 768, height: 1024 });
await goto("/invoices", "Invoices");
const picked = ["INV-1002", "INV-1006"];
const isPicked = (invoice) => picked.includes(invoice.invoiceNumber);
const before = await db("invoices");
const setStatus = page.getByRole("button", { name: "Set status" });
for (const number of picked) await page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
await setStatus.click();
await expect(page.getByRole("menuitem")).toHaveText(["Draft", "Sent", "Paid", "Overdue"]);
await shot("menu");
await page.keyboard.press("Escape");
await expect(setStatus).toBeVisible();
expect(await db("invoices")).toEqual(before);
for (const status of ["Draft", "Sent", "Paid", "Overdue"]) {
	if (status !== "Draft") {
		for (const number of picked) await page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
	}
	await setStatus.click();
	await page.getByRole("menuitem", { name: status }).click();
	await expect(page.getByText(`2 invoices marked as ${status.toLowerCase()}`, { exact: true })).toBeVisible();
	await expect(setStatus).toBeHidden();
	for (const number of picked) await expect(page.getByRole("row", { name: new RegExp(number) }).getByRole("combobox")).toHaveText(status);
	await expect(page.getByRole("checkbox", { name: /^Select invoice/, checked: true })).toHaveCount(0);
	const after = await db("invoices");
	expect(after.filter(isPicked).map((i) => i.status)).toEqual([status.toLowerCase(), status.toLowerCase()]);
	expect(after.filter((i) => !isPicked(i))).toEqual(before.filter((i) => !isPicked(i)));
}
await shot("changed");
await page.reload();
for (const { invoiceNumber, status } of before) {
	const expected = picked.includes(invoiceNumber) ? "overdue" : status;
	await expect(page.getByRole("row", { name: new RegExp(invoiceNumber) }).getByRole("combobox")).toHaveText(expected, { ignoreCase: true });
}
JS
```

- **Tick everything on a tablet.** At 768 px, `Select all` ticks all seven, and unticking hides the actions. Under a filter it ticks only the rows on show, and only those become draft.

```bash
$V drive invoice-management/tablet-bulk-select-all <<'JS'
await page.setViewportSize({ width: 768, height: 1024 });
await goto("/invoices", "Invoices");
const before = await db("invoices");
const acme = ["INV-1002", "INV-1004", "INV-1006"];
const all = page.getByRole("checkbox", { name: "Select all" });
const ticked = page.getByRole("checkbox", { name: /^Select invoice/, checked: true });
const filter = page.getByRole("textbox", { name: "Filter by client" });
await all.click();
await expect(page.getByText("7 selected", { exact: true })).toBeVisible();
await all.click();
await expect(ticked).toHaveCount(0);
for (const name of ["Set status", "Download PDFs", "Delete"]) await expect(page.getByRole("button", { name, exact: true })).toBeHidden();
await filter.fill("acme");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(3);
await all.click();
await expect(page.getByText("3 selected", { exact: true })).toBeVisible();
await page.getByRole("button", { name: "Set status" }).click();
await page.getByRole("menuitem", { name: "Draft" }).click();
await expect(page.getByText("3 invoices marked as draft", { exact: true })).toBeVisible();
await expect(ticked).toHaveCount(0);
await filter.fill("");
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(7);
await expect(ticked).toHaveCount(0);
await shot("acme-only");
const after = await db("invoices");
expect(after.filter((i) => i.status === "draft").map((i) => i.invoiceNumber).sort()).toEqual([...acme, "INV-1007"]);
expect(after.filter((i) => !acme.includes(i.invoiceNumber))).toEqual(before.filter((i) => !acme.includes(i.invoiceNumber)));
JS
```

- **Download several on a tablet.** At 768 px on a touch screen, tick `INV-1002` and `INV-1005`. Exactly those two PDFs are saved, each with its own client, items, and total. The share menu never opens. This needs `pdftotext`, from Poppler.

```bash
$V drive invoice-management/tablet-bulk-pdf <<'JS'
const { execFileSync } = await import("node:child_process");
await page.setViewportSize({ width: 768, height: 1024 });
const touch = await context.newCDPSession(page);
await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true });
await page.addInitScript(() => {
	window.shares = 0;
	navigator.canShare = () => true;
	navigator.share = async () => { window.shares += 1; };
});
await goto("/invoices", "Invoices");
expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
const before = await db("invoices");
const downloads = [];
page.on("download", (download) => downloads.push(download));
for (const number of ["INV-1002", "INV-1005"]) await page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
const button = page.getByRole("button", { name: "Download PDFs" });
await button.click();
await expect(button).toBeDisabled();
await expect(page.getByText("Started 2 PDF downloads", { exact: true })).toBeVisible({ timeout: 60_000 });
await expect(button).toBeEnabled();
await shot("downloaded");
const contents = {
	"invoice-INV-1002.pdf": ["Acme Studio", "Website copywriting", "SEO audit", "4,500.00"],
	"invoice-INV-1005.pdf": ["Northwind Design Co.", "Icon set (24 icons)", "890.00"],
};
await expect.poll(() => downloads.map((d) => d.suggestedFilename()).sort()).toEqual(Object.keys(contents));
for (const download of downloads) {
	const text = execFileSync("pdftotext", ["-layout", await save(download), "-"], { encoding: "utf8" });
	for (const expected of contents[download.suggestedFilename()]) expect(text).toContain(expected);
}
expect(await page.evaluate(() => window.shares)).toBe(0);
await expect(page.getByRole("checkbox", { name: /^Select invoice/, checked: true })).toHaveCount(2);
expect(await db("invoices")).toEqual(before);
JS
```

- **Download several, with one that fails.** Delete Northwind, then download three invoices at 768 px. The one with no client fails and is named. The two around it still download, with the right contents. This needs `pdftotext` too.

```bash
$V drive invoice-management/tablet-bulk-pdf-partial <<'JS'
const { execFileSync } = await import("node:child_process");
await page.setViewportSize({ width: 768, height: 1024 });
await goto("/clients", "Clients");
await page.getByRole("checkbox", { name: "Select client Northwind Design Co." }).click();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await expect(page.getByText("Northwind Design Co.", { exact: true })).toHaveCount(0);
await goto("/invoices", "Invoices");
const before = await db("invoices");
const downloads = [];
page.on("download", (download) => downloads.push(download));
for (const number of ["INV-1006", "INV-1005", "INV-1002"]) await page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
await page.getByRole("button", { name: "Download PDFs" }).click();
await expect(page.getByText("Couldn't download 1 of 3 invoices", { exact: true })).toBeVisible({ timeout: 60_000 });
await expect(page.getByText("Missing #INV-1005.", { exact: true })).toBeVisible();
await expect(page.getByRole("button", { name: "Download PDFs" })).toBeEnabled();
const contents = {
	"invoice-INV-1002.pdf": ["Acme Studio", "Website copywriting", "SEO audit", "4,500.00"],
	"invoice-INV-1006.pdf": ["Acme Studio", "Product photography", "Retouching", "1,300.00"],
};
await expect.poll(() => downloads.map((d) => d.suggestedFilename()).sort()).toEqual(Object.keys(contents));
for (const download of downloads) {
	const text = execFileSync("pdftotext", ["-layout", await save(download), "-"], { encoding: "utf8" });
	for (const expected of contents[download.suggestedFilename()]) expect(text).toContain(expected);
}
await expect(page.getByRole("checkbox", { name: /^Select invoice/, checked: true })).toHaveCount(3);
expect(await db("invoices")).toEqual(before);
await shot("one-missing");
JS
```

- **Delete several on a tablet.** At 768 px, tick `INV-1001` and `INV-1006`. `Cancel`, Escape, and a click outside each close the question, keep the ticks, and delete nothing. Confirming deletes those two and their line items only.

```bash
$V drive invoice-management/tablet-bulk-delete <<'JS'
await page.setViewportSize({ width: 768, height: 1024 });
await goto("/invoices", "Invoices");
const picked = ["INV-1001", "INV-1006"];
const read = async () => ({ invoices: await db("invoices"), lineItems: await db("lineItems"), clients: await db("clients") });
const before = await read();
const pickedIds = before.invoices.filter((i) => picked.includes(i.invoiceNumber)).map((i) => i._id);
const ticked = page.getByRole("checkbox", { name: /^Select invoice/, checked: true });
const dialog = page.getByRole("alertdialog", { name: "Delete 2 invoices?" });
const open = async () => {
	await page.getByRole("button", { name: "Delete", exact: true }).click();
	await expect(dialog).toContainText("You can't undo this.");
};
for (const number of picked) await page.getByRole("checkbox", { name: `Select invoice ${number}` }).click();
const row = await page.getByRole("row", { name: /INV-1003/ }).boundingBox();
const cancels = {
	button: () => dialog.getByRole("button", { name: "Cancel" }).click(),
	escape: () => page.keyboard.press("Escape"),
	outside: () => page.mouse.click(20, row.y + row.height / 2),
};
for (const [name, cancel] of Object.entries(cancels)) {
	await open();
	await shot(`confirm-${name}`);
	await cancel();
	await expect(page.getByRole("alertdialog")).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeEnabled();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(ticked).toHaveCount(2);
	expect(await read()).toEqual(before);
}
await open();
await dialog.getByRole("button", { name: "Delete" }).click();
await expect(page.getByText("2 invoices deleted", { exact: true })).toBeVisible();
await expect(page.getByRole("checkbox", { name: "Select all", checked: false })).toBeVisible();
await expect(page.getByRole("checkbox", { name: /^Select invoice/ })).toHaveCount(5);
await expect(ticked).toHaveCount(0);
await expect(page.getByRole("button", { name: "Set status" })).toBeHidden();
expect(await read()).toEqual({
	invoices: before.invoices.filter((i) => !pickedIds.includes(i._id)),
	lineItems: before.lineItems.filter((l) => !pickedIds.includes(l.invoiceId)),
	clients: before.clients,
});
await shot("deleted");
JS
```

## Gotchas

- Desktop and phone actions are both in the page, with one set hidden. Role locators skip the hidden set. CSS and text locators do not.
- Status changes show straight away, before they are saved. Wait for the control to be enabled again, then check the database.
- The first PDF takes longer because its code loads on demand.
- On a touch device the PDF opens the share menu instead of downloading. This browser has a mouse, so it always downloads.
- A closing dialog or an open menu hides the page from role locators, so a check that a row or tick is gone can pass too early. Check with text, or check something visible first.

- **Selection and filters.** Changing filters or completing a bulk change clears the old selection.

```bash
$V drive invoice-management/selection-reset <<'JS'
await goto("/invoices", "Invoices");
const checkbox = page.getByRole("checkbox", { name: "Select invoice INV-1003" });
const tab = (name) => page.getByRole("button", { name: new RegExp("^" + name + " ") });
await checkbox.click();
await tab("Overdue").click();
await expect(checkbox).not.toBeChecked();
await checkbox.click();
await page.getByRole("button", { name: "Set status" }).click();
await page.getByRole("menuitem", { name: "Paid" }).click();
await expect(checkbox).toHaveCount(0);
await tab("Paid").click();
await expect(checkbox).not.toBeChecked();
await expect(page.getByRole("button", { name: "Set status" })).toHaveCount(0);
await shot("paid");
JS
```

- **Return to a filtered list.** Check the page link and browser Back on a phone, including after marking the invoice paid.

```bash
$V drive invoice-management/return-filtered <<'JS'
await page.setViewportSize({ width: 390, height: 844 });
await goto("/invoices?status=overdue&from=2020-01-01&to=2099-12-31", "Invoices");
const search = page.getByPlaceholder("Filter by client or number");
await search.pressSequentially("Northwind");
const checkList = async () => {
	await expect(search).toHaveValue("Northwind");
	await expect(page.getByRole("button", { name: /^Overdue / })).toHaveAttribute("aria-pressed", "true");
	const params = new URL(page.url()).searchParams;
	expect(params.get("from")).toBe("2020-01-01");
	expect(params.get("to")).toBe("2099-12-31");
	expect(page.url()).not.toContain("Northwind");
};
await checkList();
const row = page.getByRole("link", { name: /INV-1003/ });
await row.click();
const back = page.getByRole("link", { name: "Back to invoices" });
await back.click();
await checkList();
await row.click();
await page.getByRole("button", { name: "Mark paid" }).click();
await expect(page.getByRole("combobox", { name: "Invoice status" })).toHaveText("Paid");
await page.goBack();
await checkList();
await expect(row).toHaveCount(0);
await shot("restored");
JS
```
