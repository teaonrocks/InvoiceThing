# Clients

Clients lets a user keep the people and companies they bill, with contact details that appear on invoices.

## Sub-features

- `client-add` saves a client from the Clients page.
- `client-filter` narrows the list by name.
- `client-preview` shows a client's details in a dialog.
- `client-edit` changes a client's details.
- `client-delete` removes one client, or several at once.

## How to get to it (user POV)

- Choose `Clients` in the top bar, then `Add client`. On a phone, it is in the menu at the top right.
- Choose a row to preview it, then `Open client`.
- Open a row's menu for `Open client`, `Edit client`, and `Delete`.
- Tick one or more rows, then choose `Delete` above the table.
- Create a client while writing an invoice. [Create and edit an invoice](./invoice-editor.md) covers that path.

## Driving it with control.mjs

Preconditions: only `Northwind Design Co.` and `Acme Studio` exist.

- **Add and preview.** Add `Harbour Audio`, filter for it, and choose its row. The dialog shows the saved contact, and the database has the client.

```bash
$V drive clients/add <<'JS'
await goto("/clients", "Clients");
await page.getByRole("button", { name: "Add client" }).click();
const form = page.getByRole("dialog", { name: "Add client" });
await form.getByLabel("Name *").fill("Harbour Audio");
await form.getByLabel("Email").fill("accounts@harbour.example");
await form.getByLabel("Contact person").fill("Sam Reed");
await form.getByLabel("Street name").fill("4 Quay Road");
await shot("form");
await form.getByRole("button", { name: "Add client" }).click();
await expect(form).toBeHidden();
await page.getByRole("textbox", { name: "Filter by name" }).fill("harbour");
await expect(page.getByRole("checkbox", { name: /^Select client/ })).toHaveCount(1);
await page.getByRole("cell", { name: /^Harbour Audio/ }).click();
await expect(page.getByRole("dialog", { name: "Harbour Audio" })).toContainText("Sam Reed");
const saved = (await db("clients")).find((c) => c.name === "Harbour Audio");
expect(saved).toMatchObject({ email: "accounts@harbour.example", streetName: "4 Quay Road" });
JS
```

- **Edit from the profile.** Change the contact for `Acme Studio`. The new name is still there after a reload.

```bash
$V drive clients/edit <<'JS'
await goto("/clients", "Clients");
await page.getByRole("row", { name: /Acme Studio/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Open client" }).click();
await page.getByRole("button", { name: "Edit" }).click();
await page.getByLabel("Contact person").fill("Riley Chen");
await page.getByRole("button", { name: "Save changes" }).click();
await expect(page.getByRole("button", { name: "Save changes" })).toBeHidden();
await page.reload();
await expect(page.getByRole("main")).toContainText("Riley Chen");
JS
```

- **Edit from the row menu.** Choose `Edit client`. The form opens, ready to edit. This journey fails today. See Gotchas.

```bash
$V drive clients/edit-from-menu <<'JS'
await goto("/clients", "Clients");
await page.getByRole("row", { name: /Acme Studio/ }).getByRole("button", { name: /^Actions for/ }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await expect(page.getByLabel("Contact Person")).toHaveValue("Jordan Lee");
JS
```

- **Delete, with cancel first.** Cancel once, and the client stays. Confirm the second time, and it goes. Its invoices are kept.

```bash
$V drive clients/delete <<'JS'
await goto("/clients", "Clients");
const row = page.getByRole("row", { name: /Acme Studio/ });
const openDelete = async () => {
	await row.getByRole("button", { name: /^Actions for/ }).click();
	await page.getByRole("menuitem", { name: "Delete" }).click();
	return page.getByRole("alertdialog", { name: "Delete Acme Studio?" });
};
await (await openDelete()).getByRole("button", { name: "Cancel" }).click();
await expect(page.getByRole("alertdialog")).toBeHidden();
await page.keyboard.press("Escape");
await expect(row).toBeVisible();
await (await openDelete()).getByRole("button", { name: "Delete" }).click();
await expect(page.getByText("Acme Studio deleted", { exact: true })).toBeVisible();
await expect(row).toBeHidden();
expect(await db("clients")).toHaveLength(1);
expect(await db("invoices")).toHaveLength(7);
JS
```

- **Delete several.** Tick both clients and delete them. The empty state appears.

```bash
$V drive clients/bulk-delete <<'JS'
await goto("/clients", "Clients");
await page.getByRole("checkbox", { name: "Select client Acme Studio" }).click();
await page.getByRole("checkbox", { name: "Select client Northwind Design Co." }).click();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("alertdialog", { name: "Delete 2 clients?" }).getByRole("button", { name: "Delete" }).click();
await expect(page.getByText("No clients yet")).toBeVisible();
expect(await db("clients")).toHaveLength(0);
JS
```

## Gotchas

- `clients/edit-from-menu` fails because of an app bug: `Edit client` opens the profile without starting the edit. Keep the journey as it is until the app is fixed.
- Run `$V reseed` between these journeys. They delete each other's clients.
- Adding a client shows no confirmation message. The dialog closing and the new row are the only signs.
- Cancelling the delete dialog leaves the row's menu open. Press Escape before using the page again.
