# Create and edit an invoice

The invoice form lets a user bill a client for line items and expenses, with a preview that updates as they type. New invoices are saved as drafts.

## Sub-features

- `invoice-create` saves a draft with line items and an expense.
- `invoice-number` suggests the next number once, and leaves the user's own number or blank alone.
- `invoice-inline-client` creates a client without leaving the form.
- `invoice-saved-items` suggests line items used before for the same client.
- `invoice-validation` refuses an incomplete invoice.
- `invoice-due-date` follows the issue date until the user chooses a due date, and again once they return to the automatic date.
- `invoice-quantity` accepts a blank or decimal quantity while typing, and refuses to save it blank or zero.
- `invoice-edit` changes a saved invoice and its total.
- `invoice-conflict` refuses to save over a change made elsewhere, and offers the latest version.
- `invoice-leave` asks before leaving with unsaved changes, and only then.
- `invoice-phone-focus` keeps the focused field above the bottom bar on a phone, in Chrome and in mobile WebKit.

## How to get to it (user POV)

- Choose `New invoice` on the Invoices page, or in the top bar on other pages.
- On a phone, choose the round `Create` button in the bottom bar, then `New invoice`.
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

- **Due date.** Change the issue date twice, and the due date follows. Choose a due date, and it stays when the issue date changes, even if the date chosen is the one already shown. The saved invoice has both dates.

```bash
$V drive invoice-editor/due-date <<'JS'
const issue = page.locator("#issueDate");
const due = page.locator("#dueDate");
const show = (date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const [{ dueDateDays }] = await db("settings");
const today = new Date();
const nextMonth = (day) => new Date(today.getFullYear(), today.getMonth() + 1, day);
const pick = async (field, date) => {
	await field.click();
	const calendar = page.getByRole("dialog");
	const month = date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
	const months = (date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth();
	for (let i = 0; i < months; i++) {
		await calendar.getByRole("button", { name: "Go to the Next Month" }).click();
	}
	await expect(calendar.getByRole("grid", { name: month })).toBeVisible();
	const label = new RegExp(`${date.toLocaleDateString("en-US", { month: "long" })} ${date.getDate()}(st|nd|rd|th), ${date.getFullYear()}`);
	await calendar.getByRole("button", { name: label }).click();
	await page.keyboard.press("Escape");
	await expect(calendar).toBeHidden();
};
await goto("/invoices", "Invoices");
await page.getByRole("link", { name: "New invoice" }).click();
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
for (const day of [10, 12]) {
	await pick(issue, nextMonth(day));
	await expect(due).toHaveText(show(nextMonth(day + dueDateDays)));
}
await shot("automatic");
const chosen = nextMonth(28);
await pick(due, chosen);
await pick(issue, nextMonth(15));
await expect(issue).toHaveText(show(nextMonth(15)));
await expect(due).toHaveText(show(chosen));
await pick(due, chosen);
await pick(issue, nextMonth(16));
await expect(due).toHaveText(show(chosen));
await shot("chosen");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Stage rig check");
await page.getByLabel("Rate").fill("150");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
const saved = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1008");
expect([saved.issueDate, saved.dueDate].map((date) => show(new Date(date)))).toEqual([show(nextMonth(16)), show(chosen)]);
await goto("/invoices", "Invoices");
await page.getByRole("link", { name: "New invoice" }).click();
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1009");
await pick(issue, nextMonth(10));
await pick(due, nextMonth(10 + dueDateDays));
await pick(issue, nextMonth(12));
await expect(due).toHaveText(show(nextMonth(10 + dueDateDays)));
JS
```

- **Return to the automatic due date.** On desktop, a phone, and a small phone, `Use automatic date` is in the due date calendar only after a date has been chosen, even if it is the date already shown. It brings back the date from the payment settings, which follows the issue date again. With nothing else changed, leaving no longer asks. The saved invoice has the automatic date.

```bash
$V drive invoice-editor/due-date-reset <<'JS'
const issue = page.locator("#issueDate");
const due = page.locator("#dueDate");
const calendar = page.getByRole("dialog");
const reset = calendar.getByRole("button", { name: "Use automatic date" });
const ask = page.getByRole("alertdialog");
const show = (date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const today = new Date();
const from = (day, extra = 0) => new Date(today.getFullYear(), today.getMonth() + 1, day + extra);
const pick = async (field, date) => {
	await field.click();
	const month = date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
	const months = (date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth();
	for (let i = 0; i < months; i++) {
		await calendar.getByRole("button", { name: "Go to the Next Month" }).click();
	}
	await expect(calendar.getByRole("grid", { name: month })).toBeVisible();
	const label = new RegExp(`${date.toLocaleDateString("en-US", { month: "long" })} ${date.getDate()}(st|nd|rd|th), ${date.getFullYear()}`);
	await calendar.getByRole("button", { name: label }).click();
	await page.keyboard.press("Escape");
	await expect(calendar).toBeHidden();
};
const open = async (number) => {
	await goto("/invoices", "Invoices");
	if (page.viewportSize().width < 768) {
		await page.getByRole("button", { name: "Create", exact: true }).click();
		await page.getByRole("menuitem", { name: "New invoice" }).click();
	} else {
		await page.getByRole("link", { name: "New invoice" }).click();
	}
	await expect(page.getByLabel("Invoice number *")).toHaveValue(number);
};
await goto("/settings", "Settings");
await page.getByLabel("Days until due").fill("10");
await page.getByRole("button", { name: /^Save/ }).click();
await expect.poll(async () => (await db("settings"))[0].dueDateDays).toBe(10);
for (const [device, width, height, number] of [["desktop", 1440, 900, "INV-1008"], ["phone", 390, 844, "INV-1009"], ["small phone", 320, 568, "INV-1010"]]) {
	await page.setViewportSize({ width, height });
	await open(number);
	const automatic = await due.textContent();
	await due.click();
	await expect(calendar).toBeVisible();
	await expect(reset).toHaveCount(0);
	await page.keyboard.press("Escape");
	await expect(calendar).toBeHidden();
	await pick(due, from(28));
	await page.getByRole("button", { name: "Cancel" }).click();
	await expect(ask).toBeVisible();
	await ask.getByRole("button", { name: "Keep editing" }).click();
	await due.click();
	await expect(reset).toBeInViewport({ ratio: 1 });
	await shot(`${device.replace(" ", "-")}-chosen`);
	await reset.click();
	await expect(calendar).toBeHidden();
	await expect(due).toBeFocused();
	await expect(due).toHaveText(automatic);
	await page.getByRole("button", { name: "Cancel" }).click();
	await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
	await expect(ask).toBeHidden();
	await open(number);
	await pick(issue, from(5));
	await pick(due, from(5, 10));
	await pick(issue, from(7));
	await expect(due).toHaveText(show(from(5, 10)));
	await due.press("Enter");
	await expect(calendar.getByRole("button", { name: "Go to the Previous Month" })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(calendar.getByRole("button", { name: "Go to the Next Month" })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(calendar.getByRole("gridcell").locator("button:focus")).toHaveCount(1);
	await page.keyboard.press("Tab");
	await expect(reset).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(calendar).toBeHidden();
	await expect(due).toBeFocused();
	await expect(due).toHaveText(show(from(7, 10)));
	await pick(issue, from(9));
	await expect(due).toHaveText(show(from(9, 10)));
	await pick(due, from(28));
	await pick(issue, from(11));
	await expect(due).toHaveText(show(from(28)));
	await due.click();
	await reset.click();
	await expect(calendar).toBeHidden();
	await pick(issue, from(12));
	await expect(due).toHaveText(show(from(12, 10)));
	await shot(`${device.replace(" ", "-")}-reset`);
	await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
	await page.getByRole("option", { name: /Acme Studio/ }).click();
	await page.getByPlaceholder("Service or product description").fill("Stage rig check");
	await page.getByLabel("Rate").fill("150");
	await page.getByRole("button", { name: "Create invoice" }).click();
	await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
	const saved = (await db("invoices")).find((i) => i.invoiceNumber === number);
	expect([saved.issueDate, saved.dueDate].map((date) => show(new Date(date)))).toEqual([show(from(12)), show(from(12, 10))]);
	await page.reload();
	await expect(page.getByText(show(from(12, 10))).first()).toBeVisible();
	log(device, "saved", show(new Date(saved.dueDate)));
}
JS
```

- **Replace the suggested number.** Clear it. It stays blank while other fields change, and the browser refuses to submit without it. Then type `42`, which is saved as it is.

```bash
$V drive invoice-editor/number <<'JS'
const number = page.getByLabel("Invoice number *");
await goto("/invoices", "Invoices");
await page.getByRole("link", { name: "New invoice" }).click();
await expect(number).toHaveValue("INV-1008");
await number.click();
await page.keyboard.press("ControlOrMeta+a");
await page.keyboard.press("Backspace");
await expect(number).toHaveValue("");
await page.getByRole("textbox", { name: "Notes" }).fill("Still blank");
await expect(number).toHaveValue("");
await shot("cleared");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Stage rig check");
await page.getByLabel("Rate").fill("150");
await page.getByRole("button", { name: "Create invoice" }).click();
expect(await number.evaluate((input) => input.matches(":focus:invalid"))).toBe(true);
expect(await db("invoices")).toHaveLength(7);
await number.pressSequentially("42");
await expect(number).toHaveValue("42");
await shot("typed");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
expect((await db("invoices")).filter((i) => i.invoiceNumber === "42")).toHaveLength(1);
JS
```

- **A late suggestion.** Hold back the suggestion until the user has typed. Then release it and add a client, which shows that it has arrived. It replaces neither a typed number nor one that was typed and cleared, but still fills an untouched field.

```bash
$V drive invoice-editor/late-number <<'JS'
const number = page.getByLabel("Invoice number *");
let held;
let release;
await page.routeWebSocket(/\/api\/.*sync/, (socket) => {
	const server = socket.connectToServer();
	const queue = [];
	let holding = false;
	server.onMessage((message) => {
		holding ||= !release && String(message).includes("INV-1008");
		if (!holding) return socket.send(message);
		queue.push(message);
		release = () => {
			holding = false;
			queue.splice(0).forEach((each) => socket.send(each));
		};
		held();
	});
});
for (const [typed, kept] of [["42", "42"], ["4", ""], [null, "INV-1008"]]) {
	release = undefined;
	const suggestion = new Promise((resolve) => (held = resolve));
	await goto("/invoices/new", "New invoice");
	await suggestion;
	await expect(number).toHaveValue("");
	if (typed) await number.pressSequentially(typed);
	if (typed && !kept) await number.press("Backspace");
	release();
	// Updates arrive in order, so once the new client shows, the suggestion has been handled
	const client = `Late ${kept || "blank"}`;
	await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
	await page.getByPlaceholder("Search clients").fill(client);
	await page.getByRole("button", { name: `Add "${client}"` }).click();
	await page.getByRole("dialog", { name: "Add client" }).getByRole("button", { name: "Add client" }).click();
	await expect(page.getByRole("combobox").filter({ hasText: client })).toBeVisible();
	await expect(number).toHaveValue(kept);
	await shot(`late-${kept || "blank"}`);
	log("kept", JSON.stringify(kept));
}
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

- **Save after the invoice changed elsewhere.** Edit `INV-1007` and attach a receipt, then add another receipt from a phone. Saving is refused and nothing is lost. `Back to my changes` has the focus, and returns it to `Save changes`. While the page has not heard about the change, `Load latest version` waits, then says that it failed, and keeps the form. Once it has, it replaces the form and deletes only its unsaved receipt. Marking the invoice as paid then does not block saving.

```bash
$V drive invoice-editor/conflict <<'JS'
// Hold back query results, in order, until the journey lets them through
const held = [];
let holding = false;
await page.routeWebSocket(/\/sync/, (socket) => {
	const server = socket.connectToServer();
	server.onMessage((message) => {
		const isResult = JSON.parse(String(message)).type.startsWith("Transition");
		if (holding && isResult) held.push(() => socket.send(message));
		else socket.send(message);
	});
});
// Headless Chrome cannot always capture a page behind another tab, so close it
const onPhone = async (use) => {
	const phone = await context.newPage();
	try {
		await phone.setViewportSize({ width: 390, height: 844 });
		await phone.goto(new URL(`/invoices/${invoice._id}`, page.url()).href);
		await use(phone);
	} finally {
		await phone.close();
	}
};
const notes = page.getByRole("textbox", { name: "Notes" });
const submit = page.getByRole("button", { name: "Save changes" });
const conflict = page.getByRole("alertdialog", { name: "This invoice has a newer version" });
const back = conflict.getByRole("button", { name: "Back to my changes" });
const load = conflict.getByRole("button", { name: "Load latest version" });
const expense = page.getByPlaceholder("Travel or materials");
const photo = { name: "receipt.png", mimeType: "image/png", buffer: await page.screenshot() };
const files = async () => (await db("files")).map((f) => f.storageId);
const invoice = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1007");
await goto(`/invoices/${invoice._id}/edit`, "Edit invoice");
await notes.fill("From the laptop");
await page.getByRole("button", { name: "Add expense" }).click();
await expense.fill("Parking");
await page.getByRole("spinbutton", { name: "Amount" }).fill("45");
await page.locator('input[id^="claim-image-"]').setInputFiles(photo);
await expect(page.getByText("Receipt attached", { exact: true })).toBeVisible();
const [unsaved] = await files();
holding = true;
await onPhone(async (phone) => {
	await phone.getByRole("button", { name: "Add receipt" }).click();
	const sheet = phone.getByRole("dialog", { name: "Upload receipt" });
	await sheet.locator("#quick-receipt-gallery").setInputFiles(photo);
	await expect(sheet.getByText("Receipt attached")).toBeVisible();
	await sheet.getByLabel("Description").fill("Crew meal");
	await sheet.getByLabel("Amount").fill("20");
	await sheet.getByRole("button", { name: "Save expense" }).click();
	await expect(sheet).toBeHidden();
});
const [added] = await db("claims");
const keepsForm = async () => {
	await expect(notes).toHaveValue("From the laptop");
	await expect(expense).toHaveValue("Parking");
	expect(await db("claims")).toEqual([added]);
	expect((await files()).sort()).toEqual([unsaved, added.imageStorageId].sort());
};
await submit.click();
await expect(conflict).toHaveCSS("opacity", "1");
await expect(back).toBeFocused();
await shot("refused");
await page.keyboard.press("Tab");
await expect(load).toBeFocused();
await page.keyboard.press("Enter");
await expect(conflict.getByRole("button", { name: "Loading…" })).toBeFocused();
await expect(conflict.getByRole("alert")).toContainText("Couldn't load the latest version");
await shot("not-loaded");
await page.keyboard.press("Escape");
await expect(conflict).toBeHidden();
await expect(submit).toBeFocused();
await keepsForm();
await page.setViewportSize({ width: 390, height: 844 });
await submit.click();
await expect(conflict).toHaveCSS("opacity", "1");
await shot("refused-phone");
await load.click();
await expect(conflict.getByRole("button", { name: "Loading…" })).toBeVisible();
await back.click();
expect(held.length).toBeGreaterThan(0);
holding = false;
held.splice(0).forEach((send) => send());
await keepsForm();
await submit.click();
await load.click();
await expect(expense).toHaveValue("Crew meal");
await expect(notes).toHaveValue("");
await expect.poll(files).toEqual([added.imageStorageId]);
await shot("latest");
await notes.fill("Thanks");
await onPhone(async (phone) => {
	await phone.getByRole("combobox", { name: "Invoice status" }).click();
	await phone.getByRole("option", { name: "Paid" }).click();
	await expect.poll(async () => (await db("invoices")).find((i) => i._id === invoice._id).status).toBe("paid");
});
await submit.click();
await expect(page.getByRole("heading", { name: "Northwind Design Co.", level: 1 })).toBeVisible();
expect((await db("invoices")).find((i) => i._id === invoice._id)).toMatchObject({ status: "paid", notes: "Thanks", total: 520 });
expect(await db("claims")).toMatchObject([{ description: "Crew meal", imageStorageId: added.imageStorageId }]);
expect(await files()).toEqual([added.imageStorageId]);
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

- **Type a quantity one character at a time.** On a computer, then on a phone, type `.5` and `1.05` on a new invoice and on `INV-1007`. The field keeps each character, the amount follows, and saving stores the quantity and totals. On a phone, save from the bottom bar.

```bash
$V drive invoice-editor/quantity-typing <<'JS'
const cases = [
	{ typed: ".5", steps: ["", ".5"], quantity: 0.5, created: 75, edited: 125 },
	{ typed: "1.05", steps: ["1", "1", "1.0", "1.05"], quantity: 1.05, created: 157.5, edited: 262.5 },
];
const sizes = {
	computer: { width: 1440, height: 1000 },
	phone: { width: 390, height: 844 },
};
const money = (amount) => `$${amount.toFixed(2)}`;
const qty = page.getByLabel("Qty");
const amount = page.locator("form").getByText("Amount", { exact: true }).locator("xpath=following-sibling::*");
const bar = page.locator("[data-invoice-form-bar]");
const typeAndSave = async (button, number, { typed, steps, quantity }, total, size) => {
	await qty.click();
	await page.keyboard.press("Control+a");
	await page.keyboard.press("Backspace");
	await expect(qty).toHaveValue("");
	for (const [index, character] of [...typed].entries()) {
		await page.keyboard.type(character);
		await expect(qty).toHaveValue(steps[index]);
	}
	await expect(amount).toHaveText(money(total));
	await expect(page.getByLabel("Invoice preview")).toContainText(money(total));
	await shot(`${size}-${button.split(" ")[0]}-${quantity}`);
	if (size === "phone") await expect(bar).toBeInViewport({ ratio: 1 });
	else await expect(bar).toBeHidden();
	await (size === "phone" ? bar : page).getByRole("button", { name: button }).click();
	await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
	await expect(page.getByRole("main")).toContainText(money(total));
	const invoices = (await db("invoices")).filter((i) => i.invoiceNumber === number);
	expect(invoices).toMatchObject([{ subtotal: total, total }]);
	const items = (await db("lineItems")).filter((l) => l.invoiceId === invoices[0]._id);
	expect(items).toMatchObject([{ quantity, total }]);
	log(size, button, typed, "saved", quantity, money(total));
};
let next = 1008;
for (const [size, viewport] of Object.entries(sizes)) {
	await page.setViewportSize(viewport);
	for (const entry of cases) {
		const number = `INV-${next++}`;
		await goto("/invoices/new", "New invoice");
		await expect(page.getByLabel("Invoice number *")).toHaveValue(number);
		await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
		await page.getByRole("option", { name: /Acme Studio/ }).click();
		await page.getByPlaceholder("Service or product description").fill("Half a day");
		await page.getByLabel("Rate").fill("150");
		await typeAndSave("Create invoice", number, entry, entry.created, size);
	}
	const saved = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1007");
	for (const entry of cases) {
		await goto(`/invoices/${saved._id}`);
		await page.getByRole("link", { name: "Edit" }).click();
		await expect(page.getByLabel("Rate")).toHaveValue("250");
		await typeAndSave("Save changes", "INV-1007", entry, entry.edited, size);
		await page.getByRole("link", { name: "Edit" }).click();
		await expect(qty).toHaveValue(String(entry.quantity));
	}
}
JS
```

- **Tab through the form on a phone.** From the top of the page, tab from the first field to the bottom bar, on a new and a saved invoice. Every focused field stays clear of the top bar and the bottom bar.

```bash
$V drive invoice-editor/phone-focus <<'JS'
const checkFocus = async (submit) => {
	await page.getByRole("button", { name: "Add expense" }).click();
	await page.getByRole("combobox").first().focus();
	await page.evaluate(() => scrollTo(0, 0));
	const covered = [];
	let reachedQty = false;
	for (let i = 0; i < 40; i++) {
		await page.keyboard.press("Tab");
		const focus = await page.evaluate(() => {
			const element = document.activeElement;
			const bar = document.querySelector("[data-invoice-form-bar]");
			const { top, bottom } = element.getBoundingClientRect();
			return {
				name: element.id || element.getAttribute("aria-label") || element.textContent.trim(),
				inBar: bar.contains(element),
				clear: top >= document.querySelector("header").getBoundingClientRect().bottom && bottom <= bar.getBoundingClientRect().top,
			};
		});
		if (focus.inBar) break;
		if (!focus.clear) covered.push(focus.name);
		if (!reachedQty && focus.name.startsWith("qty-")) {
			reachedQty = true;
			await shot(`qty-${submit}`);
		}
	}
	expect(reachedQty).toBe(true);
	await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
	expect(covered).toEqual([]);
};
await page.setViewportSize({ width: 390, height: 800 });
await goto("/invoices/new", "New invoice");
await checkFocus("create");
const invoice = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1002");
await goto(`/invoices/${invoice._id}/edit`, "Edit invoice");
await checkFocus("edit");
JS
```

- **Focus fields in mobile WebKit.** On a new and a saved invoice, in portrait, with a short viewport, and in landscape, reach the fields with Tab, Shift+Tab, `focus()`, and a tap on a field that the bar half covers. Every focused field ends up clear of both bars. Notes stay clear while typing, and the page does not move while the mouse is held down.

```bash
$V drive --webkit invoice-editor/webkit-focus <<'JS'
const invoice = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1002");
const notes = page.getByRole("textbox", { name: "Notes" });
// WebKit scrolls a few frames after focus, so wait until the field stops moving
const settle = () => page.evaluate(async () => {
	const element = document.activeElement;
	const bar = document.querySelector("[data-invoice-form-bar]");
	const start = performance.now();
	let last, clear, still = 0;
	while (still < 10 || (!clear && performance.now() - start < 1000)) {
		await new Promise(requestAnimationFrame);
		const { top, bottom } = element.getBoundingClientRect();
		still = top === last ? still + 1 : 0;
		last = top;
		clear = top >= document.querySelector("header").getBoundingClientRect().bottom && bottom <= bar.getBoundingClientRect().top;
	}
	return { name: element.id || element.getAttribute("aria-label") || element.textContent.trim(), inBar: bar.contains(element), clear };
});
const halfCover = async (field) => {
	// Saved line items open over the next fields
	await page.keyboard.press("Escape");
	await expect(page.locator("[data-radix-popper-content-wrapper]")).toHaveCount(0);
	await field.evaluate((element) => {
		element.blur();
		scrollBy(0, element.getBoundingClientRect().top + 20 - document.querySelector("[data-invoice-form-bar]").getBoundingClientRect().top);
	});
	const { x, y } = await field.boundingBox();
	return [x + 30, y + 8];
};
const check = async (label, submit) => {
	const covered = [];
	const record = async (how) => {
		const focus = await settle();
		if (!focus.inBar && !focus.clear) covered.push(`${how} ${focus.name}`);
		return focus;
	};
	const client = page.getByRole("combobox").first();
	const fields = await page.locator("form input:visible, form textarea").all();
	expect(fields.length).toBeGreaterThanOrEqual(7);
	await client.focus();
	await page.evaluate(() => scrollTo(0, 0));
	const visited = { Tab: [], "Shift+Tab": [] };
	for (const key of ["Tab", "Shift+Tab"]) {
		for (let i = 0; i < 40; i++) {
			await page.keyboard.press(key);
			const { name, inBar } = await record(key);
			if (key === "Tab" ? inBar : name === "client") break;
			visited[key].push(name);
		}
	}
	expect(visited.Tab).toContain("notes");
	expect(visited["Shift+Tab"]).toEqual(visited.Tab.toReversed());
	await page.evaluate(() => scrollTo(0, 0));
	for (const field of fields) {
		await field.evaluate((element) => element.focus());
		await expect(field).toBeFocused();
		await record("focus()");
	}
	await shot(`${label}-notes`);
	for (const field of fields) {
		await page.touchscreen.tap(...(await halfCover(field)));
		await expect(field).toBeFocused();
		await record("tap");
	}
	await page.mouse.move(...(await halfCover(notes)));
	const before = await page.evaluate(() => scrollY);
	await page.mouse.down();
	await expect(notes).toBeFocused();
	await settle();
	expect(await page.evaluate(() => scrollY)).toBe(before);
	await page.mouse.up();
	await record("click");
	await page.keyboard.type("one\ntwo\nthree\nfour\nfive");
	await record("typing");
	log(label, submit, "covered:", covered);
	return covered.map((each) => `${label} ${each}`);
};
const covered = [];
for (const [label, width, height] of [["portrait", 393, 659], ["short", 393, 400], ["landscape", 734, 343], ["small-landscape", 568, 320]]) {
	await page.setViewportSize({ width, height });
	for (const [route, heading, submit] of [["/invoices/new", "New invoice", "Create invoice"], [`/invoices/${invoice._id}/edit`, "Edit invoice", "Save changes"]]) {
		await goto(route, heading);
		await expect(page.getByRole("button", { name: submit })).toBeVisible();
		await page.getByRole("button", { name: "Add expense" }).click();
		covered.push(...(await check(`${label}-${route.split("/").pop()}`, submit)));
	}
}
expect(covered).toEqual([]);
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
await page.getByRole("button", { name: "Create", exact: true }).click();
await page.getByRole("menuitem", { name: "New invoice" }).click();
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

- `Qty` is a number field, so the browser reports a lone `.` as blank and `1.` as `1`, although both show as typed.
- `INV-1008` appears shortly after the form does. Wait for it before submitting, or the form refuses because the number is missing.
- Saved line items come only from invoices made through the form, so the seeded clients have none.
- Validation uses a browser alert. The helper records and accepts it.
- Do not change source files while the form has unsaved changes. A hot reload then opens the browser's own leave message with nothing to answer it, and later `drive` commands hang. Run `stop` and `start` to recover.
- The helper accepts every browser dialog, which leaves the page. To test staying, call `page.removeAllListeners("dialog")` and dismiss it yourself.
- Back only asks if the page before it is in the app and was opened by a link. After `goto`, the browser shows its own message instead.
