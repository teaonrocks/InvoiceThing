import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { summarizeClaims } from "../claimSummary";

const CLIENTS = ["Cedar Hall", "Birch Dance", "Maple Audio"] as const;

/** Month, day, client, and total. The year before ends in the same months. */
const WRAPPED_YEAR = [
	[1, 12, 1, 600],
	[3, 3, 0, 800],
	[3, 10, 1, 700],
	[3, 17, 2, 500],
	[4, 7, 1, 800],
	[5, 12, 2, 900],
	[6, 9, 0, 3600],
	[8, 11, 1, 900],
	[8, 18, 2, 800],
	[10, 5, 0, 1000],
	[10, 12, 1, 500],
	[10, 19, 2, 400],
	[12, 1, 0, 600],
	[12, 8, 1, 500],
] as const;
const YEAR_BEFORE = [
	[10, 5, 0, 500],
	[11, 9, 1, 400],
	[12, 7, 2, 600],
] as const;

/** A finished year, so the full Wrapped can be checked on any date. */
export const seedWrappedYear = internalMutation({
	args: { clerkId: v.string() },
	handler: async (ctx, { clerkId }) => {
		const user = await ctx.db
			.query("users")
			.withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
			.unique();
		if (!user) throw new Error(`No Convex user found for "${clerkId}".`);

		const now = Date.now();
		// Dashboard samples go back 45 days and can spill into last year.
		const year = new Date(now).getUTCFullYear() - 2;
		const clientIds = await Promise.all(
			CLIENTS.map((name) =>
				ctx.db.insert("clients", {
					userId: user._id,
					name,
					createdAt: now,
					updatedAt: now,
				}),
			),
		);

		const invoices = [
			...YEAR_BEFORE.map((invoice) => [year - 1, ...invoice] as const),
			...WRAPPED_YEAR.map((invoice) => [year, ...invoice] as const),
		];
		for (const [i, [issued, month, day, client, total]] of invoices.entries()) {
			const issueDate = Date.UTC(issued, month - 1, day, 12);
			const expense = issued === year && month === 4 ? 45 : month === 5 ? 75 : 0;
			const claims = expense
				? [{ description: "Taxi", amount: expense, date: issueDate, order: 0 }]
				: [];
			const invoiceId = await ctx.db.insert("invoices", {
				userId: user._id,
				clientId: clientIds[client],
				invoiceNumber: `YEAR-${i + 1}`,
				issueDate,
				dueDate: issueDate + 14 * 24 * 60 * 60 * 1000,
				status: "paid",
				subtotal: total,
				tax: 0,
				total,
				...summarizeClaims(claims),
				createdAt: now,
				updatedAt: now,
			});
			await ctx.db.insert("lineItems", {
				invoiceId,
				description: "Session",
				quantity: 1,
				unitPrice: total - expense,
				total: total - expense,
				order: 0,
			});
			for (const claim of claims) {
				await ctx.db.insert("claims", { invoiceId, ...claim });
			}
		}

		return { year };
	},
});
