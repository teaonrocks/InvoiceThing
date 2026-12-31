/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

type Backend = ReturnType<typeof convexTest<typeof schema.tables>>;
type Caller = Pick<Backend, "query" | "mutation" | "action">;
type FunctionType = "query" | "mutation" | "action";

const invoiceFields = {
	invoiceNumber: "INV-0001",
	issueDate: 1,
	dueDate: 2,
	lineItems: [{ description: "Design", quantity: 2, unitPrice: 5 }],
};

async function createAccount(t: Backend, clerkId: string) {
	const as = t.withIdentity({ subject: clerkId });
	const userId = await as.mutation(api.users.store, {
		clerkId,
		email: `${clerkId}@example.com`,
	});
	const clientId = await as.mutation(api.clients.create, {
		userId,
		name: `Client of ${clerkId}`,
	});
	const invoiceId = await as.mutation(api.invoices.create, {
		...invoiceFields,
		userId,
		clientId,
		status: "draft",
	});
	return { as, clerkId, userId, clientId, invoiceId };
}

function receipt() {
	return {
		bytes: new TextEncoder().encode("receipt").buffer,
		contentType: "image/png",
	};
}

/** A file uploaded before ownership was recorded. */
function storeOldFile(t: Backend) {
	return t.run((ctx) => ctx.storage.store(new Blob(["receipt"])));
}

async function setup() {
	const t = convexTest(schema, modules);
	const owner = await createAccount(t, "owner");
	const other = await createAccount(t, "other");
	const storageId = await owner.as.action(api.files.upload, receipt());
	return { t, owner, other, storageId };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function readDatabase(t: Backend) {
	return t.run(async (ctx) => ({
		users: await ctx.db.query("users").collect(),
		clients: await ctx.db.query("clients").collect(),
		invoices: await ctx.db.query("invoices").collect(),
		lineItems: await ctx.db.query("lineItems").collect(),
		claims: await ctx.db.query("claims").collect(),
		settings: await ctx.db.query("settings").collect(),
		files: await ctx.db.query("files").collect(),
	}));
}

/** Arguments that aim every public function at the owner's data. */
function attacksOn({ owner, storageId }: Setup): Record<string, object> {
	const { clerkId, userId, clientId, invoiceId } = owner;
	return {
		"clients:create": { userId, name: "Changed" },
		"clients:get": { clientId },
		"clients:getByUser": { userId },
		"clients:remove": { clientId },
		"clients:retryDetails": {
			clientId,
			changes: { name: "Changed" },
			original: { name: `Client of ${clerkId}` },
		},
		"clients:update": { clientId, name: "Changed" },
		"clients:updateDetails": { clientId, name: "Changed" },
		"files:discard": { storageId },
		"files:getFileUrl": { storageId },
		"files:keep": { storageIds: [storageId] },
		"files:upload": receipt(),
		"invoices:addClaimToInvoice": {
			invoiceId,
			description: "Changed",
			amount: 1,
			date: 1,
		},
		"invoices:create": { ...invoiceFields, userId, clientId, status: "draft" },
		"invoices:get": { invoiceId },
		"invoices:getByUser": { userId },
		"invoices:getLineItemHistoryByClient": { userId, clientId },
		"invoices:getStats": { userId },
		"invoices:listByUser": { userId },
		"invoices:remove": { invoiceId },
		"invoices:removeMany": { invoiceIds: [invoiceId] },
		"invoices:update": { ...invoiceFields, userId, clientId, invoiceId },
		"invoices:updateStatus": { invoiceId, status: "paid" },
		"invoices:updateStatusBulk": { invoiceIds: [invoiceId], status: "paid" },
		"settings:chooseDesign": {
			userId,
			invoiceDesign: "classic",
			invoiceAccentColor: "#000000",
			invoiceSecondaryColor: "#FFFFFF",
			invoiceFontFamily: "inter",
		},
		"settings:get": { userId },
		"settings:getDesignStatus": { userId },
		"settings:getNextInvoiceNumber": { userId },
		"settings:upsert": { userId, paymentInstructions: "Changed" },
		"users:getCurrentUser": { clerkId },
		"users:getUser": { userId },
		"users:store": { clerkId, email: "changed@example.com" },
	};
}

// Any signed-in user may upload a file. Renewing someone else's file reports it as
// missing, the same as one that never existed. files.test.ts covers that.
const SIGNED_IN_ONLY = ["files:upload", "files:keep"];

async function findPublicFunctions() {
	const found: Record<string, FunctionType> = {};
	for (const [path, load] of Object.entries(modules)) {
		if (path.includes("_generated")) continue;
		const module = (await load()) as Record<string, unknown>;
		for (const [name, value] of Object.entries(module)) {
			const fn = value as {
				isPublic?: boolean;
				isQuery?: boolean;
				isAction?: boolean;
			} | null;
			if (!fn?.isPublic) continue;
			const id = `${path.replace(/^\.\/|\.ts$/g, "")}:${name}`;
			found[id] = fn.isQuery ? "query" : fn.isAction ? "action" : "mutation";
		}
	}
	return found;
}

/** Resolves to the data returned, or null when access was refused. */
async function attempt(
	caller: Caller,
	id: string,
	type: FunctionType,
	args: object,
) {
	try {
		if (type === "query") {
			return await caller.query(makeFunctionReference<"query">(id), args);
		}
		if (type === "action") {
			return await caller.action(makeFunctionReference<"action">(id), args);
		}
		return await caller.mutation(makeFunctionReference<"mutation">(id), args);
	} catch (error) {
		expect(String(error)).toMatch(/Unauthorised|not found/);
		return null;
	}
}

test("every public function has an access test", async () => {
	expect(Object.keys(await findPublicFunctions()).sort()).toEqual(
		Object.keys(attacksOn(await setup())).sort(),
	);
});

describe.each([
	["another user", (s: Setup): Caller => s.other.as],
	["a signed-out visitor", (s: Setup): Caller => s.t],
	[
		"a login with no user record",
		(s: Setup): Caller => s.t.withIdentity({ subject: "unknown" }),
	],
])("%s", (who, getCaller) => {
	test("cannot read or change someone's data", async () => {
		const context = await setup();
		const caller = getCaller(context);
		const attacks = attacksOn(context);
		const before = await readDatabase(context.t);

		for (const [id, type] of Object.entries(await findPublicFunctions())) {
			if (who === "another user" && SIGNED_IN_ONLY.includes(id)) continue;
			expect(await attempt(caller, id, type, attacks[id]), id).toBeNull();
		}

		expect(await readDatabase(context.t)).toEqual(before);
	});
});

test("lists show only the caller's records when no user is given", async () => {
	const { t, owner, other } = await setup();
	const list = async (caller: Caller) => ({
		invoices: (await caller.query(api.invoices.listByUser, {})).map((i) => i._id),
		oldInvoices: (await caller.query(api.invoices.getByUser, {})).map(
			(i) => i._id,
		),
		clients: (await caller.query(api.clients.getByUser, {})).map((c) => c._id),
	});

	for (const { as, invoiceId, clientId } of [owner, other]) {
		expect(await list(as)).toEqual({
			invoices: [invoiceId],
			oldInvoices: [invoiceId],
			clients: [clientId],
		});
	}
	const nothing = { invoices: [], oldInvoices: [], clients: [] };
	expect(await list(t)).toEqual(nothing);
	expect(await list(t.withIdentity({ subject: "unknown" }))).toEqual(nothing);
});

test("someone else's client cannot be linked to your invoice", async () => {
	const { t, owner, other } = await setup();
	const before = await readDatabase(t);
	const args = {
		...invoiceFields,
		userId: other.userId,
		clientId: owner.clientId,
	};

	await expect(
		other.as.mutation(api.invoices.create, { ...args, status: "draft" }),
	).rejects.toThrow("Client not found");
	await expect(
		other.as.mutation(api.invoices.update, {
			...args,
			invoiceId: other.invoiceId,
		}),
	).rejects.toThrow("Client not found");
	expect(await readDatabase(t)).toEqual(before);
});

test("an invoice already linked to someone else's client hides it", async () => {
	const { t, owner, other } = await setup();
	await t.run((ctx) =>
		ctx.db.patch(other.invoiceId, { clientId: owner.clientId }),
	);

	const invoice = await other.as.query(api.invoices.get, {
		invoiceId: other.invoiceId,
	});
	const [listed] = await other.as.query(api.invoices.getByUser, {
		userId: other.userId,
	});
	expect(invoice?.client).toBeNull();
	expect(listed.client).toBeNull();
	const clients = await other.as.query(api.clients.getByUser, {});
	expect(clients.map((client) => client._id)).toEqual([other.clientId]);

	await expect(
		other.as.mutation(api.invoices.update, {
			...invoiceFields,
			userId: other.userId,
			clientId: owner.clientId,
			invoiceId: other.invoiceId,
		}),
	).rejects.toThrow("Client not found");
});

test("bulk changes are undone when one invoice belongs to someone else", async () => {
	const { t, owner, other } = await setup();
	const before = await readDatabase(t);
	const invoiceIds: Id<"invoices">[] = [other.invoiceId, owner.invoiceId];

	await expect(
		other.as.mutation(api.invoices.updateStatusBulk, {
			invoiceIds,
			status: "paid",
		}),
	).rejects.toThrow("Invoice not found");
	await expect(
		other.as.mutation(api.invoices.removeMany, { invoiceIds }),
	).rejects.toThrow("Invoice not found");
	expect(await readDatabase(t)).toEqual(before);
});

test("an owner can edit an invoice after deleting its client", async () => {
	const { owner } = await setup();
	const { as, userId, clientId, invoiceId } = owner;
	await as.mutation(api.clients.remove, { clientId });
	await as.mutation(api.invoices.update, {
		...invoiceFields,
		userId,
		clientId,
		invoiceId,
		notes: "Updated",
	});

	const invoice = await as.query(api.invoices.get, { invoiceId });
	expect(invoice).toMatchObject({ notes: "Updated", client: null, total: 10 });
});

test("a file can only be used by the person who uploaded it", async () => {
	const { t, owner, other, storageId } = await setup();
	const claim = { description: "Taxi", amount: 1, date: 1 };
	const attach = (account: typeof owner) => [
		account.as.mutation(api.settings.upsert, {
			userId: account.userId,
			logoStorageId: storageId,
		}),
		account.as.mutation(api.invoices.addClaimToInvoice, {
			...claim,
			invoiceId: account.invoiceId,
			imageStorageId: storageId,
		}),
		account.as.mutation(api.invoices.create, {
			...invoiceFields,
			userId: account.userId,
			clientId: account.clientId,
			status: "draft" as const,
			claims: [{ ...claim, imageStorageId: storageId }],
		}),
		account.as.mutation(api.invoices.update, {
			...invoiceFields,
			userId: account.userId,
			clientId: account.clientId,
			invoiceId: account.invoiceId,
			claims: [{ ...claim, imageStorageId: storageId }],
		}),
	];

	const before = await readDatabase(t);
	for (const result of await Promise.allSettled(attach(other))) {
		expect(result).toMatchObject({
			status: "rejected",
			reason: { message: expect.stringContaining("File not found") },
		});
	}
	expect(await readDatabase(t)).toEqual(before);

	await Promise.all(attach(owner));
	expect(await owner.as.query(api.files.getFileUrl, { storageId })).toEqual(
		expect.any(String),
	);
});

test("old files belong to the only account that uses them", async () => {
	const { t, owner, other } = await setup();
	const [used, shared, unused, logo] = await Promise.all(
		Array.from({ length: 4 }, () => storeOldFile(t)),
	);
	await t.run(async (ctx) => {
		for (const [invoiceId, imageStorageId] of [
			[owner.invoiceId, used],
			[owner.invoiceId, shared],
			[other.invoiceId, shared],
		] as const) {
			await ctx.db.insert("claims", {
				invoiceId,
				imageStorageId,
				description: "Taxi",
				amount: 1,
				date: 1,
				order: 0,
			});
		}
		await ctx.db.insert("settings", {
			userId: owner.userId,
			logoStorageId: logo,
			invoicePrefix: "INV",
			invoiceNumberStart: 1,
			dueDateDays: 14,
			taxRate: 0,
			createdAt: 1,
			updatedAt: 1,
		});
	});

	const canOpen = async (account: typeof owner, storageId: Id<"_storage">) =>
		(await account.as.query(api.files.getFileUrl, { storageId })) !== null;
	expect(await canOpen(owner, used)).toBe(true);
	expect(await canOpen(owner, logo)).toBe(true);
	for (const storageId of [used, logo, shared, unused]) {
		expect(await canOpen(other, storageId)).toBe(false);
		await expect(
			other.as.mutation(api.settings.upsert, {
				userId: other.userId,
				logoStorageId: storageId,
			}),
		).rejects.toThrow("File not found");
	}
	expect(await canOpen(owner, shared)).toBe(false);

	// Saving the invoice again keeps its receipt.
	await owner.as.mutation(api.invoices.update, {
		...invoiceFields,
		userId: owner.userId,
		clientId: owner.clientId,
		invoiceId: owner.invoiceId,
		claims: [
			{ description: "Taxi", amount: 1, date: 1, imageStorageId: used },
		],
	});
	expect(await canOpen(owner, used)).toBe(true);
});
