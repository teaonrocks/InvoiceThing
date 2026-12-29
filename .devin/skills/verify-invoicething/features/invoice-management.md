# Manage invoices

The invoice list and invoice page let a user find an invoice, track its status, download it as a PDF, and delete it.

## Sub-features

- `invoice-filter` narrows the list by client.
- `invoice-preview` shows an invoice in a dialog.
- `invoice-status` changes one invoice's status, or several at once.
- `invoice-pdf` downloads one PDF, or several at once.
- `invoice-delete` removes one invoice, or several at once.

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
await expect(page.getByText("1 sent invoice", { exact: true })).toBeVisible();
await expect(page.getByRole("definition").filter({ hasText: "$4,500.00" })).toBeVisible();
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

## Gotchas

- Desktop and phone actions are both in the page, with one set hidden. Role locators skip the hidden set. CSS and text locators do not.
- Status changes show straight away, before they are saved. Wait for the control to be enabled again, then check the database.
- The first PDF takes longer because its code loads on demand.
- On a touch device the PDF opens the share menu instead of downloading. This browser has a mouse, so it always downloads.
