# Clients

Clients lets a user keep the people and companies they bill, with contact details that appear on invoices.

## Sub-features

- `client-add` saves a client from the Clients page.
- `client-filter` narrows the list by name.
- `client-totals` shows what a client owes, on their page and in the list, with whoever is furthest behind first.
- `client-edit` changes a detail in place on the client's page.
- `client-quick-edit` changes a client's details in a side panel, without leaving the list.
- `client-invoice` starts an invoice with the client already chosen.
- `client-unsaved` asks before leaving a client with unsaved changes.
- `client-delete` removes one client, or several at once.
- `client-selection` keeps each tick with its client when the list changes.

## How to get to it (user POV)

- Choose `Clients` in the top bar, then `Add client`. On a phone, `Clients` is in the bottom bar, and its round `Create` button has `New client`.
- Choose a row to open the client. Choose any detail there to change it.
- On the client's page, choose `Invoice client`, or open the `More actions` menu for `Delete client`.
- Open a row's menu for `Edit client` and `Delete`.
- Tick one or more rows, then choose `Delete` above the table. On a phone, choose `Select` first, and `Done` to stop.
- Create a client while writing an invoice. [Create and edit an invoice](./invoice-editor.md) covers that path.

## Driving it with control.mjs

Preconditions: only `Northwind Design Co.` and `Acme Studio` exist.

- **Add and open.** Add `Harbour Audio`, filter for it, and choose its row. The page shows the saved contact, and the database has the client.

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
await expect(page.getByRole("heading", { name: "Harbour Audio", level: 1 })).toBeVisible();
await expect(page.getByRole("button", { name: /^Edit Contact person/ })).toContainText("Sam Reed");
await expect(page.getByText("No invoices yet")).toBeVisible();
const saved = (await db("clients")).find((c) => c.name === "Harbour Audio");
expect(saved).toMatchObject({ email: "accounts@harbour.example", streetName: "4 Quay Road" });
JS
```

- **What each client owes.** Northwind is further behind, so it comes first. Acme's page adds up its sent and overdue invoices, and lists the overdue one first.

```bash
$V drive clients/totals <<'JS'
await goto("/clients", "Clients");
const rows = page.getByRole("row");
await expect(rows.nth(1)).toContainText(/Northwind Design Co\..*\$3,690\.00\$2,800\.00 overdue/);
await expect(rows.nth(2)).toContainText(/Acme Studio.*\$5,800\.00\$1,300\.00 overdue.*#INV-1002/);
await shot("list");
await rows.nth(2).getByRole("cell").nth(2).click();
await expect(page.getByRole("heading", { name: "Acme Studio", level: 1 })).toBeVisible();
await expect(page.getByText("2 unpaid invoices")).toBeVisible();
await expect(page.getByText("1 invoice, 28 days late")).toBeVisible();
const invoices = page.getByRole("button", { name: /#INV-/ });
await expect(invoices).toHaveCount(3);
await expect(invoices.nth(0)).toContainText("Overdue · 28 days late");
await expect(invoices.nth(1)).toContainText("Sent · due in 12 days");
await shot("client");
await invoices.nth(0).click();
await expect(page.getByRole("dialog")).toContainText("Product photography");
JS
```

- **Edit in place.** Enter saves, Escape does not, and choosing something else saves. A cleared email is removed, and the address stays as it was.

```bash
$V drive clients/edit <<'JS'
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
const detail = (name) => page.getByRole("button", { name: new RegExp(`^Edit ${name}`) });
const input = (name) => page.getByRole("textbox", { name, exact: true });
await detail("Contact person").click();
await input("Contact person").fill("Nobody");
await input("Contact person").press("Escape");
await expect(detail("Contact person")).toContainText("Jordan Lee");
await expect(detail("Contact person")).toBeFocused();
await page.keyboard.press("Enter");
await input("Contact person").fill("Riley Chen");
await shot("editing");
await input("Contact person").press("Enter");
await expect(detail("Contact person")).toContainText("Riley Chen");
await detail("Email").click();
await input("Email").fill("riley@bad_domain");
await input("Email").press("Enter");
await expect(page.getByRole("alert")).toHaveText("Enter a valid email address");
await shot("invalid");
await input("Email").fill("");
await detail("Name").click();
await expect(detail("Email")).toContainText("Not set");
await input("Name").fill("Acme Studios");
await input("Name").press("Enter");
await expect(page.getByRole("heading", { name: "Acme Studios", level: 1 })).toBeVisible();
await detail("Address").click();
await page.getByLabel("Unit number").fill("12-34");
await shot("address");
await page.getByRole("button", { name: "Save", exact: true }).click();
await expect(detail("Address")).toContainText("Unit 12-34");
await page.reload();
await expect(detail("Address")).toContainText("Unit 12-34");
const saved = (await db("clients")).find((c) => c.name === "Acme Studios");
expect(saved).toMatchObject({ contactPerson: "Riley Chen", streetName: "88 Creative Lane", unitNumber: "12-34", postalCode: "10013" });
expect(saved).not.toHaveProperty("email");
JS
```

- **A save that fails.** The test refuses the save. The old name comes back, and the detail opens again with what was typed.

```bash
$V drive clients/edit-refused <<'JS'
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails") {
			socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] }));
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Name/ }).click();
await page.getByRole("textbox", { name: "Name" }).fill("Acme Studios");
await page.getByRole("textbox", { name: "Name" }).press("Enter");
await expect(page.getByText("Couldn't save the client", { exact: true })).toBeVisible();
await expect(page.getByRole("heading", { name: "Acme Studio", exact: true, level: 1 })).toBeVisible();
await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Acme Studios");
expect((await db("clients")).map((c) => c.name).sort()).toEqual(["Acme Studio", "Northwind Design Co."]);
JS
```

- **Two tabs.** One tab stops hearing from the server, and another changes the email. The first then changes the name. Both changes are kept.

```bash
$V drive clients/two-tabs <<'JS'
let isStale = false;
const stale = await context.newPage();
await stale.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	server.onMessage((message) => {
		if (!isStale) socket.send(message);
	});
});
const edit = async (tab, name, value) => {
	await tab.getByRole("button", { name: new RegExp(`^Edit ${name}`) }).click();
	await tab.getByRole("textbox", { name, exact: true }).fill(value);
	await tab.keyboard.press("Enter");
};
const acme = async () => (await db("clients")).find((c) => c.name.startsWith("Acme"));
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await expect(page.getByRole("button", { name: /^Edit Email/ })).toBeVisible();
await stale.goto(page.url());
await expect(stale.getByRole("button", { name: /^Edit Email/ })).toContainText("accounts@acme.example");
isStale = true;
await edit(page, "Email", "new@acme.example");
await expect.poll(async () => (await acme()).email).toBe("new@acme.example");
await expect(stale.getByRole("button", { name: /^Edit Email/ })).toContainText("accounts@acme.example");
await edit(stale, "Name", "Acme Studios");
await expect.poll(async () => (await acme()).name).toBe("Acme Studios");
expect(await acme()).toMatchObject({ email: "new@acme.example", contactPerson: "Jordan Lee", streetName: "88 Creative Lane", postalCode: "10013" });
await stale.close();
JS
```

- **A save that fails after leaving.** The test refuses the first save. The list shows the old contact and offers `Try again`. The offer outlasts another message, and saves what was typed.

```bash
$V drive clients/leave-refused <<'JS'
let refused = 0;
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails" && refused++ === 0) {
			setTimeout(() => socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] })), 1500);
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await page.getByRole("textbox", { name: "Contact person" }).fill("Riley Chen");
await page.getByRole("link", { name: "Back to clients" }).click();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
await expect(page.getByText("Couldn't save Acme Studio", { exact: true })).toBeVisible();
await expect(page.getByText("Jordan Lee")).toBeVisible();
await page.getByRole("button", { name: "Actions for Northwind Design Co." }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
await page.getByRole("dialog").getByLabel("Contact person").fill("Sam Morgan");
await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
await expect(page.getByText("Client saved", { exact: true })).toBeVisible();
await expect(page.getByText("Couldn't save Acme Studio", { exact: true })).toBeVisible();
await shot("refused");
await page.getByRole("button", { name: "Try again" }).click();
await expect(page.getByText("Riley Chen")).toBeVisible();
await expect(page.getByText("Couldn't save Acme Studio", { exact: true })).toBeHidden();
expect((await db("clients")).find((c) => c.name === "Acme Studio").contactPerson).toBe("Riley Chen");
JS
```

- **Trying again after a newer change.** The save fails, and the tab then stops hearing from the server while another changes the same contact. `Try again` keeps the newer one, and shows what was typed.

```bash
$V drive clients/retry-newer <<'JS'
let held;
let release;
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	server.onMessage((message) => (held ? held.push(message) : socket.send(message)));
	release = () => {
		held.forEach((message) => socket.send(message));
		held = undefined;
	};
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails") {
			setTimeout(() => socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] })), 1500);
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
const acmeUrl = page.url();
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await page.getByRole("textbox", { name: "Contact person" }).fill("Riley Chen");
await page.getByRole("link", { name: "Back to clients" }).click();
await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
held = [];
const other = await context.newPage();
await other.goto(acmeUrl);
await other.getByRole("button", { name: /^Edit Contact person/ }).click();
await other.getByRole("textbox", { name: "Contact person" }).fill("Kim Tan");
await other.keyboard.press("Enter");
await expect.poll(async () => (await db("clients")).find((c) => c.name === "Acme Studio").contactPerson).toBe("Kim Tan");
await other.close();
await expect(page.getByText("Jordan Lee")).toBeVisible();
await page.getByRole("button", { name: "Try again" }).click();
release();
await expect(page.getByText("Acme Studio has newer details", { exact: true })).toBeVisible();
await expect(page.getByText("They were kept. Yours were: Riley Chen", { exact: true })).toBeVisible();
await shot("newer");
expect((await db("clients")).find((c) => c.name === "Acme Studio").contactPerson).toBe("Kim Tan");
JS
```

- **Escape keeps the offer.** After a save fails, cancel another edit with Escape. `Try again` is still there. Escape closes it only when it has the focus.

```bash
$V drive clients/escape-keeps-offer <<'JS'
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails") {
			setTimeout(() => socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] })), 1500);
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await page.getByRole("textbox", { name: "Contact person" }).fill("Riley Chen");
await page.getByRole("link", { name: "Back to clients" }).click();
const retry = page.getByRole("button", { name: "Try again" });
await expect(retry).toBeVisible();
await page.getByRole("link", { name: "Northwind Design Co." }).click();
await page.getByRole("button", { name: /^Edit Email/ }).click();
await page.getByRole("textbox", { name: "Email" }).press("Escape");
await expect(page.getByRole("button", { name: /^Edit Email/ })).toBeFocused();
await page.waitForTimeout(500);
await expect(retry).toBeVisible();
await retry.focus();
await page.keyboard.press("Escape");
await expect(retry).toBeHidden();
JS
```

- **Open again while a save is failing.** Save a contact, and choose it again before the save is refused. What was typed comes back.

```bash
$V drive clients/reopen-refused <<'JS'
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails") {
			setTimeout(() => socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] })), 1500);
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
const input = page.getByRole("textbox", { name: "Contact person" });
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await input.fill("Riley Chen");
await input.press("Enter");
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await expect(input).toBeVisible();
await expect(page.getByText("Couldn't save the client", { exact: true })).toBeVisible();
await expect(input).toHaveValue("Riley Chen");
JS
```

- **A detail typed back.** In the side panel, change the name and put it back. Another tab then renames the client. Saving a new email from the panel keeps that name.

```bash
$V drive clients/typed-back <<'JS'
await goto("/clients", "Clients");
await page.getByRole("button", { name: "Actions for Acme Studio" }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
const panel = page.getByRole("dialog");
await panel.getByLabel("Name *").fill("Acme");
await panel.getByLabel("Name *").fill("Acme Studio");
const other = await context.newPage();
await other.goto(page.url());
await other.getByRole("link", { name: "Acme Studio" }).click();
await other.getByRole("button", { name: /^Edit Name/ }).click();
await other.getByRole("textbox", { name: "Name" }).fill("Acme Films");
await other.keyboard.press("Enter");
await expect(panel.getByLabel("Name *")).toHaveValue("Acme Films");
await other.close();
await panel.getByLabel("Email").fill("films@acme.example");
await panel.getByRole("button", { name: "Save changes" }).click();
await expect(panel).toBeHidden();
expect((await db("clients")).find((c) => c.email === "films@acme.example").name).toBe("Acme Films");
JS
```

- **A refused save in the side panel.** The panel stays open with what was typed, and the focus returns to `Save changes`.

```bash
$V drive clients/panel-refused <<'JS'
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails") {
			socket.send(JSON.stringify({ type: "MutationResponse", requestId: request.requestId, success: false, result: "Refused by the test", logLines: [] }));
		} else {
			server.send(message);
		}
	});
});
await goto("/clients", "Clients");
await page.getByRole("button", { name: "Actions for Acme Studio" }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
const panel = page.getByRole("dialog");
await panel.getByLabel("Contact person").fill("Riley Chen");
await panel.getByLabel("Contact person").press("Enter");
await expect(page.getByText("Couldn't save the client", { exact: true })).toBeVisible();
await expect(panel.getByLabel("Contact person")).toHaveValue("Riley Chen");
await expect(panel.getByRole("button", { name: "Save changes" })).toBeFocused();
JS
```

- **Keep the page of a long list.** With twelve clients, edit one on page two. The list stays on page two. Filtering goes back to the first page, and deleting everyone on page two shows page one.

```bash
$V drive clients/keep-page <<'JS'
await goto("/clients", "Clients");
for (let i = 1; i <= 10; i++) {
	await page.getByRole("button", { name: "Add client" }).click();
	await page.getByLabel("Name *").fill(`Studio ${String(i).padStart(2, "0")}`);
	await page.getByLabel("Name *").press("Enter");
	await expect(page.getByRole("dialog")).toBeHidden();
}
await page.getByRole("button", { name: "Next page" }).click();
await expect(page.getByText("Page 2 of 2")).toBeVisible();
await page.getByRole("button", { name: "Actions for Studio 10" }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
await page.getByRole("dialog").getByLabel("Contact person").fill("Riley Chen");
await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
await expect(page.getByRole("row", { name: /Studio 10/ })).toContainText("Riley Chen");
await expect(page.getByText("Page 2 of 2")).toBeVisible();
await shot("page-two");
await page.getByRole("textbox", { name: "Filter by name" }).fill("acme");
await expect(page.getByRole("link", { name: "Acme Studio" })).toBeVisible();
await page.getByRole("textbox", { name: "Filter by name" }).fill("");
await page.getByRole("button", { name: "Next page" }).click();
await page.getByRole("checkbox", { name: "Select all" }).click();
await page.getByRole("button", { name: "Delete", exact: true }).click();
await page.getByRole("alertdialog", { name: "Delete 2 clients?" }).getByRole("button", { name: "Delete" }).click();
await expect(page.getByRole("link", { name: "Northwind Design Co." })).toBeVisible();
await expect(page.getByRole("checkbox", { name: /^Select client/ })).toHaveCount(10);
JS
```

- **A slow save in the side panel.** The test holds the save back. The fields are locked until it finishes, so nothing typed can be lost.

```bash
$V drive clients/slow-panel-save <<'JS'
let release;
await page.routeWebSocket(/\/sync$/, (socket) => {
	const server = socket.connectToServer();
	socket.onMessage((message) => {
		const request = JSON.parse(message);
		if (request.type === "Mutation" && request.udfPath === "clients:updateDetails") release = () => server.send(message);
		else server.send(message);
	});
});
await goto("/clients", "Clients");
await page.getByRole("button", { name: "Actions for Acme Studio" }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
const panel = page.getByRole("dialog");
await panel.getByLabel("Contact person").fill("Riley Chen");
await panel.getByRole("button", { name: "Save changes" }).click();
await expect(panel.getByRole("button", { name: "Saving…" })).toBeVisible();
await expect(panel.getByLabel("Email")).toBeDisabled();
await expect(panel.getByLabel("Postal code")).toBeDisabled();
await page.keyboard.press("Escape");
await expect(panel).toBeVisible();
await shot("saving");
release();
await expect(panel).toBeHidden();
expect((await db("clients")).find((c) => c.name === "Acme Studio").contactPerson).toBe("Riley Chen");
JS
```

- **Deleted while being edited.** Acme is deleted in another tab while its side panel has unsaved changes. The panel closes, and Northwind's then shows only Northwind's details.

```bash
$V drive clients/deleted-while-editing <<'JS'
await goto("/clients", "Clients");
await page.getByRole("button", { name: "Actions for Acme Studio" }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
const panel = page.getByRole("dialog");
await panel.getByLabel("Contact person").fill("Riley Chen");
await panel.getByLabel("Email").fill("riley@acme.example");
const other = await context.newPage();
await other.goto(page.url());
await other.getByRole("button", { name: "Actions for Acme Studio" }).click();
await other.getByRole("menuitem", { name: "Delete" }).click();
await other.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
await expect(other.getByText("Acme Studio deleted", { exact: true })).toBeVisible();
await other.close();
await expect(panel).toBeHidden();
await page.getByRole("button", { name: "Actions for Northwind Design Co." }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
await expect(panel.getByLabel("Name *")).toHaveValue("Northwind Design Co.");
await expect(panel.getByLabel("Contact person")).toHaveValue("Alex Morgan");
await expect(panel.getByLabel("Email")).toHaveValue("billing@northwind.example");
JS
```

- **Edit without leaving the list.** Choose `Edit client` from the row menu. Closing with a change asks first, and saving updates the row.

```bash
$V drive clients/edit-from-menu <<'JS'
await goto("/clients", "Clients");
const actions = page.getByRole("button", { name: "Actions for Acme Studio" });
const panel = page.getByRole("dialog", { name: "Edit Acme Studio" });
const open = async () => {
	await actions.click();
	await page.getByRole("menuitem", { name: "Edit client" }).click();
	await expect(panel.getByLabel("Contact person")).toHaveValue("Jordan Lee");
};
await open();
await panel.getByLabel("Contact person").fill("Riley Chen");
await expect(panel).toBeInViewport({ ratio: 1 });
await shot("panel");
await page.keyboard.press("Escape");
const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
await ask.getByRole("button", { name: "Keep editing" }).click();
await expect(panel.getByLabel("Contact person")).toHaveValue("Riley Chen");
await panel.getByRole("button", { name: "Close" }).click();
await ask.getByRole("button", { name: "Discard changes" }).click();
await expect(panel).toBeHidden();
await open();
await panel.getByLabel("Contact person").fill("Riley Chen");
await panel.getByRole("button", { name: "Save changes" }).click();
await expect(panel).toBeHidden();
await expect(page.getByText("Client saved", { exact: true })).toBeVisible();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
await expect(page.getByRole("row", { name: /Acme Studio/ })).toContainText("Riley Chen");
expect((await db("clients")).find((c) => c.name === "Acme Studio")).toMatchObject({ contactPerson: "Riley Chen", email: "accounts@acme.example", postalCode: "10013" });
JS
```

- **Invoice a client.** Choose `Invoice client`. Acme is already chosen, also after a reload. Cancel goes back to Acme without asking. The new invoice then appears on their page.

```bash
$V drive clients/invoice <<'JS'
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
const heading = (name) => expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
await page.getByRole("link", { name: "Invoice client" }).click();
await heading("New invoice");
await expect(page.locator("#client")).toContainText("Acme Studio");
await page.reload();
await expect(page.locator("#client")).toContainText("Acme Studio");
await shot("form");
await page.getByRole("button", { name: "Cancel" }).first().click();
await heading("Acme Studio");
await page.getByRole("link", { name: "Invoice client" }).click();
await expect(page.locator("#client")).toContainText("Acme Studio");
await page.getByPlaceholder("Service or product description").fill("Launch film");
await page.getByLabel("Rate").fill("900");
await page.getByRole("button", { name: "Create invoice" }).click();
await heading("Acme Studio");
await expect(page.getByRole("main")).toContainText("#INV-1008");
const acme = (await db("clients")).find((c) => c.name === "Acme Studio");
expect((await db("invoices")).filter((i) => i.clientId === acme._id)).toHaveLength(4);
JS
```

- **Leave with unsaved changes.** Change the address and go back to the list. The first time, keep editing. The second time, discard, and nothing is saved.

```bash
$V drive clients/unsaved <<'JS'
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Address/ }).click();
const street = page.getByLabel("Street name");
await street.fill("4 Quay Road");
const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
await page.getByRole("link", { name: "Back to clients" }).click();
await expect(ask).toContainText("You'll lose your changes to this client.");
await shot("ask");
await ask.getByRole("button", { name: "Keep editing" }).click();
await expect(street).toHaveValue("4 Quay Road");
await page.getByRole("link", { name: "Back to clients" }).click();
await ask.getByRole("button", { name: "Discard changes" }).click();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
expect((await db("clients")).find((c) => c.name === "Acme Studio").streetName).toBe("88 Creative Lane");
JS
```

- **Leave straight after typing.** Change the contact, then choose `Back to clients` without pressing Enter. It is saved, and nothing is asked.

```bash
$V drive clients/leave-saves <<'JS'
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await page.getByRole("textbox", { name: "Contact person" }).fill("Riley Chen");
await page.getByRole("link", { name: "Back to clients" }).click();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
await expect(page.getByText("Riley Chen")).toBeVisible();
await expect.poll(async () => (await db("clients")).find((c) => c.name === "Acme Studio").contactPerson).toBe("Riley Chen");
JS
```

- **Switch client while editing.** Open Acme's address, then open Northwind through search. It shows Northwind's details, and saving leaves Acme alone.

```bash
$V drive clients/switch-then-edit <<'JS'
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Address/ }).click();
await page.keyboard.press("Control+k");
await page.getByPlaceholder("Search invoices, clients, and pages").fill("northwind");
await page.getByRole("option", { name: "Northwind Design Co.", exact: true }).click();
await expect(page.getByRole("heading", { name: "Northwind Design Co.", level: 1 })).toBeVisible();
await expect(page.getByRole("button", { name: /^Edit Address/ })).toContainText("12 Market Street");
await page.getByRole("button", { name: /^Edit Contact person/ }).click();
await page.getByRole("textbox", { name: "Contact person" }).fill("Riley Chen");
await page.keyboard.press("Enter");
await expect.poll(async () => (await db("clients")).map((c) => `${c.name}: ${c.contactPerson}`).sort()).toEqual(["Acme Studio: Jordan Lee", "Northwind Design Co.: Riley Chen"]);
JS
```

- **Delete from the client page.** Change the address, then delete the client. It goes without asking about the change.

```bash
$V drive clients/delete-from-page <<'JS'
await goto("/clients", "Clients");
await page.getByRole("link", { name: "Acme Studio" }).click();
await page.getByRole("button", { name: /^Edit Address/ }).click();
await page.getByLabel("Street name").fill("4 Quay Road");
await page.getByRole("button", { name: "More actions" }).click();
await page.getByRole("menuitem", { name: "Delete client" }).click();
await page.getByRole("dialog", { name: "Delete Acme Studio?" }).getByRole("button", { name: "Delete" }).click();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
await expect(page.getByText("Acme Studio deleted", { exact: true })).toBeVisible();
expect(await db("clients")).toHaveLength(1);
JS
```

- **On a phone.** The list shows who owes what without scrolling sideways, and the client's page is one column.

```bash
$V drive clients/phone <<'JS'
await page.setViewportSize({ width: 390, height: 844 });
await goto("/clients", "Clients");
await expect(page.getByText("$1,300.00 overdue")).toBeInViewport({ ratio: 1 });
const table = page.locator('[data-slot="table-container"]');
expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
await shot("list");
await page.getByRole("button", { name: "Actions for Acme Studio" }).click();
await page.getByRole("menuitem", { name: "Edit client" }).click();
await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
await shot("panel");
await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
await page.getByRole("link", { name: "Acme Studio" }).click();
await expect(page.getByText("2 unpaid invoices")).toBeVisible();
await shot("client");
await page.getByRole("button", { name: /^Edit Address/ }).click();
await shot("address");
expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
JS
```

- **Create from the phone menu.** `New client` opens the form over the dashboard. The full name shows in the list.

```bash
$V drive clients/phone-create <<'JS'
const name = "Harbour Audio and Post Production Partners International";
await page.setViewportSize({ width: 390, height: 844 });
await goto("/dashboard", "Dashboard");
await page.getByRole("button", { name: "Create", exact: true }).click();
await expect(page.getByRole("menuitem")).toHaveText(["New invoice", "Scan receipt", "New client"]);
await shot("menu");
await page.getByRole("menuitem", { name: "New client" }).click();
const form = page.getByRole("dialog", { name: "Add client" });
await expect(form.getByLabel("Name *")).toBeFocused();
await form.getByLabel("Name *").fill(name);
await shot("form");
await form.getByRole("button", { name: "Add client" }).click();
await expect(form).toBeHidden();
await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Clients" }).click();
await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
const link = page.getByRole("link", { name });
for (const width of [390, 320]) {
	await page.setViewportSize({ width, height: 700 });
	await expect(link).toBeVisible();
	expect(await link.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	const table = page.locator('[data-slot="table-container"]');
	expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
	await shot(`list-${width}`);
}
expect((await db("clients")).filter((c) => c.name === name)).toHaveLength(1);
JS
```

- **Delete several on a phone.** The ticks appear after `Select`. A tap on a row then ticks it, and `Done` clears the ticks.

```bash
$V drive clients/phone-select <<'JS'
await page.setViewportSize({ width: 390, height: 844 });
await goto("/clients", "Clients");
const boxes = page.getByRole("checkbox", { name: /^Select client/ });
const ticked = page.getByRole("checkbox", { name: /^Select client/, checked: true });
const select = page.getByRole("button", { name: "Select", exact: true });
const remove = page.getByRole("button", { name: "Delete", exact: true });
await expect(select).toBeVisible();
await expect(boxes).toHaveCount(0);
await select.click();
await expect(boxes).toHaveCount(2);
await expect(remove).toBeDisabled();
await page.getByText("Acme Studio", { exact: true }).click();
await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
await shot("selecting");
await page.getByRole("button", { name: "Done" }).click();
await expect(boxes).toHaveCount(0);
await select.click();
await expect(ticked).toHaveCount(0);
await page.getByRole("checkbox", { name: "Select all" }).click();
await remove.click();
await page.getByRole("alertdialog", { name: "Delete 2 clients?" }).getByRole("button", { name: "Delete" }).click();
await expect(page.getByText("No clients yet")).toBeVisible();
expect(await db("clients")).toHaveLength(0);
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

- Run `$V reseed` between these journeys. They delete each other's clients.
- Editing in place shows no message unless the save fails. The new value is the only sign.
- Adding a client closes the dialog and shows a message with the name, so match the name exactly when looking for the row.
- Cancelling the delete dialog leaves the row's menu open. Press Escape before using the page again.
- A closing dialog or an open menu hides the page from role locators, so a check that a row or tick is gone can pass too early. Check with text, or check something visible first.
