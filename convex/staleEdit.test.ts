/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

const design = { description: "Design", quantity: 1, unitPrice: 100 };
type Claim = {
	description: string;
	amount: number;
	date: number;
	imageStorageId?: Id<"_storage">;
};
const taxi = (imageStorageId?: Id<"_storage">): Claim => ({
	description: "Taxi",
	amount: 20,
	date: 1,
	...(imageStorageId && { imageStorageId }),
});
const refusal = "Invoice changed";

async function setup() {
	const t = convexTest(schema, modules);
	const as = t.withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, { clerkId: "owner" });
	const clientId = await as.mutation(api.clients.create, {
		userId,
		name: "Client",
	});
	const fields = {
		userId,
		clientId,
		invoiceNumber: "INV-0001",
		issueDate: 1,
		dueDate: 2,
		lineItems: [design],
		claims: [] as Claim[],
	};
	const createInvoice = (changes: Partial<typeof fields> = {}) =>
		as.mutation(api.invoices.create, { ...fields, ...changes, status: "draft" });
	const read = async (invoiceId: Id<"invoices">) =>
		(await as.query(api.invoices.get, { invoiceId }))!;
	/** Loads the invoice like the edit page. Saving sends back all of it. */
	const openForm = async (invoiceId: Id<"invoices">) => {
		const loaded = await read(invoiceId);
		const form = {
			invoiceId,
			userId,
			clientId: loaded.clientId,
			invoiceNumber: loaded.invoiceNumber,
			issueDate: loaded.issueDate,
			dueDate: loaded.dueDate,
			notes: loaded.notes,
			lineItems: loaded.lineItems.map(
				({ description, quantity, unitPrice }) => ({
					description,
					quantity,
					unitPrice,
				}),
			),
			claims: loaded.claims.map((claim): Claim => ({
				description: claim.description,
				amount: claim.amount,
				date: claim.date,
				imageStorageId: claim.imageStorageId,
			})),
		};
		return (changes: Partial<typeof form> = {}) =>
			as.mutation(api.invoices.update, {
				...form,
				...changes,
				expectedRevision: loaded.revision,
			});
	};
	const upload = () =>
		as.action(api.files.upload, {
			bytes: new TextEncoder().encode("receipt").buffer as ArrayBuffer,
			contentType: "image/png",
			isRenewed: true,
		});
	const isStored = (storageId: Id<"_storage">) =>
		t.run(async (ctx) => (await ctx.storage.get(storageId)) !== null);
	return { t, as, fields, createInvoice, read, openForm, upload, isStored };
}

test("an edit from before a phone receipt is refused and deletes nothing", async () => {
	const { as, createInvoice, read, openForm, upload, isStored } = await setup();
	const invoiceId = await createInvoice();
	const save = await openForm(invoiceId);
	const [receipt, unsaved] = [await upload(), await upload()];
	await as.mutation(api.invoices.addClaimToInvoice, {
		invoiceId,
		...taxi(receipt),
	});
	const before = await read(invoiceId);

	await expect(
		save({ notes: "From the laptop", claims: [taxi(unsaved)] }),
	).rejects.toThrow(refusal);

	expect(before).toMatchObject({ total: 120, claims: [taxi(receipt)] });
	expect(await read(invoiceId)).toEqual(before);
	expect(await isStored(receipt)).toBe(true);
	expect(await isStored(unsaved)).toBe(true);

	const saveLatest = await openForm(invoiceId);
	await saveLatest({ notes: "From the laptop" });
	expect(await read(invoiceId)).toMatchObject({
		notes: "From the laptop",
		claims: [taxi(receipt)],
	});
	expect(await isStored(receipt)).toBe(true);
});

test.each([
	{ name: "with a line item", lineItems: [design] },
	{ name: "with no line items or expenses", lineItems: [] },
])("the second of two edits is refused, $name", async ({ lineItems }) => {
	const { createInvoice, read, openForm } = await setup();
	const invoiceId = await createInvoice({ lineItems });
	const [first, second] = [await openForm(invoiceId), await openForm(invoiceId)];

	await first({ invoiceNumber: "INV-0002" });
	await expect(second({ notes: "Second" })).rejects.toThrow(refusal);

	const saved = await read(invoiceId);
	expect(saved.invoiceNumber).toBe("INV-0002");
	expect(saved.notes).toBeUndefined();

	const third = await openForm(invoiceId);
	await third({ notes: "Third" });
	await expect(first({ notes: "First" })).rejects.toThrow(refusal);
	expect(await read(invoiceId)).toMatchObject({
		invoiceNumber: "INV-0002",
		notes: "Third",
	});
});

test("an edit is refused as out of date when its receipt was removed elsewhere", async () => {
	const { createInvoice, openForm, upload, isStored } = await setup();
	const receipt = await upload();
	const invoiceId = await createInvoice({ claims: [taxi(receipt)] });
	const [first, second] = [await openForm(invoiceId), await openForm(invoiceId)];

	await first({ claims: [] });
	expect(await isStored(receipt)).toBe(false);
	await expect(second()).rejects.toThrow(refusal);
});

test("a status change or the claim summary backfill does not block an edit", async () => {
	const { t, as, createInvoice, read, openForm } = await setup();
	const invoiceId = await createInvoice({ claims: [taxi()] });
	await t.run((ctx) =>
		ctx.db.patch(invoiceId, {
			claimsCount: undefined,
			claimsTotal: undefined,
			claimsMissingReceipt: undefined,
		}),
	);
	const save = await openForm(invoiceId);

	await as.mutation(api.invoices.updateStatus, { invoiceId, status: "sent" });
	await as.mutation(api.invoices.updateStatusBulk, {
		invoiceIds: [invoiceId],
		status: "paid",
	});
	expect(
		await t.mutation(
			internal.migrations.backfillClaimSummaries.backfillClaimSummaries,
			{},
		),
	).toEqual({ isDone: true, updated: 1 });

	await save({ notes: "Thanks" });
	expect(await read(invoiceId)).toMatchObject({
		status: "paid",
		notes: "Thanks",
		claims: [taxi()],
	});
});

test("a tab from before this check can still save, and newer forms notice", async () => {
	const { as, fields, createInvoice, read, openForm } = await setup();
	const invoiceId = await createInvoice();
	await as.mutation(api.invoices.addClaimToInvoice, { invoiceId, ...taxi() });
	const save = await openForm(invoiceId);

	await as.mutation(api.invoices.update, {
		...fields,
		invoiceId,
		notes: "Old tab",
	});
	expect((await read(invoiceId)).notes).toBe("Old tab");
	await expect(save()).rejects.toThrow(refusal);
});

test("someone else cannot tell that an invoice changed", async () => {
	const { t, fields, createInvoice } = await setup();
	const invoiceId = await createInvoice();
	const other = t.withIdentity({ subject: "other" });
	const userId = await other.mutation(api.users.store, { clerkId: "other" });

	for (const expectedRevision of [0, 1]) {
		await expect(
			other.mutation(api.invoices.update, {
				...fields,
				userId,
				invoiceId,
				expectedRevision,
			}),
		).rejects.toThrow("Invoice not found");
	}
});
