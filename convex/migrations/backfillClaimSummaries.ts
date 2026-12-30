import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { getStoredClaimSummary, readClaimSummary } from "../claimSummary";

/**
 * Stores the claim summary on invoices that have none, one batch at a time. Each
 * batch schedules the next. A batch reads the claims and saves the summary in one
 * transaction, so a claim added meanwhile makes Convex run the batch again.
 */
export const backfillClaimSummaries = internalMutation({
	args: {
		cursor: v.optional(v.string()),
		batchSize: v.optional(v.number()),
		updated: v.optional(v.number()),
	},
	handler: async (ctx, { cursor, batchSize = 100, updated = 0 }) => {
		const { page, isDone, continueCursor } = await ctx.db
			.query("invoices")
			.paginate({ cursor: cursor ?? null, numItems: batchSize });

		for (const invoice of page) {
			if (getStoredClaimSummary(invoice)) continue;
			await ctx.db.patch(invoice._id, await readClaimSummary(ctx, invoice._id));
			updated++;
		}

		if (isDone) {
			console.info(`Claim summary backfill finished. Invoices updated: ${updated}`);
		} else {
			await ctx.scheduler.runAfter(
				0,
				internal.migrations.backfillClaimSummaries.backfillClaimSummaries,
				{ cursor: continueCursor, batchSize, updated },
			);
		}
		return { isDone, updated };
	},
});
