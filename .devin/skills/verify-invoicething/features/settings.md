# Settings

Settings lets a user choose the defaults for new invoices, how invoices look, and the app's theme.

## Sub-features

- `settings-defaults` saves the tax rate, due date, and payment instructions.
- `settings-numbering` changes the invoice prefix.
- `settings-applied` uses the defaults on the next invoice.
- `settings-branding` changes the invoice design, logo, colours, and font.
- `settings-theme` switches between the light, dark, and system themes.

## How to get to it (user POV)

- Choose the gear at the bottom of the sidebar.
- On a phone, open the sidebar from the top left, then choose the gear.

## Driving it with control.mjs

Preconditions: the seed data is unchanged. The prefix is `INV`, tax is 0%, and invoices are due in 14 days.

- **Save defaults and see them applied.** Set 10% tax and the prefix `PARE`. They are still there after a reload, and the next invoice is `PARE-1008` with tax in its total.

```bash
$V drive settings/defaults <<'JS'
await goto("/settings", "Settings");
await expect(page.getByLabel("Invoice Prefix")).toHaveValue("INV");
await page.getByLabel("Default Tax Rate (%)").fill("10");
await page.getByLabel("Invoice Prefix").fill("pare");
await page.getByLabel("Payment Instructions").fill("Pay to account 12345");
await page.getByRole("button", { name: "Save Settings" }).click();
await expect(page.getByText("Settings saved successfully", { exact: true })).toBeVisible();
await shot("saved");
await goto("/settings", "Settings");
await expect(page.getByLabel("Invoice Prefix")).toHaveValue("PARE");
await expect(page.getByLabel("Default Tax Rate (%)")).toHaveValue("10");
expect((await db("settings"))[0]).toMatchObject({ taxRate: 0.1, invoicePrefix: "PARE" });
await goto("/invoices/new", "Create new invoice");
await expect(page.getByLabel("Invoice number *")).toHaveValue("PARE-1008");
await page.getByRole("combobox").filter({ hasText: "Select a client..." }).click();
await page.getByRole("option", { name: /Acme Studio/ }).click();
await page.getByPlaceholder("Service or product description").fill("Taxed work");
await page.getByLabel("Rate").fill("100");
await page.getByRole("button", { name: "Create invoice" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await expect(page.getByRole("main")).toContainText("$110.00");
await expect(page.getByRole("main")).toContainText("Pay to account 12345");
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
- `settings-branding` has no recipe yet. Report it as not driven.
