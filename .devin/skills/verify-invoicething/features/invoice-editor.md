# Create and edit an invoice

The invoice form lets a user bill a client for line items and expenses, with a preview that updates as they type. New invoices are saved as drafts.

## Sub-features

- `invoice-create` saves a draft with line items and an expense.
- `invoice-inline-client` creates a client without leaving the form.
- `invoice-saved-items` suggests line items used before for the same client.
- `invoice-validation` refuses an incomplete invoice.
- `invoice-edit` changes a saved invoice and its total.

## How to get to it (user POV)

- Choose `New invoice` on the Invoices page.
- On a phone, choose the round `New invoice` button in the bottom bar.
- Choose `Create invoice` beside a calendar event. This needs a connected Google account.
- To edit, choose `Edit` on an invoice, `Edit invoice` in its row menu, or the pencil in its preview.

## Driving it with control.mjs

Preconditions: the seed data is unchanged, so the next number is `INV-1008`.

- **Create.** Bill `Acme Studio` for two hours and a taxi. The invoice page opens with the total, and the database has the invoice and both rows.

```bash
$V drive invoice-editor/create <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("link", { name: "New invoice" }).click();
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByRole("combobox").filter({ hasText: "Select a client..." }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Stage rig check");
await page.getByLabel("Qty").fill("2");
await page.getByLabel("Rate").fill("150");
await page.getByRole("button", { name: "Add expense" }).click();
await page.getByPlaceholder("Travel expenses, materials, etc.").fill("Taxi");
await page.getByRole("spinbutton", { name: "Amount" }).fill("24.50");
await page.getByRole("textbox", { name: "Notes" }).fill("Thanks for the work");
await shot("form");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$324.50");
const invoice = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1008");
expect(invoice).toMatchObject({ status: "draft", total: 324.5, notes: "Thanks for the work" });
expect((await db("lineItems")).filter((l) => l.invoiceId === invoice._id)).toHaveLength(1);
expect((await db("claims")).filter((c) => c.invoiceId === invoice._id)).toHaveLength(1);
JS
```

- **Create a client inline, then reuse its line item.** Search for a client that does not exist and create it. Save an invoice, start another for that client, and choose the saved line item. It fills in the rate.

```bash
$V drive invoice-editor/inline-client <<'JS'
await goto("/invoices/new", "Create new invoice");
await page.getByRole("combobox").filter({ hasText: "Select a client..." }).click();
await page.getByPlaceholder("Search clients...").fill("Quay Theatre");
await page.getByRole("button", { name: /Create "Quay Theatre"/ }).click();
const modal = page.getByRole("dialog", { name: "Create New Client" });
await expect(modal.getByLabel("Client Name *")).toHaveValue("Quay Theatre");
await modal.getByLabel("Email").fill("office@quay.example");
await modal.getByRole("button", { name: "Create Client" }).click();
await expect(page.getByRole("combobox").filter({ hasText: "Quay Theatre" })).toBeVisible();
await page.getByPlaceholder("Service or product description").fill("Monitor mix");
await page.getByLabel("Rate").fill("320");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Quay Theatre", level: 1 })).toBeVisible();
await goto("/invoices/new", "Create new invoice");
await page.getByRole("combobox").filter({ hasText: "Select a client..." }).click();
await page.getByRole("option", { name: /Quay Theatre/ }).click();
await page.getByRole("button", { name: "Show saved line items" }).click();
await page.getByRole("option", { name: /Monitor mix/ }).click();
await expect(page.getByPlaceholder("Service or product description")).toHaveValue("Monitor mix");
await expect(page.getByLabel("Rate")).toHaveValue("320");
JS
```

- **Validation.** Submit without a client. An alert appears and nothing is saved.

```bash
$V drive invoice-editor/validation <<'JS'
await goto("/invoices/new", "Create new invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByPlaceholder("Service or product description").fill("No client yet");
await page.getByLabel("Rate").fill("10");
const alert = page.waitForEvent("dialog");
await page.getByRole("button", { name: "Create invoice" }).click();
expect((await alert).message()).toBe("Please fill in all required fields");
expect(page.url()).toContain("/invoices/new");
expect(await db("invoices")).toHaveLength(7);
JS
```

- **Edit.** Change the quantity on `INV-1007` from its row menu. The total goes from $500.00 to $750.00.

```bash
$V drive invoice-editor/edit <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1007/ }).getByRole("button", { name: "Open menu" }).click();
await page.getByRole("menuitem", { name: "Edit invoice" }).click();
await expect(page.getByLabel("Qty")).toHaveValue("2");
await page.getByLabel("Qty").fill("3");
await page.getByRole("button", { name: "Update invoice" }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$750.00");
expect((await db("invoices")).find((i) => i.invoiceNumber === "INV-1007").total).toBe(750);
JS
```

## Gotchas

- The client field's label is not linked to its control. Find it by its text, `Select a client...`.
- The line item description loses its label once a client is chosen, which is an app bug. Find it by its placeholder.
- The form's client dialog needs an email address before `Create Client` works. The Clients page does not.
- `INV-1008` appears shortly after the form does. Wait for it, or the form can be submitted without a number.
- Saved line items come only from invoices made through the form, so the seeded clients have none.
- Validation uses a browser alert. The helper records and accepts it.
