import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/** What each invoice stores about its claims. Save it whenever claims change. */
export function summarizeClaims(
	claims: Pick<Doc<"claims">, "amount" | "imageStorageId">[],
) {
	return {
		claimsCount: claims.length,
		claimsTotal: claims.reduce((sum, claim) => sum + claim.amount, 0),
		claimsMissingReceipt: claims.filter((claim) => !claim.imageStorageId)
			.length,
	};
}

export type ClaimSummary = ReturnType<typeof summarizeClaims>;

/** Null for invoices last saved before summaries were stored. */
export function getStoredClaimSummary({
	claimsCount,
	claimsTotal,
	claimsMissingReceipt,
}: Doc<"invoices">): ClaimSummary | null {
	if (
		claimsCount === undefined ||
		claimsTotal === undefined ||
		claimsMissingReceipt === undefined
	) {
		return null;
	}
	return { claimsCount, claimsTotal, claimsMissingReceipt };
}

export async function readClaimSummary(
	ctx: QueryCtx | MutationCtx,
	invoiceId: Id<"invoices">,
) {
	const claims = await ctx.db
		.query("claims")
		.withIndex("by_invoice", (q) => q.eq("invoiceId", invoiceId))
		.collect();
	return summarizeClaims(claims);
}
