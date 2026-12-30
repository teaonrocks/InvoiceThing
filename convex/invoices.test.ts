/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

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
	const invoiceFields = {
		userId,
		clientId,
		invoiceNumber: "INV-0001",
		issueDate: 1,
		dueDate: 2,
		lineItems: [{ description: "Design", quantity: 1, unitPrice: 100 }],
	};
	const createInvoice = (fields: Partial<typeof invoiceFields> = {}) =>
		as.mutation(api.invoices.create, {
			...invoiceFields,
			...fields,
			status: "draft",
		});
	const saveSettings = (fields: object) =>
		as.mutation(api.settings.upsert, { userId, ...fields });
	return { as, userId, invoiceFields, createInvoice, saveSettings };
}

const expense = (amount: number) => ({ description: "Taxi", amount, date: 1 });

describe("invoice totals", () => {
	const lineItems = [
		{ description: "Design", quantity: 3, unitPrice: 19.99 },
		{ description: "Hosting", quantity: 0.5, unitPrice: 45 },
	];
	// Items 82.47, expenses 12.34, 7% tax 6.6367
	const cases = [
		{
			name: "no rounding",
			settings: { enableRounding: false },
			total: 101.4467,
			roundingAdjustment: undefined,
		},
		{
			name: "rounding up",
			settings: { enableRounding: true, roundingIncrement: 0.05 },
			total: 101.45,
			roundingAdjustment: 0.0033,
		},
		{
			name: "rounding down",
			settings: { enableRounding: true, roundingIncrement: 1 },
			total: 101,
			roundingAdjustment: -0.4467,
		},
	];

	test.each(cases)(
		"$name is the same however the invoice is saved",
		async ({ settings, total, roundingAdjustment }) => {
			const { as, invoiceFields, createInvoice, saveSettings } = await setup();
			await saveSettings({
				invoicePrefix: "INV",
				invoiceNumberStart: 1,
				dueDateDays: 14,
				taxRate: 0.07,
				roundingIncrement: 0.05,
				...settings,
			});

			const created = await as.mutation(api.invoices.create, {
				...invoiceFields,
				lineItems,
				claims: [expense(12.34)],
				status: "draft",
				taxRate: 0.07,
			});
			const updated = await createInvoice();
			await as.mutation(api.invoices.update, {
				...invoiceFields,
				invoiceId: updated,
				lineItems,
				claims: [expense(12.34)],
				taxRate: 0.07,
			});
			const expenseAdded = await createInvoice({ lineItems });
			await as.mutation(api.invoices.addClaimToInvoice, {
				invoiceId: expenseAdded,
				...expense(12.34),
			});

			for (const invoiceId of [created, updated, expenseAdded]) {
				const invoice = await as.query(api.invoices.get, { invoiceId });
				expect(invoice?.subtotal).toBeCloseTo(94.81, 8);
				expect(invoice?.tax).toBeCloseTo(6.6367, 8);
				expect(invoice?.total).toBeCloseTo(total, 8);
				if (roundingAdjustment === undefined) {
					expect(invoice?.roundingAdjustment).toBeUndefined();
				} else {
					expect(invoice?.roundingAdjustment).toBeCloseTo(
						roundingAdjustment,
						8,
					);
				}
			}
		},
	);

	test("a total that is already round has no adjustment", async () => {
		const { as, createInvoice, saveSettings } = await setup();
		await saveSettings({ enableRounding: true, roundingIncrement: 0.05 });
		const invoiceId = await createInvoice();

		const invoice = await as.query(api.invoices.get, { invoiceId });
		expect(invoice).toMatchObject({ subtotal: 100, tax: 0, total: 100 });
		expect(invoice?.roundingAdjustment).toBeUndefined();
	});
});

describe("next invoice number", () => {
	test.each([
		{ name: "no invoices", existing: [], next: "INV-0007" },
		{ name: "one invoice", existing: ["INV-0001"], next: "INV-0002" },
		{
			name: "a lower number created last",
			existing: ["INV-0001", "INV-0002", "INV-0001"],
			next: "INV-0003",
		},
		{
			name: "numbers past four digits",
			existing: ["INV-10000", "INV-9999"],
			next: "INV-10001",
		},
		{
			name: "a new prefix carries on from the old one",
			existing: ["OLD-0008", "OLD-0003"],
			next: "INV-0009",
		},
		{
			name: "larger numbers under another prefix are ignored",
			existing: ["INV-0004", "REF-20250101"],
			next: "INV-0005",
		},
		{
			name: "a year in the number",
			existing: ["INV-2025-0012"],
			next: "INV-0013",
		},
		{
			name: "invoices without a number",
			existing: ["Deposit"],
			next: "INV-0007",
		},
		{
			name: "an invoice without a number created last",
			existing: ["INV-0003", "Deposit"],
			next: "INV-0004",
		},
	])("$name: $next", async ({ existing, next }) => {
		const { as, userId, createInvoice, saveSettings } = await setup();
		await saveSettings({ invoicePrefix: "INV", invoiceNumberStart: 7 });
		for (const invoiceNumber of existing) await createInvoice({ invoiceNumber });

		expect(await as.query(api.settings.getNextInvoiceNumber, { userId })).toBe(
			next,
		);
	});
});

test("listed invoices include how much their expenses add up to", async () => {
	const { as, createInvoice } = await setup();
	await createInvoice();
	const invoiceId = await createInvoice();
	for (const amount of [12.5, 30]) {
		await as.mutation(api.invoices.addClaimToInvoice, {
			invoiceId,
			...expense(amount),
		});
	}

	expect(await as.query(api.invoices.getByUser, {})).toMatchObject([
		{ claimsCount: 2, claimsTotal: 42.5 },
		{ claimsCount: 0, claimsTotal: 0 },
	]);
});

test("the outstanding total includes overdue invoices", async () => {
	const { as, userId, createInvoice } = await setup();
	const add = async (
		status: "draft" | "sent" | "paid" | "overdue",
		unitPrice: number,
	) => {
		const invoiceId = await createInvoice({
			lineItems: [{ description: "Design", quantity: 1, unitPrice }],
		});
		await as.mutation(api.invoices.updateStatus, { invoiceId, status });
	};
	await add("draft", 1);
	await add("sent", 20);
	await add("overdue", 300);
	await add("paid", 4000);

	expect(await as.query(api.invoices.getStats, { userId })).toMatchObject({
		totalOutstanding: 320,
		totalOverdue: 300,
	});
});
