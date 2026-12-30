# Receipts and expenses

Receipts let a user add a reimbursable expense to an invoice, with a photo, and have it included in the total.

## Sub-features

- `receipt-quick` adds an expense from a phone, or from search on any device.
- `receipt-validation` refuses an expense without an amount.
- `receipt-editor` attaches a receipt while editing an invoice.
- `receipt-slow` holds back saving while a receipt uploads, and offers another try if it fails.
- `receipt-unsaved` deletes receipts that are replaced, removed, or left unsaved, and keeps saved ones.

## How to get to it (user POV)

- On a phone, choose the round `Create` button in the bottom bar, then `Scan receipt`.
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
await page.getByRole("button", { name: "Create", exact: true }).click();
await page.getByRole("menuitem", { name: "Scan receipt" }).click();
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

- **Save during a slow upload.** While a receipt uploads on a new invoice, the button, Enter, and a direct submit all save nothing. A cancelled upload never attaches, and its file is deleted. A failed one can be tried again, and the receipt is then saved.

```bash
$V drive receipts/slow-create <<'JS'
// Hold each upload until the journey sends it on or fails it
const held = [];
let discards = 0;
await page.routeWebSocket(/\/sync/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const { type, udfPath, requestId } = JSON.parse(String(message));
		if (udfPath === "files:discard") discards++;
		if (type !== "Action" || udfPath !== "files:upload") return server.send(message);
		held.push({
			finish: () => server.send(message),
			fail: () => socket.send(JSON.stringify({ type: "ActionResponse", requestId, success: false, result: "offline", logLines: [] })),
		});
	});
});
await goto("/invoices/new", "New invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-1008");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Stage lighting");
await page.getByLabel("Rate").fill("150");
await page.getByRole("button", { name: "Add expense" }).click();
await page.getByPlaceholder("Travel or materials").fill("Taxi");
const amount = page.getByRole("spinbutton", { name: "Amount" });
await amount.fill("24.50");
const attach = async () => page.locator('input[id^="claim-image-"]').setInputFiles({ name: "taxi.png", mimeType: "image/png", buffer: await page.screenshot() });
const uploading = page.getByRole("button", { name: "Uploading…" });
const create = page.getByRole("button", { name: "Create invoice" });
await attach();
await expect.poll(() => held.length).toBe(1);
await expect(uploading).toBeDisabled();
await expect(page.getByText("You can save when it finishes.")).toBeAttached();
await amount.press("Enter");
await page.locator("form").evaluate((form) => form.requestSubmit());
await amount.fill("25");
await shot("uploading");
expect(await db("invoices")).toHaveLength(7);
await page.getByRole("button", { name: "Cancel upload" }).click();
await expect(create).toBeEnabled();
await attach();
await expect.poll(() => held.length).toBe(2);
held[0].finish();
await expect.poll(() => discards).toBe(1);
await expect.poll(async () => (await db("files")).length).toBe(0);
await expect(uploading).toBeDisabled();
held[1].fail();
await expect(page.getByText("Try again, or save without it.")).toBeVisible();
await expect(create).toBeEnabled();
await shot("failed");
await page.getByRole("button", { name: "Try again", exact: true }).click();
await expect.poll(() => held.length).toBe(3);
await expect(uploading).toBeDisabled();
held[2].finish();
await expect(page.getByText("Receipt attached", { exact: true })).toBeVisible();
await create.click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
expect(await db("invoices")).toHaveLength(8);
expect(await db("files")).toHaveLength(1);
const claims = await db("claims");
expect(claims).toHaveLength(1);
expect(claims[0]).toMatchObject({ description: "Taxi", amount: 25 });
expect(claims[0].imageStorageId).toBeTruthy();
JS
```

- **Save during a slow upload, on a phone.** The same holds when editing `INV-1004`. A cancelled upload that fails says nothing, and a failed replacement keeps the current receipt. While the invoice saves, the receipt cannot be replaced.

```bash
$V drive receipts/slow-edit <<'JS'
// Hold each upload and the save until the journey sends them on
const held = [];
let sendSave;
await page.routeWebSocket(/\/sync/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const { type, udfPath, requestId } = JSON.parse(String(message));
		if (udfPath === "invoices:update") return (sendSave = () => server.send(message));
		if (type !== "Action" || udfPath !== "files:upload") return server.send(message);
		held.push({
			finish: () => server.send(message),
			fail: () => socket.send(JSON.stringify({ type: "ActionResponse", requestId, success: false, result: "offline", logLines: [] })),
		});
	});
});
await page.setViewportSize({ width: 320, height: 700 });
const before = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1004");
await goto(`/invoices/${before._id}/edit`, "Edit invoice");
await page.getByRole("button", { name: "Add expense" }).click();
await page.getByPlaceholder("Travel or materials").fill("Parking");
await page.getByRole("spinbutton", { name: "Amount" }).fill("45");
const attach = async (picker) => page.locator(`input[id$="-${picker}"]`).setInputFiles({ name: "parking.png", mimeType: "image/png", buffer: await page.screenshot() });
const center = (locator) => locator.evaluate((element) => element.scrollIntoView({ block: "center" }));
const cancelUpload = page.getByRole("button", { name: "Cancel upload" });
const attached = page.getByText("Receipt attached", { exact: true });
await attach("gallery");
await expect.poll(() => held.length).toBe(1);
await cancelUpload.click();
await attach("gallery");
await expect.poll(() => held.length).toBe(2);
await expect(page.getByRole("button", { name: "Uploading…" })).toBeDisabled();
await page.getByRole("spinbutton", { name: "Amount" }).press("Enter");
await page.locator("form").evaluate((form) => form.requestSubmit());
await center(cancelUpload);
await shot("uploading");
held[0].fail();
held[1].finish();
await expect(attached).toBeVisible();
expect(sendSave).toBeUndefined();
await expect(page.getByText("Couldn't upload the image")).toHaveCount(0);
await attach("gallery-replace");
await expect.poll(() => held.length).toBe(3);
held[2].fail();
await expect(page.getByText("save with the current one.")).toBeVisible();
await expect(attached).toBeVisible();
const retry = page.getByRole("button", { name: "Try again", exact: true });
await center(retry);
await shot("failed");
await retry.click();
await expect.poll(() => held.length).toBe(4);
held[3].finish();
await expect(attached).toBeVisible();
await page.getByRole("button", { name: "Save changes" }).click();
await expect.poll(() => Boolean(sendSave)).toBe(true);
await expect(page.locator('input[id$="-gallery-replace"]')).toBeDisabled();
sendSave();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
const [claim] = await db("claims");
expect(claim).toMatchObject({ invoiceId: before._id, amount: 45 });
expect(claim.imageStorageId).toBeTruthy();
JS
```

- **Leave receipts unsaved.** On a new invoice, a replaced receipt, a removed one, and the one attached when the form is discarded are all deleted. So is the one in a closed `Upload receipt` form.

```bash
$V drive receipts/unsaved <<'JS'
const files = async () => (await db("files")).map((f) => f.storageId);
const stored = async () => (await db("_storage")).length;
const before = await stored();
const attach = async (input) => page.locator(input).setInputFiles({ name: "taxi.png", mimeType: "image/png", buffer: await page.screenshot() });
const attached = page.getByText("Receipt attached", { exact: true });
await goto("/invoices/new", "New invoice");
await page.getByRole("button", { name: "Add expense" }).click();
await attach('input[id^="claim-image-"]');
await expect(attached).toBeVisible();
const [first] = await files();
await attach('input[id^="claim-image-"]');
await expect.poll(async () => { const now = await files(); return now.length === 1 && now[0] !== first; }).toBe(true);
await page.getByRole("button", { name: "Remove receipt" }).click();
await expect.poll(files).toEqual([]);
await attach('input[id^="claim-image-"]');
await expect(attached).toBeVisible();
expect(await files()).toHaveLength(1);
await shot("attached");
await page.getByRole("button", { name: "Cancel", exact: true }).first().click();
await page.getByRole("alertdialog").getByRole("button", { name: "Discard changes" }).click();
await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
await expect.poll(files).toEqual([]);
await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole("button", { name: "Create", exact: true }).click();
await page.getByRole("menuitem", { name: "Scan receipt" }).click();
await attach("#quick-receipt-gallery");
await expect(attached).toBeVisible();
expect(await files()).toHaveLength(1);
await page.keyboard.press("Escape");
await expect.poll(files).toEqual([]);
expect(await stored()).toBe(before);
JS
```

- **Replace a saved receipt, then leave.** The saved receipt of `INV-1004` is kept and the unsaved replacement is deleted. Leaving while a save is still being sent keeps its receipt.

```bash
$V drive receipts/keep-saved <<'JS'
// Hold saves until the journey sends them on, along with anything sent after
const queue = [];
let holding = false;
await page.routeWebSocket(/\/sync/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		if (JSON.parse(String(message)).udfPath === "invoices:update" && holding) queue.push(() => {});
		if (queue.length) queue.push(() => server.send(message));
		else server.send(message);
	});
});
const files = async () => (await db("files")).map((f) => f.storageId);
const attach = async () => page.locator('input[id^="claim-image-"]').setInputFiles({ name: "parking.png", mimeType: "image/png", buffer: await page.screenshot() });
const attached = page.getByText("Receipt attached", { exact: true });
const leave = async () => {
	await page.getByRole("button", { name: "Cancel", exact: true }).first().click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Discard changes" }).click();
	await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
};
const invoice = (await db("invoices")).find((i) => i.invoiceNumber === "INV-1004");
await goto(`/invoices/${invoice._id}/edit`, "Edit invoice");
await page.getByRole("button", { name: "Add expense" }).click();
await page.getByPlaceholder("Travel or materials").fill("Parking");
await page.getByRole("spinbutton", { name: "Amount" }).fill("45");
await attach();
await expect(attached).toBeVisible();
await page.getByRole("button", { name: "Save changes" }).click();
await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
const [saved] = await files();
await page.getByRole("link", { name: "Edit" }).click();
await expect(attached).toBeVisible();
await attach();
await expect.poll(async () => (await files()).length).toBe(2);
await expect(attached).toBeVisible();
await leave();
await expect.poll(files).toEqual([saved]);
expect((await db("claims"))[0].imageStorageId).toBe(saved);
await page.getByRole("link", { name: "Edit" }).click();
await expect(attached).toBeVisible();
await attach();
await expect.poll(async () => (await files()).length).toBe(2);
await expect(attached).toBeVisible();
const replacement = (await files()).find((id) => id !== saved);
holding = true;
await page.getByRole("button", { name: "Save changes" }).click();
await expect.poll(() => queue.length).toBeGreaterThan(0);
await page.getByRole("link", { name: "Invoices", exact: true }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Discard changes" }).click();
await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
await shot("left-while-saving");
const send = queue.splice(0);
holding = false;
send.forEach((next) => next());
await expect.poll(files).toEqual([replacement]);
expect((await db("claims"))[0].imageStorageId).toBe(replacement);
JS
```

## Gotchas

- A receipt left by closing the browser is deleted three days later, so its file is still there straight after.

- The bottom bar and its receipt button exist only below 768 px.
- File inputs are hidden behind styled labels. Set files on the input, do not click it.
- Receipts are resized in the browser before upload, so wait for `Receipt attached` before saving.
- Expenses added from the phone form use the tax rate in Settings. The seed's rate is zero.
