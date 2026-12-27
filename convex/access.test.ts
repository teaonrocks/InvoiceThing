/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

type Backend = ReturnType<typeof convexTest<typeof schema.tables>>;
type Caller = Pick<Backend, "query" | "mutation">;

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

async function setup() {
	const t = convexTest(schema, modules);
	return {
		t,
		owner: await createAccount(t, "owner"),
		other: await createAccount(t, "other"),
		storageId: await t.run((ctx) => ctx.storage.store(new Blob(["receipt"]))),
	};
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
		history: await ctx.db.query("clientLineItemHistory").collect(),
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
		"clients:update": { clientId, name: "Changed" },
		"files:generateUploadUrl": {},
		"files:getFileUrl": { storageId },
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
		"invoices:remove": { invoiceId },
		"invoices:removeMany": { invoiceIds: [invoiceId] },
		"invoices:update": { ...invoiceFields, userId, clientId, invoiceId },
		"invoices:updateStatus": { invoiceId, status: "paid" },
		"invoices:updateStatusBulk": { invoiceIds: [invoiceId], status: "paid" },
		"settings:get": { userId },
		"settings:getNextInvoiceNumber": { userId },
		"settings:upsert": { userId, paymentInstructions: "Changed" },
		"users:getCurrentUser": { clerkId },
		"users:getUser": { userId },
		"users:store": { clerkId, email: "changed@example.com" },
	};
}

// Files do not record an owner, so these only require a signed-in user.
const SIGNED_IN_ONLY = ["files:generateUploadUrl", "files:getFileUrl"];

async function findPublicFunctions() {
	const found: Record<string, "query" | "mutation"> = {};
	for (const [path, load] of Object.entries(modules)) {
		if (path.includes("_generated")) continue;
		const module = (await load()) as Record<string, unknown>;
		for (const [name, value] of Object.entries(module)) {
			const fn = value as { isPublic?: boolean; isQuery?: boolean } | null;
			if (!fn?.isPublic) continue;
			const id = `${path.replace(/^\.\/|\.ts$/g, "")}:${name}`;
			found[id] = fn.isQuery ? "query" : "mutation";
		}
	}
	return found;
}

/** Resolves to the data returned, or null when access was refused. */
async function attempt(
	caller: Caller,
	id: string,
	type: "query" | "mutation",
	args: object,
) {
	try {
		return type === "query"
			? await caller.query(makeFunctionReference<"query">(id), args)
			: await caller.mutation(makeFunctionReference<"mutation">(id), args);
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
