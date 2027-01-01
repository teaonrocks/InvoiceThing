import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireFiles, requireUser, resolveUserId } from "./access";
import { deleteUnusedFiles } from "./files";

const invoiceDesign = v.union(v.literal("modern"), v.literal("classic"));

const DEFAULT_SETTINGS = {
	invoicePrefix: "INV",
	invoiceNumberStart: 1,
	dueDateDays: 14,
	taxRate: 0,
	enableRounding: false,
	roundingIncrement: 0.05,
};

// Get user settings (creates default if not exists)
export const get = query({
	args: { userId: v.id("users") },
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		const settings = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.unique();

		// If no settings exist, return defaults
		if (!settings) {
			return {
				userId: args.userId,
				...DEFAULT_SETTINGS,
				paymentInstructions: undefined,
				logoStorageId: undefined,
				invoiceAccentColor: undefined,
				invoiceSecondaryColor: undefined,
				invoiceFontFamily: undefined,
				calendarBillingUnit: undefined,
				invoiceDesign: undefined,
			};
		}

		return settings;
	},
});

// Initialize or update settings
export const upsert = mutation({
	args: {
		userId: v.id("users"),
		invoicePrefix: v.optional(v.string()),
		invoiceNumberStart: v.optional(v.number()),
		calendarBillingUnit: v.optional(v.union(v.literal("hours"), v.literal("days"))),
		dueDateDays: v.optional(v.number()),
		taxRate: v.optional(v.number()),
		paymentInstructions: v.optional(v.string()),
		enableRounding: v.optional(v.boolean()),
		roundingIncrement: v.optional(v.number()),
		logoStorageId: v.optional(v.id("_storage")),
		invoiceAccentColor: v.optional(v.string()),
		invoiceSecondaryColor: v.optional(v.string()),
		invoiceFontFamily: v.optional(v.string()),
		invoiceDesign: v.optional(invoiceDesign),
		clearLogo: v.optional(v.boolean()),
	},
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		await requireFiles(ctx, [args.logoStorageId]);
		const existing = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.unique();

		const updates: Record<string, unknown> = {
			invoicePrefix: args.invoicePrefix,
			invoiceNumberStart: args.invoiceNumberStart,
			dueDateDays: args.dueDateDays,
			taxRate: args.taxRate,
			paymentInstructions: args.paymentInstructions,
			enableRounding: args.enableRounding,
			roundingIncrement: args.roundingIncrement,
			invoiceAccentColor: args.invoiceAccentColor,
			invoiceSecondaryColor: args.invoiceSecondaryColor,
			invoiceFontFamily: args.invoiceFontFamily,
			// Older tabs may omit these preferences.
			...(args.calendarBillingUnit && { calendarBillingUnit: args.calendarBillingUnit }),
			...(args.invoiceDesign && { invoiceDesign: args.invoiceDesign }),
		};

		if (args.logoStorageId !== undefined) {
			updates.logoStorageId = args.logoStorageId;
		} else if (args.clearLogo) {
			updates.logoStorageId = undefined;
		}

		if (existing) {
			await ctx.db.patch(existing._id, {
				...updates,
				updatedAt: Date.now(),
			});
			if ("logoStorageId" in updates) {
				await deleteUnusedFiles(ctx, [existing.logoStorageId]);
			}
			return existing._id;
		}

		// Compute logoStorageId with same precedence as update path
		let logoStorageId: Id<"_storage"> | undefined = undefined;
		if (args.logoStorageId !== undefined) {
			logoStorageId = args.logoStorageId;
		} else if (args.clearLogo) {
			logoStorageId = undefined;
		}

		const settingsId = await ctx.db.insert("settings", {
			userId: args.userId,
			invoicePrefix: args.invoicePrefix ?? DEFAULT_SETTINGS.invoicePrefix,
			invoiceNumberStart:
				args.invoiceNumberStart ?? DEFAULT_SETTINGS.invoiceNumberStart,
			calendarBillingUnit: args.calendarBillingUnit,
			dueDateDays: args.dueDateDays ?? DEFAULT_SETTINGS.dueDateDays,
			taxRate: args.taxRate ?? DEFAULT_SETTINGS.taxRate,
			paymentInstructions: args.paymentInstructions,
			enableRounding: args.enableRounding ?? DEFAULT_SETTINGS.enableRounding,
			roundingIncrement:
				args.roundingIncrement ?? DEFAULT_SETTINGS.roundingIncrement,
			logoStorageId,
			invoiceAccentColor: args.invoiceAccentColor,
			invoiceSecondaryColor: args.invoiceSecondaryColor,
			invoiceFontFamily: args.invoiceFontFamily,
			invoiceDesign: args.invoiceDesign,
			createdAt: Date.now(),
			updatedAt: Date.now(),
		});
		return settingsId;
	},
});

// Whether the caller has chosen an invoice design. If not, whether they used the
// app before designs existed. Null if they have no user record yet. Leave out
// userId to skip looking it up first.
export const getDesignStatus = query({
	args: { userId: v.optional(v.id("users")) },
	handler: async (ctx, args) => {
		const userId = await resolveUserId(ctx, args.userId);
		if (!userId) return null;
		const settings = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", userId))
			.unique();
		if (settings?.invoiceDesign) return "chosen";
		if (settings) return "existing";
		const invoice = await ctx.db
			.query("invoices")
			.withIndex("by_user", (q) => q.eq("userId", userId))
			.first();
		return invoice ? "existing" : "new";
	},
});

// Save the first choice of design, with its colours and font, and what a new user
// filled in with it. Keeps the other settings. Does nothing once a design is
// chosen, so a slow or second tab cannot undo it. Later changes go through upsert.
export const chooseDesign = mutation({
	args: {
		userId: v.id("users"),
		invoiceDesign,
		invoiceAccentColor: v.string(),
		invoiceSecondaryColor: v.string(),
		invoiceFontFamily: v.string(),
		paymentInstructions: v.optional(v.string()),
		logoStorageId: v.optional(v.id("_storage")),
	},
	handler: async (ctx, { userId, ...choices }) => {
		await requireUser(ctx, userId);
		await requireFiles(ctx, [choices.logoStorageId]);
		const existing = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", userId))
			.unique();
		if (existing?.invoiceDesign) return;

		const updatedAt = Date.now();
		if (existing) {
			await ctx.db.patch(existing._id, { ...choices, updatedAt });
			if (choices.logoStorageId) {
				await deleteUnusedFiles(ctx, [existing.logoStorageId]);
			}
			return;
		}
		await ctx.db.insert("settings", {
			userId,
			...DEFAULT_SETTINGS,
			...choices,
			createdAt: updatedAt,
			updatedAt,
		});
	},
});

/**
 * Uses numbers under the current prefix. Until there are any, uses the number
 * at the end of every invoice, so changing the prefix continues the sequence.
 */
function findHighestInvoiceNumber(invoiceNumbers: string[], prefix: string) {
	const withPrefix = invoiceNumbers
		.filter((value) => value.startsWith(`${prefix}-`))
		.map((value) => value.slice(prefix.length + 1))
		.filter((value) => /^\d+$/.test(value));
	const candidates =
		withPrefix.length > 0
			? withPrefix
			: invoiceNumbers.map((value) => value.split("-").at(-1) ?? "");

	const numbers = candidates
		.map((value) => parseInt(value, 10))
		.filter(Number.isSafeInteger);
	return numbers.length > 0 ? Math.max(...numbers) : null;
}

// Get next invoice number
export const getNextInvoiceNumber = query({
	args: { userId: v.id("users") },
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		const settings = await ctx.db
			.query("settings")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.unique();

		const prefix = settings?.invoicePrefix ?? "INV";

		const invoices = await ctx.db
			.query("invoices")
			.withIndex("by_user", (q) => q.eq("userId", args.userId))
			.collect();

		const lastNumber = findHighestInvoiceNumber(
			invoices.map((invoice) => invoice.invoiceNumber),
			prefix,
		);
		const nextNumber =
			lastNumber === null
				? (settings?.invoiceNumberStart ?? 1)
				: lastNumber + 1;
		return `${prefix}-${String(nextNumber).padStart(4, "0")}`;
	},
});
