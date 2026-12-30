/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);
const { backfillClaimSummaries } = internal.migrations.backfillClaimSummaries;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const expense = (amount: number, imageStorageId?: Id<"_storage">) => ({
	description: "Taxi",
	amount,
	date: 1,
	imageStorageId,
});

async function setup() {
	const t = convexTest(schema, modules);
	const as = t.withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, { clerkId: "owner" });
	const clientId = await as.mutation(api.clients.create, {
		userId,
		name: "Client",
	});
	const receipt = await as.action(api.files.upload, {
		bytes: new TextEncoder().encode("receipt").buffer,
		contentType: "image/png",
	});
	const fields = {
		userId,
		clientId,
		invoiceNumber: "INV-0001",
		issueDate: 1,
		dueDate: 2,
		lineItems: [{ description: "Design", quantity: 1, unitPrice: 100 }],
	};
	const createInvoice = (claims?: ReturnType<typeof expense>[]) =>
		as.mutation(api.invoices.create, { ...fields, claims, status: "draft" });
	/** What the database holds, rather than what a query works out. */
	const readStored = (invoiceId: Id<"invoices">) =>
		t.run(async (ctx) => {
			const invoice = await ctx.db.get(invoiceId);
			return [
				invoice?.claimsCount,
				invoice?.claimsTotal,
				invoice?.claimsMissingReceipt,
			];
		});
	/** Makes every invoice look as it did before summaries were stored. */
	const clearSummaries = () =>
		t.run(async (ctx) => {
			for (const { _id } of await ctx.db.query("invoices").collect()) {
				await ctx.db.patch(_id, {
					claimsCount: undefined,
					claimsTotal: undefined,
					claimsMissingReceipt: undefined,
				});
			}
		});
	const readInvoices = () => t.run((ctx) => ctx.db.query("invoices").collect());
	const finishBackfill = () => t.finishAllScheduledFunctions(vi.runAllTimers);
	return {
		t,
		as,
		clientId,
		receipt,
		fields,
		createInvoice,
		readStored,
		clearSummaries,
		readInvoices,
		finishBackfill,
	};
}

test("saving an invoice stores the summary of its claims", async () => {
	const { as, receipt, fields, createInvoice, readStored } = await setup();
	const invoiceId = await createInvoice([expense(12.5, receipt), expense(30)]);
	expect(await readStored(invoiceId)).toEqual([2, 42.5, 1]);
	expect(await readStored(await createInvoice())).toEqual([0, 0, 0]);

	await as.mutation(api.invoices.update, {
		...fields,
		invoiceId,
		claims: [expense(5), expense(6), expense(7, receipt)],
	});
	expect(await readStored(invoiceId)).toEqual([3, 18, 2]);

	await as.mutation(api.invoices.addClaimToInvoice, {
		invoiceId,
		...expense(2, receipt),
	});
	expect(await readStored(invoiceId)).toEqual([4, 20, 2]);

	await as.mutation(api.invoices.update, { ...fields, invoiceId });
	expect(await readStored(invoiceId)).toEqual([0, 0, 0]);
});

test("adding a claim before the backfill counts the earlier claims", async () => {
	const { as, createInvoice, readStored, clearSummaries } = await setup();
	const invoiceId = await createInvoice([expense(10)]);
	await clearSummaries();

	await as.mutation(api.invoices.addClaimToInvoice, {
		invoiceId,
		...expense(5),
	});
	expect(await readStored(invoiceId)).toEqual([2, 15, 2]);
});

test("seeded invoices store the summary of their claims", async () => {
	const { t } = await setup();
	const { year } = await t.mutation(
		internal.migrations.seedWrappedYear.seedWrappedYear,
		{ clerkId: "owner" },
	);
	await t.mutation(
		internal.migrations.seedMockDashboardData.seedMockDashboardData,
		{ clerkId: "owner" },
	);

	const { invoices, claims } = await t.run(async (ctx) => ({
		invoices: await ctx.db.query("invoices").collect(),
		claims: await ctx.db.query("claims").collect(),
	}));
	expect(invoices).toHaveLength(24);
	const withClaims = invoices.filter(({ claimsCount }) => claimsCount !== 0);
	expect(
		withClaims.map((invoice) => [
			new Date(invoice.issueDate).toISOString().slice(0, 10),
			invoice.claimsCount,
			invoice.claimsTotal,
			invoice.claimsMissingReceipt,
		]),
	).toEqual([
		[`${year}-04-07`, 1, 45, 1],
		[`${year}-05-12`, 1, 75, 1],
	]);
	expect(
		claims.map(({ invoiceId, amount, imageStorageId }) => [
			invoiceId,
			amount,
			imageStorageId,
		]),
	).toEqual(withClaims.map((i) => [i._id, i.claimsTotal, undefined]));
});

test("invoices without a summary are listed with their claims", async () => {
	const { t, as, receipt, createInvoice, clearSummaries } = await setup();
	const partial = await createInvoice([expense(12.5, receipt), expense(30)]);
	await createInvoice();
	await clearSummaries();
	await t.run((ctx) => ctx.db.patch(partial, { claimsCount: 0 }));

	const expected = [
		{ claimsCount: 0, claimsTotal: 0, claimsMissingReceipt: 0 },
		{ claimsCount: 2, claimsTotal: 42.5, claimsMissingReceipt: 1 },
	];
	expect(await as.query(api.invoices.listByUser, {})).toMatchObject(expected);
	expect(await as.query(api.invoices.getByUser, {})).toMatchObject(expected);
});

test("invoices with a summary are listed without reading their claims", async () => {
	const { t, as, createInvoice } = await setup();
	const invoiceId = await createInvoice([expense(30)]);
	// Differs from the claims, which shows where the listed values come from.
	const stored = { claimsCount: 7, claimsTotal: 700, claimsMissingReceipt: 3 };
	await t.run((ctx) => ctx.db.patch(invoiceId, stored));

	expect(await as.query(api.invoices.listByUser, {})).toMatchObject([stored]);
	expect(await as.query(api.invoices.getByUser, {})).toMatchObject([stored]);
});

test("old tabs still get each invoice's client, and new ones do not", async () => {
	const { as, clientId, createInvoice } = await setup();
	const invoiceId = await createInvoice([expense(30)]);
	const saved = {
		_id: invoiceId,
		clientId,
		invoiceNumber: "INV-0001",
		total: 130,
		claimsCount: 1,
		claimsTotal: 30,
		claimsMissingReceipt: 1,
	};

	const [listed] = await as.query(api.invoices.listByUser, {});
	expect(listed).toMatchObject(saved);
	expect(listed).not.toHaveProperty("client");
	const client = await as.query(api.clients.get, { clientId });
	expect(client?.name).toBe("Client");
	expect(await as.query(api.invoices.getByUser, {})).toEqual([
		{ ...listed, client },
	]);

	await as.mutation(api.clients.remove, { clientId });
	expect(await as.query(api.invoices.getByUser, {})).toEqual([
		{ ...listed, client: null },
	]);
});

test("the backfill covers every invoice and changes nothing the second time", async () => {
	const {
		t,
		receipt,
		createInvoice,
		clearSummaries,
		readInvoices,
		finishBackfill,
	} = await setup();
	for (let i = 0; i < 7; i++) {
		await createInvoice(i % 2 ? [expense(i, receipt), expense(1)] : undefined);
	}
	const original = await readInvoices();
	await clearSummaries();

	expect(await t.mutation(backfillClaimSummaries, { batchSize: 3 })).toEqual({
		isDone: false,
		updated: 3,
	});
	await finishBackfill();
	expect(await readInvoices()).toEqual(original);

	expect(await t.mutation(backfillClaimSummaries, {})).toEqual({
		isDone: true,
		updated: 0,
	});
	expect(await readInvoices()).toEqual(original);
});

test("a backfill batch ends early when its invoices have many claims", async () => {
	const { t, createInvoice, clearSummaries, readInvoices, finishBackfill } =
		await setup();
	for (const count of [0, 4, 6, 25, 0, 3]) {
		await createInvoice(Array.from({ length: count }, () => expense(2)));
	}
	const original = await readInvoices();
	await clearSummaries();
	const countSaved = async () =>
		(await readInvoices()).filter((i) => i.claimsCount !== undefined).length;

	// The first three have 10 claims between them. The fourth goes over.
	expect(await t.mutation(backfillClaimSummaries, { maxClaims: 10 })).toEqual({
		isDone: false,
		updated: 3,
	});
	expect(await countSaved()).toBe(3);

	// An invoice over the limit gets a batch of its own.
	expect(await t.mutation(backfillClaimSummaries, { maxClaims: 10 })).toEqual({
		isDone: false,
		updated: 1,
	});
	expect(await countSaved()).toBe(4);

	await finishBackfill();
	expect(await readInvoices()).toEqual(original);
});

test("the backfill keeps summaries saved while it runs", async () => {
	const { t, as, createInvoice, readStored, clearSummaries, finishBackfill } =
		await setup();
	const first = await createInvoice([expense(1)]);
	const second = await createInvoice([expense(2)]);
	const third = await createInvoice([expense(3)]);
	await clearSummaries();

	await t.mutation(backfillClaimSummaries, { batchSize: 1 });
	for (const invoiceId of [first, second]) {
		await as.mutation(api.invoices.addClaimToInvoice, {
			invoiceId,
			...expense(10),
		});
	}
	await finishBackfill();

	expect(await readStored(first)).toEqual([2, 11, 2]);
	expect(await readStored(second)).toEqual([2, 12, 2]);
	expect(await readStored(third)).toEqual([1, 3, 1]);
});

test("a backfill that stopped partway continues with the invoices left", async () => {
	const { t, createInvoice, clearSummaries, readStored, finishBackfill } =
		await setup();
	const done = await createInvoice([expense(1)]);
	const left = await createInvoice([expense(2)]);
	await clearSummaries();
	await t.run((ctx) =>
		ctx.db.patch(done, {
			claimsCount: 1,
			claimsTotal: 1,
			claimsMissingReceipt: 1,
		}),
	);

	expect(await t.mutation(backfillClaimSummaries, {})).toEqual({
		isDone: true,
		updated: 1,
	});
	await finishBackfill();
	expect(await readStored(left)).toEqual([1, 2, 1]);
});
