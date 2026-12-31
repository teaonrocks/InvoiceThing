import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
	getOwnedInvoice,
	requireClient,
	requireFiles,
	requireInvoice,
	requireUser,
	resolveUserId,
} from "./access";
import {
	getStoredClaimSummary,
	readClaimSummary,
	summarizeClaims,
} from "./claimSummary";
import { deleteUnusedFiles } from "./files";

// Utility function to round invoice total
function roundToIncrement(value: number, increment: number): number {
	if (increment <= 0) return value;
	return Math.round(value / increment) * increment;
}

// Older invoices may point to a client the invoice owner does not own
async function getInvoiceClient(
	ctx: QueryCtx,
	{ clientId, userId }: Pick<Doc<"invoices">, "clientId" | "userId">,
) {
	const client = await ctx.db.get(clientId);
	return client?.userId === userId ? client : null;
}

type InvoiceTotals = {
	subtotal: number;
	tax: number;
	roundingAdjustment?: number;
	total: number;
};

function calculateInvoiceTotals(
	lineItems: { total: number }[],
	claims: { amount: number }[],
	taxRate: number,
	settings: Doc<"settings"> | null,
): InvoiceTotals {
	const subtotal =
		lineItems.reduce((sum, item) => sum + item.total, 0) +
		claims.reduce((sum, claim) => sum + claim.amount, 0);
	const tax = subtotal * taxRate;
	const totalBeforeRounding = subtotal + tax;
	let total = totalBeforeRounding;
	let roundingAdjustment: number | undefined = undefined;

	// Apply rounding if enabled
	if (settings?.enableRounding && settings.roundingIncrement) {
		total = roundToIncrement(total, settings.roundingIncrement);
		roundingAdjustment = total - totalBeforeRounding;
		// Only store if there's an actual adjustment
		if (Math.abs(roundingAdjustment) < 0.001) {
			roundingAdjustment = undefined;
		}
	}

	return { subtotal, tax, roundingAdjustment, total };
}

/** Identifies what the edit form loads. Save the next one whenever that changes. */
function getRevision(invoice: Doc<"invoices">) {
	return invoice.revision ?? 0;
}

async function patchInvoiceTotals(
	ctx: MutationCtx,
	invoiceId: Id<"invoices">,
	userId: Id<"users">,
) {
	const lineItems = await ctx.db
		.query("lineItems")
		.withIndex("by_invoice", (q) => q.eq("invoiceId", invoiceId))
		.collect();

	const claims = await ctx.db
		.query("claims")
		.withIndex("by_invoice", (q) => q.eq("invoiceId", invoiceId))
		.collect();

	const settings = await ctx.db
		.query("settings")
		.withIndex("by_user", (q) => q.eq("userId", userId))
		.unique();

	await ctx.db.patch(invoiceId, {
		...calculateInvoiceTotals(
			lineItems,
			claims,
			settings?.taxRate ?? 0,
			settings,
		),
		...summarizeClaims(claims),
		updatedAt: Date.now(),
	});
}

function normalizeDescription(description: string): string {
	return description.trim().toLowerCase();
}

/** How many of a client's latest invoices to look through for suggestions. */
const SUGGESTION_INVOICE_LIMIT = 50;

// Line items used before for this client, newest first
export const getLineItemHistoryByClient = query({
	args: {
		userId: v.id("users"),
		clientId: v.id("clients"),
	},
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		const invoices = await ctx.db
			.query("invoices")
			.withIndex("by_client", (q) => q.eq("clientId", args.clientId))
			.order("desc")
			.take(SUGGESTION_INVOICE_LIMIT);
		const lineItems = await Promise.all(
			invoices
				.filter((invoice) => invoice.userId === args.userId)
				.map((invoice) =>
					ctx.db
						.query("lineItems")
						.withIndex("by_invoice", (q) => q.eq("invoiceId", invoice._id))
						.collect(),
				),
		);

		const suggestions = new Map<
			string,
			{ description: string; unitPrice: number }
		>();
		for (const item of lineItems.flat()) {
			const description = item.description.trim();
			const key = `${item.unitPrice}|${normalizeDescription(description)}`;
			if (!description || item.unitPrice <= 0 || suggestions.has(key)) continue;
			suggestions.set(key, { description, unitPrice: item.unitPrice });
		}
		return [...suggestions.values()];
	},
});

// Create a new invoice with line items
export const create = mutation({
	args: {
		userId: v.id("users"),
		clientId: v.id("clients"),
		invoiceNumber: v.string(),
		issueDate: v.number(),
		dueDate: v.number(),
		status: v.union(
			v.literal("draft"),
			v.literal("sent"),
			v.literal("paid"),
			v.literal("overdue")
		),
		notes: v.optional(v.string()),
		lineItems: v.array(
			v.object({
				description: v.string(),
				quantity: v.number(),
				unitPrice: v.number(),
			})
		),
		claims: v.optional(
			v.array(
				v.object({
					description: v.string(),
					amount: v.number(),
					date: v.number(),
					imageStorageId: v.optional(v.id("_storage")),
				})
			)
		),
		taxRate: v.optional(v.number()),
	},
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		await requireClient(ctx, args.clientId);
		await requireFiles(
			ctx,
			(args.claims ?? []).map((claim) => claim.imageStorageId),
		);

		// Get user settings for rounding
		const settings = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.unique();

		const lineItems = args.lineItems.map((item, index) => ({
			...item,
			total: item.quantity * item.unitPrice,
			order: index,
		}));
		const claims = (args.claims ?? []).map((claim, index) => ({
			...claim,
			order: index,
		}));
		const totals = calculateInvoiceTotals(
			lineItems,
			claims,
			args.taxRate ?? 0,
			settings,
		);

		// Create invoice
		const invoiceId = await ctx.db.insert("invoices", {
			userId: args.userId,
			clientId: args.clientId,
			invoiceNumber: args.invoiceNumber,
			issueDate: args.issueDate,
			dueDate: args.dueDate,
			status: args.status,
			...totals,
			...summarizeClaims(claims),
			notes: args.notes,
			createdAt: Date.now(),
			updatedAt: Date.now(),
		});

		// Create line items
		for (const item of lineItems) {
			await ctx.db.insert("lineItems", {
				invoiceId,
				description: item.description,
				quantity: item.quantity,
				unitPrice: item.unitPrice,
				total: item.total,
				order: item.order,
			});
		}

		// Create claims
		for (const claim of claims) {
			await ctx.db.insert("claims", {
				invoiceId,
				description: claim.description,
				amount: claim.amount,
				date: claim.date,
				order: claim.order,
				imageStorageId: claim.imageStorageId,
			});
		}

		return invoiceId;
	},
});

async function listInvoices(ctx: QueryCtx, userId: Id<"users">) {
	const invoices = await ctx.db
		.query("invoices")
		.withIndex("by_user", (q) => q.eq("userId", userId))
		.order("desc")
		.collect();
	return await Promise.all(
		invoices.map(async (invoice) => ({
			...invoice,
			...(getStoredClaimSummary(invoice) ??
				(await readClaimSummary(ctx, invoice._id))),
		})),
	);
}

// Get all invoices for the caller, without their clients. Leave out userId to
// skip looking it up first.
export const listByUser = query({
	args: { userId: v.optional(v.id("users")) },
	handler: async (ctx, args) => {
		const userId = await resolveUserId(ctx, args.userId);
		return userId ? await listInvoices(ctx, userId) : [];
	},
});

// Get all invoices for the caller, each with a copy of its client.
// Only for tabs opened before listByUser existed.
export const getByUser = query({
	args: { userId: v.optional(v.id("users")) },
	handler: async (ctx, args) => {
		const userId = await resolveUserId(ctx, args.userId);
		if (!userId) return [];
		const invoices = await listInvoices(ctx, userId);

		const clientIds = [...new Set(invoices.map((invoice) => invoice.clientId))];
		const clients = new Map(
			await Promise.all(
				clientIds.map(
					async (clientId) =>
						[
							clientId,
							await getInvoiceClient(ctx, { clientId, userId }),
						] as const,
				),
			),
		);

		return invoices.map((invoice) => ({
			...invoice,
			client: clients.get(invoice.clientId) ?? null,
		}));
	},
});

// Get a single invoice with line items and client
export const get = query({
	args: { invoiceId: v.id("invoices") },
	handler: async (ctx, args) => {
		const invoice = await getOwnedInvoice(ctx, args.invoiceId);
		if (!invoice) return null;

		const client = await getInvoiceClient(ctx, invoice);
		const lineItems = await ctx.db
			.query("lineItems")
			.withIndex("by_invoice", (q) => q.eq("invoiceId", args.invoiceId))
			.collect();

		const claims = await ctx.db
			.query("claims")
			.withIndex("by_invoice", (q) => q.eq("invoiceId", args.invoiceId))
			.collect();

		// Sort line items and claims by order
		lineItems.sort((a, b) => a.order - b.order);
		claims.sort((a, b) => a.order - b.order);

		return {
			...invoice,
			revision: getRevision(invoice),
			client,
			lineItems,
			claims,
		};
	},
});

// Update invoice status
export const updateStatus = mutation({
	args: {
		invoiceId: v.id("invoices"),
		status: v.union(
			v.literal("draft"),
			v.literal("sent"),
			v.literal("paid"),
			v.literal("overdue")
		),
	},
	handler: async (ctx, args) => {
		await requireInvoice(ctx, args.invoiceId);
		await ctx.db.patch(args.invoiceId, {
			status: args.status,
			updatedAt: Date.now(),
		});
	},
});

export const updateStatusBulk = mutation({
	args: {
		invoiceIds: v.array(v.id("invoices")),
		status: v.union(
			v.literal("draft"),
			v.literal("sent"),
			v.literal("paid"),
			v.literal("overdue")
		),
	},
	handler: async (ctx, args) => {
		if (args.invoiceIds.length === 0) {
			return;
		}

		for (const invoiceId of args.invoiceIds) {
			await requireInvoice(ctx, invoiceId);
			await ctx.db.patch(invoiceId, {
				status: args.status,
				updatedAt: Date.now(),
			});
		}
	},
});

// Update an invoice with line items
export const update = mutation({
	args: {
		invoiceId: v.id("invoices"),
		userId: v.id("users"),
		clientId: v.id("clients"),
		invoiceNumber: v.string(),
		issueDate: v.number(),
		dueDate: v.number(),
		notes: v.optional(v.string()),
		lineItems: v.array(
			v.object({
				description: v.string(),
				quantity: v.number(),
				unitPrice: v.number(),
			})
		),
		claims: v.optional(
			v.array(
				v.object({
					description: v.string(),
					amount: v.number(),
					date: v.number(),
					imageStorageId: v.optional(v.id("_storage")),
				})
			)
		),
		taxRate: v.optional(v.number()),
		/** The revision the form loaded. Tabs opened before this existed omit it. */
		expectedRevision: v.optional(v.number()),
	},
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		const invoice = await requireInvoice(ctx, args.invoiceId);
		// Check this first, because the form may still use a receipt that has since
		// been deleted.
		if (
			args.expectedRevision !== undefined &&
			args.expectedRevision !== getRevision(invoice)
		) {
			throw new ConvexError("Invoice changed");
		}
		// Keep invoices editable after their client is deleted.
		const isDeletedClient =
			args.clientId === invoice.clientId &&
			(await ctx.db.get(args.clientId)) === null;
		if (!isDeletedClient) await requireClient(ctx, args.clientId);
		await requireFiles(
			ctx,
			(args.claims ?? []).map((claim) => claim.imageStorageId),
		);

		// Get user settings for rounding
		const settings = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.unique();

		const lineItems = args.lineItems.map((item, index) => ({
			...item,
			total: item.quantity * item.unitPrice,
			order: index,
		}));
		const claims = (args.claims ?? []).map((claim, index) => ({
			...claim,
			order: index,
		}));
		const totals = calculateInvoiceTotals(
			lineItems,
			claims,
			args.taxRate ?? 0,
			settings,
		);

		// Update invoice
		await ctx.db.patch(args.invoiceId, {
			userId: args.userId,
			clientId: args.clientId,
			invoiceNumber: args.invoiceNumber,
			issueDate: args.issueDate,
			dueDate: args.dueDate,
			...totals,
			...summarizeClaims(claims),
			notes: args.notes,
			revision: getRevision(invoice) + 1,
			updatedAt: Date.now(),
		});

		// Delete existing line items
		const existingLineItems = await ctx.db
			.query("lineItems")
			.withIndex("by_invoice", (q) => q.eq("invoiceId", args.invoiceId))
			.collect();

		for (const item of existingLineItems) {
			await ctx.db.delete(item._id);
		}

		// Delete existing claims
		const existingClaims = await ctx.db
			.query("claims")
			.withIndex("by_invoice", (q) => q.eq("invoiceId", args.invoiceId))
			.collect();

		for (const claim of existingClaims) {
			await ctx.db.delete(claim._id);
		}

		// Create new line items
		for (const item of lineItems) {
			await ctx.db.insert("lineItems", {
				invoiceId: args.invoiceId,
				description: item.description,
				quantity: item.quantity,
				unitPrice: item.unitPrice,
				total: item.total,
				order: item.order,
			});
		}

		// Create new claims
		for (const claim of claims) {
			await ctx.db.insert("claims", {
				invoiceId: args.invoiceId,
				description: claim.description,
				amount: claim.amount,
				date: claim.date,
				order: claim.order,
				imageStorageId: claim.imageStorageId,
			});
		}
		await deleteUnusedFiles(
			ctx,
			existingClaims.map((claim) => claim.imageStorageId),
		);

		return args.invoiceId;
	},
});

// Delete an invoice with its line items, expenses and receipts
export const remove = mutation({
	args: { invoiceId: v.id("invoices") },
	handler: async (ctx, args) => {
		await requireInvoice(ctx, args.invoiceId);
		await deleteInvoiceWithRelations(ctx, args.invoiceId);
	},
});

export const removeMany = mutation({
	args: { invoiceIds: v.array(v.id("invoices")) },
	handler: async (ctx, args) => {
		if (args.invoiceIds.length === 0) {
			return;
		}

		for (const invoiceId of args.invoiceIds) {
			await requireInvoice(ctx, invoiceId);
			await deleteInvoiceWithRelations(ctx, invoiceId);
		}
	},
});

const deleteInvoiceWithRelations = async (
	ctx: MutationCtx,
	invoiceId: Id<"invoices">
) => {
	const lineItems = await ctx.db
		.query("lineItems")
		.withIndex("by_invoice", (q) => q.eq("invoiceId", invoiceId))
		.collect();

	for (const lineItem of lineItems) {
		await ctx.db.delete(lineItem._id);
	}

	const claims = await ctx.db
		.query("claims")
		.withIndex("by_invoice", (q) => q.eq("invoiceId", invoiceId))
		.collect();

	for (const claim of claims) {
		await ctx.db.delete(claim._id);
	}

	await ctx.db.delete(invoiceId);
	await deleteUnusedFiles(
		ctx,
		claims.map((claim) => claim.imageStorageId),
	);
};

// Add a reimbursable expense (claim) to an existing invoice — for mobile quick capture
export const addClaimToInvoice = mutation({
	args: {
		invoiceId: v.id("invoices"),
		description: v.string(),
		amount: v.number(),
		date: v.number(),
		imageStorageId: v.optional(v.id("_storage")),
	},
	handler: async (ctx, args) => {
		const invoice = await requireInvoice(ctx, args.invoiceId);
		await requireFiles(ctx, [args.imageStorageId]);

		const existingClaims = await ctx.db
			.query("claims")
			.withIndex("by_invoice", (q) => q.eq("invoiceId", args.invoiceId))
			.collect();

		const nextOrder =
			existingClaims.length > 0
				? Math.max(...existingClaims.map((c) => c.order)) + 1
				: 0;

		const claimId = await ctx.db.insert("claims", {
			invoiceId: args.invoiceId,
			description: args.description,
			amount: args.amount,
			date: args.date,
			order: nextOrder,
			imageStorageId: args.imageStorageId,
		});

		await patchInvoiceTotals(ctx, args.invoiceId, invoice.userId);
		await ctx.db.patch(args.invoiceId, { revision: getRevision(invoice) + 1 });

		return claimId;
	},
});

// Get financial stats for dashboard
export const getStats = query({
	args: { userId: v.id("users") },
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		const invoices = await ctx.db
			.query("invoices")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.collect();

		const sentInvoices = invoices.filter((inv) => inv.status === "sent");
		const overdueInvoices = invoices.filter((inv) => inv.status === "overdue");
		const billableInvoices = invoices.filter((inv) => inv.status !== "draft");

		const totalOutstanding = [...sentInvoices, ...overdueInvoices].reduce(
			(sum, inv) => sum + inv.total,
			0,
		);

		const totalOverdue = overdueInvoices.reduce(
			(sum, inv) => sum + inv.total,
			0,
		);

		const averageInvoiceValue =
			billableInvoices.length > 0
				? billableInvoices.reduce((sum, inv) => sum + inv.total, 0) /
					billableInvoices.length
				: 0;

		return {
			totalOutstanding,
			totalOverdue,
			averageInvoiceValue,
			sentInvoices: sentInvoices.length,
			overdueInvoices: overdueInvoices.length,
			totalInvoices: billableInvoices.length,
		};
	},
});
