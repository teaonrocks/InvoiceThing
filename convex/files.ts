import {
	action,
	internalMutation,
	internalQuery,
	query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getFileRecord, getSignedInUser, ownsFile } from "./access";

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

// Delete file from storage
export const deleteFile = internalMutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		const file = await getFileRecord(ctx, args.storageId);
		if (file) await ctx.db.delete(file._id);
		await ctx.storage.delete(args.storageId);
	},
});
