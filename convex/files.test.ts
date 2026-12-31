/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { UNRENEWED_FILE_LIFETIME, UNSAVED_FILE_LIFETIME } from "./files";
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
	const upload = (options: { isRenewed?: boolean } = { isRenewed: true }) =>
		as.action(api.files.upload, {
			...options,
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

describe("uploads nobody saved", () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	const HOUR = 60 * 60 * 1000;

	async function setupWithClock() {
		const context = await setup();
		const pass = async (time: number) => {
			vi.advanceTimersByTime(time);
			await context.t.finishInProgressScheduledFunctions();
		};
		return { ...context, pass };
	}

	/** Stores a file the way an upload does when it stops before recording it. */
	async function interruptUpload(
		{ t, as }: Awaited<ReturnType<typeof setup>>,
		content = "image",
	) {
		await as.mutation(internal.files.startUpload, { size: content.length });
		return await t.run((ctx) => ctx.storage.store(new Blob([content])));
	}
	const exists = (
		{ t }: Awaited<ReturnType<typeof setup>>,
		storageId: Id<"_storage">,
	) => t.run(async (ctx) => (await ctx.storage.get(storageId)) !== null);

	test("an abandoned upload is deleted once its time is up", async () => {
		const { upload, isStored, pass } = await setupWithClock();
		const receipt = await upload();
		await pass(UNSAVED_FILE_LIFETIME - HOUR);
		expect(await isStored(receipt)).toBe(true);
		await pass(HOUR);
		expect(await isStored(receipt)).toBe(false);
	});

	test("an open form keeps its upload, until it stops renewing it", async () => {
		const { as, upload, isStored, pass } = await setupWithClock();
		const receipt = await upload();
		for (let day = 0; day < 10; day++) {
			await pass(24 * HOUR);
			expect(
				await as.mutation(api.files.keep, { storageIds: [receipt] }),
			).toEqual([]);
		}
		expect(await isStored(receipt)).toBe(true);
		await pass(UNSAVED_FILE_LIFETIME);
		expect(await isStored(receipt)).toBe(false);
	});

	test("saved receipts and logos are kept, however late they were saved", async () => {
		const { as, t, userId, upload, createInvoice, isStored, pass } =
			await setupWithClock();
		const [receipt, logo] = [await upload(), await upload()];
		await pass(UNSAVED_FILE_LIFETIME - 1);
		const invoiceId = await createInvoice([receipt]);
		await as.mutation(api.settings.upsert, { userId, logoStorageId: logo });
		for (let i = 0; i < 3; i++) await pass(UNSAVED_FILE_LIFETIME);
		expect(await isStored(receipt)).toBe(true);
		expect(await isStored(logo)).toBe(true);
		const files = await t.run((ctx) => ctx.db.query("files").collect());
		expect(files.map((file) => file.keepUntil)).toEqual([undefined, undefined]);

		await as.mutation(api.invoices.remove, { invoiceId });
		expect(await isStored(receipt)).toBe(false);
	});

	test("saving after the upload is deleted fails without a partial invoice", async () => {
		const { as, t, upload, createInvoice, pass } = await setupWithClock();
		const receipt = await upload();
		await pass(UNSAVED_FILE_LIFETIME);
		expect(
			await as.mutation(api.files.keep, { storageIds: [receipt] }),
		).toEqual([receipt]);
		await expect(createInvoice([receipt])).rejects.toThrow("File not found");
		expect(await t.run((ctx) => ctx.db.query("invoices").collect())).toEqual([]);

		const again = await upload();
		await createInvoice([again]);
	});

	test("a save sent before the form was left keeps its receipt", async () => {
		const { as, upload, createInvoice, isStored, pass } =
			await setupWithClock();
		const receipt = await upload();
		await createInvoice([receipt]);
		await as.mutation(api.files.discard, { storageId: receipt });
		await pass(UNSAVED_FILE_LIFETIME);
		expect(await isStored(receipt)).toBe(true);
	});

	test("a tab from before uploads were renewed has longer to save", async () => {
		const { upload, createInvoice, isStored, pass } = await setupWithClock();
		const [late, abandoned] = [await upload({}), await upload({})];
		await pass(UNRENEWED_FILE_LIFETIME - HOUR);
		await createInvoice([late]);
		await pass(HOUR);
		expect(await isStored(late)).toBe(true);
		expect(await isStored(abandoned)).toBe(false);
	});

	test("only the owner can renew an upload", async () => {
		const { t, upload, isStored, pass } = await setupWithClock();
		const receipt = await upload();
		const other = t.withIdentity({ subject: "other" });
		await other.mutation(api.users.store, { clerkId: "other" });
		await pass(HOUR);
		expect(
			await other.mutation(api.files.keep, { storageIds: [receipt] }),
		).toEqual([receipt]);
		await expect(
			t.mutation(api.files.keep, { storageIds: [receipt] }),
		).rejects.toThrow("Unauthorised");
		await pass(UNSAVED_FILE_LIFETIME - HOUR);
		expect(await isStored(receipt)).toBe(false);
	});

	test("an upload that stopped halfway is deleted, and nothing else", async () => {
		const context = await setupWithClock();
		const { t, upload, isStored, pass } = context;
		const unrelated = await t.run((ctx) =>
			ctx.storage.store(new Blob(["image"])),
		);
		await pass(1);
		const interrupted = await interruptUpload(context);
		const otherSize = await t.run((ctx) =>
			ctx.storage.store(new Blob(["other size"])),
		);
		const recorded = await upload();
		await pass(HOUR);
		expect(await exists(context, interrupted)).toBe(false);
		expect(await exists(context, unrelated)).toBe(true);
		expect(await exists(context, otherSize)).toBe(true);
		expect(await isStored(recorded)).toBe(true);
	});

	test("a slow upload beside one that stopped halfway is safe", async () => {
		const context = await setupWithClock();
		const { t, as, isStored, pass } = context;
		const interrupted = await interruptUpload(context);
		const MINUTE = HOUR / 60;
		await pass(9 * MINUTE);
		const started = await as.mutation(internal.files.startUpload, { size: 5 });
		const slow = await t.run((ctx) => ctx.storage.store(new Blob(["image"])));
		await pass(9.9 * MINUTE);
		await t.mutation(internal.files.recordOwner, {
			...started!,
			storageId: slow,
			isRenewed: true,
		});
		await pass(HOUR);
		expect(await exists(context, interrupted)).toBe(false);
		expect(await isStored(slow)).toBe(true);
	});

	test("files from before this was recorded are left alone", async () => {
		const context = await setupWithClock();
		const { t, userId, upload, pass } = context;
		const old = await t.run(async (ctx) => {
			const storageId = await ctx.storage.store(new Blob(["image"]));
			await ctx.db.insert("files", { userId, storageId });
			return storageId;
		});
		await upload();
		await t.mutation(internal.files.deleteIfUnsaved, { storageId: old });
		await pass(2 * UNSAVED_FILE_LIFETIME);
		expect(await exists(context, old)).toBe(true);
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
