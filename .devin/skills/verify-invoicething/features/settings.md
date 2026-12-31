# Settings

Settings lets a user choose the defaults for new invoices, how invoices look, and the app's theme.

## Sub-features

- `settings-defaults` saves the tax rate, due date, and payment instructions.
- `settings-numbering` changes the invoice prefix.
- `settings-applied` uses the defaults on the next invoice.
- `settings-branding` changes the invoice design, logo, colours, and font.
- `settings-theme` switches between the light, dark, and system themes.

## How to get to it (user POV)

- Choose the gear in the top bar.
- On a phone, open the menu at the top right, then choose `Settings`.

## Driving it with control.mjs

Preconditions: the seed data is unchanged. The prefix is `INV`, tax is 0%, and invoices are due in 14 days.

- **Save defaults and see them applied.** Set 10% tax and the prefix `PARE`. They are still there after a reload, and the next invoice is `PARE-1008` with tax in its total.

```bash
$V drive settings/defaults <<'JS'
await goto("/settings", "Settings");
await expect(page.getByLabel("Prefix")).toHaveValue("INV");
await page.getByLabel("Tax rate (%)").fill("10");
await page.getByLabel("Prefix").fill("pare");
await page.getByLabel("Payment instructions").fill("Pay to account 12345");
await page.getByRole("button", { name: "Save settings" }).click();
await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
await shot("saved");
await goto("/settings", "Settings");
await expect(page.getByLabel("Prefix")).toHaveValue("PARE");
await expect(page.getByLabel("Tax rate (%)")).toHaveValue("10");
expect((await db("settings"))[0]).toMatchObject({ taxRate: 0.1, invoicePrefix: "PARE" });
await goto("/invoices/new", "New invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("PARE-1008");
await page.getByRole("combobox").filter({ hasText: "Select a client" }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Taxed work");
await page.getByLabel("Rate").fill("100");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$110.00");
await expect(page.getByRole("main")).toContainText("Pay to account 12345");
JS
```

- **Replace the logo.** A logo that is uploaded and then replaced or left unsaved is deleted. The saved one stays. Settings cannot be saved while a logo uploads.

```bash
$V drive settings/logo <<'JS'
// Hold each upload while asked to
let holding = false;
let sendUpload;
await page.routeWebSocket(/\/sync/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		if (holding && JSON.parse(String(message)).udfPath === "files:upload") sendUpload = () => server.send(message);
		else server.send(message);
	});
});
const files = async () => (await db("files")).map((f) => f.storageId);
const upload = async (name) => {
	await page.locator('input[id^="settings-logo"]').first().setInputFiles({ name, mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 100 } }) });
	await page.getByRole("button", { name: "Use logo" }).click();
};
await goto("/settings", "Settings");
await expect(page.getByLabel("Prefix")).toHaveValue("INV");
await upload("first.png");
await expect.poll(async () => (await files()).length).toBe(1);
const [first] = await files();
await upload("second.png");
await expect.poll(async () => { const now = await files(); return now.length === 1 && now[0] !== first; }).toBe(true);
const [saved] = await files();
await page.getByRole("button", { name: "Save settings" }).click();
await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
await shot("saved");
holding = true;
await upload("third.png");
await expect.poll(() => Boolean(sendUpload)).toBe(true);
await expect(page.getByRole("button", { name: "Save settings" })).toBeDisabled();
await page.locator("form").evaluate((form) => form.requestSubmit());
await shot("uploading");
sendUpload();
await expect(page.getByRole("button", { name: "Save settings" })).toBeEnabled();
expect((await db("settings"))[0].logoStorageId).toBe(saved);
await expect.poll(async () => (await files()).length).toBe(2);
await page.getByRole("link", { name: "Dashboard" }).first().click();
await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
await expect.poll(files).toEqual([saved]);
expect((await db("settings"))[0].logoStorageId).toBe(saved);
JS
```

- **Switch theme.** Choose `Dark`. The page turns dark and stays dark after a reload.

```bash
$V drive settings/theme <<'JS'
await goto("/settings", "Settings");
await page.getByText("Dark", { exact: true }).click();
await expect(page.locator("html")).toHaveClass(/dark/);
await goto("/dashboard", "Dashboard");
await expect(page.locator("html")).toHaveClass(/dark/);
await shot("dark");
await goto("/settings", "Settings");
await page.getByText("System", { exact: true }).click();
JS
```

## Gotchas

- The form shows placeholders until settings load. Wait for the prefix before typing, or the loaded values replace yours.
- The theme applies straight away and is kept in the browser, so `$V reseed` does not reset it.
- Changing the prefix continues the numbering. The starting number is used only for the first invoice.
- `settings-branding` has a recipe for the logo only. `onboarding` covers the first choice of design. Report the colours and font as not driven.
