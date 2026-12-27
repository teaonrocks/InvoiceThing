import { internalMutation } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { getFileRecord } from "../access";

/**
 * Records an owner for files uploaded before ownership was tracked, based on
 * the receipts and logos that use them. Files used by more than one account are
 * reported and left without an owner. Safe to run again.
 */
export const backfillFileOwners = internalMutation({
	args: {},
	handler: async (ctx) => {
		const owners = new Map<Id<"_storage">, Set<Id<"users">>>();
		const addOwner = (storageId: Id<"_storage">, userId: Id<"users">) => {
			owners.set(storageId, (owners.get(storageId) ?? new Set()).add(userId));
		};

		for (const settings of await ctx.db.query("settings").collect()) {
			if (settings.logoStorageId) {
				addOwner(settings.logoStorageId, settings.userId);
			}
		}
		for (const claim of await ctx.db.query("claims").collect()) {
			if (!claim.imageStorageId) continue;
			const invoice = await ctx.db.get(claim.invoiceId);
			if (invoice) addOwner(claim.imageStorageId, invoice.userId);
		}

		let added = 0;
		const conflicts: Id<"_storage">[] = [];
		for (const [storageId, userIds] of owners) {
			if (userIds.size > 1) {
				conflicts.push(storageId);
				continue;
			}
			if (await getFileRecord(ctx, storageId)) continue;
			const [userId] = userIds;
			await ctx.db.insert("files", { userId, storageId });
			added += 1;
		}

		return { added, conflicts };
	},
});
