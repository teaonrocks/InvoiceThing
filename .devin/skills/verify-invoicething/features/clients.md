# Clients

Clients lets a user keep the people and companies they bill, with contact details that appear on invoices.

## Sub-features

- `client-add` saves a client from the Clients page.
- `client-filter` narrows the list by name.
- `client-preview` shows a client's details in a dialog.
- `client-edit` changes a client's details.
- `client-delete` removes one client, or several at once.
- `client-selection` keeps each tick with its client when the list changes.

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

- **Switch client, then edit.** From one client, open another through search and choose `Edit`. The form has the second client's details, and saving leaves the first one alone.

```bash
$V drive clients/switch-then-edit <<'JS'
await goto("/clients", "Clients");
await page.getByRole("cell", { name: /^Acme Studio/ }).click();
await page.getByRole("link", { name: "Open client" }).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await page.keyboard.press("Control+k");
await page.getByPlaceholder("Search invoices, clients, and pages").fill("northwind");
await page.getByRole("option", { name: "Northwind Design Co.", exact: true }).click();
await expect(page.getByRole("heading", { name: "Northwind Design Co.", level: 1 })).toBeVisible();
await page.getByRole("button", { name: "Edit" }).click();
await expect(page.getByLabel("Name *")).toHaveValue("Northwind Design Co.");
await expect(page.getByLabel("Contact person")).toHaveValue("Alex Morgan");
await shot("form");
await page.getByRole("button", { name: "Save changes" }).click();
await expect(page.getByText("Client saved", { exact: true })).toBeVisible();
expect((await db("clients")).map((c) => `${c.name}: ${c.contactPerson}`).sort()).toEqual(["Acme Studio: Jordan Lee", "Northwind Design Co.: Alex Morgan"]);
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

- **Keep the right client ticked.** Tick `Acme Studio`, add a client in another tab, then delete `Northwind Design Co.` from its menu. Only Acme stays ticked, and `Delete` removes only Acme.

```bash
$V drive clients/selection <<'JS'
const add = async (tab, name) => {
	await tab.getByRole("button", { name: "Add client" }).click();
	await tab.getByLabel("Name *").fill(name);
	await tab.getByLabel("Name *").press("Enter");
	await expect(tab.getByRole("dialog")).toBeHidden();
};
await goto("/clients", "Clients");
const ticked = page.getByRole("checkbox", { name: /^Select client/, checked: true });
const expectGone = (name) => expect(page.getByText(name, { exact: true })).toHaveCount(0);
const expectNothingTicked = async () => {
	await expect(page.getByRole("checkbox", { name: "Select all", checked: false })).toBeVisible();
	await expect(ticked).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeHidden();
};
const expectOnlyAcme = async () => {
	await expect(ticked).toHaveCount(1);
	await expect(ticked).toHaveAccessibleName("Select client Acme Studio");
	await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
};
await page.getByRole("checkbox", { name: "Select client Acme Studio" }).click();
const other = await context.newPage();
await other.goto(page.url());
await add(other, "Harbour Audio");
await other.close();
await expect(page.getByRole("row", { name: /Harbour Audio/ })).toBeVisible();
await expectOnlyAcme();
await shot("after-add");
await page.getByRole("row", { name: /Northwind/ }).getByRole("button").click();
await page.getByRole("menuitem", { name: "Delete" }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await expectGone("Northwind Design Co.");
await expectOnlyAcme();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await expectGone("Acme Studio");
await expectNothingTicked();
expect((await db("clients")).map((c) => c.name)).toEqual(["Harbour Audio"]);
JS
```

- **Delete several, with a failure partway.** The test refuses the second of three deletes. The two clients that are left stay ticked, and deleting again removes them.

```bash
$V drive clients/bulk-delete-partial <<'JS'
let deletes = 0;
let failing = true;
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (failing && request.type === "Mutation" && request.udfPath === "clients:remove" && ++deletes === 2) {
			socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] }));
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("button", { name: "Add client" }).click();
await page.getByLabel("Name *").fill("Harbour Audio");
await page.getByLabel("Name *").press("Enter");
await expect(page.getByRole("row", { name: /Harbour Audio/ })).toBeVisible();
const boxes = page.getByRole("checkbox", { name: /^Select client/ });
const ticked = page.getByRole("checkbox", { name: /^Select client/, checked: true });
const remove = async () => {
	await page.getByRole("button", { name: "Delete", exact: true }).click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
};
await page.getByRole("checkbox", { name: "Select all" }).click();
await expect(page.getByText("3 selected", { exact: true })).toBeVisible();
await remove();
await expect(boxes).toHaveCount(2);
await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeEnabled();
await expect(ticked).toHaveCount(2);
await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
await shot("two-left");
expect(await db("clients")).toHaveLength(2);
failing = false;
await remove();
await expect(page.getByText("No clients yet")).toBeVisible();
expect(await db("clients")).toHaveLength(0);
JS
```

## Gotchas

- `clients/edit-from-menu` fails because of an app bug: `Edit client` opens the profile without starting the edit. Keep the journey as it is until the app is fixed.
- Run `$V reseed` between these journeys. They delete each other's clients.
- Adding a client shows no confirmation message. The dialog closing and the new row are the only signs.
- Cancelling the delete dialog leaves the row's menu open. Press Escape before using the page again.
- A closing dialog or an open menu hides the page from role locators, so a check that a row or tick is gone can pass too early. Check with text, or check something visible first.
