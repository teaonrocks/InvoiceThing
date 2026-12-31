# Onboarding

Shown once per account, before the first page. It ends when an invoice design is saved.

## Sub-features

- `onboarding-existing` tells people from before designs existed what is new, starting with the new name, then asks which design to use.
- `onboarding-new` asks a new account for a design, then payment instructions and a logo, and opens the new invoice form.

## How to get to it (user POV)

- Sign in for the first time, or for the first time since invoice designs were added. Any page with the top bar shows it first.

## Driving it with control.mjs

`makeOld()` and `makeNew()` set up the two kinds of account.

- **Existing user.** Any page shows `InvoiceThing is now Pare Invoice` first, and never the page behind, because people could start typing in it. The design starts on Classic, and going back keeps what was picked. Continuing keeps the other settings and opens the page that was asked for. It is not shown again.

```bash
$V drive onboarding/existing <<'JS'
const news = page.getByRole("heading", { name: "InvoiceThing is now Pare Invoice", level: 1 });
const step = page.getByRole("heading", { name: "Choose how your invoices look", level: 1 });
const design = (name) => page.getByRole("radio", { name });
const next = page.getByRole("button", { name: "Continue" });
const settings = async () => (await db("settings"))[0];
await goto("/dashboard", "Dashboard");
const { origin } = new URL(page.url());
await page.goto("about:blank");
await makeOld();
const before = await settings();
expect(before.invoiceDesign).toBeUndefined();
const probe = await context.newPage();
try {
	await probe.addInitScript(() => {
		window.headings = new Set();
		new MutationObserver(() => {
			const heading = document.querySelector("h1");
			if (heading) window.headings.add(heading.textContent);
		}).observe(document, { childList: true, subtree: true });
	});
	await probe.goto(`${origin}/invoices/new`);
	await expect(probe.getByRole("button", { name: "Continue" })).toBeVisible();
	expect(await probe.evaluate(() => [...window.headings])).toEqual(["InvoiceThing is now Pare Invoice"]);
} finally {
	await probe.close();
}
await goto("/invoices", "InvoiceThing is now Pare Invoice");
await expect(page.getByRole("link", { name: "New invoice" })).toHaveCount(0);
await shot("news");
await page.setViewportSize({ width: 390, height: 844 });
await shot("news-phone");
await next.click();
await expect(step).toBeFocused();
await shot("design-phone");
await page.setViewportSize({ width: 1440, height: 1000 });
await expect(page.getByText("Your invoices use Classic now")).toBeVisible();
await expect(design("Classic")).toBeChecked();
await page.getByText("Modern", { exact: true }).click();
await page.getByRole("button", { name: "Back" }).click();
await expect(news).toBeFocused();
await next.click();
await expect(design("Modern")).toBeChecked();
await shot("design");
expect(await settings()).toEqual(before);
await next.click();
await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
expect(await settings()).toEqual({ ...before, invoiceDesign: "modern", invoiceAccentColor: "#0A0A0A", invoiceSecondaryColor: "#F5F5F5", invoiceFontFamily: "inter", updatedAt: expect.any(Number) });
await goto("/settings", "Settings");
await expect(design("Modern")).toBeChecked();
JS
```

- **New user.** The design starts on Modern. Payment instructions and a logo show in the preview as they are added, and going back keeps them. The logo can be chosen with the keyboard, `Continue` waits while it is opened, and a wide one does not cover the text on a phone in either design. Continuing saves everything and opens a new invoice that shows them.

```bash
$V drive onboarding/new <<'JS'
const step = page.getByRole("heading", { name: "Choose how your invoices look", level: 1 });
const details = page.getByRole("heading", { name: "Tell clients how to pay you", level: 1 });
const next = page.getByRole("button", { name: "Continue" });
const back = page.getByRole("button", { name: "Back" });
const payment = page.getByLabel("Payment instructions");
const preview = page.getByLabel("Invoice preview");
await page.goto("about:blank");
await makeNew();
await goto("/dashboard", "Choose how your invoices look");
await expect(page.getByRole("radio", { name: "Modern" })).toBeChecked();
await expect(back).toHaveCount(0);
await shot("design");
await next.click();
await expect(details).toBeFocused();
await payment.fill("PayNow 9123 4567");
await expect(preview).toContainText("PayNow 9123 4567");
await page.keyboard.press("Tab");
await expect(page.locator('input[type="file"]')).toBeFocused();
// Open the image slowly, like an old phone
await page.evaluate(() => {
	const open = window.createImageBitmap;
	window.createImageBitmap = async (...args) => {
		window.createImageBitmap = open;
		await new Promise((resolve) => (window.finishOpening = resolve));
		return open(...args);
	};
});
const mark = await page.locator("main svg").first().boundingBox();
await page.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { ...mark, width: 150 } }) });
await expect(page.getByText("Opening logo…")).toBeVisible();
await expect(next).toBeDisabled();
await page.locator("form").evaluate((form) => form.requestSubmit());
await expect(details).toBeVisible();
await page.evaluate(() => window.finishOpening());
await page.getByRole("button", { name: "Use logo" }).click();
await expect(page.getByRole("img", { name: "Invoice logo" })).toBeVisible();
await shot("details");
await page.setViewportSize({ width: 390, height: 844 });
await shot("details-phone");
const checkPreview = async () => {
	const box = (locator) => locator.boundingBox();
	const [paper, logo, total] = await Promise.all([preview, preview.getByRole("img"), preview.getByText("$1,280.00").last()].map(box));
	expect(logo.width).toBeGreaterThan(40);
	expect(total.x + total.width).toBeLessThan(paper.x + paper.width);
	const range = (locator) => locator.evaluate((element) => {
		const text = document.createRange();
		text.selectNodeContents(element);
		return text.getBoundingClientRect().right;
	});
	expect(await range(preview.getByText(/^invoice$/i))).toBeLessThanOrEqual(logo.x);
	expect(await range(preview.getByText("#INV-0001"))).toBeLessThanOrEqual(logo.x);
};
await page.setViewportSize({ width: 320, height: 568 });
await checkPreview();
await back.click();
await expect(step).toBeFocused();
await page.getByText("Classic", { exact: true }).click();
await next.click();
await checkPreview();
await preview.scrollIntoViewIfNeeded();
await shot("classic-small-phone");
await page.setViewportSize({ width: 1440, height: 1000 });
await checkPreview();
await shot("classic");
await back.click();
await page.getByText("Modern", { exact: true }).click();
await next.click();
await expect(payment).toHaveValue("PayNow 9123 4567");
await expect(page.getByRole("img", { name: "Invoice logo" })).toBeVisible();
expect(await db("settings")).toEqual([]);
await next.click();
await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible();
await expect(page.getByLabel("Invoice number *")).toHaveValue("INV-0001");
await expect(preview).toContainText("PayNow 9123 4567");
await shot("first-invoice");
const [saved] = await db("settings");
expect(saved).toMatchObject({ invoiceDesign: "modern", paymentInstructions: "PayNow 9123 4567", invoicePrefix: "INV" });
expect((await db("files")).map((file) => file.storageId)).toEqual([saved.logoStorageId]);
await goto("/dashboard", "Dashboard");
await expect(page.getByText("No invoices yet")).toBeVisible();
JS
```

- **New user who skips the details.** Leaving both blank still finishes.

```bash
$V drive onboarding/skip <<'JS'
await page.goto("about:blank");
await makeNew();
await goto("/dashboard", "Choose how your invoices look");
await page.getByText("Classic", { exact: true }).click();
await page.getByRole("button", { name: "Continue" }).click();
await expect(page.getByRole("heading", { name: "Tell clients how to pay you", level: 1 })).toBeVisible();
await page.getByRole("button", { name: "Continue" }).click();
await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible();
const [saved] = await db("settings");
expect(saved.invoiceDesign).toBe("classic");
expect(saved.paymentInstructions).toBeUndefined();
expect(saved.logoStorageId).toBeUndefined();
JS
```

## Gotchas

- Nothing is saved until the last `Continue`, so reloading starts again.
- The Wrapped line shows only in the first two weeks of January, for people who sent invoices last year.
- `/wrapped` has no top bar, so it opens without the onboarding.
