import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { getStoredClaimSummary, summarizeClaims } from "../claimSummary";

/**
 * Stores the claim summary on invoices that have none, one batch at a time. Each
 * batch schedules the next. A batch reads the claims and saves the summary in one
 * transaction, so a claim added meanwhile makes Convex run the batch again.
 *
 * A batch ends early once it has read `maxClaims` claims, to stay within Convex's
 * read limits. Only its first invoice may have more, because every summary needs
 * all of an invoice's claims at once.
 */
export const backfillClaimSummaries = internalMutation({
	args: {
		cursor: v.optional(v.string()),
		batchSize: v.optional(v.number()),
		maxClaims: v.optional(v.number()),
		updated: v.optional(v.number()),
	},
	handler: async (
		ctx,
		{ cursor, batchSize = 100, maxClaims = 1000, updated = 0 },
	) => {
		const { page, isDone, continueCursor } = await ctx.db
			.query("invoices")
			.paginate({ cursor: cursor ?? null, numItems: batchSize });

		const waiting = page.filter((invoice) => !getStoredClaimSummary(invoice));
		let saved = 0;
		let claimsLeft = maxClaims;
		for (const { _id } of waiting) {
			if (saved > 0 && claimsLeft <= 0) break;
			const query = ctx.db
				.query("claims")
				.withIndex("by_invoice", (q) => q.eq("invoiceId", _id));
			const claims = await (saved === 0
				? query.collect()
				: query.take(claimsLeft + 1));
			if (saved > 0 && claims.length > claimsLeft) break;
			await ctx.db.patch(_id, summarizeClaims(claims));
			claimsLeft -= claims.length;
			saved++;
		}

		const total = updated + saved;
		const isPageDone = saved === waiting.length;
		if (isPageDone && isDone) {
			console.info(`Claim summary backfill finished. Invoices updated: ${total}`);
			return { isDone: true, updated: total };
		}
		await ctx.scheduler.runAfter(
			0,
			internal.migrations.backfillClaimSummaries.backfillClaimSummaries,
			{
				// The same page again skips the invoices saved here.
				cursor: isPageDone ? continueCursor : cursor,
				batchSize,
				maxClaims,
				updated: total,
			},
		);
		return { isDone: false, updated: total };
	},
});
