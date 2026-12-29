# Receipts and expenses

Receipts let a user add a reimbursable expense to an invoice, with a photo, and have it included in the total.

## Sub-features

- `receipt-quick` adds an expense from a phone, or from search on any device.
- `receipt-validation` refuses an expense without an amount.
- `receipt-editor` attaches a receipt while editing an invoice.

## How to get to it (user POV)

- On a phone, choose `Upload receipt` in the bottom bar.
- On a phone, choose `Receipt` under an invoice in the list, or on the invoice page.
- On any device, open search in the top bar, then choose `Upload receipt`.
- On any device, choose `Add expense` in the invoice form.

## Driving it with control.mjs

Preconditions: the seed data is unchanged. No seeded invoice has expenses.

- **Add from a phone.** Try to save without an amount, and an error appears. Then add a $20.00 meal with a photo to `INV-1007`. The total goes from $500.00 to $520.00.

```bash
$V drive receipts/quick <<'JS'
await page.setViewportSize({ width: 390, height: 844 });
await goto("/invoices", "Invoices");
await page.getByRole("button", { name: "Upload receipt" }).click();
const sheet = page.getByRole("dialog", { name: "Upload receipt" });
await sheet.getByRole("combobox", { name: "Invoice" }).click();
await page.getByRole("option", { name: /INV-1007/ }).click();
await sheet.getByLabel("Description").fill("Crew meal");
await sheet.getByRole("button", { name: "Save expense" }).click();
await expect(page.getByText("Enter a description and an amount", { exact: true })).toBeVisible();
const photo = await page.screenshot();
await sheet.locator("#quick-receipt-gallery").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: photo });
await expect(sheet.getByText("Receipt attached")).toBeVisible();
await sheet.getByLabel("Amount").fill("20");
await shot("form");
await sheet.getByRole("button", { name: "Save expense" }).click();
await expect(page.getByText("Expense added", { exact: true })).toBeVisible();
await expect(sheet).toBeHidden();
const invoice = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1007");
expect(invoice.total).toBe(520);
const [claim] = await db("claims");
expect(claim).toMatchObject({ invoiceId: invoice._id, description: "Crew meal", amount: 20 });
expect(claim.imageStorageId).toBeTruthy();
await goto(`/invoices/${invoice._id}`, "Northwind Design Co.");
await expect(page.getByRole("main")).toContainText("1 expense");
await expect(page.getByRole("main")).not.toContainText("missing receipt");
JS
```

- **Attach in the invoice form.** Add an expense with a receipt to `INV-1004` on a desktop. The total goes from $1,500.00 to $1,545.00.

```bash
$V drive receipts/editor <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1004/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Edit invoice" }).click();
await page.getByRole("button", { name: "Add expense" }).click();
await page.getByPlaceholder("Travel or materials").fill("Parking");
await page.getByRole("spinbutton", { name: "Amount" }).fill("45");
await page.locator('input[id^="claim-image-"]').setInputFiles({ name: "parking.png", mimeType: "image/png", buffer: await page.screenshot() });
await expect(page.getByText("Receipt attached", { exact: true })).toBeVisible();
await shot("form");
await page.getByRole("button", { name: "Save changes" }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$1,545.00");
expect((await db("claims"))[0].imageStorageId).toBeTruthy();
JS
```

## Gotchas

- The bottom bar and its receipt button exist only below 768 px.
- File inputs are hidden behind styled labels. Set files on the input, do not click it.
- Receipts are resized in the browser before upload, so wait for `Receipt attached` before saving.
- Expenses added from the phone form use the tax rate in Settings. The seed's rate is zero.
