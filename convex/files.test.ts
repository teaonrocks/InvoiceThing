/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

// Saving replaces every setting, so send them all like the Settings page does.
const settings = {
	invoicePrefix: "INV",
	invoiceNumberStart: 1,
	dueDateDays: 14,
	taxRate: 0,
};

async function setup() {
	const t = convexTest(schema, modules);
	const as = t.withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, {
		clerkId: "owner",
		email: "owner@example.com",
	});
	const clientId = await as.mutation(api.clients.create, {
		userId,
		name: "Client",
	});
	const upload = () =>
		as.action(api.files.upload, {
			bytes: new TextEncoder().encode("image").buffer as ArrayBuffer,
			contentType: "image/png",
		});
	const invoiceFields = (receipts: Id<"_storage">[], description = "Design") => ({
		userId,
		clientId,
		invoiceNumber: "INV-0001",
		issueDate: 1,
		dueDate: 2,
		lineItems: [{ description, quantity: 1, unitPrice: 100 }],
		claims: receipts.map((imageStorageId) => ({
			description: "Taxi",
			amount: 1,
			date: 1,
			imageStorageId,
		})),
	});
	const createInvoice = (receipts: Id<"_storage">[], description?: string) =>
		as.mutation(api.invoices.create, {
			...invoiceFields(receipts, description),
			status: "draft",
		});
	/** Checks both the file itself and the record of who owns it. */
	const isStored = (storageId: Id<"_storage">) =>
		t.run(async (ctx) => {
			const stored = (await ctx.storage.get(storageId)) !== null;
			const recorded = (await ctx.db.query("files").collect()).some(
				(file) => file.storageId === storageId,
			);
			expect(recorded).toBe(stored);
			return stored;
		});
	return { t, as, userId, clientId, upload, invoiceFields, createInvoice, isStored };
}

describe("receipts and logos", () => {
	test("deleting an invoice deletes its receipts", async () => {
		const { as, upload, createInvoice, isStored } = await setup();
		const [first, second, kept] = [await upload(), await upload(), await upload()];
		const invoiceId = await createInvoice([first, second, first]);
		await createInvoice([kept]);

		await as.mutation(api.invoices.remove, { invoiceId });
		expect(await isStored(first)).toBe(false);
		expect(await isStored(second)).toBe(false);
		expect(await isStored(kept)).toBe(true);
	});

	test("a file is kept while another invoice or the logo uses it", async () => {
		const { as, userId, upload, createInvoice, isStored } = await setup();
		const [shared, logo] = [await upload(), await upload()];
		const first = await createInvoice([shared, logo]);
		const second = await createInvoice([shared]);
		await as.mutation(api.settings.upsert, { userId, logoStorageId: logo });

		await as.mutation(api.invoices.remove, { invoiceId: first });
		expect(await isStored(shared)).toBe(true);
		expect(await isStored(logo)).toBe(true);

		await as.mutation(api.invoices.removeMany, { invoiceIds: [second] });
		expect(await isStored(shared)).toBe(false);
		expect(await isStored(logo)).toBe(true);
	});

	test("editing an invoice deletes only the receipts taken off it", async () => {
		const { as, upload, invoiceFields, createInvoice, isStored } = await setup();
		const [kept, removed, added] = [await upload(), await upload(), await upload()];
		const invoiceId = await createInvoice([kept, removed]);

		await as.mutation(api.invoices.update, {
			...invoiceFields([kept, added]),
			invoiceId,
		});
		expect(await isStored(kept)).toBe(true);
		expect(await isStored(added)).toBe(true);
		expect(await isStored(removed)).toBe(false);
	});

	test("replacing or removing the logo deletes the old one", async () => {
		const { as, userId, upload, isStored } = await setup();
		const [first, second] = [await upload(), await upload()];
		const save = (fields: object) =>
			as.mutation(api.settings.upsert, { ...settings, userId, ...fields });
		await save({ logoStorageId: first });

		await save({ taxRate: 0.1 });
		await save({ logoStorageId: first });
		expect(await isStored(first)).toBe(true);

		await save({ logoStorageId: second });
		expect(await isStored(first)).toBe(false);
		expect(await isStored(second)).toBe(true);

		await save({ clearLogo: true });
		expect(await isStored(second)).toBe(false);
	});

	test("discarding an upload deletes it only for its owner and while unused", async () => {
		const { t, as, upload, createInvoice, isStored } = await setup();
		const [cancelled, used] = [await upload(), await upload()];
		await createInvoice([used]);
		const other = t.withIdentity({ subject: "other" });
		await other.mutation(api.users.store, {
			clerkId: "other",
			email: "other@example.com",
		});

		for (const caller of [t, other]) {
			await expect(
				caller.mutation(api.files.discard, { storageId: cancelled }),
			).rejects.toThrow("File not found");
		}
		expect(await isStored(cancelled)).toBe(true);

		await as.mutation(api.files.discard, { storageId: cancelled });
		await as.mutation(api.files.discard, { storageId: used });
		expect(await isStored(cancelled)).toBe(false);
		expect(await isStored(used)).toBe(true);
	});

	test("an invoice can be deleted when its receipt file is already gone", async () => {
		const { t, as, upload, createInvoice } = await setup();
		const receipt = await upload();
		const invoiceId = await createInvoice([receipt]);
		await t.run((ctx) => ctx.storage.delete(receipt));

		await as.mutation(api.invoices.remove, { invoiceId });
		expect(await as.query(api.invoices.get, { invoiceId })).toBeNull();
	});
});

test("line item suggestions come from current invoices, newest first", async () => {
	const { as, userId, clientId, createInvoice } = await setup();
	const suggestions = async () =>
		(
			await as.query(api.invoices.getLineItemHistoryByClient, { userId, clientId })
		).map((item) => item.description);
	await createInvoice([], "Design");
	const latest = await createInvoice([], "Mixing");
	await createInvoice([], " design ");

	expect(await suggestions()).toEqual(["design", "Mixing"]);
	await as.mutation(api.invoices.remove, { invoiceId: latest });
	expect(await suggestions()).toEqual(["design"]);
});
