import {
	action,
	internalMutation,
	internalQuery,
	mutation,
	query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { getFileRecord, getSignedInUser, ownsFile, requireFiles } from "./access";

// Store a file and record who uploaded it. Both happen here, under one login,
// so the browser never has to say who a file belongs to.
export const upload = action({
	args: { bytes: v.bytes(), contentType: v.string() },
	handler: async (ctx, args): Promise<Id<"_storage">> => {
		const userId = await ctx.runQuery(internal.files.getUploader);
		if (!userId) throw new Error("Unauthorised");

		const storageId = await ctx.storage.store(
			new Blob([args.bytes], { type: args.contentType }),
		);
		try {
			await ctx.runMutation(internal.files.recordOwner, { userId, storageId });
		} catch (error) {
			await ctx.storage.delete(storageId);
			throw error;
		}
		return storageId;
	},
});

export const getUploader = internalQuery({
	args: {},
	handler: async (ctx) => (await getSignedInUser(ctx))?._id ?? null,
});

export const recordOwner = internalMutation({
	args: { userId: v.id("users"), storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		await ctx.db.insert("files", args);
	},
});

// Get file URL from storage ID
export const getFileUrl = query({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		if (!(await ownsFile(ctx, args.storageId))) return null;
		return await ctx.storage.getUrl(args.storageId);
	},
});

/** Deletes an upload the user cancelled, unless something uses it. */
export const discard = mutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, { storageId }) => {
		await requireFiles(ctx, [storageId]);
		await deleteUnusedFiles(ctx, [storageId]);
	},
});

/** Deletes the files that no expense or logo uses any more. */
export async function deleteUnusedFiles(
	ctx: MutationCtx,
	storageIds: (Id<"_storage"> | undefined)[],
) {
	for (const storageId of new Set(storageIds)) {
		if (!storageId || (await isFileUsed(ctx, storageId))) continue;

		const file = await getFileRecord(ctx, storageId);
		if (file) await ctx.db.delete(file._id);
		if (await ctx.db.system.get(storageId)) await ctx.storage.delete(storageId);
	}
}

async function isFileUsed(ctx: MutationCtx, storageId: Id<"_storage">) {
	const claim = await ctx.db
		.query("claims")
		.withIndex("by_image", (q) => q.eq("imageStorageId", storageId))
		.first();
	const settings = await ctx.db
		.query("settings")
		.withIndex("by_logo", (q) => q.eq("logoStorageId", storageId))
		.first();
	return claim !== null || settings !== null;
}
