# Create and edit an invoice

The invoice form lets a user bill a client for line items and expenses, with a preview that updates as they type. New invoices are saved as drafts.

## Sub-features

- `invoice-create` saves a draft with line items and an expense.
- `invoice-inline-client` creates a client without leaving the form.
- `invoice-saved-items` suggests line items used before for the same client.
- `invoice-validation` refuses an incomplete invoice.
- `invoice-quantity` accepts a blank or decimal quantity while typing, and refuses to save it blank or zero.
- `invoice-edit` changes a saved invoice and its total.
- `invoice-leave` asks before leaving with unsaved changes, and only then.

## How to get to it (user POV)

- Choose `New invoice` on the Invoices page, or in the top bar on other pages.
- On a phone, choose the round `New invoice` button in the bottom bar.
- Choose `Create invoice` beside a calendar event. This needs a connected Google account.
- To leave, use any link, the phone menu, search if the app has it, `Cancel`, or the browser's Back button, or close or reload the tab.
- To edit, choose `Edit` on an invoice, `Edit invoice` in its row menu, or the pencil in its preview.

## Driving it with control.mjs

Preconditions: the seed data is unchanged, so the next number is `INV-1008`.

- **Create.** Bill `Acme Studio` for two hours and a taxi. The invoice page opens with the total, and the database has the invoice and both rows.

```bash
$V drive invoice-editor/create <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("link", { name: "New invoice" }).click();
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Stage rig check");
await page.getByLabel("Qty").fill("2");
await page.getByLabel("Rate").fill("150");
await page.getByRole("button", { name: "Add expense" }).click();
await page.getByPlaceholder("Travel or materials").fill("Taxi");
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
await goto("/invoices/new", "New invoice");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByPlaceholder("Search clients").fill("Quay Theatre");
await page.getByRole("button", { name: /Add "Quay Theatre"/ }).click();
const modal = page.getByRole("dialog", { name: "Add client" });
await expect(modal.getByLabel("Name *")).toHaveValue("Quay Theatre");
await modal.getByRole("button", { name: "Add client" }).click();
await expect(page.getByRole("combobox").filter({ hasText: "Quay Theatre" })).toBeVisible();
await page.getByPlaceholder("Service or product description").fill("Monitor mix");
await page.getByLabel("Rate").fill("320");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Quay Theatre", level: 1 })).toBeVisible();
await goto("/invoices/new", "New invoice");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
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
await goto("/invoices/new", "New invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByPlaceholder("Service or product description").fill("No client yet");
await page.getByLabel("Rate").fill("10");
const alert = page.waitForEvent("dialog");
await page.getByRole("button", { name: "Create invoice" }).click();
expect((await alert).message()).toBe("Select a client first.");
expect(page.url()).toContain("/invoices/new");
expect(await db("invoices")).toHaveLength(7);
JS
```

- **Edit.** Change the quantity on `INV-1007` from its row menu. The total goes from $500.00 to $750.00.

```bash
$V drive invoice-editor/edit <<'JS'
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1007/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Edit invoice" }).click();
await expect(page.getByLabel("Qty")).toHaveValue("2");
await page.getByLabel("Qty").fill("3");
await page.getByRole("button", { name: "Save changes" }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$750.00");
expect((await db("invoices")).find((i) => i.invoiceNumber === "INV-1007").total).toBe(750);
JS
```

- **Type a decimal quantity.** On a new invoice, then on `INV-1007`, clear `Qty` with the keyboard and type `0.5`. A blank quantity counts as nothing and cannot be saved.

```bash
$V drive invoice-editor/quantity <<'JS'
const qty = page.getByLabel("Qty");
const preview = page.getByLabel("Invoice preview");
const clear = async () => {
	await qty.click();
	await page.keyboard.press("Control+a");
	await page.keyboard.press("Backspace");
	await expect(qty).toHaveValue("");
};
const retype = async (button) => {
	await clear();
	await expect(preview).toContainText("$0.00");
	await shot(`${button}-blank`);
	for (const invalid of ["", "0"]) {
		await clear();
		await page.keyboard.type(invalid);
		await page.getByRole("button", { name: button }).click();
		expect(await qty.evaluate((input) => input.validity.valid)).toBe(false);
		await expect(page.getByRole("button", { name: button })).toBeEnabled();
	}
	await clear();
	await page.keyboard.type("0.5");
	await expect(qty).toHaveValue("0.5");
};
const saved = async (number) => {
	const invoice = (await db("invoices")).find((i) => i.invoiceNumber === number);
	const items = invoice && (await db("lineItems")).filter((l) => l.invoiceId === invoice._id);
	return { invoice, items };
};
await goto("/invoices/new", "New invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Half a day");
await page.getByLabel("Rate").fill("150");
await retype("Create invoice");
expect((await saved("INV-1008")).invoice).toBeUndefined();
await expect(preview).toContainText("$75.00");
await shot("create");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$75.00");
const created = await saved("INV-1008");
expect(created.invoice).toMatchObject({ subtotal: 75, total: 75 });
expect(created.items).toMatchObject([{ quantity: 0.5, total: 75 }]);
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1007/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Edit invoice" }).click();
await expect(qty).toHaveValue("2");
await retype("Save changes");
expect((await saved("INV-1007")).invoice.total).toBe(500);
await expect(preview).toContainText("$125.00");
await shot("edit");
await page.getByRole("button", { name: "Save changes" }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$125.00");
const edited = await saved("INV-1007");
expect(edited.invoice).toMatchObject({ subtotal: 125, total: 125 });
expect(edited.items).toMatchObject([{ quantity: 0.5, total: 125 }]);
JS
```

- **Leave a new invoice.** An untouched form lets the user go. After typing notes, every way out asks first. `Keep editing` keeps the notes and the address, and `Discard changes` leaves.

```bash
$V drive invoice-editor/leave <<'JS'
const notes = page.getByRole("textbox", { name: "Notes" });
const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
const searchButton = page.getByRole("button", { name: "Search or jump to" });
const heading = (name) => expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
const search = async (text) => {
	await page.keyboard.press("Control+k");
	await page.getByPlaceholder("Search invoices, clients, and pages").fill(text);
	await page.keyboard.press("Enter");
};
const openForm = async () => {
	await page.getByRole("link", { name: "New invoice" }).click();
	await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
	await expect(page.locator("#dueDate")).not.toHaveText("Pick a date");
};
await goto("/invoices", "Invoices");
await openForm();
await page.getByRole("link", { name: "Clients", exact: true }).click();
await heading("Clients");
await page.goBack();
await heading("New invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await notes.fill("Bring cables");
const waysOut = {
	link: () => page.getByRole("link", { name: "Clients", exact: true }).click(),
	cancel: () => page.getByRole("button", { name: "Cancel" }).click(),
	back: () => page.evaluate(() => history.back()),
	forward: () => page.evaluate(() => history.forward()),
};
if (await searchButton.isVisible()) waysOut.search = () => search("Settings");
for (const [name, leave] of Object.entries(waysOut)) {
	await leave();
	await expect(ask).toBeVisible();
	await shot(name);
	await ask.getByRole("button", { name: "Keep editing" }).click();
	await expect(ask).toBeHidden();
	await expect(notes).toHaveValue("Bring cables");
	await expect(page).toHaveURL(/\/invoices\/new$/);
	log("stayed after", name);
}
page.removeAllListeners("dialog");
const reloadPrompt = page.waitForEvent("dialog");
const reload = page.reload().catch(() => {});
expect((await reloadPrompt).type()).toBe("beforeunload");
await (await reloadPrompt).dismiss();
await reload;
await expect(notes).toHaveValue("Bring cables");
await waysOut.back();
await ask.getByRole("button", { name: "Discard changes" }).click();
await heading("Invoices");
await openForm();
await expect(notes).toHaveValue("");
JS
```

- **Leave on a phone.** The menu, `Cancel`, and search if the app has it, ask first.

```bash
$V drive invoice-editor/leave-phone <<'JS'
await page.setViewportSize({ width: 390, height: 844 });
const notes = page.getByRole("textbox", { name: "Notes" });
const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
const searchButton = page.getByRole("button", { name: "Search or jump to" });
const sidebar = page.getByRole("dialog", { name: "Sidebar" });
await goto("/dashboard", "Dashboard");
await page.getByRole("link", { name: "New invoice" }).click();
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await notes.fill("Bring cables");
const waysOut = {
	cancel: () => page.getByRole("button", { name: "Cancel" }).click(),
	menu: async () => {
		await page.getByRole("button", { name: /^(Menu|Toggle Sidebar)$/ }).click();
		await page.getByRole("menuitem", { name: "Clients" }).or(page.getByRole("link", { name: "Clients", exact: true })).click();
	},
};
if (await searchButton.isVisible()) {
	waysOut.search = async () => {
		await searchButton.click();
		await page.getByRole("option", { name: "Settings" }).click();
	};
}
for (const [name, leave] of Object.entries(waysOut)) {
	await leave();
	await expect(ask).toBeVisible();
	await shot(name);
	await ask.getByRole("button", { name: "Keep editing" }).click();
	await expect(ask).toBeHidden();
	// The old sidebar stays open in front of the form
	await expect(async () => {
		if (await sidebar.isVisible()) await page.keyboard.press("Escape");
		await expect(sidebar).toBeHidden({ timeout: 500 });
	}).toPass();
	await expect(notes).toHaveValue("Bring cables");
	log("stayed after", name);
}
await waysOut.menu();
await ask.getByRole("button", { name: "Discard changes" }).click();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
JS
```

- **Leave an edited invoice.** Move `INV-1007` to `Acme Studio`, which is then deleted in another tab, so saving fails. The form still asks before leaving. With the first client back, saving works and does not ask.

```bash
$V drive invoice-editor/leave-edit <<'JS'
const notes = page.getByRole("textbox", { name: "Notes" });
const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
const cancel = page.getByRole("button", { name: "Cancel" });
const choose = async (from, to) => {
	await page.getByRole("combobox").filter({ hasText: from }).click();
	await page.getByRole("option", { name: to }).click();
};
await goto("/invoices", "Invoices");
await page.getByRole("row", { name: /INV-1007/ }).getByRole("button", { name: /^(Actions for|Open menu)/ }).click();
await page.getByRole("menuitem", { name: "Edit invoice" }).click();
await expect(page.getByLabel("Qty")).toHaveValue("2");
await cancel.click();
await page.getByRole("link", { name: "Edit" }).click();
await expect(page.getByLabel("Qty")).toHaveValue("2");
await notes.fill("Bring cables");
await choose("Northwind Design Co.", /Acme Studio/);
const other = await context.newPage();
await other.goto(new URL("/clients", page.url()).href);
await other.getByRole("row", { name: /Acme Studio/ }).getByRole("button", { name: /^(Actions for|Open menu)/ }).click();
await other.getByRole("menuitem", { name: "Delete" }).click();
await other.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await expect(other.getByRole("row", { name: /Acme Studio/ })).toHaveCount(0);
await other.close();
const failed = page.waitForEvent("dialog");
await page.getByRole("button", { name: /^(Save changes|Update invoice)$/ }).click();
expect((await failed).message()).toContain("Please try again.");
await cancel.click();
await expect(ask).toBeVisible();
await shot("after-failed-save");
await ask.getByRole("button", { name: "Keep editing" }).click();
await expect(notes).toHaveValue("Bring cables");
await choose("Select a client", /Northwind/);
await page.getByRole("button", { name: /^(Save changes|Update invoice)$/ }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
await expect(ask).toBeHidden();
expect((await db("invoices")).find((i) => i.invoiceNumber === "INV-1007").notes).toBe("Bring cables");
JS
```

## Gotchas

- `INV-1008` appears shortly after the form does. Wait for it, or the form can be submitted without a number.
- Saved line items come only from invoices made through the form, so the seeded clients have none.
- Validation uses a browser alert. The helper records and accepts it.
- Do not change source files while the form has unsaved changes. A hot reload then opens the browser's own leave message with nothing to answer it, and later `drive` commands hang. Run `stop` and `start` to recover.
- The helper accepts every browser dialog, which leaves the page. To test staying, call `page.removeAllListeners("dialog")` and dismiss it yourself.
- Back only asks if the page before it is in the app and was opened by a link. After `goto`, the browser shows its own message instead.
